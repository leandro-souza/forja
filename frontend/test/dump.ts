// Gera os mesmos cenários do Dump.java de referência, para conferir a paridade do motor portado.
import { runAnalysis, LoggedSet, Measure, SessionInfo } from '../src/core/analysis'
import { dayView, fromPlan, Logged, makeItem, totals } from '../src/core/diary'
import { Context, FOCUS_OPTIONS, generate, PhaseCode, prescribe } from '../src/core/engine'
import { addDaysIso, category, findFood, foodCatalog, menu, NutritionInput, shopping, supplements, targets } from '../src/core/nutrition'

const out: Record<string, unknown> = {}
const plans: unknown[] = []
for (const f of Object.keys(FOCUS_OPTIONS))
  for (let m = 0; m < 8; m++) plans.push(generate(f, m & 4 ? 1 : 2, { backPain: !!(m & 1), kneePain: !!(m & 2), returning: !!(m & 4) }, null, null))
out.plans = plans
const p = generate('PEITO', 1, { backPain: true, kneePain: false, returning: true }, null, null)
const rx: unknown[] = []
const phases: PhaseCode[] = ['READAPT', 'BASE', 'CHOQUE1', 'CHOQUE2', 'CHOQUE3', 'DELOAD']
for (const w of p.workouts) for (const it of w.items) for (const ph of phases) { rx.push(prescribe(it, ph, null)); rx.push(prescribe(it, ph, 87.3)) }
out.rx = rx
const reports: unknown[] = [], nexts: unknown[] = []
for (let sc = 0; sc < 4; sc++) {
  const ss: SessionInfo[] = [], ls: LoggedSet[] = []
  const start = '2026-01-05'
  const n = sc === 3 ? 9 : 30
  for (let i = 0; i < n; i++) {
    const w = p.workouts[i % 4]
    ss.push({ id: i + 1, workout: w.code, date: addDaysIso(start, i), backPain: sc === 1 && w.code === 'C' ? 6 : i % 3 })
    let k = 0
    for (const it of w.items) {
      const grow = sc === 0 ? (k % 3 === 0 ? 0.021 : k % 3 === 1 ? 0.006 : 0.0) : sc === 1 ? 0.012 * (k % 4) : sc === 2 ? -0.004 * k : 0.03
      for (let s = 0; s < 3; s++) ls.push({ exercise: it.exercise, sessionId: i + 1, weight: 40 + 3 * k + 50 * grow * Math.trunc(i / 4) - s, reps: 12 - s * 2 + (i % 2) })
      k++
    }
  }
  const ms: Measure[] = sc === 2 ? [] : [
    { date: start, weight: 86.0, circ: { chest: 104.0, waist: 92.0 } },
    { date: addDaysIso(start, sc === 3 ? 7 : 35), weight: sc === 0 ? 87.2 : 86.1, circ: { chest: 105.5, waist: sc === 1 ? 94.6 : 92.5 } }]
  const rep = runAnalysis(sc === 2 ? 'COSTAS' : 'PEITO', 36, sc === 3 ? 12 : 36, ss, ls, ms)
  reports.push(rep)
  const ctx: Context = { backPain: sc !== 2, kneePain: sc === 1, returning: false }
  nexts.push(generate(rep.suggestedFocus, 2, ctx, p, rep))
}
out.reports = reports; out.nexts = nexts
const menus: unknown[] = [], shops: unknown[] = [], tg: unknown[] = [], sup: unknown[] = [], days: unknown[] = []
const ins: NutritionInput[] = [
  { sex: 'M', age: 43, heightCm: 178, weightKg: 86, jobActivity: 'SEDENTARIO', trainingDays: 6, trainingStart: '07:00', trainingEnd: '09:00', kcalAdjust: 0, lactoseIntolerant: true, hasMedicalFlags: false },
  { sex: 'F', age: 31, heightCm: 164, weightKg: 61.5, jobActivity: 'MODERADO', trainingDays: 3, trainingStart: '18:30', trainingEnd: '19:45', kcalAdjust: -150, lactoseIntolerant: false, hasMedicalFlags: true },
  { sex: 'M', age: 25, heightCm: 190, weightKg: 104, jobActivity: 'ATIVO', trainingDays: 5, trainingStart: '05:20', trainingEnd: '06:30', kcalAdjust: 200, lactoseIntolerant: true, hasMedicalFlags: false }]
for (const input of ins) {
  tg.push(targets(input)); sup.push(supplements(input))
  for (let d = 0; d < 40; d++) menus.push(menu(addDaysIso('2026-11-20', d), input))
  shops.push(shopping('2026-12-01', input))
  for (let d = 0; d < 6; d++) {
    const mn = menu(addDaysIso('2026-12-01', d), input)
    let logs: Logged[] = []
    let id = 1
    for (let m = 0; m < mn.meals.length; m++) {
      if ((m + d) % 3 === 2) continue
      const meal = mn.meals[m]
      const items = fromPlan(meal)
      if (d % 2 === 0 && items.length > 1) items.splice(m % items.length, 1)
      const fr = findFood(m % 2 === 0 ? 'frango' : 'laranja')!
      if (d > 0) items.push(makeItem(d % 3 === 0 ? null : fr.code, fr.name + (d % 3 === 0 ? ' caseiro' : ''), 90 + 20 * m, 'g', fr.kcal, fr.p, fr.c, fr.f, d % 3 === 0 ? 'XYZ' : category(fr.code), 0.7, m !== 4))
      if (d === 3) items.push(makeItem(null, 'Suco de laranja', 250, 'ml', 45, 0.7, 10.4, 0.2, 'BEBIDA', 0.6, true))
      logs.push({ id: id++, mealName: d === 5 && m === 1 ? 'Lanche extra' : meal.name, mealTime: meal.time, source: 'FOTO', thumb: null, note: null, items, totals: totals(items) })
    }
    if (d === 4) logs = []
    days.push(dayView(mn, logs))
  }
}
out.targets = tg; out.supplements = sup; out.menus = menus; out.shopping = shops; out.days = days
out.catalog = foodCatalog()
console.log(JSON.stringify(out))
