// Motor de sono, recuperação e sinais de saúde.
// Recebe os registros diários (relógio, aplicativo Saúde, check-in) e devolve pontuação do sono,
// dívida e regularidade, linhas de base, prontidão para o treino, alertas e o plano de sono.
// São referências de treino e hábito, não diagnóstico.

export interface Sleep {
  start?: string | null; end?: string | null; minutes?: number | null; inBedMin?: number | null
  deepMin?: number | null; remMin?: number | null; lightMin?: number | null; awakeMin?: number | null; score?: number | null
}
/** Um dia de dados. `date` é o dia em que a pessoa acordou: o sono da noite anterior entra nele. */
export interface HealthDay {
  id: number; date: string; sleep?: Sleep | null; rhr?: number | null; hrv?: number | null; spo2?: number | null; respRate?: number | null
  steps?: number | null; activeKcal?: number | null; exerciseMin?: number | null; vo2max?: number | null
  energy?: number | null; soreness?: number | null; stress?: number | null; note?: string | null; sources?: string[]; updatedAt?: string
}
export interface Part { key: string; label: string; score: number; detail: string }
export interface Readiness { score: number; band: 'ALTA' | 'BOA' | 'MODERADA' | 'BAIXA'; title: string; advice: string; parts: Part[] }
export interface Alert { tone: 'warn' | 'alert' | 'info'; text: string }
export interface SleepPlan { goalMin: number; wake: string; bed: string; caffeine: string; lastMeal: string; screens: string; windDown: string }

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const round = (v: number) => Math.round(v)
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }
export const toClock = (minutes: number) => { const t = ((Math.round(minutes) % 1440) + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }
export const fmtDuration = (minutes: number) => `${Math.floor(Math.abs(minutes) / 60)} h ${String(Math.round(Math.abs(minutes)) % 60).padStart(2, '0')}`
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
export const dayId = (iso: string) => Number(iso.replace(/-/g, ''))

/** Minutos dormidos: o total informado ou, na falta dele, a diferença entre deitar e acordar menos o tempo acordado. */
export function sleepMinutes(s: Sleep | null | undefined): number | null {
  if (!s) return null
  if (num(s.minutes) && s.minutes > 0) return s.minutes
  const stages = [s.deepMin, s.remMin, s.lightMin].filter(num)
  if (stages.length === 3) return stages.reduce((a, b) => a + b, 0)
  if (s.start && s.end) {
    const span = (toMin(s.end) - toMin(s.start) + 1440) % 1440
    return span > 0 ? Math.max(0, span - (num(s.awakeMin) ? s.awakeMin : 0)) : null
  }
  if (num(s.inBedMin) && s.inBedMin > 0) return Math.max(0, s.inBedMin - (num(s.awakeMin) ? s.awakeMin : 0))
  return null
}

/** Hora de deitar em minutos contados a partir do meio-dia, para a meia-noite não quebrar a média. */
const bedtimeOffset = (start: string) => (toMin(start) - 720 + 1440) % 1440

/** Variação do horário de deitar nas últimas 7 noites registradas (desvio padrão, em minutos). */
export function regularity(days: HealthDay[], until: string): number | null {
  const xs = days.filter((d) => d.date <= until && d.date > addDays(until, -7) && d.sleep?.start).map((d) => bedtimeOffset(d.sleep!.start!))
  if (xs.length < 3) return null
  const m = avg(xs)
  return round(Math.sqrt(avg(xs.map((x) => (x - m) ** 2))))
}

function weighted(parts: (Part & { weight: number })[]): number {
  const total = parts.reduce((a, p) => a + p.weight, 0)
  return round(parts.reduce((a, p) => a + p.score * p.weight, 0) / total)
}

/** Pontuação do sono de uma noite, de 0 a 100: duração, eficiência, sono profundo + REM e regularidade. */
export function sleepScore(s: Sleep | null | undefined, goalMin: number, regularityMin: number | null): { score: number; parts: Part[] } | null {
  const min = sleepMinutes(s)
  if (!s || min == null) return null
  const parts: (Part & { weight: number })[] = []
  parts.push({ key: 'duracao', label: 'Duração', weight: 0.55, score: round(clamp01((min / goalMin - 0.5) / 0.5) * 100), detail: `${fmtDuration(min)} de ${fmtDuration(goalMin)}` })
  const inBed = num(s.inBedMin) && s.inBedMin >= min ? s.inBedMin : num(s.awakeMin) ? min + s.awakeMin : null
  if (inBed) {
    const eff = min / inBed
    parts.push({ key: 'eficiencia', label: 'Eficiência', weight: 0.15, score: round(clamp01((eff - 0.75) / 0.17) * 100), detail: `${round(eff * 100)}% do tempo na cama dormindo` })
  }
  if (num(s.deepMin) && num(s.remMin)) {
    const share = (s.deepMin + s.remMin) / min
    parts.push({ key: 'fases', label: 'Profundo + REM', weight: 0.15, score: round(clamp01((share - 0.2) / 0.2) * 100), detail: `${round(share * 100)}% da noite` })
  }
  if (regularityMin != null) parts.push({ key: 'regularidade', label: 'Regularidade', weight: 0.15, score: round(clamp01((90 - regularityMin) / 70) * 100), detail: `horário de deitar varia ${regularityMin} min` })
  return { score: weighted(parts), parts: parts.map(({ weight, ...p }) => p) }
}

/** Linha de base: mediana dos até 28 dias anteriores, com pelo menos 5 medições. */
export function baseline(days: HealthDay[], key: 'rhr' | 'hrv' | 'respRate', before: string): number | null {
  const xs = days.filter((d) => d.date < before && d.date >= addDays(before, -28)).map((d) => d[key]).filter(num)
  return xs.length >= 5 ? Math.round(median(xs) * 10) / 10 : null
}

/** Soma do que faltou dormir nas últimas 7 noites registradas (noites acima da meta abatem a dívida). */
export function sleepDebt(days: HealthDay[], until: string, goalMin: number): number | null {
  const xs = days.filter((d) => d.date <= until && d.date > addDays(until, -7)).map((d) => sleepMinutes(d.sleep)).filter(num)
  return xs.length >= 2 ? Math.max(0, round(xs.reduce((a, m) => a + (goalMin - m), 0))) : null
}

/** Prontidão para o treino do dia, de 0 a 100, com o que pesou em cada parte. */
export function readiness(days: HealthDay[], date: string, goalMin: number): Readiness | null {
  const day = days.find((d) => d.date === date)
  if (!day) return null
  const parts: (Part & { weight: number })[] = []
  const night = sleepScore(day.sleep, goalMin, regularity(days, date))
  if (night) parts.push({ key: 'sono', label: 'Sono da noite', weight: 0.35, score: night.score, detail: night.parts[0].detail })
  const last3 = days.filter((d) => d.date <= date && d.date > addDays(date, -3)).map((d) => sleepMinutes(d.sleep)).filter(num)
  if (last3.length >= 2) {
    const mean = avg(last3)
    parts.push({ key: 'acumulado', label: 'Sono dos últimos 3 dias', weight: 0.15, score: round(clamp01((mean / goalMin - 0.6) / 0.4) * 100), detail: `média de ${fmtDuration(mean)}` })
  }
  const hrvBase = baseline(days, 'hrv', date)
  if (num(day.hrv) && hrvBase) {
    const ratio = day.hrv / hrvBase
    parts.push({ key: 'vfc', label: 'Variabilidade cardíaca', weight: 0.2, score: round(clamp01((ratio - 0.7) / 0.3) * 100), detail: `${round(day.hrv)} ms (sua base: ${round(hrvBase)} ms)` })
  }
  const rhrBase = baseline(days, 'rhr', date)
  if (num(day.rhr) && rhrBase) {
    const diff = day.rhr - rhrBase
    parts.push({ key: 'fc', label: 'Frequência em repouso', weight: 0.15, score: round(clamp01(1 - diff / 10) * 100), detail: `${round(day.rhr)} bpm (sua base: ${round(rhrBase)} bpm)` })
  }
  const feel = [num(day.energy) ? (day.energy - 1) / 4 : null, num(day.soreness) ? (5 - day.soreness) / 4 : null, num(day.stress) ? (5 - day.stress) / 4 : null].filter(num)
  if (feel.length) parts.push({ key: 'sensacao', label: 'Como você se sente', weight: 0.15, score: round(avg(feel) * 100), detail: 'check-in de hoje' })
  if (!parts.length) return null
  const score = weighted(parts)
  const [band, title, advice] = score >= 80
    ? ['ALTA', 'Pronto para treinar forte', 'Siga o treino como prescrito. É um bom dia para buscar carga nas séries principais.'] as const
    : score >= 60
      ? ['BOA', 'Treino normal', 'Siga o treino do dia e respeite as repetições de reserva previstas para a fase.'] as const
      : score >= 40
        ? ['MODERADA', 'Segure a intensidade', 'Faça o treino, mas deixe 1 repetição a mais de reserva em cada série e dispense a técnica avançada da última série.'] as const
        : ['BAIXA', 'Dia de recuperar', 'Troque por um treino leve (metade das séries, cargas 20% menores) ou por caminhada e mobilidade. Hoje a prioridade é dormir cedo.'] as const
  return { score, band, title, advice, parts: parts.map(({ weight, ...p }) => p) }
}

/** Sinais que merecem atenção, a partir dos últimos dias. */
export function alerts(days: HealthDay[], date: string, goalMin: number): Alert[] {
  const out: Alert[] = []
  const recent = (n: number) => days.filter((d) => d.date <= date && d.date > addDays(date, -n)).sort((a, b) => a.date.localeCompare(b.date))
  const nights = recent(3).map((d) => sleepMinutes(d.sleep)).filter(num)
  if (nights.length === 3 && nights.every((m) => m < 360)) out.push({ tone: 'warn', text: 'Três noites seguidas com menos de 6 horas de sono. Com isso a recuperação muscular e o ganho de massa caem. Antecipe o horário de deitar e, se der, faça um cochilo de 20 a 30 minutos antes das 15h.' })
  const rhrBase = baseline(days, 'rhr', date)
  const rhr3 = recent(3).map((d) => d.rhr).filter(num)
  if (rhrBase && rhr3.length === 3 && rhr3.every((v) => v >= rhrBase + 7)) out.push({ tone: 'warn', text: `Frequência cardíaca em repouso ${round(avg(rhr3) - rhrBase)} bpm acima da sua base há 3 dias. Costuma indicar fadiga acumulada, estresse, pouca hidratação ou início de infecção. Alivie o treino por 2 ou 3 dias e observe.` })
  const hrvBase = baseline(days, 'hrv', date)
  const hrv3 = recent(3).map((d) => d.hrv).filter(num)
  if (hrvBase && hrv3.length === 3 && hrv3.every((v) => v <= hrvBase * 0.8)) out.push({ tone: 'warn', text: 'Variabilidade cardíaca pelo menos 20% abaixo da sua base há 3 dias. É sinal de recuperação incompleta: reduza o volume e priorize o sono até ela voltar.' })
  const spo2 = recent(3).map((d) => d.spo2).filter(num)
  if (spo2.filter((v) => v < 92).length >= 2) out.push({ tone: 'alert', text: 'Oxigenação abaixo de 92% em mais de uma medição recente. Relógios erram com a pulseira frouxa ou a pele fria; repita a medição em repouso. Se continuar baixa, ou se houver falta de ar, procure avaliação médica.' })
  if (rhr3.length >= 2 && rhr3.filter((v) => v >= 100).length >= 2) out.push({ tone: 'alert', text: 'Frequência cardíaca em repouso de 100 bpm ou mais em mais de um dia. Confira se a medição foi feita em repouso real; se persistir, procure avaliação médica antes de treinar pesado.' })
  const debt = sleepDebt(days, date, goalMin)
  if (debt != null && debt >= 420 && !out.some((a) => a.text.startsWith('Três noites'))) out.push({ tone: 'info', text: `Você acumulou ${fmtDuration(debt)} de sono a menos na semana. Não tente compensar de uma vez: deite 30 a 45 minutos mais cedo por alguns dias.` })
  return out
}

/** Horários da rotina de sono, a partir do horário do treino (ou da hora de acordar informada) e da meta de sono. */
export function sleepPlan(trainingStart: string, goalMin: number, wakeTime?: string | null): SleepPlan {
  const start = /^\d{2}:\d{2}$/.test(trainingStart) ? toMin(trainingStart) : 420
  const wake = wakeTime && /^\d{2}:\d{2}$/.test(wakeTime) ? toMin(wakeTime) : start < 600 ? start - 75 : 390
  const bed = wake - goalMin - 15
  return { goalMin, wake: toClock(wake), bed: toClock(bed), caffeine: toClock(bed - 480), lastMeal: toClock(bed - 150), screens: toClock(bed - 60), windDown: toClock(bed - 30) }
}

export interface OverviewInput { days: HealthDay[]; date: string; goalMin: number; trainingStart: string; wakeTime?: string | null; bmr?: number | null; maintenance?: number | null }

/** Tudo o que as telas de Sono e Saúde mostram, calculado de uma vez. */
export function overview(input: OverviewInput) {
  const { date, goalMin } = input
  const days = [...input.days].sort((a, b) => a.date.localeCompare(b.date))
  const today = days.find((d) => d.date === date) ?? null
  const withSleep = days.filter((d) => d.date <= date && sleepMinutes(d.sleep) != null)
  const lastNightDay = withSleep.length && withSleep[withSleep.length - 1].date >= addDays(date, -1) ? withSleep[withSleep.length - 1] : null
  const night = lastNightDay ? sleepScore(lastNightDay.sleep, goalMin, regularity(days, lastNightDay.date)) : null
  const series = []
  for (let i = 29; i >= 0; i--) {
    const d = addDays(date, -i)
    const row = days.find((x) => x.date === d)
    const min = sleepMinutes(row?.sleep)
    const s = row?.sleep
    const staged = !!s && num(s.deepMin) && num(s.remMin)
    series.push({
      date: d, sleepMin: min, score: row ? sleepScore(row.sleep, goalMin, null)?.score ?? null : null,
      deepH: staged ? s!.deepMin! / 60 : null, remH: staged ? s!.remMin! / 60 : null,
      lightH: min == null ? null : staged ? Math.max(0, min - s!.deepMin! - s!.remMin!) / 60 : min / 60,
      rhr: row?.rhr ?? null, hrv: row?.hrv ?? null, spo2: row?.spo2 ?? null, respRate: row?.respRate ?? null, steps: row?.steps ?? null,
      activeKcal: row?.activeKcal ?? null, readiness: row ? readiness(days, d, goalMin)?.score ?? null : null,
    })
  }
  const last7 = days.filter((d) => d.date <= date && d.date > addDays(date, -7))
  const mean = (pick: (d: HealthDay) => number | null | undefined, digits = 0) => {
    const xs = last7.map(pick).filter(num)
    return xs.length ? Math.round(avg(xs) * 10 ** digits) / 10 ** digits : null
  }
  const activeAvg = mean((d) => d.activeKcal)
  const activeCount = last7.filter((d) => num(d.activeKcal)).length
  let energy = null
  if (activeAvg != null && activeCount >= 4 && input.bmr && input.maintenance) {
    // Gasto do dia = repouso + gasto ativo medido pelo relógio + cerca de 10% gastos na digestão
    const measured = Math.round((input.bmr + activeAvg) / 0.9 / 10) * 10
    energy = { measured, estimated: input.maintenance, diff: measured - input.maintenance, days: activeCount }
  }
  return {
    date, today, goalMin, plan: sleepPlan(input.trainingStart, goalMin, input.wakeTime),
    lastNight: lastNightDay && night ? { date: lastNightDay.date, sleep: lastNightDay.sleep!, minutes: sleepMinutes(lastNightDay.sleep)!, score: night.score, parts: night.parts } : null,
    readiness: readiness(days, date, goalMin),
    debtMin: sleepDebt(days, date, goalMin), regularityMin: regularity(days, date),
    avg7: { sleepMin: mean((d) => sleepMinutes(d.sleep)), rhr: mean((d) => d.rhr), hrv: mean((d) => d.hrv), steps: mean((d) => d.steps), activeKcal: activeAvg, spo2: mean((d) => d.spo2, 1), nights: last7.filter((d) => sleepMinutes(d.sleep) != null).length },
    baselines: { rhr: baseline(days, 'rhr', date), hrv: baseline(days, 'hrv', date) },
    series, alerts: alerts(days, date, goalMin), energy, daysWithData: days.length,
    lastUpdate: days.reduce<string | null>((a, d) => (d.updatedAt && (!a || d.updatedAt > a) ? d.updatedAt : a), null),
  }
}
export type Overview = ReturnType<typeof overview>

const METRICS = ['rhr', 'hrv', 'spo2', 'respRate', 'steps', 'activeKcal', 'exerciseMin', 'vo2max', 'energy', 'soreness', 'stress'] as const
const LIMITS: Record<string, [number, number]> = { rhr: [25, 220], hrv: [3, 300], spo2: [60, 100], respRate: [4, 60], steps: [0, 150000], activeKcal: [0, 10000], exerciseMin: [0, 1440], vo2max: [10, 100], energy: [1, 5], soreness: [1, 5], stress: [1, 5] }
const SLEEP_KEYS = ['minutes', 'inBedMin', 'deepMin', 'remMin', 'lightMin', 'awakeMin'] as const

/** Junta dados novos a um dia existente: só substitui o que veio preenchido e dentro de limites plausíveis. */
export function mergeDay(old: HealthDay | null, patch: any, source: string): HealthDay {
  const date = String(patch.date)
  const day: HealthDay = old ? JSON.parse(JSON.stringify(old)) : { id: dayId(date), date }
  for (const k of METRICS) {
    const v = patch[k]
    if (v === null && old && k in patch && patch.__clear) { (day as any)[k] = null; continue }
    if (v == null || v === '') continue
    const n = Number(v)
    if (Number.isFinite(n) && n >= LIMITS[k][0] && n <= LIMITS[k][1]) (day as any)[k] = k === 'spo2' || k === 'vo2max' || k === 'respRate' ? Math.round(n * 10) / 10 : Math.round(n)
  }
  if (patch.sleep && typeof patch.sleep === 'object') {
    const s: Sleep = { ...(day.sleep ?? {}) }
    for (const k of ['start', 'end'] as const) if (typeof patch.sleep[k] === 'string' && /^\d{1,2}:\d{2}$/.test(patch.sleep[k])) s[k] = patch.sleep[k].padStart(5, '0')
    for (const k of SLEEP_KEYS) { const n = Number(patch.sleep[k]); if (patch.sleep[k] != null && patch.sleep[k] !== '' && Number.isFinite(n) && n >= 0 && n <= 1200) s[k] = Math.round(n) }
    const sc = Number(patch.sleep.score)
    if (patch.sleep.score != null && Number.isFinite(sc) && sc >= 0 && sc <= 100) s.score = Math.round(sc)
    if (sleepMinutes(s) != null) day.sleep = s
  }
  if (typeof patch.note === 'string' && patch.note.trim()) day.note = patch.note.trim().slice(0, 200)
  day.sources = [...new Set([...(day.sources ?? []), source])]
  day.updatedAt = new Date().toISOString()
  return day
}
