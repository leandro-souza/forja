package br.com.forja.web;

import br.com.forja.core.Diary;
import br.com.forja.core.Nutrition;
import br.com.forja.domain.MealLog;
import br.com.forja.domain.Profile;
import br.com.forja.domain.Repositories;
import br.com.forja.service.VisionService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Diario alimentar: reconhecimento por foto, registro de refeicoes e comparacao com o cardapio. */
@RestController
@RequestMapping("/api/food")
public class FoodController {
    private static final int MAX_IMAGE_CHARS = 6_000_000;
    private static final int MAX_THUMB_CHARS = 120_000;

    private final Repositories.Profiles profiles;
    private final Repositories.Meals meals;
    private final VisionService vision;
    private final ObjectMapper mapper;

    public FoodController(Repositories.Profiles profiles, Repositories.Meals meals, VisionService vision, ObjectMapper mapper) {
        this.profiles = profiles;
        this.meals = meals;
        this.vision = vision;
        this.mapper = mapper;
    }

    public record AnalyzeRequest(String image, String mediaType, String text, String mealName, LocalDate date) {}

    public record LogRequest(LocalDate date, String mealName, String mealTime, String source, String thumb, String note, List<Diary.Item> items) {}

    public record PlannedRequest(LocalDate date, String mealName) {}

    public record WeekDay(LocalDate date, int kcal, int p, int c, int f, int targetKcal, int meals) {}

    public record Recent(String mealName, String label, int kcal, String thumb, List<Diary.Item> items) {}

    private Nutrition.Input input(Long userId) {
        Profile p = profiles.findByUserId(userId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Preencha a avaliação inicial primeiro."));
        int age = p.getBirthDate() == null ? 35 : Period.between(p.getBirthDate(), LocalDate.now()).getYears();
        String start = p.getTrainingStart() != null && p.getTrainingStart().matches("\\d{2}:\\d{2}") ? p.getTrainingStart() : "07:00";
        String end = p.getTrainingEnd() != null && p.getTrainingEnd().matches("\\d{2}:\\d{2}") ? p.getTrainingEnd() : "09:00";
        return new Nutrition.Input(p.getSex() == null ? "M" : p.getSex(), age, p.getHeightCm(), p.getWeightKg(), p.getJobActivity(),
                p.getTrainingDays() == null ? 6 : p.getTrainingDays(), start, end, p.getKcalAdjust() == null ? 0 : p.getKcalAdjust(),
                Boolean.TRUE.equals(p.getLactoseIntolerant()), false);
    }

    private List<Diary.Item> items(MealLog m) {
        List<Diary.Item> out = new ArrayList<>();
        try {
            for (JsonNode n : mapper.readTree(m.getItemsJson())) out.add(mapper.treeToValue(n, Diary.Item.class));
        } catch (Exception e) {
            // registro antigo ilegivel: tratado como vazio
        }
        return out;
    }

    private Diary.Logged logged(MealLog m) {
        List<Diary.Item> items = items(m);
        return new Diary.Logged(m.getId(), m.getMealName(), m.getMealTime(), m.getSource(), m.getThumb(), m.getNote(), items, Diary.totals(items));
    }

    private Diary.DayView dayView(Long userId, LocalDate date) {
        Nutrition.DayMenu menu = Nutrition.menu(date, input(userId));
        return Diary.day(menu, meals.findByUserIdAndDateOrderByIdAsc(userId, date).stream().map(this::logged).toList());
    }

    @GetMapping("/status")
    public VisionService.Status status() {
        return vision.status();
    }

    @GetMapping("/catalog")
    public List<Nutrition.FoodView> catalog() {
        return Nutrition.catalog();
    }

    @PostMapping("/analyze")
    public VisionService.Result analyze(@RequestAttribute Long userId, @RequestBody AnalyzeRequest req) {
        if (req.image() != null && req.image().length() > MAX_IMAGE_CHARS) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A foto é grande demais. Tente novamente.");
        String planned = null;
        if (req.mealName() != null) {
            Nutrition.DayMenu menu = Nutrition.menu(req.date() == null ? LocalDate.now() : req.date(), input(userId));
            planned = menu.meals().stream().filter(m -> m.name().equals(req.mealName())).findFirst()
                    .map(m -> m.items().stream().map(l -> l.name() + " " + Math.round(l.grams()) + " g").reduce((a, b) -> a + ", " + b).orElse("")).orElse(null);
        }
        return vision.analyze(req.image(), req.mediaType(), req.text(), planned);
    }

    @GetMapping("/day")
    public Diary.DayView day(@RequestAttribute Long userId, @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return dayView(userId, date == null ? LocalDate.now() : date);
    }

    @PostMapping("/logs")
    public Diary.DayView log(@RequestAttribute Long userId, @RequestBody LogRequest req) {
        if (req.items() == null || req.items().stream().noneMatch(Diary.Item::confirmed)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Marque pelo menos um item para registrar a refeição.");
        MealLog m = new MealLog();
        m.setUserId(userId);
        m.setDate(req.date() == null ? LocalDate.now() : req.date());
        m.setCreatedAt(Instant.now());
        fill(m, req);
        meals.save(m);
        return dayView(userId, m.getDate());
    }

    @PutMapping("/logs/{id}")
    public Diary.DayView update(@RequestAttribute Long userId, @PathVariable Long id, @RequestBody LogRequest req) {
        MealLog m = meals.findById(id).filter(x -> userId.equals(x.getUserId())).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Registro não encontrado."));
        if (req.items() == null || req.items().stream().noneMatch(Diary.Item::confirmed)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Marque pelo menos um item, ou exclua o registro.");
        fill(m, req);
        meals.save(m);
        return dayView(userId, m.getDate());
    }

    private void fill(MealLog m, LogRequest req) {
        m.setMealName(req.mealName() == null || req.mealName().isBlank() ? "Lanche extra" : req.mealName());
        if (req.mealTime() != null) m.setMealTime(req.mealTime());
        if (req.source() != null) m.setSource(req.source());
        if (req.thumb() != null && req.thumb().length() <= MAX_THUMB_CHARS) m.setThumb(req.thumb());
        m.setNote(req.note());
        // Guarda apenas os itens confirmados, com os totais recalculados no servidor
        List<Diary.Item> kept = req.items().stream().filter(Diary.Item::confirmed).toList();
        try {
            m.setItemsJson(mapper.writeValueAsString(kept));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** Registra a refeicao exatamente como estava no cardapio, com um toque. */
    @PostMapping("/logs/planned")
    public Diary.DayView logPlanned(@RequestAttribute Long userId, @RequestBody PlannedRequest req) {
        LocalDate date = req.date() == null ? LocalDate.now() : req.date();
        Nutrition.Meal meal = Nutrition.menu(date, input(userId)).meals().stream().filter(x -> x.name().equals(req.mealName())).findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Refeição não encontrada no cardápio."));
        return log(userId, new LogRequest(date, meal.name(), meal.time(), "PLANO", null, null, Diary.fromPlan(meal)));
    }

    @DeleteMapping("/logs/{id}")
    public Diary.DayView delete(@RequestAttribute Long userId, @PathVariable Long id) {
        MealLog m = meals.findById(id).filter(x -> userId.equals(x.getUserId())).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Registro não encontrado."));
        meals.delete(m);
        return dayView(userId, m.getDate());
    }

    /** Consumo dos ultimos 7 dias contra a meta de calorias. */
    @GetMapping("/week")
    public List<WeekDay> week(@RequestAttribute Long userId, @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        LocalDate end = date == null ? LocalDate.now() : date;
        int target = Nutrition.targets(input(userId)).kcal();
        Map<LocalDate, List<MealLog>> byDate = new LinkedHashMap<>();
        for (MealLog m : meals.findByUserIdOrderByIdAsc(userId)) byDate.computeIfAbsent(m.getDate(), k -> new ArrayList<>()).add(m);
        List<WeekDay> out = new ArrayList<>();
        for (int i = 6; i >= 0; i--) {
            LocalDate d = end.minusDays(i);
            int k = 0, p = 0, c = 0, f = 0;
            List<MealLog> logs = byDate.getOrDefault(d, List.of());
            for (MealLog m : logs) {
                Diary.Totals t = Diary.totals(items(m));
                k += t.kcal(); p += t.p(); c += t.c(); f += t.f();
            }
            out.add(new WeekDay(d, k, p, c, f, target, logs.size()));
        }
        return out;
    }

    /** Refeicoes recentes fora do padrao do cardapio, para repetir com um toque. */
    @GetMapping("/recent")
    public List<Recent> recent(@RequestAttribute Long userId) {
        List<MealLog> all = meals.findByUserIdOrderByIdAsc(userId);
        List<Recent> out = new ArrayList<>();
        List<String> seen = new ArrayList<>();
        for (int i = all.size() - 1; i >= 0 && out.size() < 6; i--) {
            MealLog m = all.get(i);
            if ("PLANO".equals(m.getSource())) continue;
            List<Diary.Item> items = items(m);
            String label = items.stream().map(Diary.Item::name).limit(3).reduce((a, b) -> a + ", " + b).orElse("");
            if (label.isEmpty() || seen.contains(label)) continue;
            seen.add(label);
            out.add(new Recent(m.getMealName(), label, Diary.totals(items).kcal(), m.getThumb(), items));
        }
        return out;
    }
}
