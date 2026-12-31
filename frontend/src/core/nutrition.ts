// Motor de nutrição: calcula metas e monta o cardápio diário com alimentos comuns no Nordeste, todos sem lactose.
// As porções são ajustadas para bater as metas de proteína, carboidrato e gordura.
import { ALMOCO, CEIA, Food, FOODS, JANTAR, LANCHE, MealOption, POS, PRE } from './foods'

export interface NutritionInput {
  sex: string; age: number; heightCm: number; weightKg: number; jobActivity: string | null | undefined; trainingDays: number
  trainingStart: string; trainingEnd: string; kcalAdjust: number; lactoseIntolerant: boolean; hasMedicalFlags: boolean
}
export interface Targets { bmr: number; maintenance: number; kcal: number; protein: number; carbs: number; fat: number; waterL: number; notes: string[] }
export interface Line { food: string; name: string; grams: number; qty: string; kcal: number; p: number; c: number; f: number }
export interface Meal { time: string; name: string; option: string; items: Line[]; kcal: number; p: number; c: number; f: number; note: string | null }
export interface DayMenu { date: string; meals: Meal[]; kcal: number; p: number; c: number; f: number; targets: Targets }
export interface Supplement { name: string; dose: string; when: string; why: string; level: string }
export interface ShoppingItem { name: string; qty: string; section: string }
export interface FoodView extends Omit<Food, 'section'> { category: string }

const BY_CODE = new Map(FOODS.map((f) => [f.code, f]))
export const findFood = (code: string | null | undefined) => (code ? BY_CODE.get(code) ?? null : null)

const FRUITS = ['banana', 'mamao', 'manga', 'goiaba', 'abacaxi', 'laranja', 'melancia']

export function categoryOf(kcal: number, p: number, c: number, f: number): string {
  void c
  if (kcal <= 0) return 'OUTRO'
  if (f * 9 >= kcal * 0.5) return 'GORDURA'
  if (p * 4 >= kcal * 0.4) return 'PROTEINA'
  return 'CARBOIDRATO'
}

/** Categoria pelo papel do alimento na dieta: grupo próprio para frutas, vegetais e laticínios; senão, o macronutriente dominante. */
export function category(code: string | null | undefined): string {
  const fd = findFood(code)
  if (!fd) return 'OUTRO'
  if (FRUITS.includes(fd.code)) return 'FRUTA'
  if (fd.code === 'salada' || fd.code === 'legumes') return 'VEGETAL'
  if (fd.code === 'leite' || fd.code === 'iogurte') return 'LATICINIO'
  return categoryOf(fd.kcal, fd.p, fd.c, fd.f)
}

export const foodCatalog = (): FoodView[] =>
  FOODS.map((f) => ({ code: f.code, name: f.name, kcal: f.kcal, p: f.p, c: f.c, f: f.f, unit: f.unit, unitG: f.unitG, category: category(f.code) }))

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const r1 = (v: number) => Math.round(v * 10) / 10
const comma1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',')
const epochDay = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86400000)
const mod = (a: number, n: number) => ((a % n) + n) % n
const shiftTime = (hhmm: string, minutes: number) => {
  const [h, m] = hhmm.split(':').map(Number)
  const t = mod(h * 60 + m + minutes, 1440)
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
export const addDaysIso = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)

export function targets(input: NutritionInput): Targets {
  const bmr = 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.age + (input.sex === 'F' ? -161 : 5)
  let factor = input.jobActivity === 'ATIVO' ? 1.8 : input.jobActivity === 'MODERADO' ? 1.7 : 1.55
  if (input.trainingDays <= 3) factor -= 0.15
  const maintenance = Math.round((bmr * factor) / 10) * 10
  const kcal = Math.round((maintenance * 1.1) / 50) * 50 + input.kcalAdjust
  const protein = Math.round(input.weightKg * 2.0)
  const fat = Math.round(input.weightKg * 0.9)
  const carbs = Math.max(150, Math.trunc((kcal - protein * 4 - fat * 9) / 4))
  const waterL = Math.round(input.weightKg * 0.04 * 10) / 10
  const notes = [
    'Superávit de cerca de 10% sobre a manutenção: o suficiente para ganhar massa magra de forma rápida sem acumular gordura em excesso.',
    `Meta de ganho: 0,25% a 0,5% do peso por semana (${(input.weightKg * 2.5).toFixed(0)} a ${(input.weightKg * 5).toFixed(0)} g). Acima disso o excedente tende a virar gordura.`,
    'Proteína em 2 g por kg de peso, distribuída em 5 a 6 refeições.',
  ]
  if (input.kcalAdjust !== 0) notes.push(`Ajuste automático de ${input.kcalAdjust > 0 ? '+' : ''}${input.kcalAdjust} kcal aplicado com base na sua evolução de peso.`)
  if (input.lactoseIntolerant) notes.push('Cardápio sem lactose: leite e iogurte sempre na versão zero lactose, e whey na versão isolada.')
  return { bmr: Math.round(bmr), maintenance, kcal, protein, carbs, fat, waterL, notes }
}

type Slot = { time: string; name: string; options: MealOption[]; note: string | null }

export function menu(date: string, input: NutritionInput): DayMenu {
  const t = targets(input)
  const seed = epochDay(date)
  const morning = input.trainingStart < '10:00'
  const pre = shiftTime(input.trainingStart, -45)
  const pos = shiftTime(input.trainingEnd, 30)
  const slots: Slot[] = morning ? [
    { time: pre, name: 'Pré-treino', options: PRE, note: 'Refeição leve e de digestão rápida, 45 minutos antes do treino.' },
    { time: pos, name: 'Pós-treino', options: POS, note: 'Até 1 hora depois do treino. É o café da manhã reforçado do dia.' },
    { time: '12:30', name: 'Almoço', options: ALMOCO, note: null },
    { time: '16:00', name: 'Lanche da tarde', options: LANCHE, note: null },
    { time: '19:30', name: 'Jantar', options: JANTAR, note: null },
    { time: '21:30', name: 'Ceia', options: CEIA, note: 'Proteína e gordura boa antes de dormir ajudam na recuperação.' },
  ] : [
    { time: '07:00', name: 'Café da manhã', options: POS, note: null },
    { time: '10:00', name: 'Lanche da manhã', options: CEIA, note: null },
    { time: '12:30', name: 'Almoço', options: ALMOCO, note: null },
    { time: pre, name: 'Pré-treino', options: PRE, note: 'Refeição leve, 45 minutos antes do treino.' },
    { time: pos, name: 'Pós-treino', options: JANTAR, note: 'Até 1 hora depois do treino.' },
    { time: '21:30', name: 'Ceia', options: LANCHE, note: null },
  ]
  const chosen = slots.map((slot, i) => slot.options[mod(seed + i * 2, slot.options.length)])

  // Escalas por papel para bater as metas do dia
  let pFix = 0, pVar = 0, cFix = 0, cVar = 0, fFix = 0, fVar = 0
  for (const o of chosen) for (const i of o.items) {
    const fd = BY_CODE.get(i.food)!
    if (i.role === 'P') pVar += (fd.p * i.grams) / 100; else pFix += (fd.p * i.grams) / 100
  }
  const ps = clamp((t.protein - pFix) / pVar, 0.6, 1.8)
  for (const o of chosen) for (const i of o.items) {
    const fd = BY_CODE.get(i.food)!
    const g = i.grams * (i.role === 'P' ? ps : 1)
    if (i.role === 'C') cVar += (fd.c * g) / 100; else cFix += (fd.c * g) / 100
  }
  const cs = clamp((t.carbs - cFix) / cVar, 0.4, 2.6)
  for (const o of chosen) for (const i of o.items) {
    const fd = BY_CODE.get(i.food)!
    const g = i.grams * (i.role === 'P' ? ps : i.role === 'C' ? cs : 1)
    if (i.role === 'F') fVar += (fd.f * g) / 100; else fFix += (fd.f * g) / 100
  }
  const fs = fVar > 0 ? clamp((t.fat - fFix) / fVar, 0.3, 2.5) : 1
  const first = build(date, t, slots, chosen, ps, cs, fs)
  // Segunda passada: fecha a diferença de calorias que sobra após o arredondamento das porções
  const gap = t.kcal - first.kcal
  if (Math.abs(gap) < 60 || cVar <= 0) return first
  const cs2 = clamp(cs * (1 + gap / 4 / (cVar * cs)), 0.4, 2.6)
  return build(date, t, slots, chosen, ps, cs2, fs)
}

function build(date: string, t: Targets, slots: Slot[], chosen: MealOption[], ps: number, cs: number, fs: number): DayMenu {
  const meals: Meal[] = []
  let tk = 0, tp = 0, tc = 0, tf = 0
  slots.forEach((slot, m) => {
    const lines: Line[] = []
    let mk = 0, mp = 0, mc = 0, mf = 0
    for (const i of chosen[m].items) {
      const fd = BY_CODE.get(i.food)!
      const g = roundPortion(fd, i.grams * (i.role === 'P' ? ps : i.role === 'C' ? cs : i.role === 'F' ? fs : 1))
      const k = (fd.kcal * g) / 100, p = (fd.p * g) / 100, c = (fd.c * g) / 100, f = (fd.f * g) / 100
      lines.push({ food: fd.code, name: fd.name, grams: g, qty: qty(fd, g), kcal: Math.round(k), p: r1(p), c: r1(c), f: r1(f) })
      mk += k; mp += p; mc += c; mf += f
    }
    meals.push({ time: slot.time, name: slot.name, option: chosen[m].name, items: lines, kcal: Math.round(mk), p: Math.round(mp), c: Math.round(mc), f: Math.round(mf), note: slot.note })
    tk += mk; tp += mp; tc += mc; tf += mf
  })
  return { date, meals, kcal: Math.round(tk), p: Math.round(tp), c: Math.round(tc), f: Math.round(tf), targets: t }
}

/** Lista de compras para os próximos 7 dias de cardápio. */
export function shopping(from: string, input: NutritionInput): ShoppingItem[] {
  const grams = new Map<string, number>()
  for (let d = 0; d < 7; d++) for (const m of menu(addDaysIso(from, d), input).meals) for (const l of m.items) grams.set(l.food, (grams.get(l.food) ?? 0) + l.grams)
  const out: ShoppingItem[] = []
  for (const fd of FOODS) {
    const g = grams.get(fd.code)
    if (g == null) continue
    let q: string
    if (fd.code === 'ovo') q = `${Math.round(g / 50)} unidades`
    else if (['pao', 'banana', 'banana_terra', 'laranja', 'goiaba', 'manga'].includes(fd.code)) q = `${Math.round(g / fd.unitG)} unidades`
    else if (fd.code === 'atum') q = `${Math.round(g / 120)} latas`
    else if (fd.code === 'leite') q = `${comma1(g / 1000)} L`
    else q = g >= 1000 ? `${comma1(g / 1000)} kg` : `${Math.round(g / 10) * 10} g`
    let suffix = ''
    if (fd.code === 'arroz') suffix = ` (cerca de ${Math.round(g / 2.6 / 10) * 10} g cru)`
    else if (fd.code === 'feijao' || fd.code === 'feijao_corda') suffix = ` (cerca de ${Math.round(g / 2.5 / 10) * 10} g cru)`
    else if (fd.code === 'cuscuz') suffix = ` (cerca de ${Math.round(g / 2.3 / 10) * 10} g de flocão)`
    else if (['frango', 'patinho', 'tilapia', 'carne_sol'].includes(fd.code)) suffix = ` (cerca de ${comma1(g / 0.72 / 1000)} kg cru)`
    out.push({ name: fd.name, qty: q + suffix, section: fd.section })
  }
  return out
}

export function supplements(input: NutritionInput): Supplement[] {
  const caffeine = Math.round((input.weightKg * 3) / 50) * 50
  return [
    { name: 'Creatina monohidratada', dose: '5 g por dia', when: 'Todos os dias, em qualquer horário. Pode ir na vitamina do pós-treino.',
      why: 'O suplemento com mais evidência para ganho de força e massa magra. Não precisa de fase de saturação nem de pausas. Beba bastante água.', level: 'Essencial' },
    { name: `Whey protein isolado${input.lactoseIntolerant ? ' (zero lactose)' : ''}`, dose: '30 a 35 g', when: 'No pós-treino e, se faltar proteína no dia, no lanche da tarde.',
      why: 'Praticidade para fechar a meta de proteína. O isolado tem lactose praticamente zero; se ainda assim incomodar, use proteína de carne, de arroz ou de ervilha.', level: 'Essencial' },
    { name: 'Cafeína', dose: `${caffeine} mg (ou 2 xícaras de café forte)`, when: '30 a 45 minutos antes do treino. Evite depois das 14h para não prejudicar o sono.',
      why: `Aumenta disposição e desempenho nas séries pesadas.${input.hasMedicalFlags ? ' Como você informou medicação ou condição de saúde, confirme com seu médico antes de usar.' : ''}`, level: 'Recomendado' },
    { name: 'Ômega-3', dose: '1 a 2 g de EPA + DHA por dia', when: 'Junto ao almoço ou jantar.',
      why: 'Apoio à saúde cardiovascular e articular. Dispensável se você come peixe gordo, como sardinha, duas ou mais vezes por semana.', level: 'Opcional' },
    { name: 'Vitamina D3', dose: 'Conforme exame de sangue', when: 'Junto a uma refeição com gordura.',
      why: 'Só vale suplementar se o exame de 25-OH vitamina D indicar nível baixo. Peça ao médico no próximo check-up.', level: 'Sob exame' },
    { name: 'Hipercalórico ou maltodextrina', dose: 'Só se necessário', when: 'No pós-treino.',
      why: 'Use apenas se não conseguir comer todo o cardápio. Comida de verdade vem primeiro. Muitos hipercalóricos têm lactose: confira o rótulo.', level: 'Situacional' },
  ]
}

function roundPortion(fd: Food, g: number): number {
  if (fd.code === 'whey') return Math.max(1, Math.round(g / 15)) * 15
  if (['ovo', 'pao', 'banana', 'banana_terra', 'laranja', 'goiaba'].includes(fd.code)) return Math.max(1, Math.round(g / fd.unitG)) * fd.unitG
  return g > 60 ? Math.round(g / 10) * 10 : Math.max(5, Math.round(g / 5) * 5)
}

function qty(fd: Food, g: number): string {
  const units = g / fd.unitG
  const u = Math.abs(units - Math.round(units)) < 0.15 ? String(Math.round(units)) : comma1(units)
  return `${Math.round(g)}${fd.code === 'leite' ? ' ml' : ' g'} (${u} ${units >= 1.5 ? plural(fd.unit) : fd.unit})`
}

/** Plural simples da medida caseira: flexiona as palavras antes de " de ". */
function plural(unit: string): string {
  const cut = unit.indexOf(' de ')
  const head = cut < 0 ? unit : unit.slice(0, cut), tail = cut < 0 ? '' : unit.slice(cut)
  return head.split(' ').map((w) => (w.endsWith('r') ? `${w}es` : `${w}s`)).join(' ') + tail
}
