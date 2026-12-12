import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { botInputSchema } from '../shared/schema'
import type { Bot, BotInput, Conversation, Message } from '../shared/types'

// Ordered migrations; never edit a released one, append a new one.
const MIGRATIONS = [
  `CREATE TABLE bots (id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at INTEGER NOT NULL,
     input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0);
   CREATE TABLE conversations (id TEXT PRIMARY KEY, bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
     title TEXT NOT NULL, session_id TEXT, updated_at INTEGER NOT NULL);
   CREATE TABLE messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
     role TEXT NOT NULL CHECK (role IN ('user','assistant')), content TEXT NOT NULL, created_at INTEGER NOT NULL);
   CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
]

type Row = Record<string, any>

export function openStore(path: string) {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA foreign_keys = ON')
  const version = (db.prepare('PRAGMA user_version').get() as Row).user_version as number
  MIGRATIONS.slice(version).forEach((sql, i) => {
    db.exec(`BEGIN; ${sql}; PRAGMA user_version = ${version + i + 1}; COMMIT;`)
  })

  const toBot = (r: Row): Bot => ({
    ...(JSON.parse(r.data) as BotInput),
    id: r.id, createdAt: r.created_at, inputTokens: r.input_tokens, outputTokens: r.output_tokens,
  })
  const getBot = (id: string): Bot => {
    const row = db.prepare('SELECT * FROM bots WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new Error('Bot introuvable')
    return toBot(row)
  }

  return {
    close: () => db.close(),
    listBots: (): Bot[] => (db.prepare('SELECT * FROM bots ORDER BY created_at').all() as Row[]).map(toBot),
    getBot,
    createBot(input: BotInput): Bot {
      const id = randomUUID()
      db.prepare('INSERT INTO bots (id, data, created_at) VALUES (?, ?, ?)').run(id, JSON.stringify(botInputSchema.parse(input)), Date.now())
      return getBot(id)
    },
    updateBot(id: string, input: BotInput): Bot {
      db.prepare('UPDATE bots SET data = ? WHERE id = ?').run(JSON.stringify(botInputSchema.parse(input)), id)
      return getBot(id)
    },
    removeBot: (id: string) => void db.prepare('DELETE FROM bots WHERE id = ?').run(id),
    addUsage: (botId: string, input: number, output: number) =>
      void db.prepare('UPDATE bots SET input_tokens = input_tokens + ?, output_tokens = output_tokens + ? WHERE id = ?').run(input, output, botId),

    listConversations: (botId: string): Conversation[] =>
      (db.prepare('SELECT * FROM conversations WHERE bot_id = ? ORDER BY updated_at DESC, rowid DESC').all(botId) as Row[])
        .map((r) => ({ id: r.id, botId: r.bot_id, title: r.title, updatedAt: r.updated_at })),
    createConversation(botId: string): Conversation {
      const c = { id: randomUUID(), botId, title: 'Nouvelle conversation', updatedAt: Date.now() }
      db.prepare('INSERT INTO conversations (id, bot_id, title, updated_at) VALUES (?, ?, ?, ?)').run(c.id, botId, c.title, c.updatedAt)
      return c
    },
    getConversation(id: string) {
      const r = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id) as Row | undefined
      if (!r) throw new Error('Conversation introuvable')
      return { id: r.id as string, botId: r.bot_id as string, title: r.title as string, sessionId: (r.session_id ?? null) as string | null }
    },
    setSession: (id: string, sessionId: string | null) =>
      void db.prepare('UPDATE conversations SET session_id = ? WHERE id = ?').run(sessionId, id),
    listMessages: (conversationId: string): Message[] =>
      (db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY rowid').all(conversationId) as Row[])
        .map((r) => ({ id: r.id, role: r.role, content: r.content, createdAt: r.created_at })),
    addMessage(conversationId: string, role: Message['role'], content: string) {
      const now = Date.now()
      db.prepare('INSERT INTO messages (id, conversation_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(randomUUID(), conversationId, role, content, now)
      db.prepare(`UPDATE conversations SET updated_at = ?,
        title = CASE WHEN title = 'Nouvelle conversation' AND ? = 'user' THEN ? ELSE title END WHERE id = ?`)
        .run(now, role, content.slice(0, 60), conversationId)
    },

    getSetting: (key: string): string | undefined =>
      (db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as Row | undefined)?.value,
    setSetting: (key: string, value: string) =>
      void db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value),
  }
}
export type Store = ReturnType<typeof openStore>
