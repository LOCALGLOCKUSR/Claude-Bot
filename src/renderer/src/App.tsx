import { useCallback, useEffect, useState } from 'react'
import { APP_NAME } from '../../shared/config'
import type { Bot, Project, Settings } from '../../shared/types'
import { Tile } from './AvatarView'
import { BotForm } from './BotForm'
import { Chat } from './Chat'
import { Home } from './Home'
import { ImportProjects } from './ImportProjects'
import { ProjectView } from './ProjectView'
import { SettingsView } from './SettingsView'
import { TeamChat } from './TeamChat'
import { TeamForm } from './TeamForm'
import { UpdateCard, useUpdates } from './Updates'
import { useChat } from './useChat'
import { useTeams } from './useTeams'

export type Route =
  | { view: 'home' }
  | { view: 'form'; botId?: string }
  | { view: 'chat'; botId: string; draft?: string }
  | { view: 'settings' }
  | { view: 'teamForm'; teamId?: string }
  | { view: 'team'; teamId: string }
  | { view: 'project'; projectId?: string }
  | { view: 'import' }

export function App() {
  const [route, setRoute] = useState<Route>({ view: 'home' })
  const [bots, setBots] = useState<Bot[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [logo, setLogo] = useState<string | null>(null)
  const refresh = useCallback(async () => setBots(await window.api.bots.list()), [])
  const chat = useChat(refresh)
  const updates = useUpdates()
  const teams = useTeams(refresh)

  useEffect(() => {
    void refresh()
    void window.api.settings.get().then(setSettings)
    void window.api.projects.list().then(setProjects)
    void window.api.logo.get().then(setLogo)
  }, [refresh])
  useEffect(() => { if (settings) document.documentElement.dataset.theme = settings.theme }, [settings])

  const nav = (label: string, target: Route) => (
    <button className={`min-h-11 cursor-pointer rounded-xl px-3 text-left ${route.view === target.view ? 'bg-sel' : ''}`} onClick={() => setRoute(target)}>
      {label}
    </button>
  )
  const bot = 'botId' in route ? bots.find((b) => b.id === route.botId) : undefined
  const team = 'teamId' in route ? teams.teams.find((t) => t.id === route.teamId) : undefined
  const moodOf = (id: string) => teams.moodOf(id) ?? chat.moodOf(id)
  const project = 'projectId' in route ? projects.find((p) => p.id === route.projectId) : undefined
  const reads = (key: 'botIds' | 'teamIds', id: string) => projects.filter((p) => p[key].includes(id)).map((p) => p.name).join(', ')
  const reloadProjects = async () => setProjects(await window.api.projects.list())

  return (
    <div className="flex h-full">
      <nav className="flex w-64 shrink-0 flex-col gap-1 border-r border-line bg-side p-3">
        <div className="flex items-center gap-2 px-2 pt-2 pb-3 font-serif text-xl">{logo && <img src={logo} alt="" className="size-7 rounded-md" />}{APP_NAME}</div>
        <button className="btn-primary mb-3" onClick={() => setRoute({ view: 'form' })}>+ Nouveau bot</button>
        {nav('Accueil', { view: 'home' })}
        <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        <div className="flex items-center justify-between px-2 pt-3 text-xs text-mut">
          Tes équipes
          <button aria-label="Nouvelle équipe" title="Nouvelle équipe" className="size-8 cursor-pointer rounded-lg text-lg" onClick={() => setRoute({ view: 'teamForm' })}>+</button>
        </div>
        {teams.teams.map((t) => (
          <button key={t.id} onClick={() => setRoute({ view: 'team', teamId: t.id })}
            className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-2 text-left ${team?.id === t.id ? 'bg-sel' : ''}`}>
            <span className="flex -space-x-2">
              {[t.managerId, ...t.memberIds].slice(0, 3).map((id) => bots.find((b) => b.id === id)).map((b) => b && <Tile key={b.id} avatar={b.avatar} size={26} mood={moodOf(b.id)} />)}
            </span>
            <span className="truncate font-semibold">{t.name}</span>
          </button>
        ))}
        <div className="flex items-center justify-between px-2 pt-3 text-xs text-mut">
          Tes projets
          <button aria-label="Nouveau projet" title="Nouveau projet" className="size-8 cursor-pointer rounded-lg text-lg" onClick={() => setRoute({ view: 'project' })}>+</button>
        </div>
        {projects.map((p) => (
          <button key={p.id} onClick={() => setRoute({ view: 'project', projectId: p.id })}
            className={`min-h-11 cursor-pointer truncate rounded-xl px-3 text-left font-semibold ${project?.id === p.id ? 'bg-sel' : ''}`}>{p.name}</button>
        ))}
        <button onClick={() => setRoute({ view: 'import' })}
          className={`min-h-9 cursor-pointer rounded-xl px-3 text-left text-sm text-mut ${route.view === 'import' ? 'bg-sel' : ''}`}>Importer de Claude…</button>
        <div className="px-2 pt-3 pb-1 text-xs text-mut">Tes bots</div>
          {bots.map((b) => (
            <button key={b.id} onClick={() => setRoute({ view: 'chat', botId: b.id })}
              className={`flex cursor-pointer items-center gap-3 rounded-xl p-2 text-left ${bot?.id === b.id ? 'bg-sel' : ''}`}>
              <Tile avatar={b.avatar} size={36} mood={moodOf(b.id)} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{b.name}</span>
                <span className="block truncate text-xs text-mut">{['idle', 'error'].includes(moodOf(b.id)) ? b.role || 'Prêt' : 'En train de répondre…'}</span>
              </span>
            </button>
          ))}
        </div>
        <UpdateCard state={updates} />
        {nav('Réglages', { view: 'settings' })}
      </nav>
      <main className="min-w-0 flex-1 overflow-y-auto">
        {!settings ? null : route.view === 'settings' ? (
          <SettingsView settings={settings} onChange={setSettings} updates={updates} logo={logo} onLogo={setLogo} />
        ) : route.view === 'import' ? (
          <ImportProjects onDone={() => void reloadProjects()} />
        ) : route.view === 'project' ? (
          <ProjectView key={route.projectId ?? 'new'} project={project} bots={bots} teams={teams.teams}
            onSaved={async (saved) => { await reloadProjects(); setRoute({ view: 'project', projectId: saved.id }) }}
            onClosed={async () => { await reloadProjects(); setRoute({ view: 'home' }) }} />
        ) : route.view === 'teamForm' ? (
          <TeamForm key={route.teamId ?? 'new'} bots={bots} team={team} onNewBot={() => setRoute({ view: 'form' })} onDone={async (saved) => {
            await teams.refresh()
            setRoute(saved ? { view: 'team', teamId: saved.id } : { view: 'home' })
          }} />
        ) : route.view === 'team' && team ? (
          <TeamChat key={team.id} reads={reads('teamIds', team.id)} team={team} bots={bots} state={teams}
            onEdit={() => setRoute({ view: 'teamForm', teamId: team.id })} onSettings={() => setRoute({ view: 'settings' })} />
        ) : route.view === 'form' ? (
          <BotForm key={route.botId ?? 'new'} bot={bot} onDone={async (saved) => {
            await refresh()
            await teams.refresh()
            setRoute(saved ? { view: 'chat', botId: saved.id } : { view: 'home' })
          }} />
        ) : route.view === 'chat' && bot ? (
          <Chat key={bot.id} reads={reads('botIds', bot.id)} bot={bot} draft={route.draft} chat={chat}
            onEdit={() => setRoute({ view: 'form', botId: bot.id })}
            onSettings={() => setRoute({ view: 'settings' })}
            onChanged={refresh}
            onDuplicated={async (copy) => { await refresh(); setRoute({ view: 'form', botId: copy.id }) }} />
        ) : (
          <Home bots={bots} settings={settings} go={setRoute} onImported={refresh} />
        )}
      </main>
    </div>
  )
}
