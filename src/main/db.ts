import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { botInputSchema, projectInputSchema, teamInputSchema } from '../shared/schema'
import type { Bot, BotInput, Conversation, Message, Team, TeamConversation, TeamInput, TeamMessage, Project, ProjectInput, ProjectSource } from '../shared/types'

// Ordered migrations; never edit a released one, append a new one.
const MIGRATIONS = [
  `CREATE TABLE bots (id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at INTEGER NOT NULL,
     input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0);
   CREATE TABLE conversations (id TEXT PRIMARY KEY, bot_id TEXT NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
     title TEXT NOT NULL, session_id TEXT, updated_at INTEGER NOT NULL);
   CREATE TABLE messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
     role TEXT NOT NULL CHECK (role IN ('user','assistant')), content TEXT NOT NULL, created_at INTEGER NOT NULL);
   CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
  `CREATE TABLE teams (id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at INTEGER NOT NULL);
   CREATE TABLE team_conversations (id TEXT PRIMARY KEY, team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
     title TEXT NOT NULL, updated_at INTEGER NOT NULL);
   CREATE TABLE team_messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES team_conversations(id) ON DELETE CASCADE,
     kind TEXT NOT NULL CHECK (kind IN ('user','plan','work','final')), bot_id TEXT, author TEXT NOT NULL,
     content TEXT NOT NULL, created_at INTEGER NOT NULL);`,
  `CREATE TABLE projects (id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at INTEGER NOT NULL);`,
  `CREATE TABLE changes (key TEXT PRIMARY KEY, target TEXT NOT NULL, before TEXT, after_hash TEXT NOT NULL);`,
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

  // Deleted bots drop out of their teams; an empty managerId means "choose a new manager".
  const toTeam = (r: Row): Team => {
    const data = JSON.parse(r.data) as TeamInput
    const exists = (id: string) => Boolean(db.prepare('SELECT 1 FROM bots WHERE id = ?').get(id))
    return { id: r.id, name: data.name, managerId: exists(data.managerId) ? data.managerId : '', memberIds: data.memberIds.filter(exists) }
  }
  const getTeam = (id: string): Team => {
    const row = db.prepare('SELECT * FROM teams WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new Error('Équipe introuvable')
    return toTeam(row)
  }

  const toProject = (r: Row): Project => ({ ...(JSON.parse(r.data) as Omit<Project, 'id'>), id: r.id })
  const getProject = (id: string): Project => {
    const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new Error('Projet introuvable')
    return toProject(row)
  }
  const writeProject = (id: string, project: Omit<Project, 'id'>) =>
    void db.prepare('UPDATE projects SET data = ? WHERE id = ?').run(JSON.stringify(project), id)

  return {
    /** A bot reply and who wrote the conversation; user messages are never returned. */
    getReply(scope: 'chat' | 'team', id: string): { content: string; ownerId: string } {
      const row = db.prepare(scope === 'chat'
        ? `SELECT m.content, c.bot_id AS owner FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE m.id = ? AND m.role = 'assistant'`
        : `SELECT m.content, c.team_id AS owner FROM team_messages m JOIN team_conversations c ON c.id = m.conversation_id WHERE m.id = ? AND m.kind != 'user'`,
      ).get(id) as Row | undefined
      if (!row) throw new Error('Réponse introuvable')
      return { content: row.content, ownerId: row.owner }
    },
    getChange(key: string): { target: string; before: string | null; afterHash: string } | undefined {
      const r = db.prepare('SELECT * FROM changes WHERE key = ?').get(key) as Row | undefined
      return r && { target: r.target, before: r.before, afterHash: r.after_hash }
    },
    removeChange: (key: string) => void db.prepare('DELETE FROM changes WHERE key = ?').run(key),
    saveChange: (key: string, c: { target: string; before: string | null; afterHash: string }) =>
      void db.prepare('INSERT OR REPLACE INTO changes (key, target, before, after_hash) VALUES (?, ?, ?, ?)').run(key, c.target, c.before, c.afterHash),
    listProjects: (): Project[] => (db.prepare('SELECT * FROM projects ORDER BY created_at').all() as Row[]).map(toProject),
    getProject,
    createProject(input: ProjectInput, claudeId?: string): Project {
      const id = randomUUID()
      db.prepare('INSERT INTO projects (id, data, created_at) VALUES (?, ?, ?)')
        .run(id, JSON.stringify({ ...projectInputSchema.parse(input), sources: [], claudeId }), Date.now())
      return getProject(id)
    },
    updateProject(id: string, input: ProjectInput): Project {
      const { sources, claudeId } = getProject(id)
      writeProject(id, { ...projectInputSchema.parse(input), sources, claudeId })
      return getProject(id)
    },
    setProjectSources(id: string, sources: ProjectSource[]): Project {
      const { id: _, ...project } = getProject(id)
      const unique = [...new Map(sources.map((s) => [s.path, s])).values()].slice(0, 50)
      writeProject(id, { ...project, sources: unique })
      return getProject(id)
    },
    removeProject: (id: string) => void db.prepare('DELETE FROM projects WHERE id = ?').run(id),
    listTeams: (): Team[] => (db.prepare('SELECT * FROM teams ORDER BY created_at').all() as Row[]).map(toTeam),
    getTeam,
    createTeam(input: TeamInput): Team {
      const id = randomUUID()
      db.prepare('INSERT INTO teams (id, data, created_at) VALUES (?, ?, ?)').run(id, JSON.stringify(teamInputSchema.parse(input)), Date.now())
      return getTeam(id)
    },
    updateTeam(id: string, input: TeamInput): Team {
      db.prepare('UPDATE teams SET data = ? WHERE id = ?').run(JSON.stringify(teamInputSchema.parse(input)), id)
      return getTeam(id)
    },
    removeTeam: (id: string) => void db.prepare('DELETE FROM teams WHERE id = ?').run(id),
    listTeamConversations: (teamId: string): TeamConversation[] =>
      (db.prepare('SELECT * FROM team_conversations WHERE team_id = ? ORDER BY updated_at DESC, rowid DESC').all(teamId) as Row[])
        .map((r) => ({ id: r.id, teamId: r.team_id, title: r.title, updatedAt: r.updated_at })),
    createTeamConversation(teamId: string): TeamConversation {
      const c = { id: randomUUID(), teamId, title: 'Nouvelle mission', updatedAt: Date.now() }
      db.prepare('INSERT INTO team_conversations (id, team_id, title, updated_at) VALUES (?, ?, ?, ?)').run(c.id, teamId, c.title, c.updatedAt)
      return c
    },
    removeTeamConversation: (id: string) => void db.prepare('DELETE FROM team_conversations WHERE id = ?').run(id),
    getTeamConversation(id: string) {
      const r = db.prepare('SELECT * FROM team_conversations WHERE id = ?').get(id) as Row | undefined
      if (!r) throw new Error('Mission introuvable')
      return { id: r.id as string, teamId: r.team_id as string }
    },
    listTeamMessages: (conversationId: string): TeamMessage[] =>
      (db.prepare('SELECT * FROM team_messages WHERE conversation_id = ? ORDER BY rowid').all(conversationId) as Row[])
        .map((r) => ({ id: r.id, kind: r.kind, botId: r.bot_id ?? undefined, author: r.author, content: r.content, createdAt: r.created_at })),
    addTeamMessage(conversationId: string, message: Omit<TeamMessage, 'id' | 'createdAt'>): TeamMessage {
      const saved = { ...message, id: randomUUID(), createdAt: Date.now() }
      db.prepare('INSERT INTO team_messages (id, conversation_id, kind, bot_id, author, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(saved.id, conversationId, saved.kind, saved.botId ?? null, saved.author, saved.content, saved.createdAt)
      db.prepare(`UPDATE team_conversations SET updated_at = ?,
        title = CASE WHEN title = 'Nouvelle mission' AND ? = 'user' THEN ? ELSE title END WHERE id = ?`)
        .run(saved.createdAt, saved.kind, saved.content.slice(0, 60), conversationId)
      return saved
    },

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
    removeConversation: (id: string) => void db.prepare('DELETE FROM conversations WHERE id = ?').run(id),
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
      const id = randomUUID()
      db.prepare('INSERT INTO messages (id, conversation_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(id, conversationId, role, content, now)
      db.prepare(`UPDATE conversations SET updated_at = ?,
        title = CASE WHEN title = 'Nouvelle conversation' AND ? = 'user' THEN ? ELSE title END WHERE id = ?`)
        .run(now, role, content.slice(0, 60), conversationId)
      return id
    },

    getSetting: (key: string): string | undefined =>
      (db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as Row | undefined)?.value,
    setSetting: (key: string, value: string) =>
      void db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value),
  }
}
export type Store = ReturnType<typeof openStore>
