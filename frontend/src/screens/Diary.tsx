import { useEffect, useMemo, useRef, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { addDays, api, fmtDate, today } from '../api'
import { shrink, takePendingPhoto } from '../capture'
import { Button, Card, Confirm, inputClass, Loading, LoadError, Notice, Sheet, useLoad } from '../ui'

type Totals = { kcal: number; p: number; c: number; f: number }
type FoodItem = { food: string | null; name: string; grams: number; unit: string; kcal: number; p: number; c: number; f: number; category: string; confidence: number | null; confirmed: boolean }
type Logged = { id: number; mealName: string; mealTime: string | null; source: string | null; thumb: string | null; note: string | null; items: FoodItem[]; totals: Totals }
type MealView = {
  name: string; time: string | null; option: string; planned: boolean; plan: Totals; planItems: any[]; consumed: Totals | null; adjusted: Totals | null
  logs: Logged[]; matches: { planned: string; status: string; by: string | null }[]; extras: string[]
}
type DayView = { date: string; target: Totals; consumed: Totals; remaining: Totals; meals: MealView[]; byCategory: Record<string, number>; tips: string[]; mealsLogged: number; mealsPlanned: number }
type CatalogFood = { code: string; name: string; kcal: number; p: number; c: number; f: number; unit: string; unitG: number; category: string }
type Review = { id?: number; mealName: string; source: string; thumb: string | null; description: string; items: FoodItem[]; analyzing: boolean; error: string | null }

const CATEGORY: Record<string, { label: string; color: string }> = {
  PROTEINA: { label: 'Proteína', color: '#ffb020' }, CARBOIDRATO: { label: 'Carboidrato', color: '#3dd6b0' }, GORDURA: { label: 'Gordura', color: '#ff7a66' },
  FRUTA: { label: 'Fruta', color: '#c9a6ff' }, VEGETAL: { label: 'Vegetal', color: '#8fd16a' }, LATICINIO: { label: 'Laticínio', color: '#e8eef6' },
  BEBIDA: { label: 'Bebida', color: '#6fb7ff' }, OUTRO: { label: 'Outro', color: '#9db0ca' },
}
const cat = (code: string) => CATEGORY[code] || CATEGORY.OUTRO
const r1 = (n: number) => Math.round(n * 10) / 10
const sum = (items: FoodItem[]): Totals => {
  const t = items.filter((i) => i.confirmed).reduce((a, i) => ({ kcal: a.kcal + i.kcal, p: a.p + i.p, c: a.c + i.c, f: a.f + i.f }), { kcal: 0, p: 0, c: 0, f: 0 })
  return { kcal: Math.round(t.kcal), p: Math.round(t.p), c: Math.round(t.c), f: Math.round(t.f) }
}
const rescale = (i: FoodItem, grams: number): FoodItem => {
  const k = i.grams > 0 ? grams / i.grams : 0
  return { ...i, grams, kcal: r1(i.kcal * k), p: r1(i.p * k), c: r1(i.c * k), f: r1(i.f * k) }
}
const nowTime = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }

/** Barras de consumido contra planejado, com a marca do planejado sobre a trilha. */
export function Compare({ consumed, plan, mark = 'o planejado' }: { consumed: Totals; plan: Totals; mark?: string }) {
  const rows: [string, number, number, string][] = [
    ['Calorias', consumed.kcal, plan.kcal, 'kcal'], ['Proteína', consumed.p, plan.p, 'g'], ['Carboidrato', consumed.c, plan.c, 'g'], ['Gordura', consumed.f, plan.f, 'g'],
  ]
  return (
    <div className="space-y-2.5">
      {rows.map(([label, got, want, unit]) => {
        const scale = Math.max(got, want, 1) * 1.08
        const diff = got - want
        const within = want > 0 && Math.abs(diff) <= want * 0.1
        const tone = within ? 'bg-mint' : diff > 0 ? 'bg-flare' : 'bg-amber'
        return (
          <div key={label}>
            <div className="flex justify-between text-sm mb-1">
              <span>{label}</span>
              <span className="num">
                {got.toLocaleString('pt-BR')} <span className="text-steel font-sans font-normal text-xs">de {want.toLocaleString('pt-BR')} {unit}</span>
                {want > 0 && got > 0 && <span className={`ml-2 text-xs ${within ? 'text-mint' : diff > 0 ? 'text-flare' : 'text-amber'}`}>{diff > 0 ? '+' : ''}{diff.toLocaleString('pt-BR')}</span>}
              </span>
            </div>
            <div className="relative h-3 rounded-full bg-rail">
              <div className={`h-full rounded-full ${tone}`} style={{ width: `${(got / scale) * 100}%` }} />
              {want > 0 && <div className="absolute -top-1 -bottom-1 w-0.5 bg-chalk rounded" style={{ left: `${(want / scale) * 100}%` }}  />}
            </div>
          </div>
        )
      })}
      <p className="text-xs text-steel">A linha branca marca {mark}. Verde: dentro de 10%. Amarelo: abaixo. Vermelho: acima.</p>
    </div>
  )
}

export default function Diary() {
  const [date, setDate] = useState(today())
  const day = useLoad<DayView>(() => api(`/food/day?date=${date}`), [date])
  const week = useLoad<any[]>(() => api(`/food/week?date=${today()}`))
  const status = useLoad<{ aiEnabled: boolean }>(() => api('/food/status'))
  const catalog = useLoad<CatalogFood[]>(() => api('/food/catalog'))
  const recent = useLoad<any[]>(() => api('/food/recent'))
  const [review, setReview] = useState<Review | null>(null)
  const [describing, setDescribing] = useState<string | null>(null)
  const [describeText, setDescribeText] = useState('')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState<string | null>(null)
  const [removing, setRemoving] = useState<number | null>(null)
  const [opened, setOpened] = useState<string | null>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const targetMeal = useRef<string | null>(null)
  const ai = !!status.data?.aiEnabled
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6))

  /** Refeicao mais provavel para um registro feito agora: a pendente com horario mais proximo. */
  const guessMeal = (d: DayView | null): string => {
    if (!d) return 'Lanche extra'
    const pending = d.meals.filter((m) => m.planned && !m.consumed)
    if (pending.length === 0) return 'Lanche extra'
    if (date !== today()) return pending[0].name
    const now = new Date().getHours() * 60 + new Date().getMinutes()
    const dist = (m: MealView) => { const [h, mi] = (m.time || '12:00').split(':').map(Number); return Math.abs(h * 60 + mi - now) }
    return [...pending].sort((a, b) => dist(a) - dist(b))[0].name
  }

  const analyzePhoto = async (file: File, mealName?: string | null) => {
    const meal = mealName || guessMeal(day.data)
    setQuery('')
    setReview({ mealName: meal, source: 'FOTO', thumb: null, description: '', items: [], analyzing: true, error: null })
    try {
      const [full, thumb] = await Promise.all([shrink(file, 1280, 0.82), shrink(file, 128, 0.6)])
      setReview((r) => r && { ...r, thumb })
      const res = await api('/food/analyze', { method: 'POST', body: { image: full.split(',')[1], mediaType: 'image/jpeg', mealName: meal, date } })
      setReview((r) => r && { ...r, analyzing: false, description: res.description, items: res.items,
        error: res.items.length === 0 ? 'Nenhum alimento foi reconhecido nesta foto. Tente outra, mais de cima e com boa luz, ou adicione os itens abaixo.' : null })
    } catch (e: any) {
      setReview((r) => r && { ...r, analyzing: false, error: e.message })
    }
  }

  useEffect(() => { if (stripRef.current) stripRef.current.scrollLeft = stripRef.current.scrollWidth }, [day.data === null])

  useEffect(() => {
    if (!day.data || review) return
    const f = takePendingPhoto()
    if (f) analyzePhoto(f)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day.data])

  const pick = (ref: typeof cameraRef, mealName: string | null) => { targetMeal.current = mealName; ref.current?.click() }
  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) analyzePhoto(f, targetMeal.current)
  }

  const describe = async () => {
    const meal = describing!
    setBusy(true)
    try {
      const res = await api('/food/analyze', { method: 'POST', body: { text: describeText, mealName: meal === 'auto' ? guessMeal(day.data) : meal, date } })
      setDescribing(null)
      setDescribeText('')
      setQuery('')
      setReview({ mealName: meal === 'auto' ? guessMeal(day.data) : meal, source: 'TEXTO', thumb: null, description: res.description, items: res.items.map((i: FoodItem) => ({ ...i, confirmed: true })), analyzing: false, error: null })
    } catch (e: any) {
      setFlash(e.message)
      setDescribing(null)
    } finally { setBusy(false) }
  }

  const logPlanned = async (mealName: string) => {
    setBusy(true)
    try {
      day.setData(await api('/food/logs/planned', { method: 'POST', body: { date, mealName } }))
      setFlash(`${mealName} registrado como no cardápio.`)
      setOpened(mealName)
      week.reload()
    } catch (e: any) { setFlash(e.message) } finally { setBusy(false) }
  }

  const save = async () => {
    if (!review) return
    setBusy(true)
    const meal = day.data?.meals.find((m) => m.name === review.mealName)
    const body = { date, mealName: review.mealName, mealTime: date === today() ? nowTime() : meal?.time, source: review.source, thumb: review.thumb, note: review.description, items: review.items }
    try {
      day.setData(await api(review.id ? `/food/logs/${review.id}` : '/food/logs', { method: review.id ? 'PUT' : 'POST', body }))
      setFlash(`${review.mealName} registrado. Veja a comparação com o planejado.`)
      setOpened(review.mealName)
      setReview(null)
      week.reload()
      recent.reload()
    } catch (e: any) {
      setReview({ ...review, error: e.message })
    } finally { setBusy(false) }
  }

  const remove = async (id: number) => {
    setRemoving(null)
    try { day.setData(await api(`/food/logs/${id}`, { method: 'DELETE' })); week.reload(); recent.reload() } catch (e: any) { setFlash(e.message) }
  }

  const setItem = (index: number, patch: (i: FoodItem) => FoodItem) => setReview((r) => r && { ...r, items: r.items.map((it, j) => (j === index ? patch(it) : it)) })
  const addFromCatalog = (f: CatalogFood) => {
    const grams = f.unitG >= 40 ? f.unitG : 100
    const k = grams / 100
    setReview((r) => r && { ...r, items: [...r.items, { food: f.code, name: f.name, grams, unit: f.code === 'leite' ? 'ml' : 'g', kcal: r1(f.kcal * k), p: r1(f.p * k), c: r1(f.c * k), f: r1(f.f * k), category: f.category, confidence: 1, confirmed: true }] })
    setQuery('')
  }
  const addWithAi = async () => {
    setBusy(true)
    try {
      const res = await api('/food/analyze', { method: 'POST', body: { text: query, date } })
      setReview((r) => r && { ...r, error: res.items.length ? null : 'Não reconheci esse item. Tente descrever de outro jeito.', items: [...r.items, ...res.items.map((i: FoodItem) => ({ ...i, confirmed: true }))] })
      setQuery('')
    } catch (e: any) { setReview((r) => r && { ...r, error: e.message }) } finally { setBusy(false) }
  }

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (q.length < 2 || !catalog.data) return []
    const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    return catalog.data.filter((f) => norm(f.name).includes(norm(q))).slice(0, 5)
  }, [query, catalog.data])

  const reviewTotals = review ? sum(review.items) : null
  const reviewByCategory = useMemo(() => {
    const m: Record<string, number> = {}
    review?.items.filter((i) => i.confirmed).forEach((i) => { m[i.category] = (m[i.category] || 0) + i.kcal })
    return Object.entries(m).sort((a, b) => b[1] - a[1])
  }, [review])
  const reviewMeal = review && day.data?.meals.find((m) => m.name === review.mealName)

  if (day.loading && !day.data) return <Loading />
  if (day.error || !day.data) return <LoadError message={day.error || 'Não foi possível carregar o diário.'} onRetry={day.reload} />
  const d = day.data
  const categories = Object.entries(d.byCategory).sort((a, b) => b[1] - a[1])
  const categoryTotal = categories.reduce((n, [, v]) => n + v, 0)

  return (
    <div className="space-y-3 mt-3">
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
      <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={onFile} />

      <div ref={stripRef} className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1" role="tablist" aria-label="Dia do diário">
        {days.map((x) => (
          <button key={x} role="tab" aria-selected={x === date} onClick={() => { setDate(x); setFlash(null) }}
            className={`shrink-0 w-14 py-2 rounded-xl text-center border ${x === date ? 'border-amber bg-amber/10 text-amber' : 'border-line text-steel'}`}>
            <span className="block text-xs">{x === today() ? 'Hoje' : fmtDate(x, { weekday: 'short' })}</span>
            <span className="num text-xl">{x.slice(8)}</span>
          </button>
        ))}
      </div>

      {flash && <Notice tone="good">{flash}</Notice>}
      {status.data && !ai && <Notice tone="warn">O reconhecimento por foto não está disponível nesta visualização. Use "Comi o planejado" ou adicione os itens pela busca.</Notice>}

      <Card className="ring-1 ring-amber/50">
        <h2 className="text-2xl">Registrar refeição</h2>
        <p className="text-sm text-steel mt-1">Fotografe o prato, a embalagem ou o copo. O sistema identifica os itens, estima as quantidades e escolhe a refeição pelo horário.</p>
        <div className="grid grid-cols-2 gap-2 mt-3">
          <Button onClick={() => pick(cameraRef, null)} disabled={!ai}>Tirar foto</Button>
          <Button kind="quiet" onClick={() => pick(galleryRef, null)} disabled={!ai}>Escolher da galeria</Button>
        </div>
        <Button kind="ghost" className="w-full mt-1" onClick={() => (ai ? setDescribing('auto') : (setQuery(''), setReview({ mealName: guessMeal(d), source: 'MANUAL', thumb: null, description: '', items: [], analyzing: false, error: null })))}>
          {ai ? 'Descrever em texto o que comi' : 'Adicionar itens manualmente'}
        </Button>
      </Card>

      <Card>
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="text-2xl">Consumido no dia</h2>
          <span className="text-sm text-steel">{d.mealsLogged} de {d.mealsPlanned} refeições</span>
        </div>
        <Compare consumed={d.consumed} plan={d.target} mark="a meta do dia" />
        {categoryTotal > 0 && (
          <div className="mt-4">
            <h3 className="text-lg mb-2">Calorias por categoria</h3>
            <div className="flex h-4 rounded-full overflow-hidden gap-0.5" role="img" aria-label={categories.map(([k, v]) => `${cat(k).label} ${Math.round((v / categoryTotal) * 100)}%`).join(', ')}>
              {categories.map(([k, v]) => <div key={k} style={{ width: `${(v / categoryTotal) * 100}%`, background: cat(k).color }} />)}
            </div>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1 mt-2 text-sm">
              {categories.map(([k, v]) => (
                <li key={k} className="flex items-center gap-2">
                  <span className="size-2.5 rounded-sm shrink-0" style={{ background: cat(k).color }} />
                  <span className="flex-1">{cat(k).label}</span>
                  <span className="num">{v} kcal</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <ul className="mt-4 space-y-2 text-sm text-chalk/90">{d.tips.map((t) => <li key={t} className="bg-rail rounded-xl px-3 py-2">{t}</li>)}</ul>
      </Card>

      {d.meals.map((m) => {
        const open = opened === m.name
        return (
          <Card key={m.name}>
            <button className="w-full flex items-baseline gap-3 text-left" onClick={() => setOpened(open ? null : m.name)} aria-expanded={open}>
              <span className="num text-2xl text-amber w-14 shrink-0">{m.time || ''}</span>
              <span className="flex-1 min-w-0">
                <span className="block display text-xl">{m.name}</span>
                <span className="block text-sm text-steel truncate">{m.consumed ? m.logs.map((l) => l.items.map((i) => i.name).join(', ')).join(', ') : m.option}</span>
              </span>
              <span className="shrink-0 text-right">
                {m.consumed
                  ? <><span className="num text-lg text-mint">{m.consumed.kcal}</span><span className="text-xs text-steel"> de {m.plan.kcal} kcal</span></>
                  : <span className="text-sm text-steel">{m.plan.kcal} kcal</span>}
              </span>
            </button>

            {!m.consumed && (
              <>
                {m.adjusted && Math.abs(m.adjusted.kcal - m.plan.kcal) >= 25 && (
                  <p className="text-sm text-amber mt-2">Meta ajustada pelo que você já comeu hoje: {m.adjusted.kcal} kcal, {m.adjusted.p} g de proteína, {m.adjusted.c} g de carboidrato.</p>
                )}
                <div className="grid grid-cols-3 gap-2 mt-3">
                  <Button kind="quiet" className="px-2! text-sm!" disabled={!ai} onClick={() => pick(cameraRef, m.name)}>Foto</Button>
                  <Button kind="quiet" className="px-2! text-sm!" disabled={busy} onClick={() => logPlanned(m.name)}>Comi o planejado</Button>
                  <Button kind="quiet" className="px-2! text-sm!" onClick={() => (ai ? setDescribing(m.name) : (setQuery(''), setReview({ mealName: m.name, source: 'MANUAL', thumb: null, description: '', items: [], analyzing: false, error: null })))}>{ai ? 'Descrever' : 'Manual'}</Button>
                </div>
              </>
            )}

            {m.consumed && open && (
              <div className="mt-4 space-y-4">
                {m.planned && <Compare consumed={m.consumed} plan={m.plan} />}
                {m.matches.length > 0 && (
                  <div>
                    <h3 className="text-lg mb-1">Em relação ao cardápio</h3>
                    <ul className="text-sm space-y-1">
                      {m.matches.map((x) => (
                        <li key={x.planned} className="flex gap-2">
                          <span className={`shrink-0 w-24 font-medium ${x.status === 'FEITO' ? 'text-mint' : x.status === 'SUBSTITUIDO' ? 'text-amber' : 'text-flare'}`}>
                            {x.status === 'FEITO' ? 'Como previsto' : x.status === 'SUBSTITUIDO' ? 'Substituído' : 'Faltou'}
                          </span>
                          <span>{x.planned}{x.by ? `, trocado por ${x.by.toLowerCase()}` : ''}</span>
                        </li>
                      ))}
                      {m.extras.map((x) => <li key={x} className="flex gap-2"><span className="shrink-0 w-24 font-medium text-steel">A mais</span><span>{x}</span></li>)}
                    </ul>
                  </div>
                )}
                {m.logs.map((l) => (
                  <div key={l.id} className="bg-rail rounded-xl p-3">
                    <div className="flex gap-3">
                      {l.thumb && <img src={l.thumb} alt="Foto da refeição" className="size-16 rounded-lg object-cover shrink-0" />}
                      <ul className="flex-1 text-sm space-y-0.5 min-w-0">
                        {l.items.map((i, j) => <li key={j} className="flex justify-between gap-2"><span className="truncate">{i.name}</span><span className="num shrink-0">{i.grams} {i.unit}, {Math.round(i.kcal)} kcal</span></li>)}
                      </ul>
                    </div>
                    <div className="flex gap-2 mt-3">
                      <Button kind="quiet" className="flex-1 min-h-10! text-sm! bg-line!" onClick={() => { setQuery(''); setReview({ id: l.id, mealName: l.mealName, source: l.source || 'MANUAL', thumb: l.thumb, description: l.note || '', items: l.items, analyzing: false, error: null }) }}>Corrigir itens</Button>
                      <Button kind="danger" className="min-h-10! text-sm!" onClick={() => setRemoving(l.id)}>Excluir</Button>
                    </div>
                  </div>
                ))}
                <Button kind="ghost" className="w-full min-h-10! text-sm!" disabled={!ai} onClick={() => pick(cameraRef, m.name)}>Adicionar outra foto a esta refeição</Button>
              </div>
            )}
          </Card>
        )
      })}

      {recent.data && recent.data.length > 0 && (
        <Card>
          <h2 className="text-2xl">Repetir uma refeição</h2>
          <p className="text-sm text-steel mt-1 mb-2">Comeu de novo algo que já registrou? Toque para reaproveitar os itens.</p>
          <ul className="divide-y divide-line">
            {recent.data.map((r, i) => (
              <li key={i}>
                <button className="w-full py-2.5 flex items-center gap-3 text-left" onClick={() => { setQuery(''); setReview({ mealName: guessMeal(d), source: 'REPETIDA', thumb: r.thumb, description: '', items: r.items, analyzing: false, error: null }) }}>
                  {r.thumb ? <img src={r.thumb} alt="" className="size-12 rounded-lg object-cover shrink-0" /> : <span className="size-12 rounded-lg bg-rail shrink-0" />}
                  <span className="flex-1 text-sm min-w-0"><span className="block truncate">{r.label}</span></span>
                  <span className="num text-steel shrink-0">{r.kcal} kcal</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {week.data && week.data.some((w) => w.kcal > 0) && (
        <Card>
          <h2 className="text-2xl mb-2">Últimos 7 dias</h2>
          <div className="h-44 -ml-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={week.data.map((w) => ({ ...w, label: fmtDate(w.date, { weekday: 'short' }) }))} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="#2e4566" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" stroke="#9db0ca" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#9db0ca" fontSize={12} tickLine={false} axisLine={false} width={44} />
                <Tooltip cursor={{ fill: '#22365466' }} contentStyle={{ background: '#223654', border: '1px solid #2e4566', borderRadius: 12, color: '#eef2f7' }}
                  formatter={(v: any, _n: any, item: any) => [`${Number(v).toLocaleString('pt-BR')} kcal (${item.payload.meals} refeições, ${item.payload.p} g de proteína)`, 'Consumido']} />
                <ReferenceLine y={week.data[0].targetKcal} stroke="#eef2f7" strokeDasharray="4 4" label={{ value: 'meta', position: 'insideTopRight', fill: '#eef2f7', fontSize: 12 }} />
                <Bar dataKey="kcal" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                  {week.data.map((w, i) => <Cell key={i} fill={Math.abs(w.kcal - w.targetKcal) <= w.targetKcal * 0.1 ? '#3dd6b0' : '#ffb020'} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-steel mt-1">Calorias registradas por dia. Verde: dentro de 10% da meta.</p>
        </Card>
      )}

      <Sheet open={describing !== null} onClose={() => setDescribing(null)} title="Descrever a refeição">
        <p className="text-sm text-steel mb-3">Escreva do seu jeito, com as quantidades que souber. Exemplo: "2 ovos mexidos, uma fatia de cuscuz e um copo de café com leite".</p>
        <textarea className={`${inputClass} py-3`} rows={3} value={describeText} onChange={(e) => setDescribeText(e.target.value)} autoFocus />
        <Button className="w-full mt-3" disabled={busy || describeText.trim().length < 3} onClick={describe}>{busy ? 'Identificando…' : 'Identificar itens'}</Button>
      </Sheet>

      <Sheet open={review !== null} onClose={() => setReview(null)} title={review?.id ? 'Corrigir refeição' : 'Conferir refeição'}>
        {review && (
          <div className="space-y-4">
            {(review.thumb || review.description) && (
              <div className="flex gap-3 items-center">
                {review.thumb && <img src={review.thumb} alt="Foto enviada" className="size-20 rounded-xl object-cover shrink-0" />}
                {review.description && <p className="text-sm text-chalk/90">{review.description}</p>}
              </div>
            )}
            {review.analyzing && <div className="py-8 text-center"><p className="display text-2xl">Identificando os alimentos…</p><p className="text-sm text-steel mt-1">Leva alguns segundos.</p></div>}
            {review.error && <Notice tone="error">{review.error}</Notice>}

            {!review.analyzing && (
              <>
                <label className="block">
                  <span className="block text-sm text-steel mb-1.5">Refeição</span>
                  <select className={inputClass} value={review.mealName} onChange={(e) => setReview({ ...review, mealName: e.target.value })}>
                    {d.meals.filter((m) => m.planned).map((m) => <option key={m.name} value={m.name}>{m.time} {m.name}</option>)}
                    <option value="Lanche extra">Lanche extra, fora do cardápio</option>
                  </select>
                </label>

                {review.items.length > 0 && (
                  <div>
                    <p className="text-sm text-steel mb-2">Desmarque o que estiver errado e ajuste as quantidades. Só os itens marcados entram no registro.</p>
                    <ul className="space-y-2">
                      {review.items.map((it, i) => (
                        <li key={i} className={`rounded-xl p-3 border ${it.confirmed ? 'border-line bg-rail' : 'border-line/50 opacity-60'}`}>
                          <div className="flex items-start gap-3">
                            <input type="checkbox" checked={it.confirmed} onChange={(e) => setItem(i, (x) => ({ ...x, confirmed: e.target.checked }))}
                              aria-label={`Confirmar ${it.name}`} className="mt-1 size-6 accent-amber shrink-0" />
                            <div className="flex-1 min-w-0">
                              <input className="w-full bg-transparent font-semibold leading-snug border-b border-transparent focus:border-line" value={it.name}
                                aria-label="Nome do item" onChange={(e) => setItem(i, (x) => ({ ...x, name: e.target.value, food: null }))} />
                              <div className="flex items-center gap-2 mt-1 text-xs">
                                <span className="rounded-full px-2 py-0.5 font-medium text-ink" style={{ background: cat(it.category).color }}>{cat(it.category).label}</span>
                                {it.confidence != null && it.confidence < 0.6 && <span className="text-amber">Baixa certeza: confira</span>}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="num text-xl">{Math.round(it.kcal)}</div>
                              <div className="text-xs text-steel">kcal</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 mt-3">
                            <button type="button" aria-label="Diminuir quantidade" className="size-11 rounded-lg bg-line text-xl shrink-0" onClick={() => setItem(i, (x) => rescale(x, Math.max(5, x.grams - (x.grams > 100 ? 20 : 10))))}>−</button>
                            <input className="num text-lg text-center h-11 w-24 shrink-0 rounded-lg bg-ink border border-line" inputMode="numeric" value={it.grams} aria-label={`Quantidade de ${it.name}`}
                              onChange={(e) => { const g = Number(e.target.value.replace(/\D/g, '')); if (g > 0) setItem(i, (x) => rescale(x, g)) }} />
                            <button type="button" aria-label="Aumentar quantidade" className="size-11 rounded-lg bg-line text-xl shrink-0" onClick={() => setItem(i, (x) => rescale(x, x.grams + (x.grams >= 100 ? 20 : 10)))}>+</button>
                            <span className="text-sm text-steel">{it.unit === 'ml' ? 'mililitros' : 'gramas'}</span>
                          </div>
                          <p className="text-xs text-steel mt-2">Proteína {Math.round(it.p)} g, carboidrato {Math.round(it.c)} g, gordura {Math.round(it.f)} g</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <span className="block text-sm text-steel mb-1.5">Adicionar item que faltou</span>
                  <div className="flex gap-2">
                    <input className={inputClass} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={ai ? 'Ex.: suco de caju 300 ml' : 'Busque: arroz, ovo, frango…'} />
                    {ai && <Button kind="quiet" className="px-3! shrink-0" disabled={busy || query.trim().length < 3} onClick={addWithAi}>{busy ? '…' : 'Incluir'}</Button>}
                  </div>
                  {suggestions.length > 0 && (
                    <ul className="mt-2 rounded-xl bg-rail divide-y divide-line">
                      {suggestions.map((f) => (
                        <li key={f.code}><button type="button" className="w-full text-left px-3 py-2.5 text-sm flex justify-between gap-2" onClick={() => addFromCatalog(f)}><span>{f.name}</span><span className="text-steel shrink-0">{f.kcal} kcal/100 g</span></button></li>
                      ))}
                    </ul>
                  )}
                </div>

                {reviewTotals && reviewTotals.kcal > 0 && (
                  <div className="rounded-xl bg-ink p-3">
                    <div className="flex items-baseline justify-between">
                      <span className="display text-xl">Total da refeição</span>
                      <span className="num text-3xl text-amber">{reviewTotals.kcal} <span className="text-sm text-steel font-sans font-normal">kcal</span></span>
                    </div>
                    <p className="text-sm text-steel mt-1">Proteína {reviewTotals.p} g, carboidrato {reviewTotals.c} g, gordura {reviewTotals.f} g</p>
                    <ul className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-sm">
                      {reviewByCategory.map(([k, v]) => <li key={k} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: cat(k).color }} />{cat(k).label} <span className="num">{Math.round(v)}</span></li>)}
                    </ul>
                    {reviewMeal?.planned && <div className="mt-3"><Compare consumed={reviewTotals} plan={reviewMeal.adjusted || reviewMeal.plan} mark={reviewMeal.adjusted ? 'a meta ajustada desta refeição' : 'o planejado'} /></div>}
                  </div>
                )}

                <Button className="w-full" disabled={busy || !review.items.some((i) => i.confirmed)} onClick={save}>{review.id ? 'Salvar correção' : 'Confirmar refeição'}</Button>
              </>
            )}
          </div>
        )}
      </Sheet>

      <Confirm open={removing !== null} title="Excluir refeição" action="Excluir" onConfirm={() => removing !== null && remove(removing)} onCancel={() => setRemoving(null)}>
        Este registro de refeição será apagado e não pode ser recuperado.
      </Confirm>
    </div>
  )
}
