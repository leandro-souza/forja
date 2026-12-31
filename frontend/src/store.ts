// Armazenamento do Forja. Os dados ficam no banco de dados do próprio aplicativo no Claude
// (um documento por item), com uma cópia em memória para as telas lerem sem espera.
// Sem acesso ao banco (página aberta fora do Claude), os dados ficam só neste aparelho.
import type { Report } from './core/analysis'
import type { FoodItem } from './core/diary'
import type { ProtocolPlan } from './core/engine'
import type { HealthDay } from './core/recovery'

export interface StoredProfile {
  name?: string; birthDate?: string | null; sex?: string; heightCm?: number | null; weightKg?: number | null; goal?: string; trainingDays?: number
  trainingStart?: string; trainingEnd?: string; jobActivity?: string; monthsOff?: number | null; backPain?: boolean; kneePain?: boolean
  machinesOnly?: boolean; lactoseIntolerant?: boolean; restrictions?: string; surgeries?: string; medications?: string; conditions?: string
  sleepHours?: number | null; gym?: string; parqAlert?: boolean; notes?: string; kcalAdjust?: number; updatedAt?: string
  sleepGoalMin?: number | null; wakeTime?: string | null
}
export interface StoredMeasurement {
  id: number; date: string; weightKg?: number | null; bodyFatPct?: number | null; chest?: number | null; shoulders?: number | null
  arm?: number | null; waist?: number | null; hip?: number | null; thigh?: number | null; calf?: number | null; notes?: string | null
}
export interface StoredProtocol { id: number; number: number; focus: string; startDate: string; endDate: string | null; status: string; plan: ProtocolPlan; report: Report | null }
export interface StoredSet { exercise: string; setNumber: number; weight: number; reps: number; rpe: number | null }
export interface StoredSession {
  id: number; protocolId: number; workoutCode: string; date: string; week: number; backPain: number; energy: number | null
  durationMin: number | null; notes: string | null; sets: StoredSet[]
}
export interface StoredMeal {
  id: number; date: string; mealName: string; mealTime: string | null; source: string | null; thumb: string | null; note: string | null
  items: FoodItem[]; createdAt: string
}
export interface Data { profile: StoredProfile | null; measurements: StoredMeasurement[]; protocols: StoredProtocol[]; sessions: StoredSession[]; meals: StoredMeal[]; health: HealthDay[] }
export type ListName = 'measurements' | 'protocols' | 'sessions' | 'meals' | 'health'
export const LISTS: ListName[] = ['measurements', 'protocols', 'sessions', 'meals', 'health']

export class StoreError extends Error {}

const LOCAL_KEY = 'forja.dados.v1'
const OFFLINE = 'Não foi possível carregar seus dados agora. Confira a internet e tente de novo.'
const SAVE_FAILED = 'Não foi possível salvar agora. Confira a internet e tente de novo.'

let db: any = null
let mode: 'cloud' | 'local' | null = null
const data: Data = { profile: null, measurements: [], protocols: [], sessions: [], meals: [], health: [] }
let lastId = 0

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))

function within<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new StoreError(message)), ms)
    promise.then((v) => { clearTimeout(timer); resolve(v) }, (e) => { clearTimeout(timer); reject(e) })
  })
}

/** Identificador numérico novo, sempre maior que os já usados. */
export function nextId(): number {
  lastId = Math.max(Date.now(), lastId + 1)
  return lastId
}

export const storeMode = () => mode
export const get = (): Data => data

function saveLocal() {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(data)) } catch { /* armazenamento indisponível: segue só em memória */ }
}

function noteIds() {
  for (const list of LISTS) if (list !== 'health') for (const row of data[list]) lastId = Math.max(lastId, row.id)
}

/** Carrega tudo para a memória. Pode ser chamado de novo após uma falha. */
export async function boot(): Promise<void> {
  const claude = (window as any).claude
  const useLocal = () => {
    mode = 'local'
    try {
      const saved = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null')
      if (saved) Object.assign(data, { profile: saved.profile ?? null, measurements: saved.measurements ?? [], protocols: saved.protocols ?? [], sessions: saved.sessions ?? [], meals: saved.meals ?? [], health: saved.health ?? [] })
    } catch { /* sem dados locais */ }
    noteIds()
  }
  if (!claude?.use) return useLocal()
  db = await within(claude.use('db'), 30000, OFFLINE)
  if (!db) return useLocal()
  const read = Promise.all([db.doc('profile/main').get(), ...LISTS.map((l) => db.collection(l).get())])
  let snaps: any[]
  try {
    snaps = await within(read, 12000, OFFLINE)
  } catch (e) {
    throw e instanceof StoreError ? e : new StoreError(OFFLINE)
  }
  const [profileSnap, ...listSnaps] = snaps
  // Resposta vinda só do cache local e vazia não prova que não há nada salvo: melhor pedir nova tentativa
  // do que mostrar a avaliação inicial para quem já tem histórico.
  if (!profileSnap.exists && profileSnap.metadata?.fromCache) throw new StoreError(OFFLINE)
  data.profile = profileSnap.exists ? clone(profileSnap.data()) : null
  LISTS.forEach((l, i) => { (data as any)[l] = (listSnaps[i].docs || []).filter((d: any) => d.exists !== false).map((d: any) => clone(d.data())) })
  mode = 'cloud'
  noteIds()
}

async function write(op: () => Promise<unknown>) {
  if (mode !== 'cloud') return
  try {
    await within(op(), 20000, SAVE_FAILED)
  } catch (e: any) {
    throw new StoreError(e instanceof StoreError ? e.message : SAVE_FAILED)
  }
}

export async function saveProfile(p: StoredProfile) {
  await write(() => db.doc('profile/main').set(p))
  data.profile = clone(p)
  saveLocal()
}

/** Grava (cria ou substitui) um item de uma lista. */
export async function put<K extends ListName>(list: K, row: Data[K][number]) {
  await write(() => db.doc(`${list}/${row.id}`).set(row))
  const rows = data[list] as { id: number }[]
  const i = rows.findIndex((r) => r.id === row.id)
  if (i >= 0) rows[i] = clone(row)
  else rows.push(clone(row))
  saveLocal()
}

export async function remove(list: ListName, id: number) {
  await write(() => db.doc(`${list}/${id}`).delete())
  const rows = data[list] as { id: number }[]
  const i = rows.findIndex((r) => r.id === id)
  if (i >= 0) rows.splice(i, 1)
  saveLocal()
}

/** Substitui todos os dados pelos de uma cópia de segurança. Grava primeiro o conteúdo novo e só depois apaga o que sobrou. */
export async function replaceAll(next: Data, onProgress?: (done: number, total: number) => void) {
  const jobs: (() => Promise<unknown>)[] = []
  if (mode === 'cloud') {
    if (next.profile) jobs.push(() => db.doc('profile/main').set(next.profile))
    else if (data.profile) jobs.push(() => db.doc('profile/main').delete())
    for (const list of LISTS) {
      const keep = new Set(next[list].map((r) => r.id))
      for (const row of next[list]) jobs.push(() => db.doc(`${list}/${row.id}`).set(row))
      for (const row of data[list]) if (!keep.has(row.id)) jobs.push(() => db.doc(`${list}/${row.id}`).delete())
    }
    let done = 0
    let cursor = 0
    const worker = async () => {
      while (cursor < jobs.length) {
        const job = jobs[cursor++]
        await write(job)
        onProgress?.(++done, jobs.length)
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()])
  }
  Object.assign(data, clone(next))
  noteIds()
  saveLocal()
}
