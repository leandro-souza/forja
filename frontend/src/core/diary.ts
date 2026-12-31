// Diário alimentar: compara o que foi consumido com o cardápio planejado.
// Reconhece substituições por categoria, aponta o que faltou e redistribui a diferença
// nas refeições que ainda não foram registradas, para preservar as metas do dia.
import { category, categoryOf, DayMenu, Line, Meal } from './nutrition'

export const CATEGORIES = ['PROTEINA', 'CARBOIDRATO', 'GORDURA', 'FRUTA', 'VEGETAL', 'LATICINIO', 'BEBIDA', 'OUTRO']

export interface FoodItem { food: string | null; name: string; grams: number; unit: string; kcal: number; p: number; c: number; f: number; category: string; confidence: number | null; confirmed: boolean }
export interface Totals { kcal: number; p: number; c: number; f: number }
export interface Logged { id: number; mealName: string; mealTime: string | null; source: string | null; thumb: string | null; note: string | null; items: FoodItem[]; totals: Totals }
/** status: FEITO (mesmo alimento), SUBSTITUIDO (outro alimento equivalente) ou FALTOU. */
export interface Match { planned: string; status: string; by: string | null }
export interface MealView {
  name: string; time: string | null; option: string; planned: boolean; plan: Totals; planItems: Line[]; consumed: Totals | null; adjusted: Totals | null
  logs: Logged[]; matches: Match[]; extras: string[]
}
export interface DayView { date: string; target: Totals; consumed: Totals; remaining: Totals; meals: MealView[]; byCategory: Record<string, number>; tips: string[]; mealsLogged: number; mealsPlanned: number }

const r1 = (v: number) => Math.round(v * 10) / 10

/** Recalcula um item para uma quantidade em gramas a partir dos valores por 100 g. */
export function makeItem(food: string | null, name: string, grams: number, unit: string | null, kcal100: number, p100: number, c100: number, f100: number,
  cat: string | null, confidence: number | null, confirmed: boolean): FoodItem {
  const k = grams / 100
  const finalCat = cat && CATEGORIES.includes(cat) ? cat : categoryOf(kcal100, p100, c100, f100)
  return { food, name, grams: Math.round(grams), unit: unit ?? 'g', kcal: r1(kcal100 * k), p: r1(p100 * k), c: r1(c100 * k), f: r1(f100 * k), category: finalCat, confidence, confirmed }
}

export function totals(items: FoodItem[]): Totals {
  let k = 0, p = 0, c = 0, f = 0
  for (const i of items) {
    if (!i.confirmed) continue
    k += i.kcal; p += i.p; c += i.c; f += i.f
  }
  return { kcal: Math.round(k), p: Math.round(p), c: Math.round(c), f: Math.round(f) }
}

/** Itens do cardápio planejado de uma refeição, prontos para registrar como consumidos. */
export const fromPlan = (meal: Meal): FoodItem[] =>
  meal.items.map((l) => ({ food: l.food, name: l.name, grams: l.grams, unit: l.food === 'leite' ? 'ml' : 'g', kcal: l.kcal, p: l.p, c: l.c, f: l.f, category: category(l.food), confidence: 1, confirmed: true }))

const sum = (logs: Logged[]): Totals => logs.reduce((a, l) => ({ kcal: a.kcal + l.totals.kcal, p: a.p + l.totals.p, c: a.c + l.totals.c, f: a.f + l.totals.f }), { kcal: 0, p: 0, c: 0, f: 0 })
const clampTo = (value: number, planned: number) => Math.round(Math.max(planned * 0.5, Math.min(planned * 1.5, value)))

/** Similaridade (cosseno) entre a distribuição de energia por macronutriente de dois alimentos. */
function similarity(p1: number, c1: number, f1: number, p2: number, c2: number, f2: number): number {
  const a = [p1 * 4, c1 * 4, f1 * 9], b = [p2 * 4, c2 * 4, f2 * 9]
  let dot = 0, na = 0, nb = 0
  for (let i = 0; i < 3; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i] }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb)
}

export function dayView(menu: DayMenu, logs: Logged[]): DayView {
  const t = menu.targets
  const target: Totals = { kcal: t.kcal, p: t.protein, c: t.carbs, f: t.fat }

  // Diferença acumulada (planejado menos consumido) nas refeições já registradas
  let gapK = 0, gapP = 0, gapC = 0, gapF = 0, pendingKcal = 0
  const byMeal = new Map<string, Logged[]>()
  for (const l of logs) byMeal.set(l.mealName, [...(byMeal.get(l.mealName) ?? []), l])
  const isPlanned = (name: string) => menu.meals.some((m) => m.name === name)
  for (const m of menu.meals) {
    const ls = byMeal.get(m.name)
    if (!ls) { pendingKcal += m.kcal; continue }
    const c = sum(ls)
    gapK += m.kcal - c.kcal; gapP += m.p - c.p; gapC += m.c - c.c; gapF += m.f - c.f
  }
  // Registros fora das refeições planejadas também contam contra o saldo do dia
  for (const [name, ls] of byMeal) {
    if (isPlanned(name)) continue
    const c = sum(ls)
    gapK -= c.kcal; gapP -= c.p; gapC -= c.c; gapF -= c.f
  }

  const meals: MealView[] = []
  for (const m of menu.meals) {
    const plan: Totals = { kcal: m.kcal, p: m.p, c: m.c, f: m.f }
    const ls = byMeal.get(m.name) ?? []
    if (ls.length === 0) {
      // Refeição pendente: recebe sua parte da diferença, limitada a 50% para cima ou para baixo
      const share = pendingKcal > 0 ? m.kcal / pendingKcal : 0
      const adjusted: Totals = { kcal: clampTo(m.kcal + gapK * share, m.kcal), p: clampTo(m.p + gapP * share, m.p), c: clampTo(m.c + gapC * share, m.c), f: clampTo(m.f + gapF * share, m.f) }
      meals.push({ name: m.name, time: m.time, option: m.option, planned: true, plan, planItems: m.items, consumed: null, adjusted, logs: [], matches: [], extras: [] })
      continue
    }
    const free = ls.flatMap((l) => l.items).filter((i) => i.confirmed)
    const matches: Match[] = []
    const unmatched: Line[] = []
    for (const line of m.items) {
      const idx = free.findIndex((i) => i.food === line.food)
      if (idx >= 0) { free.splice(idx, 1); matches.push({ planned: line.name, status: 'FEITO', by: null }) }
      else unmatched.push(line)
    }
    for (const line of unmatched) {
      const cat = category(line.food)
      // Substituto: item livre da mesma categoria com calorias mais próximas do planejado
      let sub: FoodItem | null = null
      for (const i of free) {
        if (i.category !== cat) continue
        if (!sub || Math.abs(i.kcal - line.kcal) < Math.abs(sub.kcal - line.kcal)) sub = i
      }
      // Sem item da mesma categoria: aceita um de perfil nutricional muito parecido (ex.: suco no lugar da fruta)
      if (!sub) {
        let bestSim = -1
        for (const i of free) {
          const sim = similarity(i.p, i.c, i.f, line.p, line.c, line.f)
          if (sim < 0.95 || i.kcal < line.kcal * 0.4 || i.kcal > line.kcal * 2.5) continue
          if (sim >= bestSim) { bestSim = sim; sub = i }
        }
      }
      if (sub) { free.splice(free.indexOf(sub), 1); matches.push({ planned: line.name, status: 'SUBSTITUIDO', by: sub.name }) }
      else matches.push({ planned: line.name, status: 'FALTOU', by: null })
    }
    meals.push({ name: m.name, time: m.time, option: m.option, planned: true, plan, planItems: m.items, consumed: sum(ls), adjusted: null, logs: ls, matches, extras: free.map((i) => i.name) })
  }
  for (const [name, ls] of byMeal) {
    if (isPlanned(name)) continue
    meals.push({
      name, time: ls[0].mealTime, option: 'Fora do cardápio', planned: false, plan: { kcal: 0, p: 0, c: 0, f: 0 }, planItems: [], consumed: sum(ls), adjusted: null, logs: ls, matches: [],
      extras: ls.flatMap((l) => l.items).filter((i) => i.confirmed).map((i) => i.name),
    })
  }

  const consumed = sum(logs)
  const remaining: Totals = { kcal: target.kcal - consumed.kcal, p: target.p - consumed.p, c: target.c - consumed.c, f: target.f - consumed.f }
  const byCategory: Record<string, number> = {}
  for (const l of logs) for (const i of l.items) if (i.confirmed) byCategory[i.category] = (byCategory[i.category] ?? 0) + Math.round(i.kcal)
  const planned = menu.meals.length
  const done = menu.meals.filter((m) => byMeal.has(m.name)).length
  return { date: menu.date, target, consumed, remaining, meals, byCategory, tips: tips(target, consumed, remaining, done, planned, gapP, gapC, logs.length === 0), mealsLogged: done, mealsPlanned: planned }
}

function tips(target: Totals, consumed: Totals, remaining: Totals, done: number, planned: number, gapP: number, gapC: number, empty: boolean): string[] {
  if (empty) return ['Nenhuma refeição registrada ainda. Fotografe o prato e o sistema faz o resto.']
  const out: string[] = []
  if (done < planned) {
    if (gapP > 10) out.push(`As refeições registradas ficaram ${Math.round(gapP)} g de proteína abaixo do planejado. A diferença foi distribuída nas próximas: cerca de ${Math.round(gapP / 0.32 / 10) * 10} g de frango ou 1 dose de whey resolvem.`)
    else if (gapP < -15) out.push(`Você já está ${Math.round(-gapP)} g de proteína acima do planejado até aqui. As próximas refeições podem ter porções menores de carne.`)
    if (gapC > 30) out.push(`Faltaram ${Math.round(gapC)} g de carboidrato até aqui. Cerca de ${Math.round(gapC / 0.27 / 10) * 10} g de arroz, cuscuz ou macaxeira a mais nas próximas refeições repõem.`)
    else if (gapC < -40) out.push(`Você passou ${Math.round(-gapC)} g de carboidrato do planejado até aqui. As metas das próximas refeições foram reduzidas na mesma medida.`)
    if (out.length === 0) out.push('Até aqui o consumo está alinhado ao cardápio. Siga o planejado nas próximas refeições.')
  } else {
    const diff = consumed.kcal - target.kcal
    if (Math.abs(diff) <= target.kcal * 0.07) out.push('Dia fechado dentro da meta de calorias.')
    else if (diff < 0) out.push(`Você fechou o dia ${Math.round(-diff)} kcal abaixo da meta. Em fase de ganho de massa, ficar abaixo com frequência freia o resultado.`)
    else out.push(`Você fechou o dia ${Math.round(diff)} kcal acima da meta. Se virar rotina, o excedente tende a virar gordura.`)
    if (remaining.p > 15) out.push(`Faltaram ${remaining.p} g de proteína. Uma ceia com ovos ou uma dose de whey fecha a conta.`)
  }
  return out
}
