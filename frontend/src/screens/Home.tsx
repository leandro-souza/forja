import { api, fmtDate, fmtNum, Measurement, session, today, TrainView } from '../api'
import { setPendingPhoto } from '../capture'
import type { Overview } from '../core/recovery'
import { fmtDuration } from '../core/recovery'
import { Ring } from './Health'
import { Button, Card, Loading, LoadError, Meter, PageTitle, useLoad } from '../ui'

export default function Home({ go }: { go: (tab: any) => void }) {
  const train = useLoad<TrainView>(() => api('/train'))
  const menu = useLoad<any>(() => api(`/nutrition/menu?date=${today()}`))
  const measures = useLoad<Measurement[]>(() => api('/measurements'))
  const food = useLoad<any>(() => api(`/food/day?date=${today()}`))
  const foodStatus = useLoad<any>(() => api('/food/status'))
  const health = useLoad<Overview>(() => api(`/health/overview?date=${today()}`))

  if (train.loading && !train.data) return <Loading />
  if (train.error || !train.data) return <LoadError message={train.error || 'Não foi possível carregar.'} onRetry={train.reload} />

  const { protocol, workouts } = train.data
  const next = workouts.find((w) => w.code === protocol.nextWorkout)!
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
  const first = (session.name() || '').split(' ')[0]
  const trainedToday = workouts.some((w) => w.lastDone === today())

  const nowMin = hour * 60 + new Date().getMinutes()
  const nextMeal = menu.data?.meals.find((m: any) => { const [h, mi] = m.time.split(':').map(Number); return h * 60 + mi >= nowMin - 30 }) || menu.data?.meals[0]

  const weights = (measures.data || []).filter((m) => m.weightKg != null)
  const last = weights[weights.length - 1]
  const base = weights.filter((m) => m.date <= protocol.startDate).pop() || weights[0]
  const daysSince = last ? Math.round((Date.now() - new Date(`${last.date}T12:00:00`).getTime()) / 86400000) : null

  return (
    <div>
      <PageTitle title={`${greeting}${first ? `, ${first}` : ''}`} sub={fmtDate(today(), { weekday: 'long', day: 'numeric', month: 'long' })} />
      <div className="space-y-3">
        <Card className="ring-1 ring-amber/50">
          <p className="text-sm text-steel">{trainedToday ? 'Treino de hoje concluído. O próximo é' : 'Treino de hoje'}</p>
          <div className="flex gap-4 items-center mt-1">
            <div className="num text-7xl leading-none text-amber">{next.code}</div>
            <div className="min-w-0">
              <h2 className="text-2xl">{next.title}</h2>
              <p className="text-sm text-steel">{next.items.length} exercícios, {next.totalSets} séries</p>
            </div>
          </div>
          <div className="mt-4 mb-1.5 flex justify-between text-sm">
            <span>Protocolo {protocol.number}, semana {protocol.week} de {protocol.weeks}: {protocol.phase.label.toLowerCase()}</span>
            <span className="num text-steel">{protocol.sessionsDone}/{protocol.sessionsTotal}</span>
          </div>
          <Meter value={protocol.sessionsDone} max={protocol.sessionsTotal} />
          <Button className="w-full mt-4" onClick={() => { sessionStorage.setItem('forja.start', next.code); go('treino') }}>
            {trainedToday ? 'Ver o próximo treino' : 'Começar o treino'}
          </Button>
        </Card>

        {health.data && (
          <Card>
            <button className="w-full text-left flex items-center gap-4" onClick={() => go('saude')}>
              {health.data.readiness
                ? <Ring score={health.data.readiness.score} size={72} label="Prontidão" color={health.data.readiness.score >= 60 ? '#3dd6b0' : health.data.readiness.score >= 40 ? '#ffb020' : '#ff7a66'} />
                : <span className="size-[72px] shrink-0 grid place-items-center rounded-full border-[6px] border-rail num text-2xl text-steel">?</span>}
              <span className="min-w-0">
                <span className="block text-sm text-steel">Prontidão de hoje</span>
                <span className="block font-display font-semibold text-2xl leading-tight">{health.data.readiness ? health.data.readiness.title : 'Faça o check-in de hoje'}</span>
                <span className="block text-sm text-steel">{health.data.lastNight ? `Sono: ${fmtDuration(health.data.lastNight.minutes)} · pontuação ${health.data.lastNight.score}` : 'Toque para registrar o sono e como você acordou'}</span>
              </span>
            </button>
          </Card>
        )}

        {menu.data && (
          <Card>
            <button className="w-full text-left" onClick={() => go('nutricao')}>
              <div className="flex items-baseline justify-between">
                <h2 className="text-2xl">Dieta de hoje</h2>
                <span>
                  <span className="num text-xl text-amber">{(food.data?.consumed.kcal ?? 0).toLocaleString('pt-BR')}</span>
                  <span className="text-sm text-steel"> de {menu.data.targets.kcal.toLocaleString('pt-BR')} kcal</span>
                </span>
              </div>
              <div className="mt-2"><Meter value={food.data?.consumed.kcal ?? 0} max={menu.data.targets.kcal} /></div>
              <div className="grid grid-cols-3 gap-3 mt-3 text-center">
                {[['Proteína', food.data?.consumed.p ?? 0, menu.data.targets.protein], ['Carboidrato', food.data?.consumed.c ?? 0, menu.data.targets.carbs], ['Gordura', food.data?.consumed.f ?? 0, menu.data.targets.fat]].map(([l, got, want]) => (
                  <div key={l} className="bg-rail rounded-xl py-2.5">
                    <div><span className="num text-2xl">{got}</span><span className="text-xs text-steel"> / {want} g</span></div>
                    <div className="text-xs text-steel">{l}</div>
                  </div>
                ))}
              </div>
              {nextMeal && (
                <p className="mt-3 text-sm">
                  <span className="text-steel">Próxima refeição, {nextMeal.time}: </span>{nextMeal.option}
                </p>
              )}
            </button>
            {foodStatus.data?.aiEnabled ? (
              <label className="mt-4 flex items-center justify-center min-h-12 px-5 rounded-xl bg-amber text-ink font-semibold cursor-pointer active:brightness-90">
                Fotografar refeição
                <input type="file" accept="image/*" capture="environment" className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) { setPendingPhoto(f); go('nutricao') } }} />
              </label>
            ) : (
              <Button kind="quiet" className="w-full mt-4" onClick={() => go('nutricao')}>Registrar refeição</Button>
            )}
          </Card>
        )}

        <Card onClick={() => go('evolucao')}>
          <div className="flex items-baseline justify-between">
            <h2 className="text-2xl">Peso</h2>
            {last && <span className="num text-xl">{fmtNum(last.weightKg)} kg</span>}
          </div>
          {last && base && base !== last && (
            <p className="text-sm mt-1">
              {fmtNum((last.weightKg || 0) - (base.weightKg || 0)) || '0'} kg desde {fmtDate(base.date)}
            </p>
          )}
          <p className="text-sm text-steel mt-1">
            {daysSince == null ? 'Registre seu peso para acompanhar o ganho.' : daysSince >= 7 ? `Última pesagem há ${daysSince} dias. Pese-se em jejum e registre.` : 'Pese-se uma vez por semana, em jejum, sempre no mesmo dia.'}
          </p>
        </Card>
      </div>
    </div>
  )
}
