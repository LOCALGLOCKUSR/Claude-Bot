import { useEffect, useState } from 'react'
import { DEFAULT_AVATAR } from '../../shared/avatar'
import type { Bot, ClaudeStatus, Settings } from '../../shared/types'
import type { Route } from './App'
import { AvatarView, Tile } from './AvatarView'
import { ClaudeHelp, needsSetup } from './ClaudeHelp'
import { Composer } from './Composer'

export function Home({ bots, settings, go, onImported }: { bots: Bot[]; settings: Settings; go: (r: Route) => void; onImported: () => void }) {
  const [picked, setPicked] = useState<string>()
  const [status, setStatus] = useState<ClaudeStatus>()
  const [error, setError] = useState('')
  const check = () => void window.api.settings.claudeStatus().then(setStatus)
  useEffect(check, [])
  const bot = bots.find((b) => b.id === picked) ?? bots[0]

  const importBot = async () => {
    setError('')
    try { if (await window.api.bots.importFromFile()) onImported() }
    catch { setError('Ce fichier n’est pas un bot valide.') }
  }

  return (
    <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center gap-6 p-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="float"><AvatarView avatar={bot?.avatar ?? DEFAULT_AVATAR} size={96} /></span>
        <h1 className="font-serif text-4xl">{bot ? 'Bonjour, sur quoi on bosse ?' : 'Bienvenue, crée ton premier bot'}</h1>
      </div>
      {needsSetup(settings, status) && <ClaudeHelp settings={settings} status={status} onRetry={check} onSettings={() => go({ view: 'settings' })} />}
      {bot ? (
        <>
          <Composer placeholder={`Demande quelque chose à ${bot.name}`} onSend={(draft) => go({ view: 'chat', botId: bot.id, draft })}
            footer={
              <select aria-label="Bot" className="field w-auto" value={bot.id} onChange={(e) => setPicked(e.target.value)}>
                {bots.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            } />
          <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
            {bots.map((b) => (
              <button key={b.id} className="card flex cursor-pointer items-center gap-3 p-4 text-left" onClick={() => go({ view: 'chat', botId: b.id })}>
                <Tile avatar={b.avatar} size={48} />
                <span className="min-w-0"><span className="block truncate font-semibold">{b.name}</span><span className="block truncate text-sm text-mut">{b.role}</span></span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <button className="btn-primary self-center" onClick={() => go({ view: 'form' })}>Créer un bot</button>
      )}
      <button className="btn-soft self-center" onClick={importBot}>Importer un bot</button>
      {error && <p role="alert" className="text-center text-err">{error}</p>}
    </div>
  )
}
