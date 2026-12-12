import { useEffect, useRef, useState } from 'react'
import { DEFAULT_AVATAR } from '../../shared/avatar'
import { summarize } from '../../shared/changes'
import type { Bot, Team, TeamConversation, TeamMessage } from '../../shared/types'
import { Tile } from './AvatarView'
import { Composer } from './Composer'
import { ERRORS } from './Markdown'
import { Reply } from './Reply'
import type { TeamsState } from './useTeams'

const DOING = { plan: 'répartit le travail…', work: 'travaille…', final: 'rédige la synthèse…' }

export function TeamChat({ reads, team, bots, state, onEdit, onSettings }: { reads: string; team: Team; bots: Bot[]; state: TeamsState; onEdit: () => void; onSettings: () => void }) {
  const [conversations, setConversations] = useState<TeamConversation[]>([])
  const [current, setCurrent] = useState<string>()
  const [messages, setMessages] = useState<TeamMessage[]>([])
  const end = useRef<HTMLDivElement>(null)
  const run = current ? state.runs[current] : undefined
  const bot = (id?: string) => bots.find((b) => b.id === id)
  const avatarOf = (id?: string) => bot(id)?.avatar ?? DEFAULT_AVATAR
  const manager = bot(team.managerId)
  const ready = Boolean(manager) && team.memberIds.length > 0

  useEffect(() => {
    void window.api.teams.conversations(team.id).then((list) => setCurrent(list[0]?.id))
  }, [team.id])
  useEffect(() => {
    void window.api.teams.conversations(team.id).then(setConversations)
    if (current) void window.api.teams.messages(current).then(setMessages)
    else setMessages([])
  }, [team.id, current, run?.version])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [messages, run?.active])

  const send = async (text: string) => {
    let id = current
    if (!id) {
      id = (await window.api.teams.start(team.id)).id
      setCurrent(id)
    }
    await state.send(id, text)
  }

  return (
    <div className="flex h-full">
      <section aria-label="Mission" className="mx-auto flex min-w-0 max-w-3xl flex-1 flex-col gap-4 p-6">
        <header className="flex items-center gap-3">
          <h1 className="font-serif text-2xl">{team.name}</h1>
          <span className="truncate text-sm text-mut">{manager ? `Manager : ${manager.name}` : 'Sans manager'}</span>
          {reads && <span className="ml-auto shrink-0 rounded-lg bg-sel px-2 text-sm">Lit : {reads}</span>}
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto" aria-live="polite">
          {!messages.length && !run?.busy && <p className="m-auto max-w-sm text-center text-mut">Donne une mission à l’équipe. {manager?.name ?? 'Le manager'} la répartit puis te rend une synthèse.</p>}
          {messages.map((m) =>
            m.kind === 'user' ? (
              <div key={m.id} className="max-w-[80%] self-end rounded-2xl bg-sel px-4 py-2 whitespace-pre-wrap">{m.content}</div>
            ) : m.kind === 'final' ? (
              <div key={m.id} className="flex items-start gap-3">
                <Tile avatar={avatarOf(m.botId)} size={32} />
                <div className="md min-w-0 pt-1 font-serif text-[17px]"><Reply scope="team" messageId={m.id} content={m.content} /></div>
              </div>
            ) : (
              <details key={m.id} className="card shrink-0 px-4 py-3" open={m.kind === 'plan'}>
                <summary className="flex cursor-pointer items-center gap-3">
                  <Tile avatar={avatarOf(m.botId)} size={28} />
                  <strong>{m.author}</strong>
                  <span className="text-sm text-mut">{m.kind === 'plan' ? 'a réparti le travail' : 'a rendu son travail'}</span>
                </summary>
                <div className="md mt-3 text-sm"><Reply scope="team" messageId={m.id} content={m.content} /></div>
              </details>
            ),
          )}
          {run && Object.entries(run.active).map(([id, live]) => (
            <div key={id} className="flex items-start gap-3">
              <Tile avatar={avatarOf(id)} size={32} mood={live.text ? 'working' : 'thinking'} />
              <div className="min-w-0 pt-1">
                <div className="text-sm text-mut">{bot(id)?.name} {DOING[live.kind]}</div>
                {live.text && <div className="whitespace-pre-wrap font-serif">{live.kind === 'work' ? summarize(live.text).slice(-300) : summarize(live.text)}</div>}
              </div>
            </div>
          ))}
          {run?.error && (
            <div role="alert" className="card flex flex-col gap-2 p-4">
              <strong className="text-err">{ERRORS[run.error.code]}</strong>
              <span className="text-sm break-words text-mut">{run.error.detail}</span>
              <button className="btn-soft self-start" onClick={onSettings}>Ouvrir les réglages</button>
            </div>
          )}
          <div ref={end} />
        </div>
        {ready ? (
          <Composer placeholder={`Une mission pour ${team.name}`} busy={run?.busy} onSend={(t) => void send(t)}
            onStop={() => current && void window.api.teams.stop(current)} />
        ) : (
          <div className="card flex items-center justify-between gap-3 p-4">
            <span>Il manque un manager ou un membre.</span>
            <button className="btn-primary" onClick={onEdit}>Compléter l’équipe</button>
          </div>
        )}
      </section>
      <aside className="hidden w-64 shrink-0 flex-col gap-3 overflow-y-auto border-l border-line p-4 lg:flex">
        <ul className="flex flex-col gap-2">
          {[team.managerId, ...team.memberIds].map((id) => bot(id) && (
            <li key={id} className="flex items-center gap-3">
              <Tile avatar={avatarOf(id)} size={36} mood={state.moodOf(id)} />
              <span className="min-w-0"><span className="block truncate font-semibold">{bot(id)!.name}</span>
                <span className="block truncate text-xs text-mut">{id === team.managerId ? 'Manager' : bot(id)!.role}</span></span>
            </li>
          ))}
        </ul>
        <button className="btn-soft" onClick={onEdit}>Modifier l’équipe</button>
        <button className="btn-primary" onClick={() => setCurrent(undefined)}>Nouvelle mission</button>
        <h2 className="font-serif text-lg">Historique</h2>
        <ul className="flex flex-col gap-1">
          {conversations.map((c) => (
            <li key={c.id} className="flex items-center"><button className={`min-w-0 flex-1 cursor-pointer truncate rounded-lg px-2 py-2 text-left text-sm ${c.id === current ? 'bg-sel' : ''}`} onClick={() => setCurrent(c.id)}>{c.title}</button>
              <button aria-label={`Supprimer « ${c.title} »`} title="Supprimer" className="size-9 shrink-0 cursor-pointer rounded-lg text-mut" onClick={async () => {
                if (!(await window.api.teams.removeConversation(c.id))) return
                setConversations((list) => list.filter((x) => x.id !== c.id))
                if (c.id === current) setCurrent(undefined)
              }}>×</button></li>
          ))}
        </ul>
      </aside>
    </div>
  )
}
