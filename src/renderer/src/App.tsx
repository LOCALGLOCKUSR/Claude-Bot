import { useCallback, useEffect, useState } from 'react'
import { APP_NAME } from '../../shared/config'
import type { Bot, Settings } from '../../shared/types'
import { Tile } from './AvatarView'
import { BotForm } from './BotForm'
import { Chat } from './Chat'
import { Home } from './Home'
import { SettingsView } from './SettingsView'
import { UpdateCard, useUpdates } from './Updates'
import { useChat } from './useChat'

export type Route =
  | { view: 'home' }
  | { view: 'form'; botId?: string }
  | { view: 'chat'; botId: string; draft?: string }
  | { view: 'settings' }

export function App() {
  const [route, setRoute] = useState<Route>({ view: 'home' })
  const [bots, setBots] = useState<Bot[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const refresh = useCallback(async () => setBots(await window.api.bots.list()), [])
  const chat = useChat(refresh)
  const updates = useUpdates()

  useEffect(() => {
    void refresh()
    void window.api.settings.get().then(setSettings)
  }, [refresh])
  useEffect(() => { if (settings) document.documentElement.dataset.theme = settings.theme }, [settings])

  const nav = (label: string, target: Route) => (
    <button className={`min-h-11 cursor-pointer rounded-xl px-3 text-left ${route.view === target.view ? 'bg-sel' : ''}`} onClick={() => setRoute(target)}>
      {label}
    </button>
  )
  const bot = 'botId' in route ? bots.find((b) => b.id === route.botId) : undefined

  return (
    <div className="flex h-full">
      <nav className="flex w-64 shrink-0 flex-col gap-1 border-r border-line bg-side p-3">
        <div className="px-2 pt-2 pb-3 font-serif text-xl">{APP_NAME}</div>
        <button className="btn-primary mb-3" onClick={() => setRoute({ view: 'form' })}>+ Nouveau bot</button>
        {nav('Accueil', { view: 'home' })}
        <div className="px-2 pt-3 pb-1 text-xs text-mut">Tes bots</div>
        <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
          {bots.map((b) => (
            <button key={b.id} onClick={() => setRoute({ view: 'chat', botId: b.id })}
              className={`flex cursor-pointer items-center gap-3 rounded-xl p-2 text-left ${bot?.id === b.id ? 'bg-sel' : ''}`}>
              <Tile avatar={b.avatar} size={36} mood={chat.moodOf(b.id)} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{b.name}</span>
                <span className="block truncate text-xs text-mut">{chat.moodOf(b.id) === 'idle' ? b.role || 'Prêt' : 'En train de répondre…'}</span>
              </span>
            </button>
          ))}
        </div>
        <UpdateCard state={updates} />
        {nav('Réglages', { view: 'settings' })}
      </nav>
      <main className="min-w-0 flex-1 overflow-y-auto">
        {!settings ? null : route.view === 'settings' ? (
          <SettingsView settings={settings} onChange={setSettings} updates={updates} />
        ) : route.view === 'form' ? (
          <BotForm key={route.botId ?? 'new'} bot={bot} onDone={async (saved) => {
            await refresh()
            setRoute(saved ? { view: 'chat', botId: saved.id } : { view: 'home' })
          }} />
        ) : route.view === 'chat' && bot ? (
          <Chat key={bot.id} bot={bot} draft={route.draft} chat={chat}
            onEdit={() => setRoute({ view: 'form', botId: bot.id })}
            onSettings={() => setRoute({ view: 'settings' })}
            onDuplicated={async (copy) => { await refresh(); setRoute({ view: 'form', botId: copy.id }) }} />
        ) : (
          <Home bots={bots} settings={settings} go={setRoute} onImported={refresh} />
        )}
      </main>
    </div>
  )
}
