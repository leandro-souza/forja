import { useEffect, useState } from 'react'
import { api, Profile } from './api'
import { boot, storeMode } from './store'
import { Lockup } from './brand'
import { Copyright, LoadError, Notice, Splash } from './ui'
import ProfileForm from './screens/ProfileForm'
import Home from './screens/Home'
import Train from './screens/Train'
import Nutrition from './screens/Nutrition'
import Progress from './screens/Progress'
import Account from './screens/Account'
import Health from './screens/Health'

type Tab = 'inicio' | 'treino' | 'nutricao' | 'saude' | 'evolucao' | 'perfil'

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'inicio', label: 'Início', icon: 'M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { id: 'treino', label: 'Treino', icon: 'M2 10h2v4H2zM5 7h3v10H5zM9 11h6v2H9zM16 7h3v10h-3zM20 10h2v4h-2z' },
  { id: 'nutricao', label: 'Nutrição', icon: 'M7 3v8a2 2 0 0 0 2 2v8h2v-8a2 2 0 0 0 2-2V3h-2v6h-1V3H9v6H8V3zM17 3c-1.7 1-3 3.5-3 6.5 0 2 1 3.200 2 3.500V21h2V3z' },
  { id: 'saude', label: 'Saúde', icon: 'M12 21s-7.5-4.700-9.600-9.300C.900 8.400 3 5 6.500 5c2 0 3.700 1 5.500 3 1.800-2 3.500-3 5.500-3C21 5 23.100 8.400 21.600 11.700 19.500 16.300 12 21 12 21z' },
  { id: 'evolucao', label: 'Evolução', icon: 'M4 20V4h2v14h14v2zM8 15l3.500-4.500 3 2.500L19 7l1.500 1.300-5.700 7.700-3-2.500L9.500 16.200z' },
]

function currentTab(): Tab {
  const hash = location.hash.replace(/^#\/?/, '') as Tab
  return hash === 'perfil' || TABS.some((t) => t.id === hash) ? hash : 'inicio'
}

export default function App() {
  const [ready, setReady] = useState(false)
  const [state, setState] = useState<{ profile: Profile | null; hasProtocol: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>(currentTab())
  const [inWorkout, setInWorkout] = useState(false)

  const load = () => {
    setError(null)
    api('/profile').then(setState).catch((e) => setError(e.message))
  }

  // Abre o banco de dados uma vez e só então carrega as telas
  const start = () => {
    setError(null)
    boot().then(() => { setReady(true); load() }).catch((e) => setError(e.message || 'Não foi possível carregar seus dados.'))
  }

  useEffect(() => {
    const onHash = () => setTab(currentTab())
    window.addEventListener('hashchange', onHash)
    start()
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = (t: Tab) => { location.hash = `#${t}`; setTab(t); window.scrollTo(0, 0) }

  if (error) return (
    <div className="max-w-xl mx-auto px-4 safe-top">
      <div className="pt-6 text-center"><Lockup size={30} /></div>
      <LoadError message={error} onRetry={ready ? load : start} />
    </div>
  )
  if (!state) return <Splash label="Abrindo seus dados" />
  const localOnly = storeMode() === 'local' && (
    <div className="pt-3"><Notice tone="warn">Sem acesso ao banco de dados do Claude nesta visualização. O que você registrar aqui fica salvo só neste aparelho.</Notice></div>
  )
  if (!state.hasProtocol) {
    return (
      <div className="max-w-xl mx-auto px-4 pb-10 safe-top">
        <div className="pt-6"><Lockup size={34} /></div>
        {localOnly}
        <ProfileForm initial={state.profile} first onSaved={load} />
        <Copyright className="mt-6" />
      </div>
    )
  }

  return (
    <div className="max-w-xl mx-auto min-h-full">
      <main className={`px-4 safe-top ${inWorkout ? 'pb-6' : 'pb-28'}`}>
        {!inWorkout && (
          <div className="pt-4 -mb-2 flex items-center justify-between">
            <Lockup size={20} />
            <button onClick={() => go('perfil')} aria-label="Perfil" aria-current={tab === 'perfil' ? 'page' : undefined}
              className={`size-10 -my-2 grid place-items-center rounded-full ${tab === 'perfil' ? 'bg-amber text-ink' : 'bg-deck text-steel'}`}>
              <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true"><path d="M12 12a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9zm0 2c-4.400 0-8 2.200-8 5v2h16v-2c0-2.800-3.600-5-8-5z" /></svg>
            </button>
          </div>
        )}
        {!inWorkout && localOnly}
        {tab === 'inicio' && <Home go={go} />}
        {tab === 'treino' && <Train onWorkoutChange={setInWorkout} />}
        {tab === 'nutricao' && <Nutrition />}
        {tab === 'saude' && <Health />}
        {tab === 'evolucao' && <Progress go={go} />}
        {tab === 'perfil' && <Account profile={state.profile} onChanged={load} />}
        {!inWorkout && <Copyright className="mt-8" />}
      </main>
      {!inWorkout && (
        <nav className="fixed bottom-0 inset-x-0 z-30 bg-deck/95 backdrop-blur border-t border-line safe-bottom" aria-label="Navegação principal">
          <div className="max-w-xl mx-auto grid grid-cols-5">
            {TABS.map((t) => (
              <button key={t.id} onClick={() => go(t.id)} aria-current={tab === t.id ? 'page' : undefined}
                className={`flex flex-col items-center gap-1 pt-2.5 pb-2 text-xs font-medium ${tab === t.id ? 'text-amber' : 'text-steel'}`}>
                <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true"><path d={t.icon} /></svg>
                {t.label}
              </button>
            ))}
          </div>
        </nav>
      )}
    </div>
  )
}
