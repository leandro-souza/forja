// Motor de geração de protocolos.
// Divisão ABCD em sequência, com o Treino A dedicado ao grupo foco do protocolo.
// A cada novo protocolo, usa o relatório do anterior para manter o que respondeu,
// trocar o que estagnou, ajustar volume e proteger a coluna.
import { Exercise, exercise, groupLabel, ofGroup } from './catalog'
import type { Report } from './analysis'

export type PhaseCode = 'READAPT' | 'BASE' | 'CHOQUE1' | 'CHOQUE2' | 'CHOQUE3' | 'DELOAD'

/** rir = repetições que devem sobrar ao final de cada série. */
export const PHASES: Record<PhaseCode, { label: string; guidance: string; rir: number }> = {
  READAPT: { label: 'Readaptação', guidance: 'Volume baixo para reacostumar articulações e tendões. Termine cada série sentindo que faria mais 4 repetições.', rir: 4 },
  BASE: { label: 'Base', guidance: 'Cargas moderadas e execução perfeita. Termine cada série com 3 repetições sobrando.', rir: 3 },
  CHOQUE1: { label: 'Choque 1', guidance: 'Pirâmide crescente: a carga sobe e as repetições caem a cada série. Termine com 2 repetições sobrando.', rir: 2 },
  CHOQUE2: { label: 'Choque 2', guidance: 'Pirâmide mais pesada, com técnica avançada na última série dos exercícios marcados. Deixe 1 repetição sobrando.', rir: 1 },
  CHOQUE3: { label: 'Choque 3', guidance: 'Semana mais intensa do protocolo. Nas máquinas, leve a última série até a falha com segurança.', rir: 0 },
  DELOAD: { label: 'Recuperação', guidance: 'Semana leve: 20% menos carga e metade do volume. É aqui que o corpo consolida os ganhos.', rir: 5 },
}

export interface PlanItem { exercise: string; sets: number; technique: string | null }
export interface PlanWorkout { code: string; title: string; groups: string[]; warmup: string[]; items: PlanItem[]; cardio: string | null }
export interface ProtocolPlan { phases: PhaseCode[]; workouts: PlanWorkout[]; rationale: string[] }
export interface SetRx { n: number; reps: string; repLow: number; repHigh: number; technique: string | null; suggestedKg: number | null }
export interface Rx { sets: SetRx[]; cadence: string; restSec: number; rir: number }
export interface Context { backPain: boolean; kneePain: boolean; returning: boolean }

export const FOCUS_OPTIONS: Record<string, string> = {
  PEITO: 'Peitoral', COSTAS: 'Costas', OMBROS: 'Ombros', BRACOS: 'Braços', QUADRICEPS: 'Quadríceps', POSTERIORES: 'Posteriores e glúteos',
}

export function focusGroups(focus: string): string[] {
  if (focus === 'BRACOS') return ['BICEPS', 'TRICEPS']
  if (focus === 'POSTERIORES') return ['POSTERIORES', 'GLUTEOS']
  return [focus]
}

export function nextFocusInRotation(focus: string): string {
  const keys = Object.keys(FOCUS_OPTIONS)
  return keys[(keys.indexOf(focus) + 1) % keys.length]
}

type Slot = { group: string; sets: number[] }
const s = (group: string, ...sets: number[]): Slot => ({ group, sets })
const LEGS: Slot[] = [s('QUADRICEPS', 3, 4, 3), s('POSTERIORES', 4, 3), s('GLUTEOS', 3), s('PANTURRILHAS', 4)]

/** Divisão dos quatro treinos conforme o grupo foco. O primeiro treino é sempre o dia dedicado. */
function split(focus: string): Slot[][] {
  switch (focus) {
    case 'PEITO': return [
      [s('PEITO', 4, 4, 3, 3, 3)],
      [s('COSTAS', 4, 4, 3, 3), s('BICEPS', 4, 3)],
      LEGS,
      [s('OMBROS', 4, 3, 3), s('TRICEPS', 4, 3), s('TRAPEZIO', 3)]]
    case 'COSTAS': return [
      [s('COSTAS', 4, 4, 3, 3, 3)],
      [s('PEITO', 4, 4, 3, 3), s('TRICEPS', 4, 3)],
      LEGS,
      [s('OMBROS', 4, 3, 3), s('BICEPS', 4, 3), s('TRAPEZIO', 3)]]
    case 'OMBROS': return [
      [s('OMBROS', 4, 4, 3, 3, 3), s('TRAPEZIO', 3)],
      [s('COSTAS', 4, 4, 3, 3), s('BICEPS', 4, 3)],
      LEGS,
      [s('PEITO', 4, 4, 3, 3), s('TRICEPS', 4, 3)]]
    case 'BRACOS': return [
      [s('BICEPS', 4, 3, 3), s('TRICEPS', 4, 3, 3)],
      [s('PEITO', 4, 4, 3), s('OMBROS', 4, 3, 3)],
      LEGS,
      [s('COSTAS', 4, 4, 3, 3), s('TRAPEZIO', 3)]]
    case 'QUADRICEPS': return [
      [s('QUADRICEPS', 3, 4, 4, 3), s('PANTURRILHAS', 4)],
      [s('PEITO', 4, 4, 3, 3), s('TRICEPS', 4, 3)],
      [s('COSTAS', 4, 4, 3, 3), s('BICEPS', 4, 3)],
      [s('POSTERIORES', 4, 3), s('GLUTEOS', 3), s('OMBROS', 4, 3, 3)]]
    case 'POSTERIORES': return [
      [s('POSTERIORES', 4, 4, 3), s('GLUTEOS', 4, 3, 3)],
      [s('PEITO', 4, 4, 3, 3), s('TRICEPS', 4, 3)],
      [s('COSTAS', 4, 4, 3, 3), s('BICEPS', 4, 3)],
      [s('QUADRICEPS', 3, 4, 3), s('PANTURRILHAS', 4), s('OMBROS', 4, 3, 3)]]
    default: throw new Error(`Foco inválido: ${focus}`)
  }
}

export function generate(focus: string, number: number, ctx: Context, previous: ProtocolPlan | null, report: Report | null): ProtocolPlan {
  const maxSpine = ctx.backPain ? 2 : 3
  const verdicts = new Map<string, string>()
  const groupGain = new Map<string, number>()
  const banned = new Set<string>()
  let lowAdherence = false
  if (report) {
    report.exercises.forEach((e) => verdicts.set(e.exercise, e.verdict))
    // Só os dois grupos que mais evoluíram recebem volume extra
    report.groups.filter((g) => g.gainPct >= 5).slice(0, 2).forEach((g) => groupGain.set(g.group, g.gainPct))
    lowAdherence = report.adherencePct < 70
    if (previous) {
      for (const w of previous.workouts) {
        if (!report.painWorkouts.includes(w.code)) continue
        w.items.map((i) => exercise(i.exercise)).filter((e) => e.spine >= 2).forEach((e) => banned.add(e.code))
      }
    }
  }
  const usedBefore = new Set<string>()
  previous?.workouts.forEach((w) => w.items.forEach((i) => usedBefore.add(i.exercise)))

  const rationale: string[] = []
  const focusLabel = FOCUS_OPTIONS[focus]
  rationale.push(`Divisão ABCD em sequência, seis sessões por semana. O Treino A é dedicado exclusivamente a ${focusLabel.toLowerCase()}, o foco deste protocolo.`)
  rationale.push(ctx.backPain
    ? 'Todos os exercícios são em máquinas ou polias com o tronco apoiado, para poupar a coluna. Nenhum exercício com barra livre sobre as costas.'
    : 'Prioridade para máquinas e polias, com progressão de carga registrada série a série.')
  rationale.push('Séries em pirâmide crescente nas semanas de choque: a carga sobe e as repetições caem, como nos protocolos em que você mais evoluiu.')
  if (ctx.returning && number === 1) rationale.push('Como você está voltando de alguns meses parado, a primeira semana é de readaptação: menos séries e cargas submáximas para tendões e articulações se reacostumarem.')

  const slots = split(focus)
  const codes = ['A', 'B', 'C', 'D']
  const workouts: PlanWorkout[] = []
  const chosenAll = new Set<string>()
  for (let w = 0; w < 4; w++) {
    const items: PlanItem[] = []
    const groups: string[] = []
    for (const slot of slots[w]) {
      groups.push(slot.group)
      const picked = pick(slot, maxSpine, banned, verdicts, usedBefore, chosenAll)
      const bonus = !lowAdherence && (groupGain.get(slot.group) ?? 0) >= 5 && (!report || report.avgBackPain < 3)
      let lastIsolation: Exercise | null = null
      for (const e of picked) if (!e.compound) lastIsolation = e
      let restPauseGiven = false
      picked.forEach((e, i) => {
        let sets = slot.sets[i]
        if (bonus && i === 0) sets = Math.min(5, sets + 1)
        let technique: string | null = null
        if (e.compound && !restPauseGiven && !(slot.group === 'QUADRICEPS' && ctx.kneePain)) { technique = 'REST_PAUSE'; restPauseGiven = true }
        else if (e === lastIsolation && !(i === 0 && picked.length > 1)) technique = 'DROP_SET'
        items.push({ exercise: e.code, sets, technique })
        chosenAll.add(e.code)
      })
      if (bonus) rationale.push(`${groupLabel(slot.group)} respondeu bem no protocolo anterior (+${(groupGain.get(slot.group) ?? 0).toFixed(1).replace('.', ',')}% de força): ganhou uma série a mais no exercício principal.`)
    }
    const legDay = groups.includes('QUADRICEPS') || groups.includes('POSTERIORES')
    if (w === 0 || w === 3) {
      for (const c of w === 0 ? ['prancha', 'pallof'] : ['dead_bug', 'abdominal_maquina']) items.push({ exercise: c, sets: 3, technique: null })
      groups.push('CORE')
    }
    let title = groups.filter((g) => g !== 'CORE').map(groupLabel).join(', ')
    if (w === 0) title = `${focusLabel} (dia dedicado)`
    workouts.push({
      code: codes[w], title, groups, warmup: warmup(legDay, ctx), items,
      cardio: legDay ? null : '15 a 20 minutos de bicicleta ou elíptico em ritmo leve (115 a 130 bpm) depois do treino. Opcional nos dias de muito cansaço.',
    })
  }

  if (report) {
    const kept = [...verdicts].filter(([code, v]) => v === 'RESPONDEU' && chosenAll.has(code)).length
    const swapped = [...verdicts].filter(([code, v]) => v === 'ESTAGNOU' && !chosenAll.has(code)).length
    if (kept > 0) rationale.push(`${kept} exercício(s) que mais geraram ganho no protocolo anterior foram mantidos.`)
    if (swapped > 0) rationale.push(`${swapped} exercício(s) estagnado(s) foram trocados por variações do mesmo grupo muscular.`)
    if (banned.size > 0) rationale.push('Exercícios associados a dor na coluna foram substituídos por opções com o tronco apoiado.')
    if (lowAdherence) rationale.push('O volume foi mantido, sem séries extras, até a adesão passar de 70%.')
  }

  const phases: PhaseCode[] = ctx.returning && number === 1
    ? ['READAPT', 'BASE', 'CHOQUE1', 'CHOQUE2', 'CHOQUE3', 'DELOAD']
    : ['BASE', 'CHOQUE1', 'CHOQUE2', 'CHOQUE3', 'DELOAD']
  return { phases, workouts, rationale }
}

/** Escolhe os exercícios de um grupo: primeiro os que responderam, depois novidades, por último os estagnados. */
function pick(slot: Slot, maxSpine: number, banned: Set<string>, verdicts: Map<string, string>, usedBefore: Set<string>, chosenAll: Set<string>): Exercise[] {
  const catalogOrder = ofGroup(slot.group).filter((e) => e.spine <= maxSpine && !banned.has(e.code) && !chosenAll.has(e.code))
  const candidates = [...catalogOrder].sort((a, b) => rank(a, verdicts, usedBefore) - rank(b, verdicts, usedBefore) || catalogOrder.indexOf(a) - catalogOrder.indexOf(b))
  const picked = candidates.slice(0, Math.min(slot.sets.length, candidates.length))
  // Multiarticulares primeiro; no quadríceps a extensora abre o treino como pré-ativação que poupa os joelhos
  picked.sort((a, b) => (a.compound ? 0 : 1) - (b.compound ? 0 : 1) || catalogOrder.indexOf(a) - catalogOrder.indexOf(b))
  if (slot.group === 'QUADRICEPS') {
    const i = picked.findIndex((e) => e.code === 'extensora')
    if (i >= 0) picked.unshift(...picked.splice(i, 1))
  }
  return picked
}

function rank(e: Exercise, verdicts: Map<string, string>, usedBefore: Set<string>): number {
  const v = verdicts.get(e.code)
  if (v === 'RESPONDEU') return 0
  if (v === 'ESTAGNOU') return 4
  if (verdicts.size === 0) return 1               // primeiro protocolo: ordem do catálogo
  if (v === 'ESTAVEL' && e.compound) return 1      // multiarticular estável segue para dar continuidade
  if (!usedBefore.has(e.code)) return 2            // variação nova
  return 3                                         // isolado estável: roda para variar o estímulo
}

function warmup(legDay: boolean, ctx: Context): string[] {
  const w = ['5 minutos de bicicleta ou esteira em ritmo leve.']
  if (ctx.backPain) w.push('Gato-camelo: 10 repetições lentas. Bird-dog: 2 séries de 8 por lado.')
  if (legDay) {
    w.push('Mobilidade de tornozelo e quadril: 10 repetições por lado.')
    w.push('Ponte de glúteos no solo: 2 séries de 12.')
  } else {
    w.push('Rotação externa de ombro na polia: 2 séries de 15 com carga leve.')
    w.push('Retração escapular na polia ou elástico: 2 séries de 15.')
  }
  w.push('No primeiro exercício, 2 séries de aquecimento: 12 repetições com metade da carga e 8 com 70%.')
  return w
}

const PYRAMID_1 = ['12-15', '10-12', '8-10', '8-10', '8-10']
const PYRAMID_2 = ['10-12', '8-10', '6-8', '6-8', '6-8']

/** Prescrição de séries, repetições, cadência e descanso de um item para a fase da semana. */
export function prescribe(item: PlanItem, phase: PhaseCode, e1rm: number | null): Rx {
  const ex = exercise(item.exercise)
  const core = ex.group === 'CORE'
  const choque = phase === 'CHOQUE1' || phase === 'CHOQUE2' || phase === 'CHOQUE3'
  const n = phase === 'READAPT' ? Math.max(2, item.sets - 2) : phase === 'BASE' ? Math.max(2, item.sets - 1) : phase === 'DELOAD' ? 2 : item.sets
  const sets: SetRx[] = []
  for (let i = 0; i < n; i++) {
    let reps: string
    if (ex.code === 'prancha') reps = '30-45'
    else if (core) reps = '12-15'
    else if (phase === 'READAPT' || phase === 'DELOAD') reps = '12-15'
    else if (phase === 'BASE') reps = '10-12'
    else if (phase === 'CHOQUE1') reps = PYRAMID_1[i]
    else reps = ex.compound ? PYRAMID_2[i] : PYRAMID_1[i]
    const [lo, hi] = reps.split('-').map(Number)
    const technique = i === n - 1 && item.technique && (phase === 'CHOQUE2' || phase === 'CHOQUE3') ? item.technique : null
    let kg: number | null = null
    if (e1rm != null && !core) {
      // Carga para o meio da faixa de repetições, a partir da melhor série da última sessão.
      // Quem bate o topo da faixa recebe mais carga na sessão seguinte; quem fica abaixo, menos.
      let w = e1rm / (1 + (lo + hi) / 2 / 30)
      if (phase === 'DELOAD') w *= 0.8
      kg = Math.round(w)
    }
    sets.push({ n: i + 1, reps, repLow: lo, repHigh: hi, technique, suggestedKg: kg })
  }
  const restSec = core ? 45 : ex.compound ? (choque ? 150 : phase === 'BASE' ? 120 : 90) : choque ? 90 : phase === 'BASE' ? 75 : 60
  const cadence = ex.code === 'prancha' ? 'ISO' : ex.compound ? '3010' : '3011'
  return { sets, cadence, restSec, rir: PHASES[phase].rir }
}
