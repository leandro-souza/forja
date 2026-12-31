import { FormEvent, useRef, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, fmtDate, fmtNum, today } from '../api'
import { shrink } from '../capture'
import { fmtDuration, Overview, sleepMinutes } from '../core/recovery'
import { Button, Card, Confirm, Field, inputClass, Loading, LoadError, Meter, Notice, PageTitle, Segmented, Sheet, useLoad } from '../ui'

type View = 'hoje' | 'sono' | 'sinais'
const axis = { stroke: '#9db0ca', fontSize: 12, tickLine: false, axisLine: false }
const tooltipStyle = { background: '#223654', border: '1px solid #2e4566', borderRadius: 12, color: '#eef2f7' }
const BAND: Record<string, string> = { ALTA: '#3dd6b0', BOA: '#3dd6b0', MODERADA: '#ffb020', BAIXA: '#ff7a66' }
const SOURCES: Record<string, string> = { manual: 'digitado', foto: 'captura de tela', texto: 'texto colado', copia: 'cópia de segurança', importado: 'importado' }
const toneOf = (score: number) => (score >= 70 ? 'mint' : 'amber') as 'mint' | 'amber'

/** Anel com a pontuação de 0 a 100. */
export function Ring({ score, color, size = 112, label }: { score: number; color: string; size?: number; label: string }) {
  const r = 46, c = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 112 112" width={size} height={size} role="img" aria-label={`${label}: ${score} de 100`} className="shrink-0">
      <circle cx="56" cy="56" r={r} fill="none" stroke="#223654" strokeWidth="10" />
      <circle cx="56" cy="56" r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(c * score) / 100} ${c}`} transform="rotate(-90 56 56)" />
      <text x="56" y="66" textAnchor="middle" fill="#eef2f7" style={{ font: '700 34px "Barlow Condensed", sans-serif' }}>{score}</text>
    </svg>
  )
}

function Parts({ parts }: { parts: { key: string; label: string; score: number; detail: string }[] }) {
  return (
    <ul className="space-y-2.5 mt-4">
      {parts.map((p) => (
        <li key={p.key}>
          <div className="flex justify-between text-sm mb-1"><span>{p.label}</span><span className="text-steel">{p.detail}</span></div>
          <Meter value={p.score} max={100} tone={toneOf(p.score)} />
        </li>
      ))}
    </ul>
  )
}

function Scale({ label, low, high, value, onPick }: { label: string; low: string; high: string; value: number | null | undefined; onPick: (v: number) => void }) {
  return (
    <div>
      <div className="flex justify-between text-sm mb-1.5"><span>{label}</span><span className="text-steel">{low} → {high}</span></div>
      <div className="grid grid-cols-5 gap-1.5" role="group" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onClick={() => onPick(n)} aria-pressed={value === n} className={`min-h-11 rounded-xl num text-xl ${value === n ? 'bg-amber text-ink' : 'bg-rail text-chalk'}`}>{n}</button>
        ))}
      </div>
    </div>
  )
}

const summary = (d: any) => {
  const out: string[] = []
  const min = sleepMinutes(d.sleep)
  if (min != null) out.push(`sono ${fmtDuration(min)}`)
  if (d.rhr != null) out.push(`repouso ${d.rhr} bpm`)
  if (d.hrv != null) out.push(`VFC ${d.hrv} ms`)
  if (d.spo2 != null) out.push(`SpO₂ ${fmtNum(d.spo2)}%`)
  if (d.steps != null) out.push(`${fmtNum(d.steps, 0)} passos`)
  if (d.activeKcal != null) out.push(`${fmtNum(d.activeKcal, 0)} kcal ativas`)
  return out.join(' · ') || 'sem valores'
}

export default function Health() {
  const [view, setView] = useState<View>('hoje')
  const ov = useLoad<Overview>(() => api(`/health/overview?date=${today()}`))
  const [sheet, setSheet] = useState<null | 'importar' | 'manual' | 'meta'>(null)
  const [flash, setFlash] = useState<string | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [editing, setEditing] = useState<any | null>(null)

  if (ov.error && !ov.data) return <LoadError message={ov.error} onRetry={ov.reload} />
  if (!ov.data) return <Loading />
  const o = ov.data
  const apply = (next: Overview) => { ov.setData(next); setFlash(null) }
  const fail = (e: any) => setFlash(e.message || 'Não foi possível salvar agora.')
  const checkin = (patch: Record<string, number>) => api('/health/day', { method: 'PUT', body: { date: o.date, ...patch } }).then(apply).catch(fail)
  const chart = o.series.slice(-14).map((s) => ({ ...s, label: fmtDate(s.date, { day: '2-digit', month: '2-digit' }) }))
  const points = (key: 'rhr' | 'hrv' | 'spo2' | 'steps' | 'activeKcal') => chart.filter((s) => s[key] != null).length
  const recorded = o.series.filter((s) => s.sleepMin != null || s.rhr != null || s.hrv != null || s.steps != null || s.spo2 != null || s.activeKcal != null || s.readiness != null).reverse()
  const r = o.readiness

  return (
    <div>
      <PageTitle title="Sono e saúde" sub="Recuperação é onde o treino vira resultado." />
      <Segmented value={view} onChange={setView} options={[{ value: 'hoje', label: 'Hoje' }, { value: 'sono', label: 'Sono' }, { value: 'sinais', label: 'Sinais' }]} />
      {flash && <div className="mt-3"><Notice tone="error">{flash}</Notice></div>}

      {view === 'hoje' && (
        <div className="space-y-3 mt-3">
          <Card>
            <p className="text-sm text-steel">Prontidão para o treino de hoje</p>
            {r ? (
              <>
                <div className="flex items-center gap-4 mt-2">
                  <Ring score={r.score} color={BAND[r.band]} label="Prontidão" />
                  <div className="min-w-0">
                    <h2 className="text-3xl leading-tight">{r.title}</h2>
                    <p className="text-sm text-chalk/90 mt-1">{r.advice}</p>
                  </div>
                </div>
                <Parts parts={r.parts} />
                {r.parts.length < 3 && <p className="text-xs text-steel mt-3">Leitura parcial: com o sono e os dados do relógio de alguns dias, a prontidão fica mais precisa.</p>}
              </>
            ) : (
              <p className="mt-2 text-chalk/90">Ainda não há dados de hoje. Responda o check-in abaixo ou atualize os dados do relógio para ver sua prontidão.</p>
            )}
          </Card>

          <Card className="space-y-4">
            <div>
              <h2 className="text-2xl">Check-in de hoje</h2>
              <p className="text-sm text-steel">Três toques ao acordar. Entra no cálculo da prontidão.</p>
            </div>
            <Scale label="Energia" low="esgotado" high="cheio de energia" value={o.today?.energy} onPick={(v) => checkin({ energy: v })} />
            <Scale label="Dor muscular" low="nenhuma" high="muito dolorido" value={o.today?.soreness} onPick={(v) => checkin({ soreness: v })} />
            <Scale label="Estresse" low="tranquilo" high="muito estressado" value={o.today?.stress} onPick={(v) => checkin({ stress: v })} />
          </Card>

          {o.alerts.map((a, i) => <Notice key={i} tone={a.tone === 'alert' ? 'error' : a.tone === 'warn' ? 'warn' : 'info'}>{a.text}</Notice>)}

          <Card>
            <h2 className="text-2xl mb-1">Dados do relógio e do Saúde</h2>
            <p className="text-sm text-chalk/90 mb-3">Envie capturas das telas de sono e de frequência cardíaca, ou cole o texto: o Forja lê os valores e atualiza tudo sozinho.</p>
            <Button className="w-full" onClick={() => setSheet('importar')}>Atualizar dados</Button>
            <p className="text-xs text-steel mt-2">{o.lastUpdate ? `Última atualização: ${new Date(o.lastUpdate).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}.` : 'Nenhum dado importado ainda.'}</p>
          </Card>

          <Card>
            <h2 className="text-2xl mb-3">Últimos 7 dias</h2>
            <div className="grid grid-cols-2 gap-2">
              {[
                ['Sono médio', o.avg7.sleepMin != null ? fmtDuration(o.avg7.sleepMin) : null, `${o.avg7.nights} de 7 noites`],
                ['Frequência em repouso', o.avg7.rhr != null ? `${o.avg7.rhr} bpm` : null, o.baselines.rhr ? `base ${Math.round(o.baselines.rhr)} bpm` : 'base em formação'],
                ['Variabilidade (VFC)', o.avg7.hrv != null ? `${o.avg7.hrv} ms` : null, o.baselines.hrv ? `base ${Math.round(o.baselines.hrv)} ms` : 'base em formação'],
                ['Passos por dia', o.avg7.steps != null ? fmtNum(o.avg7.steps, 0) : null, 'média'],
              ].map(([label, value, hint]) => (
                <div key={label as string} className="bg-rail rounded-xl p-3">
                  <p className="text-xs text-steel">{label}</p>
                  <p className="num text-2xl leading-tight mt-0.5">{value ?? '—'}</p>
                  <p className="text-xs text-steel">{value ? hint : 'sem dados'}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {view === 'sono' && (
        <div className="space-y-3 mt-3">
          <Card>
            {o.lastNight ? (
              <>
                <p className="text-sm text-steel">{o.lastNight.date === o.date ? 'Última noite' : `Noite de ${fmtDate(o.lastNight.date, { weekday: 'long', day: 'numeric', month: 'long' })}`}</p>
                <div className="flex items-center gap-4 mt-2">
                  <Ring score={o.lastNight.score} color={o.lastNight.score >= 70 ? '#3dd6b0' : o.lastNight.score >= 45 ? '#ffb020' : '#ff7a66'} label="Pontuação do sono" />
                  <div>
                    <p className="num text-5xl leading-none">{fmtDuration(o.lastNight.minutes)}</p>
                    <p className="text-sm text-steel mt-1">{o.lastNight.sleep.start && o.lastNight.sleep.end ? `das ${o.lastNight.sleep.start} às ${o.lastNight.sleep.end} · ` : ''}meta de {fmtDuration(o.goalMin)}</p>
                  </div>
                </div>
                <Parts parts={o.lastNight.parts} />
              </>
            ) : (
              <>
                <h2 className="text-2xl">Sem registro da última noite</h2>
                <p className="text-sm text-chalk/90 mt-1">Envie a captura da tela de sono do relógio ou digite o horário em que deitou e acordou.</p>
              </>
            )}
            <div className="flex gap-2 mt-4">
              <Button className="flex-1" onClick={() => setSheet('importar')}>Atualizar dados</Button>
              <Button kind="quiet" className="flex-1" onClick={() => { setEditing(null); setSheet('manual') }}>Digitar</Button>
            </div>
          </Card>

          <Card>
            <h2 className="text-2xl mb-1">Noites recentes</h2>
            {chart.filter((s) => s.sleepMin != null).length >= 2 ? (
              <>
                <div className="h-48 -ml-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chart} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                      <CartesianGrid stroke="#2e4566" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" {...axis} minTickGap={22} />
                      <YAxis {...axis} width={34} domain={[0, (max: number) => Math.max(9, Math.ceil(max))]} tickFormatter={(v) => `${v}h`} />
                      <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#22365466' }} formatter={(v: any, name: any) => [fmtDuration(Number(v) * 60), name]} />
                      <ReferenceLine y={o.goalMin / 60} stroke="#eef2f7" strokeDasharray="4 4" />
                      <Bar dataKey="deepH" name="Profundo" stackId="s" fill="#3dd6b0" isAnimationActive={false} />
                      <Bar dataKey="remH" name="REM" stackId="s" fill="#6ea8ff" isAnimationActive={false} />
                      <Bar dataKey="lightH" name="Leve ou total" stackId="s" fill="#ffb020" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="text-xs text-steel mt-1">Linha tracejada: sua meta. Verde: profundo. Azul: REM. Âmbar: leve, ou o total quando o relógio não separa as fases.</p>
              </>
            ) : <p className="text-steel text-sm">O gráfico aparece a partir da segunda noite registrada.</p>}
            <div className="grid grid-cols-2 gap-2 mt-3">
              <div className="bg-rail rounded-xl p-3">
                <p className="text-xs text-steel">Sono devendo na semana</p>
                <p className="num text-2xl leading-tight mt-0.5">{o.debtMin != null ? fmtDuration(o.debtMin) : '—'}</p>
                <p className="text-xs text-steel">{o.debtMin == null ? 'faltam noites' : o.debtMin <= 120 ? 'dentro do aceitável' : 'recupere aos poucos'}</p>
              </div>
              <div className="bg-rail rounded-xl p-3">
                <p className="text-xs text-steel">Variação do horário de deitar</p>
                <p className="num text-2xl leading-tight mt-0.5">{o.regularityMin != null ? `${o.regularityMin} min` : '—'}</p>
                <p className="text-xs text-steel">{o.regularityMin == null ? 'faltam noites' : o.regularityMin <= 30 ? 'rotina regular' : 'tente fixar o horário'}</p>
              </div>
            </div>
          </Card>

          <Card>
            <div className="flex items-baseline justify-between">
              <h2 className="text-2xl">Rotina para dormir {fmtDuration(o.plan.goalMin)}</h2>
              <button className="text-amber text-sm font-medium" onClick={() => setSheet('meta')}>Ajustar</button>
            </div>
            <ul className="mt-3 divide-y divide-line">
              {[
                [o.plan.caffeine, 'Último café ou pré-treino com cafeína'],
                [o.plan.lastMeal, 'Última refeição grande. A ceia leve com proteína pode ficar mais perto de deitar'],
                [o.plan.screens, 'Celular, TV e trabalho desligados; luz baixa'],
                [o.plan.windDown, 'Banho morno, quarto escuro, fresco e silencioso'],
                [o.plan.bed, 'Deitar'],
                [o.plan.wake, 'Acordar, no mesmo horário todos os dias'],
              ].map(([time, what]) => (
                <li key={what} className="flex gap-4 py-2.5 items-baseline">
                  <span className="num text-2xl w-16 shrink-0 text-amber">{time}</span>
                  <span className="text-sm text-chalk/90">{what}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-steel mt-2">Para ganhar massa, 7 a 9 horas por noite fazem tanta diferença quanto o treino: é dormindo que o corpo repara o músculo. Álcool à noite encurta o sono profundo.</p>
          </Card>
        </div>
      )}

      {view === 'sinais' && (
        <div className="space-y-3 mt-3">
          {([
            ['rhr', 'Frequência cardíaca em repouso', 'bpm', '#ff7a66', o.baselines.rhr, 'Quanto mais baixa e estável, melhor o condicionamento. Subidas de vários dias indicam fadiga ou estresse.'],
            ['hrv', 'Variabilidade cardíaca (VFC)', 'ms', '#3dd6b0', o.baselines.hrv, 'Compare sempre com a sua própria base. Quedas de vários dias pedem menos volume e mais sono.'],
            ['spo2', 'Oxigenação do sangue', '%', '#6ea8ff', null, 'Em repouso costuma ficar entre 95% e 100%.'],
          ] as const).map(([key, title, unit, color, base, hint]) => {
            // Relógios sem sensor de oxigênio (como os Apple Watch anteriores ao Series 6) nunca terão esta medida: o cartão só aparece se houver dado
            if (key === 'spo2' && !o.series.some((s) => s.spo2 != null)) return null
            const last = [...chart].reverse().find((s) => s[key] != null)
            return (
              <Card key={key}>
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-2xl leading-tight">{title}</h2>
                  <span className="num text-2xl whitespace-nowrap shrink-0">{last ? `${fmtNum(last[key] as number)} ${unit}` : '—'}</span>
                </div>
                {points(key) >= 2 ? (
                  <div className="h-36 -ml-2 mt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chart} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                        <CartesianGrid stroke="#2e4566" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="label" {...axis} minTickGap={22} />
                        <YAxis {...axis} width={34} domain={['dataMin - 3', 'dataMax + 3']} tickFormatter={(v) => String(Math.round(v))} />
                        <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [`${fmtNum(v)} ${unit}`, title]} />
                        {base != null && <ReferenceLine y={base} stroke="#eef2f7" strokeDasharray="4 4" />}
                        <Line type="monotone" dataKey={key} stroke={color} strokeWidth={2.5} dot={{ r: 3, fill: color }} connectNulls isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : <p className="text-steel text-sm mt-1">O gráfico aparece a partir da segunda medição.</p>}
                <p className="text-xs text-steel mt-1">{base != null ? `Linha tracejada: sua base de ${Math.round(base)} ${unit}. ` : ''}{hint}</p>
              </Card>
            )
          })}

          <Card>
            <h2 className="text-2xl mb-2">Movimento do dia</h2>
            {points('steps') >= 2 || points('activeKcal') >= 2 ? (
              <div className="h-36 -ml-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chart} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke="#2e4566" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" {...axis} minTickGap={22} />
                    <YAxis {...axis} width={40} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                    <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#22365466' }} formatter={(v: any, name: any) => [fmtNum(v, 0), name]} />
                    <Bar dataKey={points('steps') >= 2 ? 'steps' : 'activeKcal'} name={points('steps') >= 2 ? 'Passos' : 'kcal ativas'} fill="#ffb020" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="text-steel text-sm">Passos e energia ativa aparecem aqui quando houver dois dias registrados.</p>}
            {o.energy && (
              <div className="mt-3"><Notice tone={Math.abs(o.energy.diff) > o.energy.estimated * 0.1 ? 'warn' : 'good'}>
                Gasto medido pelo relógio: cerca de {fmtNum(o.energy.measured, 0)} kcal por dia ({o.energy.days} dias). A dieta foi calculada com {fmtNum(o.energy.estimated, 0)} kcal.{' '}
                {Math.abs(o.energy.diff) > o.energy.estimated * 0.1
                  ? `A diferença é de ${fmtNum(Math.abs(o.energy.diff), 0)} kcal: se o peso ${o.energy.diff > 0 ? 'não estiver subindo' : 'estiver subindo rápido demais'}, ajuste a dieta nessa direção.`
                  : 'Os dois valores estão alinhados.'}
              </Notice></div>
            )}
          </Card>

          <Card>
            <h2 className="text-2xl mb-1">Registros</h2>
            {recorded.length ? (
              <ul className="divide-y divide-line">
                {recorded.map((s) => {
                  const day = { date: s.date, sleep: s.sleepMin != null ? { minutes: s.sleepMin } : null, rhr: s.rhr, hrv: s.hrv, spo2: s.spo2, steps: s.steps, activeKcal: s.activeKcal }
                  return (
                    <li key={s.date} className="py-2.5 flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{fmtDate(s.date, { weekday: 'short', day: '2-digit', month: '2-digit' })}</p>
                        <p className="text-sm text-steel">{summary(day)}</p>
                      </div>
                      <button className="text-flare text-sm font-medium min-h-11 px-2" onClick={() => setRemoving(s.date)}>Excluir</button>
                    </li>
                  )
                })}
              </ul>
            ) : <p className="text-steel text-sm">Nenhum dia registrado nos últimos 30 dias.</p>}
          </Card>
          <p className="text-xs text-steel px-1">Estes números ajudam a ajustar treino, sono e dieta. Não substituem avaliação médica: sintomas como dor no peito, falta de ar, tontura ou palpitação pedem atendimento.</p>
        </div>
      )}

      <ImportSheet open={sheet === 'importar'} onClose={() => setSheet(null)} onSaved={(next) => { apply(next); setSheet(null) }} onManual={() => { setEditing(null); setSheet('manual') }} />
      <ManualSheet open={sheet === 'manual'} initial={editing} onClose={() => setSheet(null)} onSaved={(next) => { apply(next); setSheet(null) }} />
      <GoalSheet open={sheet === 'meta'} goalMin={o.goalMin} wake={o.plan.wake} onClose={() => setSheet(null)} onSaved={(next) => { apply(next); setSheet(null) }} />
      <Confirm open={removing !== null} title="Excluir registro" action="Excluir" onCancel={() => setRemoving(null)}
        onConfirm={() => { const day = removing; setRemoving(null); api(`/health/day?date=${today()}&day=${day}`, { method: 'DELETE' }).then(apply).catch(fail) }}>
        Os dados de sono e de saúde deste dia serão apagados e não podem ser recuperados.
      </Confirm>
    </div>
  )
}

function ImportSheet({ open, onClose, onSaved, onManual }: { open: boolean; onClose: () => void; onSaved: (o: Overview) => void; onManual: () => void }) {
  const file = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [found, setFound] = useState<{ days: any[]; note: string } | null>(null)
  const [skip, setSkip] = useState<string[]>([])
  const reset = () => { setFound(null); setError(null); setSkip([]); setText('') }
  const close = () => { if (!busy) { reset(); onClose() } }

  const analyze = async (files: File[], pasted: string, source: string) => {
    setBusy(true); setError(null)
    try {
      const images = []
      for (const f of files.slice(0, 4)) images.push({ data: (await shrink(f, 1400, 0.8)).split(',')[1], mediaType: 'image/jpeg' })
      const r = await api('/health/analyze', { method: 'POST', body: { images, text: pasted } })
      if (!r.days.length) setError(r.note ? `Não encontrei valores de um dia específico. ${r.note}` : 'Não encontrei dados de sono ou de saúde. Envie a tela do dia, com os números visíveis.')
      else setFound({ ...r, source })
    } catch (e: any) {
      setError(e.message || 'Não foi possível ler os dados agora.')
    } finally {
      setBusy(false)
    }
  }
  const save = async () => {
    if (!found) return
    setBusy(true); setError(null)
    try {
      const next = await api(`/health/import?date=${today()}`, { method: 'POST', body: { days: found.days.filter((d) => !skip.includes(d.date)), source: (found as any).source } })
      reset(); onSaved(next)
    } catch (e: any) {
      setError(e.message || 'Não foi possível salvar agora.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={close} title={found ? 'Conferir dados' : 'Atualizar dados'}>
      {error && <div className="mb-3"><Notice tone="error">{error}</Notice></div>}
      {busy && !found ? <Loading label="Lendo os dados" /> : found ? (
        <div>
          <p className="text-sm text-steel mb-3">Confira o que foi lido. Desmarque um dia para deixá-lo de fora. Valores já registrados só são trocados pelos que vieram preenchidos.</p>
          <ul className="space-y-2">
            {found.days.map((d) => (
              <li key={d.date}>
                <label className="flex gap-3 items-start bg-rail rounded-xl p-3">
                  <input type="checkbox" className="size-5 mt-0.5 accent-amber" checked={!skip.includes(d.date)} onChange={(e) => setSkip(e.target.checked ? skip.filter((x) => x !== d.date) : [...skip, d.date])} />
                  <span className="min-w-0">
                    <span className="block font-medium">{fmtDate(d.date, { weekday: 'long', day: '2-digit', month: 'long' })}</span>
                    <span className="block text-sm text-steel">{summary(d)}{d.sleep?.start && d.sleep?.end ? ` · das ${d.sleep.start} às ${d.sleep.end}` : ''}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {found.note && <p className="text-sm text-steel mt-3">{found.note}</p>}
          <div className="flex gap-2 mt-4">
            <Button kind="quiet" className="flex-1" onClick={reset} disabled={busy}>Voltar</Button>
            <Button className="flex-1" onClick={save} disabled={busy || found.days.every((d) => skip.includes(d.date))}>{busy ? 'Salvando…' : 'Salvar'}</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <p className="text-sm text-chalk/90 mb-2">Tire capturas de tela no aplicativo Saúde: a tela do sono da noite, a frequência cardíaca em repouso, a variabilidade (VFC), os passos e a energia ativa. Até 4 imagens por vez.</p>
            <p className="text-sm text-steel mb-3">Para resolver com uma captura só: no Resumo do aplicativo Saúde, fixe Sono, Frequência em repouso, Variabilidade, Passos e Energia ativa. Eles passam a aparecer juntos na primeira tela.</p>
            <Button className="w-full" onClick={() => file.current?.click()}>Enviar capturas de tela</Button>
            <input ref={file} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (fs.length) analyze(fs, '', 'foto') }} />
          </div>
          <div>
            <Field label="Ou cole aqui o texto com os dados">
              <textarea className={`${inputClass} py-3 min-h-24`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ex.: Sono 7 h 12 min (23:05 a 06:25), repouso 56 bpm, VFC 62 ms, 8.450 passos" />
            </Field>
            <Button kind="quiet" className="w-full mt-2" disabled={!text.trim()} onClick={() => analyze([], text, 'texto')}>Ler o texto</Button>
          </div>
          <Button kind="quiet" className="w-full" onClick={onManual}>Digitar manualmente</Button>
        </div>
      )}
    </Sheet>
  )
}

function ManualSheet({ open, initial, onClose, onSaved }: { open: boolean; initial: any | null; onClose: () => void; onSaved: (o: Overview) => void }) {
  const [f, setF] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const val = (k: string) => f[k] ?? (k === 'date' ? initial?.date ?? today() : '')
  const set = (k: string, v: string) => setF({ ...f, [k]: v })
  const n = (k: string) => (val(k).trim() === '' ? null : Number(val(k).replace(',', '.')))
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      const sleep = val('start') || val('end') || val('awakeMin') || val('deepMin') || val('remMin')
        ? { start: val('start') || null, end: val('end') || null, awakeMin: n('awakeMin'), deepMin: n('deepMin'), remMin: n('remMin') } : null
      const next = await api(`/health/day?date=${today()}`, { method: 'PUT', body: { date: val('date'), sleep, rhr: n('rhr'), hrv: n('hrv'), spo2: n('spo2'), steps: n('steps'), activeKcal: n('activeKcal') } })
      setF({}); onSaved(next)
    } catch (err: any) {
      setError(err.message || 'Não foi possível salvar agora.')
    } finally {
      setBusy(false)
    }
  }
  const input = (k: string, label: string, mode: 'numeric' | 'decimal' = 'numeric') => (
    <Field label={label}><input className={inputClass} inputMode={mode} value={val(k)} onChange={(e) => set(k, e.target.value)} /></Field>
  )
  return (
    <Sheet open={open} onClose={() => { if (!busy) { setF({}); setError(null); onClose() } }} title="Registrar dados">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Dia em que você acordou"><input className={inputClass} type="date" max={today()} value={val('date')} onChange={(e) => set('date', e.target.value)} required /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Deitou às"><input className={inputClass} type="time" value={val('start')} onChange={(e) => set('start', e.target.value)} /></Field>
          <Field label="Acordou às"><input className={inputClass} type="time" value={val('end')} onChange={(e) => set('end', e.target.value)} /></Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {input('awakeMin', 'Acordado (min)')}{input('deepMin', 'Profundo (min)')}{input('remMin', 'REM (min)')}
        </div>
        <div className="grid grid-cols-3 gap-3">
          {input('rhr', 'Repouso (bpm)')}{input('hrv', 'VFC (ms)')}{input('spo2', 'SpO₂ (%)', 'decimal')}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {input('steps', 'Passos')}{input('activeKcal', 'Energia ativa (kcal)')}
        </div>
        <p className="text-xs text-steel">Preencha só o que tiver. Campos vazios não apagam o que já estava registrado.</p>
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Salvando…' : 'Salvar dados'}</Button>
      </form>
    </Sheet>
  )
}

function GoalSheet({ open, goalMin, wake, onClose, onSaved }: { open: boolean; goalMin: number; wake: string; onClose: () => void; onSaved: (o: Overview) => void }) {
  const [goal, setGoal] = useState<number | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const g = goal ?? goalMin
  const save = () => api(`/health/settings?date=${today()}`, { method: 'PUT', body: { sleepGoalMin: g, wakeTime: time ?? wake } })
    .then((next) => { setGoal(null); setTime(null); setError(null); onSaved(next) }).catch((e) => setError(e.message || 'Não foi possível salvar agora.'))
  return (
    <Sheet open={open} onClose={onClose} title="Meta de sono">
      <div className="space-y-4">
        <div>
          <p className="text-sm text-steel mb-2">Horas de sono por noite</p>
          <div className="flex items-center gap-3">
            <button className="size-12 rounded-xl bg-rail text-2xl" aria-label="Diminuir a meta" onClick={() => setGoal(Math.max(360, g - 15))}>−</button>
            <p className="num text-4xl flex-1 text-center">{fmtDuration(g)}</p>
            <button className="size-12 rounded-xl bg-rail text-2xl" aria-label="Aumentar a meta" onClick={() => setGoal(Math.min(600, g + 15))}>+</button>
          </div>
        </div>
        <Field label="Hora de acordar" hint="Os outros horários da rotina são calculados a partir dela."><input className={inputClass} type="time" value={time ?? wake} onChange={(e) => setTime(e.target.value)} /></Field>
        {error && <Notice tone="error">{error}</Notice>}
        <Button className="w-full" onClick={save}>Salvar meta</Button>
      </div>
    </Sheet>
  )
}
