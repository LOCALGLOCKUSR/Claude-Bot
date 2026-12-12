import { useEffect, useRef, useState } from 'react'
import { summarize } from '../../shared/changes'
import type { Bot, Conversation, Message } from '../../shared/types'
import { AvatarView, Tile } from './AvatarView'
import { Composer } from './Composer'
import { ModelPicker } from './ModelPicker'
import { ERRORS } from './Markdown'
import { Reply } from './Reply'
import type { ChatState } from './useChat'

interface Props { reads: string; bot: Bot; draft?: string; chat: ChatState; onEdit: () => void; onSettings: () => void; onChanged: () => void; onDuplicated: (copy: Bot) => void }

export function Chat({ reads, bot, draft, chat, onEdit, onSettings, onChanged, onDuplicated }: Props) {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [current, setCurrent] = useState<string>()
  const [messages, setMessages] = useState<Message[]>([])
  const end = useRef<HTMLDivElement>(null)
  const started = useRef(false)
  const stream = current ? chat.streams[current] : undefined

  const send = async (text: string, conversationId = current) => {
    let id = conversationId
    if (!id) {
      id = (await window.api.chat.start(bot.id)).id
      setCurrent(id)
    }
    await chat.send(bot.id, id, text)
  }

  useEffect(() => {
    if (started.current) return
    started.current = true
    void window.api.chat.conversations(bot.id).then((list) => {
      if (draft) void send(draft, undefined)
      else setCurrent(list[0]?.id)
    })
  }, [bot.id])

  useEffect(() => {
    void window.api.chat.conversations(bot.id).then(setConversations)
    if (current) void window.api.chat.messages(current).then(setMessages)
    else setMessages([])
  }, [bot.id, current, stream?.version])

  // Braces matter: recent Chromium returns a Promise here, which React would call as a cleanup.
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [messages, stream?.text])

  const mood = chat.moodOf(bot.id)
  return (
    <div className="flex h-full">
      <section aria-label="Conversation" className="mx-auto flex min-w-0 max-w-3xl flex-1 flex-col gap-4 p-6">
        <header className="flex items-baseline gap-3">
          <h1 className="font-serif text-2xl">{bot.name}</h1>
          <span className="truncate text-sm text-mut">{bot.role}</span>
          {reads && <span className="ml-auto shrink-0 rounded-lg bg-sel px-2 text-sm">Lit : {reads}</span>}
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto" aria-live="polite">
          {!messages.length && !stream?.busy && <p className="m-auto text-mut">Écris un message pour commencer.</p>}
          {messages.map((m) => m.role === 'user' ? (
            <div key={m.id} className="max-w-[80%] self-end rounded-2xl bg-sel px-4 py-2 whitespace-pre-wrap">{m.content}</div>
          ) : (
            <div key={m.id} className="flex items-start gap-3">
              <Tile avatar={bot.avatar} size={32} />
              <div className="md min-w-0 pt-1 font-serif text-[17px]"><Reply scope="chat" messageId={m.id} content={m.content} /></div>
            </div>
          ))}
          {stream?.busy && (
            <div className="flex items-start gap-3">
              <Tile avatar={bot.avatar} size={32} mood={mood} />
              <div className="min-w-0 pt-1 font-serif text-[17px] whitespace-pre-wrap">{summarize(stream.text) || <span className="text-mut">{bot.name} réfléchit…</span>}</div>
            </div>
          )}
          {stream?.error && (
            <div role="alert" className="card flex flex-col gap-2 p-4">
              <strong className="text-err">{ERRORS[stream.error.code]}</strong>
              <span className="text-sm break-words text-mut">{stream.error.detail}</span>
              <button className="btn-soft self-start" onClick={onSettings}>Ouvrir les réglages</button>
            </div>
          )}
          <div ref={end} />
        </div>
        <ModelPicker value={bot} onChange={async (patch) => {
          const { id, createdAt: _, inputTokens: __, outputTokens: ___, ...input } = bot
          await window.api.bots.update(id, { ...input, ...patch })
          onChanged()
        }} />
        <Composer placeholder={`Écris à ${bot.name}`} busy={stream?.busy} onSend={(t) => void send(t)}
          onStop={() => current && void window.api.chat.stop(current)} />
      </section>
      <aside className="hidden w-64 shrink-0 flex-col gap-3 overflow-y-auto border-l border-line p-4 lg:flex">
        <div className="flex justify-center rounded-2xl bg-[#20231F] py-6"><AvatarView avatar={bot.avatar} size={112} mood={mood} /></div>
        <p className="text-center text-sm text-mut">{{ idle: 'Au repos', thinking: 'Réflexion', working: 'Au travail', error: 'Erreur' }[mood]}</p>
        <div className="flex gap-2">
          <button className="btn-soft flex-1" onClick={onEdit}>Modifier</button>
          <button className="btn-soft flex-1" onClick={async () => onDuplicated(await window.api.bots.duplicate(bot.id))}>Dupliquer</button>
        </div>
        <button className="btn-soft" onClick={() => void window.api.bots.exportToFile(bot.id)}>Exporter</button>
        <p className="text-xs text-mut">Tokens : {bot.inputTokens.toLocaleString('fr-FR')} envoyés, {bot.outputTokens.toLocaleString('fr-FR')} reçus</p>
        <button className="btn-primary" onClick={() => setCurrent(undefined)}>Nouvelle conversation</button>
        <h2 className="font-serif text-lg">Historique</h2>
        <ul className="flex flex-col gap-1">
          {conversations.map((c) => (
            <li key={c.id} className="flex items-center"><button className={`min-w-0 flex-1 cursor-pointer truncate rounded-lg px-2 py-2 text-left text-sm ${c.id === current ? 'bg-sel' : ''}`} onClick={() => setCurrent(c.id)}>{c.title}</button>
              <button aria-label={`Supprimer « ${c.title} »`} title="Supprimer" className="size-9 shrink-0 cursor-pointer rounded-lg text-mut" onClick={async () => {
                if (!(await window.api.chat.removeConversation(c.id))) return
                setConversations((list) => list.filter((x) => x.id !== c.id))
                if (c.id === current) setCurrent(undefined)
              }}>×</button></li>
          ))}
        </ul>
      </aside>
    </div>
  )
}
