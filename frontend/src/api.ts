// Acesso aos dados do Forja e tipos compartilhados entre as telas.

export interface Exercise { code: string; name: string; group: string; groupLabel: string; img: string; compound: boolean; cue: string }
export interface SetRx { n: number; reps: string; repLow: number; repHigh: number; technique: string | null; suggestedKg: number | null }
export interface Rx { sets: SetRx[]; cadence: string; restSec: number; rir: number }
export interface WeekPlan { week: number; phase: string; scheme: string; technique: string | null }
export interface Item { exercise: Exercise; technique: string | null; rx: Rx; last: { weight: number; reps: number }[]; alternatives: Exercise[]; weeks: WeekPlan[] }
export interface Workout { code: string; title: string; warmup: string[]; cardio: string | null; totalSets: number; lastDone: string | null; items: Item[] }
export interface PhaseView { code: string; label: string; guidance: string; rir: number }
export interface ProtocolView {
  id: number; number: number; focus: string; focusLabel: string; startDate: string; weeks: number; week: number; phase: PhaseView
  phases: PhaseView[]; sessionsDone: number; sessionsTotal: number; nextWorkout: string; finished: boolean; rationale: string[]
}
export interface TrainView { protocol: ProtocolView; workouts: Workout[] }
export interface Measurement {
  id?: number; date: string; weightKg?: number | null; bodyFatPct?: number | null; chest?: number | null; shoulders?: number | null
  arm?: number | null; waist?: number | null; hip?: number | null; thigh?: number | null; calf?: number | null; notes?: string | null
}
export interface Profile {
  name?: string; birthDate?: string | null; sex?: string; heightCm?: number | null; weightKg?: number | null; goal?: string; trainingDays?: number
  trainingStart?: string; trainingEnd?: string; jobActivity?: string; monthsOff?: number | null; backPain?: boolean; kneePain?: boolean
  machinesOnly?: boolean; lactoseIntolerant?: boolean; restrictions?: string; surgeries?: string; medications?: string; conditions?: string
  sleepHours?: number | null; gym?: string; parqAlert?: boolean; notes?: string; kcalAdjust?: number
}

import { ApiError, localApi } from './localApi'
import * as store from './store'

export { ApiError }

/** Nome informado na avaliação, usado na saudação. */
export const session = { name: () => store.get().profile?.name || '' }

/** Mesma assinatura da antiga chamada ao servidor; agora tudo é resolvido no próprio aplicativo. */
export async function api<T = any>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  return (await localApi(path, options.method || 'GET', options.body)) as T
}

export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' }) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', opts).replace('.', '')

export const fmtNum = (n: number | null | undefined, digits = 1) =>
  n == null ? '' : n.toLocaleString('pt-BR', { maximumFractionDigits: digits })

export const TECHNIQUES: Record<string, { label: string; how: string }> = {
  REST_PAUSE: { label: 'Rest-pause', how: 'Ao terminar a série, descanse 20 segundos e faça mais repetições com a mesma carga até quase falhar. Repita mais uma vez.' },
  DROP_SET: { label: 'Drop-set', how: 'Ao terminar a série, reduza a carga em 30% e continue sem descanso. Reduza mais 20% e vá até quase falhar.' },
}
