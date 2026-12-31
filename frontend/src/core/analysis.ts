// Analisa os registros de um protocolo e produz o relatório que orienta o próximo.
import { exercise, groupLabel } from './catalog'
import { FOCUS_OPTIONS, focusGroups, nextFocusInRotation } from './engine'

export interface LoggedSet { exercise: string; sessionId: number; weight: number; reps: number }
export interface SessionInfo { id: number; workout: string; date: string; backPain: number }
export interface Measure { date: string; weight: number | null; circ: Record<string, number> }
export interface ExerciseResult { exercise: string; name: string; group: string; sessions: number; startE1rm: number; endE1rm: number; gainPct: number; verdict: string }
export interface GroupResult { group: string; label: string; gainPct: number; sets: number; focus: boolean }
export interface Report {
  sessions: number; expectedSessions: number; adherencePct: number; exercises: ExerciseResult[]; groups: GroupResult[]
  weightChangeKg: number | null; weeklyRatePct: number | null; circChanges: Record<string, number>; avgBackPain: number
  painWorkouts: string[]; focus: string; focusVerdict: string; kcalAdjust: number; suggestedFocus: string; insights: string[]
}

const round1 = (v: number) => Math.round(v * 10) / 10
const br = (v: number, digits = 1) => (Math.round(v * 10 ** digits) / 10 ** digits).toFixed(digits).replace('.', ',')
const signed = (v: number, digits = 1) => (v < 0 ? '-' : '+') + br(Math.abs(v), digits)
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN)
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000)

/** 1RM estimado pela fórmula de Epley. */
export const e1rm = (weight: number, reps: number) => weight * (1 + Math.min(reps, 20) / 30)

export function runAnalysis(focus: string, expectedSessions: number, expectedSoFar: number, sessions: SessionInfo[], sets: LoggedSet[], measures: Measure[]): Report {
  // Melhor 1RM estimado de cada exercício em cada sessão, em ordem cronológica
  const best = new Map<string, Map<number, number>>()
  const setCount = new Map<string, number>()
  for (const s of sets) {
    if (s.weight <= 0 || s.reps <= 0) continue
    const m = best.get(s.exercise) ?? new Map<number, number>()
    best.set(s.exercise, m)
    m.set(s.sessionId, Math.max(m.get(s.sessionId) ?? 0, e1rm(s.weight, s.reps)))
    const g = exercise(s.exercise).group
    setCount.set(g, (setCount.get(g) ?? 0) + 1)
  }
  const exercises: ExerciseResult[] = []
  const gainsByGroup = new Map<string, number[]>()
  for (const [code, bySession] of best) {
    const ex = exercise(code)
    if (ex.group === 'CORE') continue
    const series = [...bySession.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v)
    const n = series.length
    const start = Math.max(0, ...series.slice(0, Math.min(2, n)))
    const end = Math.max(0, ...series.slice(Math.max(0, n - 3)))
    const gain = start > 0 ? ((end - start) / start) * 100 : 0
    const verdict = n < 3 ? 'POUCOS_DADOS' : gain >= 4 ? 'RESPONDEU' : gain < 1 ? 'ESTAGNOU' : 'ESTAVEL'
    exercises.push({ exercise: ex.code, name: ex.name, group: ex.group, sessions: n, startE1rm: round1(start), endE1rm: round1(end), gainPct: round1(gain), verdict })
    if (n >= 3) gainsByGroup.set(ex.group, [...(gainsByGroup.get(ex.group) ?? []), gain])
  }
  exercises.sort((a, b) => b.gainPct - a.gainPct)

  const fg = focusGroups(focus)
  const groups: GroupResult[] = []
  for (const [group, gains] of gainsByGroup) {
    groups.push({ group, label: groupLabel(group), gainPct: round1(avg(gains)), sets: setCount.get(group) ?? 0, focus: fg.includes(group) })
  }
  groups.sort((a, b) => b.gainPct - a.gainPct)

  // Medidas corporais: primeira e última do período
  let weightChange: number | null = null
  let weeklyRate: number | null = null
  const circ: Record<string, number> = {}
  const ms = [...measures].sort((a, b) => a.date.localeCompare(b.date))
  if (ms.length >= 2) {
    const first = ms[0], last = ms[ms.length - 1]
    const days = daysBetween(first.date, last.date)
    if (first.weight != null && last.weight != null && days >= 14) {
      weightChange = round1(last.weight - first.weight)
      const weeks = Math.max(1, days / 7)
      weeklyRate = Math.round(((last.weight - first.weight) / first.weight / weeks) * 1000) / 10
    }
    for (const [k, v] of Object.entries(last.circ)) {
      const before = first.circ[k]
      if (before != null && v != null) circ[k] = round1(v - before)
    }
  }

  const avgPain = sessions.length ? avg(sessions.map((x) => x.backPain)) : 0
  const painByWorkout = new Map<string, number[]>()
  sessions.forEach((x) => painByWorkout.set(x.workout, [...(painByWorkout.get(x.workout) ?? []), x.backPain]))
  const painWorkouts = [...painByWorkout].filter(([, v]) => avg(v) >= 4).map(([k]) => k)

  let kcalAdjust = 0
  if (weeklyRate != null) {
    if (weeklyRate < 0.15) kcalAdjust = 200
    else if (weeklyRate < 0.25) kcalAdjust = 100
    else if (weeklyRate > 0.6) kcalAdjust = -150
  }
  const waist = circ.waist
  if (waist != null && waist > 2 && kcalAdjust > 0) kcalAdjust = 0

  // Avaliação do dia dedicado: grupo foco contra a média dos demais
  const focusGain = avg(groups.filter((g) => g.focus).map((g) => g.gainPct))
  const othersGain = avg(groups.filter((g) => !g.focus).map((g) => g.gainPct))
  const focusLabel = FOCUS_OPTIONS[focus]
  let focusVerdict: string
  if (Number.isNaN(focusGain) || Number.isNaN(othersGain)) {
    focusVerdict = `Ainda não há registros suficientes para avaliar o dia dedicado a ${focusLabel}. São necessárias pelo menos 3 sessões por exercício.`
  } else if (focusGain >= othersGain + 1.5) {
    focusVerdict = `O dia dedicado funcionou: ${focusLabel} ganhou ${br(focusGain)}% de força contra ${br(othersGain)}% na média dos demais grupos.`
  } else if (focusGain <= othersGain - 1.5) {
    focusVerdict = `O dia dedicado não superou a divisão comum: ${focusLabel} ganhou ${br(focusGain)}% contra ${br(othersGain)}% dos demais grupos. Vale repetir o teste com outro grupo antes de concluir.`
  } else {
    focusVerdict = `Resultado equivalente: ${focusLabel} ganhou ${br(focusGain)}% e os demais grupos ${br(othersGain)}%. O dia dedicado não atrapalhou, mas também não se destacou.`
  }

  // Próximo foco sugerido: o grupo que menos evoluiu entre as opções ainda não testadas neste protocolo
  let suggested: string | null = null
  let worst = Number.MAX_VALUE
  for (const option of Object.keys(FOCUS_OPTIONS)) {
    if (option === focus) continue
    const gs = focusGroups(option)
    const g = avg(groups.filter((r) => gs.includes(r.group)).map((r) => r.gainPct))
    if (!Number.isNaN(g) && g < worst) { worst = g; suggested = option }
  }
  if (!suggested) suggested = nextFocusInRotation(focus)

  const running = sessions.length < expectedSessions
  const base = Math.max(1, Math.min(expectedSessions, expectedSoFar))
  const adherence = Math.min(100, Math.round((sessions.length * 100) / base))
  const insights: string[] = []
  insights.push(running
    ? `Protocolo em andamento: ${sessions.length} de ${expectedSessions} sessões feitas. Adesão de ${adherence}% em relação ao previsto até hoje.`
    : `Você completou as ${expectedSessions} sessões do protocolo.`)
  if (adherence < 70) insights.push('A adesão está abaixo de 70%. Antes de aumentar o volume, o próximo protocolo prioriza a regularidade.')
  exercises.filter((e) => e.verdict === 'RESPONDEU').slice(0, 3)
    .forEach((e) => insights.push(`${e.name} respondeu muito bem (+${br(e.gainPct)}% de força) e será mantido.`))
  exercises.filter((e) => e.verdict === 'ESTAGNOU')
    .forEach((e) => insights.push(`${e.name} estagnou (${signed(e.gainPct)}%) e será trocado por uma variação.`))
  if (weeklyRate != null && weightChange != null) {
    let msg = `Seu peso variou ${signed(weightChange)} kg (${signed(weeklyRate, 2)}% por semana). `
    if (kcalAdjust > 0) msg += `O ganho está lento: a dieta sobe ${kcalAdjust} kcal.`
    else if (kcalAdjust < 0) msg += `O ganho está acima do ideal e tende a virar gordura: a dieta desce ${-kcalAdjust} kcal.`
    else msg += 'Está dentro da faixa ideal de 0,25% a 0,5% por semana: a dieta se mantém.'
    insights.push(msg)
  } else {
    insights.push('O ajuste automático da dieta precisa de duas pesagens com pelo menos 14 dias de intervalo dentro do protocolo. Pese-se toda semana.')
  }
  if (waist != null && waist > 2) insights.push(`A cintura aumentou ${br(waist)} cm. Sinal de ganho de gordura acima do desejado; as calorias não serão aumentadas.`)
  if (painWorkouts.length) insights.push(`Dor na coluna média igual ou acima de 4 nos treinos ${painWorkouts.join(', ')}. Os exercícios com maior carga na coluna desses treinos serão substituídos.`)

  return {
    sessions: sessions.length, expectedSessions, adherencePct: adherence, exercises, groups, weightChangeKg: weightChange, weeklyRatePct: weeklyRate,
    circChanges: circ, avgBackPain: round1(avgPain), painWorkouts, focus, focusVerdict, kcalAdjust, suggestedFocus: suggested, insights,
  }
}
