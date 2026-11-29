package br.com.forja.core;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Diario alimentar: compara o que foi consumido com o cardapio planejado.
 * Reconhece substituicoes por categoria, aponta o que faltou e redistribui a diferenca
 * nas refeicoes que ainda nao foram registradas, para preservar as metas do dia.
 */
public final class Diary {
    private Diary() {}

    private static final Locale BR = Locale.forLanguageTag("pt-BR");

    public static final List<String> CATEGORIES = List.of("PROTEINA", "CARBOIDRATO", "GORDURA", "FRUTA", "VEGETAL", "LATICINIO", "BEBIDA", "OUTRO");

    public record Item(String food, String name, double grams, String unit, double kcal, double p, double c, double f,
                       String category, Double confidence, boolean confirmed) {}

    public record Totals(int kcal, int p, int c, int f) {}

    public record Logged(long id, String mealName, String mealTime, String source, String thumb, String note, List<Item> items, Totals totals) {}

    /** status: FEITO (mesmo alimento), SUBSTITUIDO (outro alimento da mesma categoria) ou FALTOU. */
    public record Match(String planned, String status, String by) {}

    public record MealView(String name, String time, String option, boolean planned, Totals plan, List<Nutrition.Line> planItems,
                           Totals consumed, Totals adjusted, List<Logged> logs, List<Match> matches, List<String> extras) {}

    public record DayView(LocalDate date, Totals target, Totals consumed, Totals remaining, List<MealView> meals,
                          Map<String, Integer> byCategory, List<String> tips, int mealsLogged, int mealsPlanned) {}

    /** Recalcula um item para uma quantidade em gramas a partir dos valores por 100 g. */
    public static Item item(String food, String name, double grams, String unit, double kcal100, double p100, double c100, double f100,
                            String category, Double confidence, boolean confirmed) {
        double k = grams / 100.0;
        String cat = category != null && CATEGORIES.contains(category) ? category : Nutrition.categoryOf(kcal100, p100, c100, f100);
        return new Item(food, name, Math.round(grams), unit == null ? "g" : unit, r1(kcal100 * k), r1(p100 * k), r1(c100 * k), r1(f100 * k), cat, confidence, confirmed);
    }

    public static Totals totals(List<Item> items) {
        double k = 0, p = 0, c = 0, f = 0;
        for (Item i : items) {
            if (!i.confirmed()) continue;
            k += i.kcal(); p += i.p(); c += i.c(); f += i.f();
        }
        return new Totals((int) Math.round(k), (int) Math.round(p), (int) Math.round(c), (int) Math.round(f));
    }

    /** Itens do cardapio planejado de uma refeicao, prontos para registrar como consumidos. */
    public static List<Item> fromPlan(Nutrition.Meal meal) {
        List<Item> out = new ArrayList<>();
        for (Nutrition.Line l : meal.items()) {
            out.add(new Item(l.food(), l.name(), l.grams(), "leite".equals(l.food()) ? "ml" : "g", l.kcal(), l.p(), l.c(), l.f(), Nutrition.category(l.food()), 1.0, true));
        }
        return out;
    }

    public static DayView day(Nutrition.DayMenu menu, List<Logged> logs) {
        Nutrition.Targets t = menu.targets();
        Totals target = new Totals(t.kcal(), t.protein(), t.carbs(), t.fat());

        // Diferenca acumulada (planejado menos consumido) nas refeicoes ja registradas
        double gapK = 0, gapP = 0, gapC = 0, gapF = 0, pendingKcal = 0;
        Map<String, List<Logged>> byMeal = new LinkedHashMap<>();
        for (Logged l : logs) byMeal.computeIfAbsent(l.mealName(), k -> new ArrayList<>()).add(l);
        for (Nutrition.Meal m : menu.meals()) {
            List<Logged> ls = byMeal.get(m.name());
            if (ls == null) { pendingKcal += m.kcal(); continue; }
            Totals c = sum(ls);
            gapK += m.kcal() - c.kcal(); gapP += m.p() - c.p(); gapC += m.c() - c.c(); gapF += m.f() - c.f();
        }
        // Registros fora das refeicoes planejadas tambem contam contra o saldo do dia
        for (var e : byMeal.entrySet()) {
            if (menu.meals().stream().anyMatch(m -> m.name().equals(e.getKey()))) continue;
            Totals c = sum(e.getValue());
            gapK -= c.kcal(); gapP -= c.p(); gapC -= c.c(); gapF -= c.f();
        }

        List<MealView> meals = new ArrayList<>();
        for (Nutrition.Meal m : menu.meals()) {
            Totals plan = new Totals(m.kcal(), m.p(), m.c(), m.f());
            List<Logged> ls = byMeal.getOrDefault(m.name(), List.of());
            if (ls.isEmpty()) {
                // Refeicao pendente: recebe sua parte da diferenca, limitada a 50% para cima ou para baixo
                double share = pendingKcal > 0 ? m.kcal() / pendingKcal : 0;
                Totals adjusted = new Totals(clamp(m.kcal() + gapK * share, m.kcal()), clamp(m.p() + gapP * share, m.p()),
                        clamp(m.c() + gapC * share, m.c()), clamp(m.f() + gapF * share, m.f()));
                meals.add(new MealView(m.name(), m.time(), m.option(), true, plan, m.items(), null, adjusted, List.of(), List.of(), List.of()));
                continue;
            }
            List<Item> eaten = ls.stream().flatMap(l -> l.items().stream()).filter(Item::confirmed).toList();
            List<Match> matches = new ArrayList<>();
            List<Item> free = new ArrayList<>(eaten);
            List<Nutrition.Line> unmatched = new ArrayList<>();
            for (Nutrition.Line line : m.items()) {
                Item same = free.stream().filter(i -> line.food().equals(i.food())).findFirst().orElse(null);
                if (same != null) { free.remove(same); matches.add(new Match(line.name(), "FEITO", null)); }
                else unmatched.add(line);
            }
            for (Nutrition.Line line : unmatched) {
                String cat = Nutrition.category(line.food());
                // Substituto: item livre da mesma categoria com calorias mais proximas do planejado
                Item sub = free.stream().filter(i -> cat.equals(i.category()))
                        .min((a, b) -> Double.compare(Math.abs(a.kcal() - line.kcal()), Math.abs(b.kcal() - line.kcal()))).orElse(null);
                // Sem item da mesma categoria: aceita um de perfil nutricional muito parecido (ex.: suco no lugar da fruta)
                if (sub == null) {
                    sub = free.stream().filter(i -> similarity(i.p(), i.c(), i.f(), line.p(), line.c(), line.f()) >= 0.95
                                    && i.kcal() >= line.kcal() * 0.4 && i.kcal() <= line.kcal() * 2.5)
                            .max((a, b) -> Double.compare(similarity(a.p(), a.c(), a.f(), line.p(), line.c(), line.f()), similarity(b.p(), b.c(), b.f(), line.p(), line.c(), line.f()))).orElse(null);
                }
                if (sub != null) { free.remove(sub); matches.add(new Match(line.name(), "SUBSTITUIDO", sub.name())); }
                else matches.add(new Match(line.name(), "FALTOU", null));
            }
            meals.add(new MealView(m.name(), m.time(), m.option(), true, plan, m.items(), sum(ls), null, ls, matches, free.stream().map(Item::name).toList()));
        }
        for (var e : byMeal.entrySet()) {
            if (menu.meals().stream().anyMatch(m -> m.name().equals(e.getKey()))) continue;
            List<Logged> ls = e.getValue();
            meals.add(new MealView(e.getKey(), ls.get(0).mealTime(), "Fora do cardápio", false, new Totals(0, 0, 0, 0), List.of(), sum(ls), null, ls, List.of(),
                    ls.stream().flatMap(l -> l.items().stream()).filter(Item::confirmed).map(Item::name).toList()));
        }

        Totals consumed = sum(logs);
        Totals remaining = new Totals(target.kcal() - consumed.kcal(), target.p() - consumed.p(), target.c() - consumed.c(), target.f() - consumed.f());
        Map<String, Integer> byCategory = new LinkedHashMap<>();
        for (Logged l : logs) for (Item i : l.items()) if (i.confirmed()) byCategory.merge(i.category(), (int) Math.round(i.kcal()), Integer::sum);

        int planned = menu.meals().size();
        int done = (int) menu.meals().stream().filter(m -> byMeal.containsKey(m.name())).count();
        return new DayView(menu.date(), target, consumed, remaining, meals, byCategory, tips(target, consumed, remaining, done, planned, gapP, gapC, logs.isEmpty()), done, planned);
    }

    private static List<String> tips(Totals target, Totals consumed, Totals remaining, int done, int planned, double gapP, double gapC, boolean empty) {
        List<String> tips = new ArrayList<>();
        if (empty) {
            tips.add("Nenhuma refeição registrada ainda. Fotografe o prato e o sistema faz o resto.");
            return tips;
        }
        boolean pending = done < planned;
        if (pending) {
            if (gapP > 10) tips.add(String.format(BR, "As refeições registradas ficaram %d g de proteína abaixo do planejado. A diferença foi distribuída nas próximas: cerca de %d g de frango ou 1 dose de whey resolvem.", Math.round(gapP), Math.round(gapP / 0.32 / 10) * 10));
            else if (gapP < -15) tips.add(String.format(BR, "Você já está %d g de proteína acima do planejado até aqui. As próximas refeições podem ter porções menores de carne.", Math.round(-gapP)));
            if (gapC > 30) tips.add(String.format(BR, "Faltaram %d g de carboidrato até aqui. Cerca de %d g de arroz, cuscuz ou macaxeira a mais nas próximas refeições repõem.", Math.round(gapC), Math.round(gapC / 0.27 / 10) * 10));
            else if (gapC < -40) tips.add(String.format(BR, "Você passou %d g de carboidrato do planejado até aqui. As metas das próximas refeições foram reduzidas na mesma medida.", Math.round(-gapC)));
            if (tips.isEmpty()) tips.add("Até aqui o consumo está alinhado ao cardápio. Siga o planejado nas próximas refeições.");
        } else {
            double diff = consumed.kcal() - target.kcal();
            if (Math.abs(diff) <= target.kcal() * 0.07) tips.add("Dia fechado dentro da meta de calorias.");
            else if (diff < 0) tips.add(String.format(BR, "Você fechou o dia %d kcal abaixo da meta. Em fase de ganho de massa, ficar abaixo com frequência freia o resultado.", Math.round(-diff)));
            else tips.add(String.format(BR, "Você fechou o dia %d kcal acima da meta. Se virar rotina, o excedente tende a virar gordura.", Math.round(diff)));
            if (remaining.p() > 15) tips.add(String.format(BR, "Faltaram %d g de proteína. Uma ceia com ovos ou uma dose de whey fecha a conta.", remaining.p()));
        }
        return tips;
    }

    /** Similaridade (cosseno) entre a distribuicao de energia por macronutriente de dois alimentos. */
    static double similarity(double p1, double c1, double f1, double p2, double c2, double f2) {
        double[] a = {p1 * 4, c1 * 4, f1 * 9}, b = {p2 * 4, c2 * 4, f2 * 9};
        double dot = 0, na = 0, nb = 0;
        for (int i = 0; i < 3; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
        return na == 0 || nb == 0 ? 0 : dot / Math.sqrt(na * nb);
    }

    private static Totals sum(List<Logged> logs) {
        int k = 0, p = 0, c = 0, f = 0;
        for (Logged l : logs) { k += l.totals().kcal(); p += l.totals().p(); c += l.totals().c(); f += l.totals().f(); }
        return new Totals(k, p, c, f);
    }

    private static int clamp(double value, double planned) {
        return (int) Math.round(Math.max(planned * 0.5, Math.min(planned * 1.5, value)));
    }

    private static double r1(double v) { return Math.round(v * 10) / 10.0; }
}
