import { useRef, useState } from 'react'
import { api, Profile, today } from '../api'
import { Button, Card, Confirm, Notice, PageTitle } from '../ui'
import ProfileForm from './ProfileForm'

export default function Account({ profile, onChanged }: { profile: Profile | null; onChanged: () => void }) {
  const [message, setMessage] = useState<{ tone: 'good' | 'error' | 'info'; text: string } | null>(null)
  const [pending, setPending] = useState<any | null>(null)
  const [busy, setBusy] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const file = useRef<HTMLInputElement>(null)

  const exportData = async () => {
    try {
      const data = await api('/backup')
      const downloads = await (window as any).claude?.use?.('downloads')
      if (!downloads) {
        setMessage({ tone: 'error', text: 'Esta visualização não permite baixar arquivos. Abra o Forja pelo aplicativo ou pelo site do Claude e tente de novo.' })
        return
      }
      await downloads.save({ filename: `forja-backup-${today()}.json`, data: JSON.stringify(data, null, 2) })
      setMessage({ tone: 'good', text: 'Cópia de segurança salva.' })
    } catch (e: any) {
      setMessage(e?.code === 'declined' ? { tone: 'info', text: 'Download cancelado. Nada foi baixado.' } : { tone: 'error', text: 'Não foi possível baixar a cópia agora. Tente de novo.' })
    }
  }

  const chooseFile = async (f: File) => {
    setMessage(null)
    try {
      setPending(JSON.parse(await f.text()))
    } catch {
      setMessage({ tone: 'error', text: 'Este arquivo não é uma cópia de segurança do Forja.' })
    }
  }

  const restore = async () => {
    setBusy(true)
    try {
      const r = await api('/backup/restore', { method: 'POST', body: pending })
      setMessage({ tone: 'good', text: `Cópia restaurada: ${r.sessions} treinos, ${r.sets} séries e ${r.meals} refeições.` })
      setFormKey((k) => k + 1)
      onChanged()
    } catch (e: any) {
      setMessage({ tone: 'error', text: e.message || 'Não foi possível restaurar a cópia.' })
    } finally {
      setBusy(false)
      setPending(null)
    }
  }

  return (
    <div>
      <PageTitle title="Perfil" sub="Mantenha a avaliação em dia: ela alimenta o treino e a dieta." />
      <div className="space-y-4">
        <ProfileForm key={formKey} initial={profile} onSaved={onChanged} />

        <Card>
          <h2 className="text-2xl mb-2">Onde ficam seus dados</h2>
          <p className="text-sm text-chalk/90">O Forja roda dentro do Claude e guarda tudo no banco de dados do próprio aplicativo, ligado à sua conta. Abra pelo aplicativo do Claude no celular ou pelo site: os registros são os mesmos nos dois. O reconhecimento das refeições por foto usa o Claude da sua conta.</p>
        </Card>

        <Card>
          <h2 className="text-2xl mb-2">Cópia de segurança</h2>
          <p className="text-sm text-chalk/90 mb-3">Baixe um arquivo com todos os seus dados: avaliação, medidas, protocolos, treinos e refeições. Faça isso ao fim de cada protocolo. Cópias baixadas da versão anterior do Forja também podem ser restauradas aqui.</p>
          <div className="flex gap-2">
            <Button kind="quiet" className="flex-1" onClick={exportData}>Baixar cópia</Button>
            <Button kind="quiet" className="flex-1" onClick={() => file.current?.click()}>Restaurar cópia</Button>
            <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) chooseFile(f); e.target.value = '' }} />
          </div>
          {message && <div className="mt-3"><Notice tone={message.tone}>{message.text}</Notice></div>}
        </Card>
      </div>

      <Confirm open={pending !== null} title="Restaurar cópia" action="Restaurar" busy={busy} onConfirm={restore} onCancel={() => setPending(null)}>
        Restaurar substitui todos os dados atuais pelos da cópia. O que foi registrado depois dela será apagado e não pode ser recuperado.
      </Confirm>
    </div>
  )
}
