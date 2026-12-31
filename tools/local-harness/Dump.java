import br.com.forja.core.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import java.util.*;

public class Dump {
  public static void main(String[] a) throws Exception {
    Map<String,Object> out = new LinkedHashMap<>();
    ObjectMapper om = new ObjectMapper();
    List<Object> plans = new ArrayList<>();
    for (String f : ProtocolEngine.FOCUS_OPTIONS.keySet())
      for (int m = 0; m < 8; m++) plans.add(ProtocolEngine.generate(f, (m & 4) != 0 ? 1 : 2, new ProtocolEngine.Context((m & 1) != 0, (m & 2) != 0, (m & 4) != 0), null, null));
    out.put("plans", plans);
    Plan.Protocol p = ProtocolEngine.generate("PEITO", 1, new ProtocolEngine.Context(true, false, true), null, null);
    List<Object> rx = new ArrayList<>();
    for (Plan.Workout w : p.workouts()) for (Plan.Item it : w.items()) for (Phase ph : Phase.values()) { rx.add(ProtocolEngine.prescribe(it, ph, null)); rx.add(ProtocolEngine.prescribe(it, ph, 87.3)); }
    out.put("rx", rx);
    // cenarios de analise + proximo protocolo
    List<Object> reports = new ArrayList<>(), nexts = new ArrayList<>();
    for (int sc = 0; sc < 4; sc++) {
      List<Analysis.SessionInfo> ss = new ArrayList<>(); List<Analysis.LoggedSet> ls = new ArrayList<>();
      LocalDate start = LocalDate.of(2026, 1, 5);
      int n = sc == 3 ? 9 : 30;
      for (int i = 0; i < n; i++) {
        Plan.Workout w = p.workouts().get(i % 4);
        ss.add(new Analysis.SessionInfo(i + 1, w.code(), start.plusDays(i), (sc == 1 && w.code().equals("C")) ? 6 : (i % 3)));
        int k = 0;
        for (Plan.Item it : w.items()) {
          double grow = sc == 0 ? (k % 3 == 0 ? 0.021 : k % 3 == 1 ? 0.006 : 0.0) : sc == 1 ? 0.012 * (k % 4) : sc == 2 ? -0.004 * k : 0.03;
          for (int s = 0; s < 3; s++) ls.add(new Analysis.LoggedSet(it.exercise(), i + 1, start.plusDays(i), 40 + 3 * k + 50 * grow * (i / 4) - s, 12 - s * 2 + (i % 2)));
          k++;
        }
      }
      List<Analysis.Measure> ms = sc == 2 ? List.of() : List.of(
        new Analysis.Measure(start, 86.0, Map.of("chest", 104.0, "waist", 92.0)),
        new Analysis.Measure(start.plusDays(sc == 3 ? 7 : 35), sc == 0 ? 87.2 : 86.1, Map.of("chest", 105.5, "waist", sc == 1 ? 94.6 : 92.5)));
      Analysis.Report rep = Analysis.run(sc == 2 ? "COSTAS" : "PEITO", 36, sc == 3 ? 12 : 36, ss, ls, ms);
      reports.add(rep);
      nexts.add(ProtocolEngine.generate(rep.suggestedFocus(), 2, new ProtocolEngine.Context(sc != 2, sc == 1, false), p, rep));
    }
    out.put("reports", reports); out.put("nexts", nexts);
    List<Object> menus = new ArrayList<>(), shops = new ArrayList<>(), tg = new ArrayList<>(), sup = new ArrayList<>(), days = new ArrayList<>();
    Nutrition.Input[] ins = {
      new Nutrition.Input("M", 43, 178, 86, "SEDENTARIO", 6, "07:00", "09:00", 0, true, false),
      new Nutrition.Input("F", 31, 164, 61.5, "MODERADO", 3, "18:30", "19:45", -150, false, true),
      new Nutrition.Input("M", 25, 190, 104, "ATIVO", 5, "05:20", "06:30", 200, true, false)};
    for (Nutrition.Input in : ins) {
      tg.add(Nutrition.targets(in)); sup.add(Nutrition.supplements(in));
      for (int d = 0; d < 40; d++) menus.add(Nutrition.menu(LocalDate.of(2026, 11, 20).plusDays(d), in));
      shops.add(Nutrition.shopping(LocalDate.of(2026, 12, 1), in));
      for (int d = 0; d < 6; d++) {
        Nutrition.DayMenu menu = Nutrition.menu(LocalDate.of(2026, 12, 1).plusDays(d), in);
        List<Diary.Logged> logs = new ArrayList<>();
        long id = 1;
        for (int m = 0; m < menu.meals().size(); m++) {
          if ((m + d) % 3 == 2) continue;
          Nutrition.Meal meal = menu.meals().get(m);
          List<Diary.Item> items = new ArrayList<>(Diary.fromPlan(meal));
          if (d % 2 == 0 && items.size() > 1) items.remove(m % items.size());
          Nutrition.Food fr = Nutrition.find(m % 2 == 0 ? "frango" : "laranja");
          if (d > 0) items.add(Diary.item(d % 3 == 0 ? null : fr.code(), fr.name() + (d % 3 == 0 ? " caseiro" : ""), 90 + 20 * m, "g", fr.kcal(), fr.p(), fr.c(), fr.f(), d % 3 == 0 ? "XYZ" : Nutrition.category(fr.code()), 0.7, m != 4));
          if (d == 3) items.add(Diary.item(null, "Suco de laranja", 250, "ml", 45, 0.7, 10.4, 0.2, "BEBIDA", 0.6, true));
          logs.add(new Diary.Logged(id++, d == 5 && m == 1 ? "Lanche extra" : meal.name(), meal.time(), "FOTO", null, null, items, Diary.totals(items)));
        }
        if (d == 4) logs.clear();
        days.add(Diary.day(menu, logs));
      }
    }
    out.put("targets", tg); out.put("supplements", sup); out.put("menus", menus); out.put("shopping", shops); out.put("days", days);
    out.put("catalog", Nutrition.catalog());
    System.out.println(om.writeValueAsString(out));
  }
}
