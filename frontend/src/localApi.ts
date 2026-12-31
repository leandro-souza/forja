// API local do Forja: as mesmas rotas que antes ficavam no servidor, agora resolvidas no próprio aparelho
// com o motor em TypeScript e o banco de dados do aplicativo.
import { daysBetween, e1rm, Measure, Report, runAnalysis } from './core/analysis'
import { Exercise, exercise, groupLabel, knownExercise, ofGroup } from './core/catalog'
import { dayView, FoodItem, fromPlan, Logged, totals } from './core/diary'
import { Context, FOCUS_OPTIONS, generate, PHASES, PhaseCode, PlanItem, prescribe, ProtocolPlan } from './core/engine'
import { addDaysIso, foodCatalog, menu, NutritionInput, shopping, supplements, targets } from './core/nutrition'
import { dayId, HealthDay, mergeDay, overview } from './core/recovery'
import * as store from './store'
import type { Data, StoredMeal, StoredMeasurement, StoredProfile, StoredProtocol, StoredSession, StoredSet } from './store'
import { analyzeHealth, analyzeMeal, VisionError, visionStatus } from './vision'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

const SESSIONS_PER_WEEK = 6
const MAX_THUMB_CHARS = 12000
const MAX_IMAGE_CHARS = 6_000_000

export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const notBlank = (v: unknown) => typeof v === 'string' && v.trim() !== ''
const time = (v: unknown, fallback: string) => (typeof v === 'string' && /^\d{2}:\d{2}$/.test(v) ? v : fallback)
const numOrNull = (v: unknown) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

// ---------- Treino ----------

const exView = (e: Exercise) => ({ code: e.code, name: e.name, group: e.group, groupLabel: groupLabel(e.group), img: e.img, compound: e.compound, cue: e.cue })
const phaseView = (code: PhaseCode) => ({ code, label: PHASES[code].label, guidance: PHASES[code].guidance, rir: PHASES[code].rir })

const protocolsSorted = () => [...store.get().protocols].sort((a, b) => a.number - b.number || a.id - b.id)
const currentProtocol = (): StoredProtocol | null => protocolsSorted().filter((p) => p.status === 'ACTIVE').pop() ?? null
const sessionsByDate = () => [...store.get().sessions].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
const sessionsById = () => [...store.get().sessions].sort((a, b) => a.id - b.id)

function context(profile: StoredProfile): Context {
  return { backPain: profile.backPain === true, kneePain: profile.kneePain === true, returning: profile.monthsOff != null && profile.monthsOff >= 1 }
}

/** Resumo da prescrição de um item em cada semana do protocolo, para a tela de plano completo. */
function weeksOf(item: PlanItem, phases: PhaseCode[]) {
  return phases.map((ph, i) => {
    const rx = prescribe(item, ph, null)
    const reps = rx.sets.map((s) => s.reps)
    const same = new Set(reps).size === 1
    const unit = rx.cadence === 'ISO' ? ' s' : ''
    return { week: i + 1, phase: PHASES[ph].label, scheme: same ? `${reps.length} × ${reps[0]}${unit}` : reps.join(' / '), technique: rx.sets[rx.sets.length - 1].technique }
  })
}

function train() {
  const p = currentProtocol()
  if (!p) throw new ApiError(404, 'Preencha a avaliação inicial para gerar seu primeiro protocolo.')
  const plan = p.plan
  const done = sessionsByDate().filter((s) => s.protocolId === p.id)
  const total = plan.phases.length * SESSIONS_PER_WEEK
  const weekIndex = Math.min(Math.floor(done.length / SESSIONS_PER_WEEK), plan.phases.length - 1)
  const phase = plan.phases[weekIndex]

  // Histórico de todas as séries, por exercício e sessão (inclui protocolos anteriores)
  const history = new Map<string, StoredSet[][]>()
  for (const s of sessionsById()) {
    const mine = new Map<string, StoredSet[]>()
    for (const set of s.sets) mine.set(set.exercise, [...(mine.get(set.exercise) ?? []), set])
    for (const [code, sets] of mine) history.set(code, [...(history.get(code) ?? []), sets])
  }
  const backPain = store.get().profile?.backPain === true

  const workouts = plan.workouts.map((w) => {
    let totalSets = 0
    const items = w.items.map((item) => {
      const ex = exercise(item.exercise)
      const bySession = history.get(ex.code) ?? []
      let ref: number | null = null
      let last: { weight: number; reps: number }[] = []
      if (bySession.length) {
        // Referência de força: melhor série da última sessão em que o exercício foi feito
        const lastSets = bySession[bySession.length - 1]
        const values = lastSets.filter((s) => s.weight > 0 && s.reps != null).map((s) => e1rm(s.weight, s.reps))
        ref = values.length ? Math.max(...values) : null
        last = lastSets.map((s) => ({ weight: s.weight ?? 0, reps: s.reps ?? 0 }))
      }
      const rx = prescribe(item, phase, ref)
      totalSets += rx.sets.length
      const alternatives = ofGroup(ex.group).filter((a) => a.code !== ex.code && a.spine <= (backPain ? 2 : 3)).slice(0, 4).map(exView)
      return { exercise: exView(ex), technique: item.technique, rx, last, alternatives, weeks: weeksOf(item, plan.phases) }
    })
    const lastDone = done.filter((s) => s.workoutCode === w.code).pop()?.date ?? null
    return { code: w.code, title: w.title, warmup: w.warmup, cardio: w.cardio, totalSets, lastDone, items }
  })
  const phases = plan.phases.map(phaseView)
  return {
    protocol: {
      id: p.id, number: p.number, focus: p.focus, focusLabel: FOCUS_OPTIONS[p.focus], startDate: p.startDate, weeks: plan.phases.length, week: weekIndex + 1,
      phase: phases[weekIndex], phases, sessionsDone: done.length, sessionsTotal: total, nextWorkout: plan.workouts[done.length % plan.workouts.length].code,
      finished: done.length >= total, rationale: plan.rationale,
    },
    workouts,
  }
}

async function logSession(input: any) {
  const p = currentProtocol()
  if (!p) throw new ApiError(400, 'Nenhum protocolo ativo.')
  const done = store.get().sessions.filter((s) => s.protocolId === p.id).length
  const sets: StoredSet[] = []
  for (const si of Array.isArray(input?.sets) ? input.sets : []) {
    const reps = Math.round(Number(si?.reps))
    if (!(reps > 0)) continue
    if (!knownExercise(si.exercise)) throw new ApiError(400, 'Exercício desconhecido no registro do treino.')
    sets.push({ exercise: si.exercise, setNumber: Math.round(Number(si.setNumber)) || sets.length + 1, weight: Number(si.weight) || 0, reps, rpe: numOrNull(si.rpe) })
  }
  const s: StoredSession = {
    id: store.nextId(), protocolId: p.id, workoutCode: String(input?.workoutCode ?? ''), date: isDate(input?.date) ? input.date : todayIso(),
    week: Math.floor(done / SESSIONS_PER_WEEK) + 1, backPain: numOrNull(input?.backPain) ?? 0, energy: numOrNull(input?.energy),
    durationMin: numOrNull(input?.durationMin), notes: notBlank(input?.notes) ? String(input.notes) : null, sets,
  }
  await store.put('sessions', s)
  return { id: s.id, date: s.date, workoutCode: s.workoutCode, week: s.week }
}

function measureOf(m: StoredMeasurement): Measure {
  const circ: Record<string, number> = {}
  for (const k of ['chest', 'shoulders', 'arm', 'waist', 'hip', 'thigh', 'calf'] as const) if (m[k] != null) circ[k] = m[k] as number
  return { date: m.date, weight: m.weightKg ?? null, circ }
}

const measurementsSorted = () => [...store.get().measurements].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)

function analyze(p: StoredProtocol): Report {
  const done = sessionsByDate().filter((s) => s.protocolId === p.id)
  const infos = done.map((s) => ({ id: s.id, workout: s.workoutCode, date: s.date, backPain: s.backPain ?? 0 }))
  const logged = sessionsById().filter((s) => s.protocolId === p.id)
    .flatMap((s) => s.sets.filter((x) => x.weight != null && x.reps != null).map((x) => ({ exercise: x.exercise, sessionId: s.id, weight: x.weight, reps: x.reps })))
  // Medidas do período, incluindo a última anterior ao início como ponto de partida
  const ms: Measure[] = []
  let before: StoredMeasurement | null = null
  for (const m of measurementsSorted()) {
    if (m.date < p.startDate) before = m
    else ms.push(measureOf(m))
  }
  if (before && daysBetween(before.date, p.startDate) <= 14) ms.unshift(measureOf(before))
  const days = daysBetween(p.startDate, todayIso()) + 1
  const expectedSoFar = Math.ceil((days * SESSIONS_PER_WEEK) / 7)
  return runAnalysis(p.focus, p.plan.phases.length * SESSIONS_PER_WEEK, expectedSoFar, infos, logged, ms)
}

async function nextProtocol(focus: unknown) {
  const cur = currentProtocol()
  const profile = store.get().profile
  if (!cur || !profile) throw new ApiError(400, 'Nenhum protocolo ativo.')
  const report = analyze(cur)
  const chosen = typeof focus === 'string' && FOCUS_OPTIONS[focus] ? focus : report.suggestedFocus
  const ctx: Context = { backPain: profile.backPain === true || report.avgBackPain >= 3, kneePain: profile.kneePain === true, returning: false }
  const plan = generate(chosen, cur.number + 1, ctx, cur.plan, report)
  // O protocolo novo é gravado antes de encerrar o atual: uma falha no meio nunca deixa o histórico sem protocolo ativo.
  await store.put('protocols', { id: store.nextId(), number: cur.number + 1, focus: chosen, startDate: todayIso(), endDate: null, status: 'ACTIVE', plan, report: null })
  await store.put('protocols', { ...cur, report, status: 'DONE', endDate: todayIso() })
  if (report.kcalAdjust !== 0) await store.saveProfile({ ...profile, kcalAdjust: (profile.kcalAdjust ?? 0) + report.kcalAdjust })
  return train()
}

function sessionHistory() {
  const numbers = new Map(store.get().protocols.map((p) => [p.id, p.number]))
  return sessionsByDate().map((s) => ({
    id: s.id, date: s.date, workoutCode: s.workoutCode, protocolNumber: numbers.get(s.protocolId) ?? 0, week: s.week, backPain: s.backPain, energy: s.energy,
    durationMin: s.durationMin, sets: s.sets.length, volumeKg: Math.round(s.sets.reduce((a, x) => a + (x.weight ?? 0) * (x.reps ?? 0), 0)),
  }))
}

/** Evolução de força por exercício: melhor série de cada sessão. */
function progress() {
  const best = new Map<string, { date: string; set: StoredSet }[]>()
  for (const s of sessionsById()) {
    const mine = new Map<string, StoredSet>()
    for (const set of s.sets) {
      if (!(set.weight > 0) || set.reps == null) continue
      const cur = mine.get(set.exercise)
      if (!cur || e1rm(set.weight, set.reps) > e1rm(cur.weight, cur.reps)) mine.set(set.exercise, set)
    }
    for (const [code, set] of mine) best.set(code, [...(best.get(code) ?? []), { date: s.date, set }])
  }
  return [...best].filter(([code]) => knownExercise(code)).map(([code, rows]) => {
    const ex = exercise(code)
    return {
      code: ex.code, name: ex.name, group: ex.group, groupLabel: groupLabel(ex.group),
      points: rows.map((r) => ({ date: r.date, e1rm: Math.round(e1rm(r.set.weight, r.set.reps) * 10) / 10, topWeight: r.set.weight, topReps: r.set.reps })),
    }
  })
}

// ---------- Perfil, medidas e cópia de segurança ----------

async function saveProfile(input: any, firstFocus: string) {
  if (input?.heightCm == null || input?.weightKg == null) throw new ApiError(400, 'Informe altura e peso.')
  const existing = store.get().profile
  const saved: StoredProfile = { ...input, kcalAdjust: existing?.kcalAdjust ?? 0, updatedAt: new Date().toISOString() }
  delete (saved as any).id
  delete (saved as any).userId
  await store.saveProfile(saved)
  if (!currentProtocol()) {
    const today = todayIso()
    if (!store.get().measurements.some((m) => m.date === today)) {
      await store.put('measurements', { id: store.nextId(), date: today, weightKg: saved.weightKg, notes: 'Avaliação inicial' })
    }
    const focus = FOCUS_OPTIONS[firstFocus] ? firstFocus : 'PEITO'
    const number = Math.max(0, ...store.get().protocols.map((p) => p.number)) + 1
    const plan = generate(focus, number, context(saved), null, null)
    await store.put('protocols', { id: store.nextId(), number, focus, startDate: today, endDate: null, status: 'ACTIVE', plan, report: null })
  }
  return { profile: saved, hasProtocol: true }
}

async function addMeasurement(input: any) {
  const m: StoredMeasurement = { id: store.nextId(), date: isDate(input?.date) ? input.date : todayIso(), notes: notBlank(input?.notes) ? String(input.notes) : null }
  for (const k of ['weightKg', 'bodyFatPct', 'chest', 'shoulders', 'arm', 'waist', 'hip', 'thigh', 'calf'] as const) m[k] = numOrNull(input?.[k])
  await store.put('measurements', m)
  // O peso mais recente passa a valer para os cálculos da dieta
  const latest = measurementsSorted().filter((x) => x.weightKg != null).pop()
  const profile = store.get().profile
  if (latest && profile && profile.weightKg !== latest.weightKg) await store.saveProfile({ ...profile, weightKg: latest.weightKg })
  return m
}

function backup() {
  const d = store.get()
  return { format: 'forja-2', exportedAt: new Date().toISOString(), profile: d.profile, measurements: measurementsSorted(), protocols: protocolsSorted(), sessions: sessionsById(), meals: [...d.meals].sort((a, b) => a.id - b.id), health: [...d.health].sort((a, b) => a.id - b.id) }
}

const INVALID_BACKUP = 'Este arquivo não é uma cópia de segurança do Forja.'

function parseJson(v: unknown) {
  if (typeof v !== 'string') return v ?? null
  try { return JSON.parse(v) } catch { return null }
}

function validPlan(plan: any): plan is ProtocolPlan {
  return !!plan && Array.isArray(plan.phases) && plan.phases.length > 0 && plan.phases.every((p: any) => p in PHASES) && Array.isArray(plan.workouts) && plan.workouts.length > 0
    && plan.workouts.every((w: any) => Array.isArray(w?.items) && w.items.every((i: any) => knownExercise(i?.exercise)))
}

/** Lê uma cópia de segurança, tanto no formato atual quanto no do servidor antigo (séries em lista separada, planos em texto). */
export function readBackup(b: any): Data {
  if (!b || typeof b !== 'object' || Array.isArray(b) || !(b.profile || Array.isArray(b.protocols))) throw new ApiError(400, INVALID_BACKUP)
  const id = (v: unknown) => { const n = Number(v); if (!Number.isFinite(n)) throw new ApiError(400, INVALID_BACKUP); return n }
  const list = (v: unknown): any[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : [])

  let profile: StoredProfile | null = null
  if (b.profile && typeof b.profile === 'object') {
    profile = { ...b.profile }
    delete (profile as any).id
    delete (profile as any).userId
    if (typeof profile!.updatedAt !== 'string') delete profile!.updatedAt
  }
  const measurements: StoredMeasurement[] = list(b.measurements).filter((m) => isDate(m.date)).map((m) => {
    const out: StoredMeasurement = { id: id(m.id), date: m.date, notes: notBlank(m.notes) ? String(m.notes) : null }
    for (const k of ['weightKg', 'bodyFatPct', 'chest', 'shoulders', 'arm', 'waist', 'hip', 'thigh', 'calf'] as const) out[k] = numOrNull(m[k])
    return out
  })
  const protocols: StoredProtocol[] = list(b.protocols).map((p) => {
    const plan = parseJson(p.plan ?? p.planJson)
    if (!validPlan(plan) || !FOCUS_OPTIONS[p.focus] || !isDate(p.startDate)) throw new ApiError(400, INVALID_BACKUP)
    return { id: id(p.id), number: id(p.number), focus: p.focus, startDate: p.startDate, endDate: isDate(p.endDate) ? p.endDate : null, status: p.status === 'ACTIVE' ? 'ACTIVE' : 'DONE', plan, report: parseJson(p.report ?? p.reportJson) }
  })
  const protocolIds = new Set(protocols.map((p) => p.id))
  // Formato antigo: as séries vêm em uma lista própria, ligadas à sessão pelo identificador
  const looseSets = new Map<number, StoredSet[]>()
  for (const s of list(b.sets).sort((x, y) => Number(x.id) - Number(y.id))) {
    const code = s.exerciseCode ?? s.exercise
    if (!knownExercise(code) || !(Number(s.reps) > 0)) continue
    const key = Number(s.sessionId)
    looseSets.set(key, [...(looseSets.get(key) ?? []), { exercise: code, setNumber: Number(s.setNumber) || 1, weight: Number(s.weight) || 0, reps: Number(s.reps), rpe: numOrNull(s.rpe) }])
  }
  const sessions: StoredSession[] = list(b.sessions).filter((s) => isDate(s.date) && protocolIds.has(Number(s.protocolId))).map((s) => ({
    id: id(s.id), protocolId: Number(s.protocolId), workoutCode: String(s.workoutCode ?? ''), date: s.date, week: Number(s.week) || 1, backPain: numOrNull(s.backPain) ?? 0,
    energy: numOrNull(s.energy), durationMin: numOrNull(s.durationMin), notes: notBlank(s.notes) ? String(s.notes) : null,
    sets: Array.isArray(s.sets)
      ? list(s.sets).filter((x) => knownExercise(x.exercise) && Number(x.reps) > 0).map((x) => ({ exercise: x.exercise, setNumber: Number(x.setNumber) || 1, weight: Number(x.weight) || 0, reps: Number(x.reps), rpe: numOrNull(x.rpe) }))
      : looseSets.get(Number(s.id)) ?? [],
  }))
  const meals: StoredMeal[] = list(b.meals).filter((m) => isDate(m.date)).map((m) => {
    const items = parseJson(m.items ?? m.itemsJson)
    return {
      id: id(m.id), date: m.date, mealName: notBlank(m.mealName) ? String(m.mealName) : 'Lanche extra', mealTime: typeof m.mealTime === 'string' ? m.mealTime : null,
      source: typeof m.source === 'string' ? m.source : null, thumb: typeof m.thumb === 'string' && m.thumb.startsWith('data:image/') && m.thumb.length <= MAX_THUMB_CHARS ? m.thumb : null,
      note: notBlank(m.note) ? String(m.note) : null, items: cleanItems(items), createdAt: typeof m.createdAt === 'string' ? m.createdAt : new Date().toISOString(),
    }
  })
  const health: HealthDay[] = []
  for (const h of list(b.health)) if (isDate(h.date) && !health.some((x) => x.date === h.date)) health.push(mergeDay(null, { ...h, sleep: h.sleep ?? null }, 'copia'))
  health.forEach((h, i) => { const src = list(b.health).find((x) => x.date === h.date); h.sources = Array.isArray(src?.sources) ? src.sources.filter((x: unknown) => typeof x === 'string').slice(0, 6) : h.sources; if (typeof src?.updatedAt === 'string') h.updatedAt = src.updatedAt; health[i] = h })
  for (const rows of [measurements, protocols, sessions, meals] as { id: number }[][]) {
    if (new Set(rows.map((r) => r.id)).size !== rows.length) throw new ApiError(400, INVALID_BACKUP)
  }
  return { profile, measurements, protocols, sessions, meals, health }
}

async function restore(b: any) {
  const next = readBackup(b)
  await store.replaceAll(next)
  return { sessions: next.sessions.length, sets: next.sessions.reduce((a, s) => a + s.sets.length, 0), meals: next.meals.length, health: next.health.length }
}

// ---------- Nutrição e diário alimentar ----------

function nutritionInput(withFlags: boolean): NutritionInput {
  const p = store.get().profile
  if (!p || p.heightCm == null || p.weightKg == null) throw new ApiError(404, 'Preencha a avaliação inicial primeiro.')
  let age = 35
  if (isDate(p.birthDate)) {
    const today = todayIso()
    age = Number(today.slice(0, 4)) - Number(p.birthDate.slice(0, 4)) - (today.slice(5) < p.birthDate.slice(5) ? 1 : 0)
  }
  return {
    sex: p.sex ?? 'M', age, heightCm: p.heightCm, weightKg: p.weightKg, jobActivity: p.jobActivity, trainingDays: p.trainingDays ?? 6,
    trainingStart: time(p.trainingStart, '07:00'), trainingEnd: time(p.trainingEnd, '09:00'), kcalAdjust: p.kcalAdjust ?? 0,
    lactoseIntolerant: p.lactoseIntolerant === true, hasMedicalFlags: withFlags && (notBlank(p.medications) || notBlank(p.conditions) || p.parqAlert === true),
  }
}

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0)

function cleanItems(raw: unknown): FoodItem[] {
  return (Array.isArray(raw) ? raw : []).filter((i) => i && typeof i === 'object' && notBlank(i.name)).map((i: any) => ({
    food: typeof i.food === 'string' ? i.food : null, name: String(i.name).slice(0, 80), grams: num(i.grams), unit: i.unit === 'ml' ? 'ml' : 'g',
    kcal: num(i.kcal), p: num(i.p), c: num(i.c), f: num(i.f), category: typeof i.category === 'string' ? i.category : 'OUTRO',
    confidence: i.confidence == null ? null : num(i.confidence), confirmed: i.confirmed !== false,
  }))
}

const logged = (m: StoredMeal): Logged => ({ id: m.id, mealName: m.mealName, mealTime: m.mealTime, source: m.source, thumb: m.thumb, note: m.note, items: m.items, totals: totals(m.items) })
const mealsOf = (date: string) => store.get().meals.filter((m) => m.date === date).sort((a, b) => a.id - b.id)
const foodDay = (date: string) => dayView(menu(date, nutritionInput(false)), mealsOf(date).map(logged))

function fillMeal(m: StoredMeal, req: any): StoredMeal {
  // Guarda apenas os itens confirmados
  const items = cleanItems(req.items).filter((i) => i.confirmed)
  return {
    ...m, mealName: notBlank(req.mealName) ? String(req.mealName) : 'Lanche extra', mealTime: typeof req.mealTime === 'string' ? req.mealTime : m.mealTime,
    source: typeof req.source === 'string' ? req.source : m.source,
    thumb: typeof req.thumb === 'string' && req.thumb.startsWith('data:image/') && req.thumb.length <= MAX_THUMB_CHARS ? req.thumb : m.thumb,
    note: notBlank(req.note) ? String(req.note) : null, items,
  }
}

async function logMeal(req: any) {
  if (!cleanItems(req?.items).some((i) => i.confirmed)) throw new ApiError(400, 'Marque pelo menos um item para registrar a refeição.')
  const date = isDate(req.date) ? req.date : todayIso()
  const blank: StoredMeal = { id: store.nextId(), date, mealName: '', mealTime: null, source: null, thumb: null, note: null, items: [], createdAt: new Date().toISOString() }
  await store.put('meals', fillMeal(blank, req))
  return foodDay(date)
}

function findMeal(id: number) {
  const m = store.get().meals.find((x) => x.id === id)
  if (!m) throw new ApiError(404, 'Registro não encontrado.')
  return m
}

async function updateMeal(id: number, req: any) {
  const m = findMeal(id)
  if (!cleanItems(req?.items).some((i) => i.confirmed)) throw new ApiError(400, 'Marque pelo menos um item, ou exclua o registro.')
  await store.put('meals', fillMeal(m, req))
  return foodDay(m.date)
}

async function logPlanned(req: any) {
  const date = isDate(req?.date) ? req.date : todayIso()
  const meal = menu(date, nutritionInput(false)).meals.find((x) => x.name === req?.mealName)
  if (!meal) throw new ApiError(400, 'Refeição não encontrada no cardápio.')
  return logMeal({ date, mealName: meal.name, mealTime: meal.time, source: 'PLANO', items: fromPlan(meal) })
}

/** Consumo dos últimos 7 dias contra a meta de calorias. */
function foodWeek(end: string) {
  const target = targets(nutritionInput(false)).kcal
  const out = []
  for (let i = 6; i >= 0; i--) {
    const d = addDaysIso(end, -i)
    const logs = mealsOf(d)
    const t = logs.map((m) => totals(m.items)).reduce((a, x) => ({ kcal: a.kcal + x.kcal, p: a.p + x.p, c: a.c + x.c, f: a.f + x.f }), { kcal: 0, p: 0, c: 0, f: 0 })
    out.push({ date: d, kcal: t.kcal, p: t.p, c: t.c, f: t.f, targetKcal: target, meals: logs.length })
  }
  return out
}

/** Refeições recentes fora do padrão do cardápio, para repetir com um toque. */
function foodRecent() {
  const all = [...store.get().meals].sort((a, b) => a.id - b.id)
  const out = []
  const seen: string[] = []
  for (let i = all.length - 1; i >= 0 && out.length < 6; i--) {
    const m = all[i]
    if (m.source === 'PLANO') continue
    const label = m.items.slice(0, 3).map((x) => x.name).join(', ')
    if (!label || seen.includes(label)) continue
    seen.push(label)
    out.push({ mealName: m.mealName, label, kcal: totals(m.items).kcal, thumb: m.thumb, items: m.items })
  }
  return out
}

async function analyze_(req: any) {
  if (typeof req?.image === 'string' && req.image.length > MAX_IMAGE_CHARS) throw new ApiError(400, 'A foto é grande demais. Tente novamente.')
  let planned: string | null = null
  if (notBlank(req?.mealName)) {
    const meal = menu(isDate(req.date) ? req.date : todayIso(), nutritionInput(false)).meals.find((m) => m.name === req.mealName)
    if (meal) planned = meal.items.map((l) => `${l.name} ${Math.round(l.grams)} g`).join(', ')
  }
  try {
    return await analyzeMeal(req?.image, req?.mediaType, req?.text, planned)
  } catch (e: any) {
    throw new ApiError(e instanceof VisionError ? 502 : 500, e instanceof VisionError ? e.message : 'Não foi possível analisar a refeição agora. Tente de novo ou registre manualmente.')
  }
}

// ---------- Sono e saúde ----------

const DEFAULT_SLEEP_GOAL = 480

function healthOverview(date: string) {
  const p = store.get().profile
  let bmr: number | null = null, maintenance: number | null = null
  try { const t = targets(nutritionInput(false)); bmr = t.bmr; maintenance = t.maintenance } catch { /* sem avaliação: a visão geral funciona sem o gasto */ }
  return overview({ days: store.get().health, date, goalMin: p?.sleepGoalMin ?? DEFAULT_SLEEP_GOAL, trainingStart: time(p?.trainingStart, '07:00'), wakeTime: p?.wakeTime ?? null, bmr, maintenance })
}

async function saveHealthDays(patches: any[], source: string, date: string) {
  const valid = (Array.isArray(patches) ? patches : []).filter((d) => d && isDate(d.date) && d.date <= todayIso())
  if (!valid.length) throw new ApiError(400, 'Nenhum dado válido para salvar.')
  for (const patch of valid.slice(0, 60)) {
    const old = store.get().health.find((h) => h.date === patch.date) ?? null
    await store.put('health', mergeDay(old, patch, source))
  }
  return healthOverview(date)
}

async function saveHealthSettings(body: any, date: string) {
  const p = store.get().profile
  if (!p) throw new ApiError(404, 'Preencha a avaliação inicial primeiro.')
  const goal = Number(body?.sleepGoalMin)
  const next = { ...p }
  if (Number.isFinite(goal) && goal >= 360 && goal <= 600) next.sleepGoalMin = Math.round(goal / 15) * 15
  if (body?.wakeTime === null || body?.wakeTime === '') next.wakeTime = null
  else if (typeof body?.wakeTime === 'string' && /^\d{2}:\d{2}$/.test(body.wakeTime)) next.wakeTime = body.wakeTime
  await store.saveProfile(next)
  return healthOverview(date)
}

async function analyzeHealth_(req: any) {
  const images = (Array.isArray(req?.images) ? req.images : []).filter((i: any) => typeof i?.data === 'string' && i.data.length <= MAX_IMAGE_CHARS)
  try {
    return await analyzeHealth(images, req?.text, todayIso())
  } catch (e: any) {
    throw new ApiError(e instanceof VisionError ? 502 : 500, e instanceof VisionError ? e.message : 'Não foi possível ler os dados agora. Tente de novo ou use o registro manual.')
  }
}

// ---------- Roteador ----------

export async function localApi(path: string, method: string, body: any): Promise<any> {
  const [route, queryString = ''] = path.split('?')
  const query = new URLSearchParams(queryString)
  const date = isDate(query.get('date')) ? (query.get('date') as string) : todayIso()
  const key = `${method} ${route}`
  const idMatch = route.match(/^\/(measurements|sessions|food\/logs)\/(\d+)$/)
  try {
    if (idMatch) {
      const id = Number(idMatch[2])
      if (method === 'DELETE' && idMatch[1] === 'measurements') return void (await store.remove('measurements', id))
      if (method === 'DELETE' && idMatch[1] === 'sessions') return void (await store.remove('sessions', id))
      if (method === 'DELETE' && idMatch[1] === 'food/logs') { const m = findMeal(id); await store.remove('meals', id); return foodDay(m.date) }
      if (method === 'PUT' && idMatch[1] === 'food/logs') return await updateMeal(id, body)
    }
    switch (key) {
      case 'GET /profile': return { profile: store.get().profile, hasProtocol: !!currentProtocol() }
      case 'PUT /profile': return await saveProfile(body, query.get('firstFocus') || 'PEITO')
      case 'GET /measurements': return measurementsSorted()
      case 'POST /measurements': return await addMeasurement(body)
      case 'GET /backup': return backup()
      case 'POST /backup/restore': return await restore(body)
      case 'GET /train': return train()
      case 'GET /sessions': return sessionHistory()
      case 'POST /sessions': return await logSession(body)
      case 'GET /progress': return progress()
      case 'GET /protocols': return protocolsSorted().map((p) => ({ id: p.id, number: p.number, focus: p.focus, focusLabel: FOCUS_OPTIONS[p.focus], startDate: p.startDate, endDate: p.endDate, status: p.status, report: p.report }))
      case 'GET /protocols/focus-options': return Object.entries(FOCUS_OPTIONS).map(([code, label]) => ({ code, label }))
      case 'GET /protocols/analysis': { const p = currentProtocol(); if (!p) throw new ApiError(404, 'Nenhum protocolo ativo.'); return analyze(p) }
      case 'POST /protocols/next': return await nextProtocol(body?.focus)
      case 'GET /nutrition/plan': { const input = nutritionInput(true); return { targets: targets(input), supplements: supplements(input) } }
      case 'GET /nutrition/menu': return menu(date, nutritionInput(true))
      case 'GET /nutrition/shopping': return shopping(date, nutritionInput(true))
      case 'GET /food/status': return await visionStatus()
      case 'GET /food/catalog': return foodCatalog()
      case 'GET /food/day': return foodDay(date)
      case 'GET /food/week': return foodWeek(date)
      case 'GET /food/recent': return foodRecent()
      case 'POST /food/analyze': return await analyze_(body)
      case 'POST /food/logs': return await logMeal(body)
      case 'POST /food/logs/planned': return await logPlanned(body)
      case 'GET /health/overview': return healthOverview(date)
      case 'PUT /health/day': return await saveHealthDays([body], 'manual', date)
      case 'POST /health/import': return await saveHealthDays(body?.days, typeof body?.source === 'string' ? body.source : 'importado', date)
      case 'DELETE /health/day': { const target = query.get('day'); if (isDate(target)) await store.remove('health', dayId(target)); return healthOverview(date) }
      case 'PUT /health/settings': return await saveHealthSettings(body, date)
      case 'POST /health/analyze': return await analyzeHealth_(body)
    }
  } catch (e: any) {
    if (e instanceof ApiError) throw e
    if (!(e instanceof store.StoreError)) console.error(e)
    throw new ApiError(e instanceof store.StoreError ? 503 : 500, e instanceof store.StoreError ? e.message : 'Algo não saiu como esperado. Tente novamente.')
  }
  throw new ApiError(404, 'Recurso não encontrado.')
}
