# Forja

> **Hospedagem atual (dezembro de 2026):** o Forja roda como aplicativo dentro do Claude (artefato), sem servidor próprio.
> O motor de treino, nutrição, diário e análise foi portado de Java para TypeScript em `frontend/src/core/`, os dados ficam no
> banco de dados do próprio artefato (`frontend/src/store.ts`) e o reconhecimento de refeições usa o Claude da conta de quem abre
> o aplicativo (`frontend/src/vision.ts`). A pasta `backend/` e os arquivos `Dockerfile` e `render.yaml` ficam como referência da
> versão anterior (Java + PostgreSQL no Render) e servem para conferir a paridade do motor: `tools/local-harness/Dump.java` e
> `frontend/test/dump.ts` geram os mesmos cenários nas duas implementações.
>
> Publicação: `cd frontend && npm ci && npm run build` e publicar a pasta `dist/` como artefato, com as capacidades `db`
> (regras restritas ao dono), `downloads` e `sample` (com imagens). Teste local: `python3 test/serve.py dist` e `python3 test/e2e.py`.


Sistema pessoal de treino, nutrição e evolução. Gera protocolos de musculação em divisão ABCD com um dia dedicado a um grupo muscular, monta o cardápio diário com alimentos comuns no Nordeste e usa os registros de cada protocolo para gerar o seguinte.

## O que o sistema faz

- **Avaliação inicial (anamnese):** dados corporais, rotina, dores, restrições alimentares e triagem de prontidão para o exercício.
- **Protocolos periodizados:** readaptação, base, três semanas de choque em pirâmide crescente e uma de recuperação. Exercícios em máquinas e polias, filtrados pela carga sobre a coluna.
- **Treino guiado:** foto da posição inicial e final de cada exercício, instruções de execução, link para vídeo, carga sugerida por série, cronômetro de execução com marcação de cadência e contagem regressiva de descanso com som e vibração.
- **Nutrição:** metas de calorias e macronutrientes (Mifflin-St Jeor com superávit de 10%), cardápio diário sem lactose, suplementos e lista de compras semanal.
- **Diário alimentar:** registro de refeições por foto (prato, embalagem ou bebida) ou por descrição em texto, com um modelo de IA que identifica os itens e estima quantidades. O usuário confere, corrige e confirma; o sistema compara com o cardápio, reconhece substituições, aponta o que faltou e redistribui a diferença nas refeições seguintes.
- **Evolução:** peso, medidas, força estimada por exercício e análise do protocolo.
- **Protocolos adaptativos:** o próximo protocolo mantém os exercícios que mais geraram ganho, troca os estagnados, dá volume extra aos dois grupos que mais evoluíram, substitui exercícios associados a dor na coluna e ajusta as calorias pela variação de peso.
- **Aplicativo instalável (PWA)** e cópia de segurança em JSON.

## Arquitetura

```
frontend/   React 18 + TypeScript + Vite + Tailwind CSS 4 (PWA)
backend/    Java 21 + Spring Boot 3 (Web, Data JPA) + PostgreSQL
  core/     regras de negócio em Java puro, sem dependência de framework
            ExerciseCatalog, ProtocolEngine, Analysis, Nutrition
  domain/   entidades JPA e repositórios
  service/  TrainingService: orquestra protocolo, sessões e análise
  web/      controllers REST (/api)
  config/   filtro de autenticação por token e cache de arquivos estáticos
Dockerfile  build em três estágios; a API serve a interface no mesmo domínio
```

O plano de cada protocolo é gravado como JSON na tabela `protocols`; as séries executadas ficam em `set_logs`. As regras de geração e análise estão isoladas em `core/`, o que permite testá-las sem banco nem servidor.

## Executar localmente

```bash
cd frontend && npm install && npm run build
mkdir -p ../backend/src/main/resources/static && cp -r dist/* ../backend/src/main/resources/static/
cd ../backend && mvn spring-boot:run        # http://localhost:8080 (banco H2 em arquivo)
```

Ou com Docker: `docker build -t forja . && docker run -p 8080:8080 forja`.

## Variáveis de ambiente

| Variável | Uso |
| --- | --- |
| `JDBC_DATABASE_URL` | URL JDBC do PostgreSQL, por exemplo `jdbc:postgresql://host:5432/forja` |
| `DB_USER`, `DB_PASSWORD` | Credenciais do banco |
| `PORT` | Porta HTTP (padrão 8080) |
| `ALLOW_SIGNUP` | `true` libera novos cadastros. Por padrão só o primeiro cadastro é aceito |
| `GEMINI_API_KEY`, `OPENAI_API_KEY` ou `ANTHROPIC_API_KEY` | Chave do serviço de IA usado no diário alimentar (basta uma). Sem chave, o registro é manual |
| `AI_MODEL` | Opcional: fixa um modelo específico em vez da lista padrão de cada provedor |
| `FORJA_SEED` | JSON opcional com `profile` e `measurements` aplicados ao primeiro cadastro |

## Privacidade do diário alimentar

A foto é reduzida no aparelho e enviada ao provedor de IA configurado apenas para análise. O banco guarda só uma miniatura e a lista de itens confirmados.

## Testes

`cd backend && mvn test` executa os testes do motor de protocolos e do cardápio.

## Direitos autorais

© 2026 Leandro Oliveira de Souza. Todos os direitos reservados. O código deste repositório não pode ser copiado, modificado ou redistribuído sem autorização do autor.

## Créditos

Fotos dos exercícios: [free-exercise-db](https://github.com/yuhonas/free-exercise-db), domínio público (Unlicense).

As orientações de treino, dieta e suplementação são informativas e não substituem acompanhamento médico, nutricional ou de educação física presencial.
