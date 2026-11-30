package br.com.forja.service;

import br.com.forja.core.Diary;
import br.com.forja.core.Nutrition;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/**
 * Reconhecimento de alimentos por foto ou por descricao em texto, usando um modelo de IA com visao.
 * Provedores: Google Gemini (GEMINI_API_KEY), OpenAI (OPENAI_API_KEY) ou Anthropic (ANTHROPIC_API_KEY).
 * Cada provedor tem uma lista de modelos tentados em ordem; AI_MODEL fixa um modelo especifico.
 * Sem chave configurada, o diario continua funcionando com registro manual.
 */
@Service
public class VisionService {
    @Value("${ANTHROPIC_API_KEY:}")
    private String anthropicKey;
    @Value("${GEMINI_API_KEY:}")
    private String geminiKey;
    @Value("${OPENAI_API_KEY:}")
    private String openaiKey;
    @Value("${AI_PROVIDER:}")
    private String forcedProvider;
    @Value("${AI_MODEL:}")
    private String forcedModel;

    private final ObjectMapper mapper;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();

    public VisionService(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    public record Result(String description, List<Diary.Item> items) {}

    public record Status(boolean aiEnabled, String provider, String model) {}

    private String provider() {
        if (forcedProvider != null && !forcedProvider.isBlank()) return forcedProvider.trim().toLowerCase();
        if (geminiKey != null && !geminiKey.isBlank()) return "gemini";
        if (openaiKey != null && !openaiKey.isBlank()) return "openai";
        if (anthropicKey != null && !anthropicKey.isBlank()) return "anthropic";
        return "";
    }

    /** Modelos tentados em ordem. Se um nao existir mais ou estiver sem cota, o proximo e usado. */
    private List<String> models() {
        if (forcedModel != null && !forcedModel.isBlank()) return List.of(forcedModel.trim());
        return switch (provider()) {
            case "gemini" -> List.of("gemini-3.6-flash", "gemini-3.5-flash", "gemini-2.5-flash", "gemini-2.5-flash-lite");
            case "openai" -> List.of("gpt-4.1-mini", "gpt-4o-mini");
            default -> List.of("claude-sonnet-5-5");
        };
    }

    public Status status() {
        String p = provider();
        return new Status(!p.isEmpty(), p.isEmpty() ? null : p, p.isEmpty() ? null : models().get(0));
    }

    /**
     * @param imageBase64 foto em base64 (sem prefixo data:), ou null para analisar apenas o texto
     * @param text descricao digitada pelo usuario ou observacao sobre a foto
     * @param plannedMeal refeicao do cardapio para este horario, usada so como contexto
     */
    public Result analyze(String imageBase64, String mediaType, String text, String plannedMeal) {
        String provider = provider();
        if (provider.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "O reconhecimento por IA ainda não foi configurado. Registre os itens manualmente ou use \"Comi o planejado\".");
        }
        boolean hasImage = imageBase64 != null && !imageBase64.isBlank();
        if (!hasImage && (text == null || text.isBlank())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Envie uma foto ou descreva o que comeu.");
        String prompt = prompt(hasImage, text, plannedMeal);
        String answer;
        try {
            answer = switch (provider) {
                case "anthropic" -> callAnthropic(prompt, hasImage ? imageBase64 : null, mediaType);
                case "gemini" -> callGemini(prompt, hasImage ? imageBase64 : null, mediaType);
                case "openai" -> callOpenAi(prompt, hasImage ? imageBase64 : null, mediaType);
                case "fake" -> FAKE_ANSWER;
                default -> throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Provedor de IA desconhecido: " + provider);
            };
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Não foi possível falar com o serviço de IA agora. Tente de novo ou registre manualmente.");
        }
        return parse(answer);
    }

    private String prompt(boolean hasImage, String text, String plannedMeal) {
        StringBuilder sb = new StringBuilder();
        sb.append("Você é um nutricionista esportivo brasileiro que estima o conteúdo de refeições. ");
        sb.append(hasImage
                ? "Analise a foto e identifique cada alimento, bebida ou produto embalado visível. "
                : "A partir da descrição abaixo, identifique cada alimento e bebida consumidos. ");
        sb.append("Regras:\n");
        sb.append("1. Estime a quantidade de cada item em gramas (ou mililitros para líquidos). Na foto, use como escala o prato (cerca de 26 cm), talheres, copos (americano 190 ml, comum 250 ml) e a mão. Considere a parte comestível, já pronta para consumo.\n");
        sb.append("2. Em embalagens fechadas, leia marca, produto e peso ou volume do rótulo e use a tabela nutricional típica do produto.\n");
        sb.append("3. Separe os componentes de pratos compostos (arroz, feijão, carne, salada) em itens distintos. Inclua óleo, manteiga ou molho quando forem evidentes.\n");
        sb.append("4. Para cada item informe os valores por 100 g (ou 100 ml): kcal, proteína, carboidrato e gordura, com base na tabela TACO quando possível.\n");
        sb.append("5. Se o item corresponder a um alimento da lista de códigos abaixo, preencha \"codigo\" com o código exato; caso contrário use null.\n");
        sb.append("6. \"categoria\" deve ser uma de: PROTEINA, CARBOIDRATO, GORDURA, FRUTA, VEGETAL, LATICINIO, BEBIDA, OUTRO.\n");
        sb.append("7. \"confianca\" vai de 0 a 1 e reflete a certeza sobre a identificação e a quantidade.\n");
        sb.append("8. Não invente itens que não aparecem. Se a imagem não mostrar comida, devolva a lista vazia.\n\n");
        sb.append("Códigos conhecidos:\n");
        for (Nutrition.FoodView f : Nutrition.catalog()) sb.append("- ").append(f.code()).append(": ").append(f.name()).append('\n');
        if (plannedMeal != null && !plannedMeal.isBlank()) {
            sb.append("\nContexto: o cardápio previa para esta refeição: ").append(plannedMeal).append(". Use apenas para desempatar itens parecidos; registre o que realmente aparece.\n");
        }
        if (text != null && !text.isBlank()) sb.append(hasImage ? "\nObservação do usuário: " : "\nDescrição do usuário: ").append(text.trim()).append('\n');
        sb.append("\nResponda somente com JSON válido, sem texto antes ou depois, neste formato:\n");
        sb.append("{\"descricao\":\"resumo curto da refeição\",\"itens\":[{\"nome\":\"Arroz branco cozido\",\"codigo\":\"arroz\",\"quantidade\":150,\"unidade\":\"g\",\"kcal_100\":128,\"proteina_100\":2.5,\"carboidrato_100\":28.1,\"gordura_100\":0.2,\"categoria\":\"CARBOIDRATO\",\"confianca\":0.8}]}");
        return sb.toString();
    }

    private String callAnthropic(String prompt, String image, String mediaType) throws Exception {
        List<Object> content = new ArrayList<>();
        if (image != null) {
            Map<String, Object> source = new LinkedHashMap<>();
            source.put("type", "base64");
            source.put("media_type", mediaType == null ? "image/jpeg" : mediaType);
            source.put("data", image);
            content.add(Map.of("type", "image", "source", source));
        }
        content.add(Map.of("type", "text", "text", prompt));
        JsonNode root = sendWithFallback(model -> {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("model", model);
            body.put("max_tokens", 2000);
            body.put("messages", List.of(Map.of("role", "user", "content", content)));
            return HttpRequest.newBuilder(URI.create("https://api.anthropic.com/v1/messages"))
                    .header("x-api-key", anthropicKey).header("anthropic-version", "2023-06-01").header("content-type", "application/json")
                    .timeout(Duration.ofSeconds(90)).POST(HttpRequest.BodyPublishers.ofString(json(body))).build();
        });
        StringBuilder text = new StringBuilder();
        for (JsonNode block : root.path("content")) if ("text".equals(block.path("type").asText())) text.append(block.path("text").asText());
        return text.toString();
    }

    private String callGemini(String prompt, String image, String mediaType) throws Exception {
        List<Object> parts = new ArrayList<>();
        if (image != null) parts.add(Map.of("inlineData", Map.of("mimeType", mediaType == null ? "image/jpeg" : mediaType, "data", image)));
        parts.add(Map.of("text", prompt));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("contents", List.of(Map.of("parts", parts)));
        body.put("generationConfig", Map.of("responseMimeType", "application/json"));
        String payload = json(body);
        JsonNode root = sendWithFallback(model -> HttpRequest.newBuilder(URI.create("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent"))
                .header("x-goog-api-key", geminiKey).header("content-type", "application/json")
                .timeout(Duration.ofSeconds(90)).POST(HttpRequest.BodyPublishers.ofString(payload)).build());
        StringBuilder text = new StringBuilder();
        for (JsonNode candidate : root.path("candidates")) {
            for (JsonNode part : candidate.path("content").path("parts")) text.append(part.path("text").asText());
            break;
        }
        return text.toString();
    }

    private String callOpenAi(String prompt, String image, String mediaType) throws Exception {
        List<Object> content = new ArrayList<>();
        content.add(Map.of("type", "text", "text", prompt));
        if (image != null) {
            content.add(Map.of("type", "image_url", "image_url", Map.of("url", "data:" + (mediaType == null ? "image/jpeg" : mediaType) + ";base64," + image)));
        }
        JsonNode root = sendWithFallback(model -> {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("model", model);
            body.put("response_format", Map.of("type", "json_object"));
            body.put("messages", List.of(Map.of("role", "user", "content", content)));
            return HttpRequest.newBuilder(URI.create("https://api.openai.com/v1/chat/completions"))
                    .header("Authorization", "Bearer " + openaiKey).header("content-type", "application/json")
                    .timeout(Duration.ofSeconds(90)).POST(HttpRequest.BodyPublishers.ofString(json(body))).build();
        });
        for (JsonNode choice : root.path("choices")) return choice.path("message").path("content").asText();
        return "";
    }

    private String json(Object value) {
        try {
            return mapper.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /**
     * Envia o pedido tentando cada modelo da lista. Passa ao proximo quando o modelo nao existe, esta sem cota
     * ou esta sobrecarregado; se todos falharem por sobrecarga, espera um instante e percorre a lista mais uma vez.
     */
    private JsonNode sendWithFallback(java.util.function.Function<String, HttpRequest> request) throws Exception {
        List<String> models = models();
        int lastStatus = 0;
        for (int round = 0; round < 2; round++) {
            if (round == 1) Thread.sleep(2500);
            for (String model : models) {
                HttpResponse<String> res = http.send(request.apply(model), HttpResponse.BodyHandlers.ofString());
                int status = res.statusCode();
                if (status < 400) return mapper.readTree(res.body());
                lastStatus = status;
                String detail = res.body() == null ? "" : res.body().substring(0, Math.min(400, res.body().length())).replaceAll("\\s+", " ");
                System.out.println("Erro do provedor de IA (" + status + ") com o modelo " + model + ": " + detail);
                if (status == 401 || status == 403) {
                    throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "A chave do serviço de IA foi recusada. Confira a variável de ambiente da chave no Render.");
                }
            }
            // Segunda rodada so vale a pena quando o problema e temporario (sobrecarga ou limite por minuto)
            if (lastStatus < 500 && lastStatus != 429) break;
        }
        if (lastStatus == 429) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "O serviço de IA atingiu o limite de uso ou está sem crédito. Aguarde um minuto e tente de novo.");
        }
        if (lastStatus >= 500) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "O serviço de IA está sobrecarregado neste momento. Tente de novo em alguns minutos ou registre a refeição manualmente.");
        }
        throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "O serviço de IA devolveu um erro (" + lastStatus + "). Tente de novo ou registre manualmente.");
    }

    /** Converte a resposta do modelo em itens do diario, preferindo os valores do catalogo quando o codigo e conhecido. */
    Result parse(String answer) {
        int start = answer.indexOf('{'), end = answer.lastIndexOf('}');
        if (start < 0 || end <= start) throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "A IA não devolveu uma resposta utilizável. Tente outra foto, mais de cima e com boa luz.");
        JsonNode root;
        try {
            root = mapper.readTree(answer.substring(start, end + 1));
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "A IA não devolveu uma resposta utilizável. Tente outra foto, mais de cima e com boa luz.");
        }
        List<Diary.Item> items = new ArrayList<>();
        for (JsonNode n : root.path("itens")) {
            double qty = n.path("quantidade").asDouble(0);
            String name = n.path("nome").asText();
            if (qty <= 0 || name.isBlank()) continue;
            String code = n.hasNonNull("codigo") ? n.path("codigo").asText() : null;
            Nutrition.Food known = Nutrition.find(code);
            double confidence = Math.max(0, Math.min(1, n.path("confianca").asDouble(0.5)));
            String unit = "ml".equalsIgnoreCase(n.path("unidade").asText()) ? "ml" : "g";
            if (known != null) {
                items.add(Diary.item(known.code(), known.name(), qty, unit, known.kcal(), known.p(), known.c(), known.f(), Nutrition.category(known.code()), confidence, confidence >= 0.5));
            } else {
                items.add(Diary.item(null, name, qty, unit, n.path("kcal_100").asDouble(0), n.path("proteina_100").asDouble(0),
                        n.path("carboidrato_100").asDouble(0), n.path("gordura_100").asDouble(0), n.path("categoria").asText().toUpperCase(), confidence, confidence >= 0.5));
            }
        }
        return new Result(root.path("descricao").asText(), items);
    }

    /** Resposta fixa do provedor "fake", usada apenas nos testes locais. */
    private static final String FAKE_ANSWER = "```json\n{\"descricao\":\"Prato com arroz, feijão, frango grelhado e salada, com um copo de suco\",\"itens\":["
            + "{\"nome\":\"Arroz branco cozido\",\"codigo\":\"arroz\",\"quantidade\":180,\"unidade\":\"g\",\"kcal_100\":128,\"proteina_100\":2.5,\"carboidrato_100\":28.1,\"gordura_100\":0.2,\"categoria\":\"CARBOIDRATO\",\"confianca\":0.85},"
            + "{\"nome\":\"Feijão carioca\",\"codigo\":\"feijao\",\"quantidade\":120,\"unidade\":\"g\",\"kcal_100\":76,\"proteina_100\":4.8,\"carboidrato_100\":13.6,\"gordura_100\":0.5,\"categoria\":\"CARBOIDRATO\",\"confianca\":0.8},"
            + "{\"nome\":\"Peito de frango grelhado\",\"codigo\":\"frango\",\"quantidade\":140,\"unidade\":\"g\",\"kcal_100\":159,\"proteina_100\":32,\"carboidrato_100\":0,\"gordura_100\":2.5,\"categoria\":\"PROTEINA\",\"confianca\":0.9},"
            + "{\"nome\":\"Suco de laranja natural\",\"codigo\":null,\"quantidade\":250,\"unidade\":\"ml\",\"kcal_100\":45,\"proteina_100\":0.7,\"carboidrato_100\":10.4,\"gordura_100\":0.2,\"categoria\":\"BEBIDA\",\"confianca\":0.7},"
            + "{\"nome\":\"Farofa\",\"codigo\":null,\"quantidade\":30,\"unidade\":\"g\",\"kcal_100\":400,\"proteina_100\":2,\"carboidrato_100\":70,\"gordura_100\":12,\"categoria\":\"CARBOIDRATO\",\"confianca\":0.35}]}\n```";
}
