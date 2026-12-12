import type { z } from 'zod'
import type { accessSchema, botInputSchema, effortSchema, modelSchema, providerSchema, themeSchema } from './schema'

export type BotInput = z.infer<typeof botInputSchema>
export type Model = z.infer<typeof modelSchema>
export type ProviderKind = z.infer<typeof providerSchema>
export type Effort = z.infer<typeof effortSchema>
export type Access = z.infer<typeof accessSchema>
export type Theme = z.infer<typeof themeSchema>

export interface Bot extends BotInput {
  id: string
  createdAt: number
  inputTokens: number
  outputTokens: number
}
export interface Conversation { id: string; botId: string; title: string; updatedAt: number }
export interface Message { id: string; role: 'user' | 'assistant'; content: string; createdAt: number }

export type ErrorCode = 'not_logged_in' | 'no_api_key' | 'claude_missing' | 'rate_limit' | 'network' | 'model_unavailable' | 'unknown'

export type ChatEvent =
  | { conversationId: string; type: 'delta'; text: string }
  | { conversationId: string; type: 'done' }
  | { conversationId: string; type: 'error'; code: ErrorCode; detail: string }

export interface UpdateState {
  status: 'idle' | 'latest' | 'available' | 'downloading' | 'ready' | 'error'
  current: string
  version?: string
  percent?: number
  detail?: string
}
export interface TeamInput { name: string; managerId: string; memberIds: string[] }
export interface Team extends TeamInput { id: string }
export interface TeamConversation { id: string; teamId: string; title: string; updatedAt: number }
export type TeamMessageKind = 'user' | 'plan' | 'work' | 'final'
export interface TeamMessage { id: string; kind: TeamMessageKind; botId?: string; author: string; content: string; createdAt: number }
export type TeamEvent =
  | { conversationId: string; type: 'start'; botId: string; kind: 'plan' | 'work' | 'final' }
  | { conversationId: string; type: 'delta'; botId: string; text: string }
  | { conversationId: string; type: 'end'; botId: string }
  | { conversationId: string; type: 'message'; message: TeamMessage }
  | { conversationId: string; type: 'done' }
  | { conversationId: string; type: 'error'; code: ErrorCode; detail: string }

/** `repo` (GitHub) and `claude` (data export) mark copies kept by the app: read-only. */
export interface ProjectSource { path: string; kind: 'file' | 'folder'; repo?: string; claude?: boolean }
export interface ProjectInput { name: string; instructions: string; botIds: string[]; teamIds: string[]; access: Access }
export interface Project extends ProjectInput { id: string; sources: ProjectSource[]; claudeId?: string }
export interface ProjectPreview { files: string[]; chars: number; skipped: number; truncated: boolean; missing: string[] }

export type ChangeScope = 'chat' | 'team'
export interface ChangePreview {
  index: number
  path: string
  status: 'ready' | 'applied' | 'refused'
  reason?: string
  before: string | null
  after: string
  /** Proof of what was on screen: applying is refused if the file changed since. */
  stamp: string
  canUndo: boolean
  /** Set when the automatic mode left this one for the user to decide. */
  pause?: string
  risky: boolean
}

export interface Settings { provider: ProviderKind; theme: Theme; hasApiKey: boolean }
export interface ClaudeStatus { installed: boolean; loggedIn: boolean; path?: string }

export interface Api {
  bots: {
    list(): Promise<Bot[]>
    create(input: BotInput): Promise<Bot>
    update(id: string, input: BotInput): Promise<Bot>
    duplicate(id: string): Promise<Bot>
    remove(id: string): Promise<boolean>
    exportToFile(id: string): Promise<boolean>
    importFromFile(): Promise<Bot | null>
  }
  chat: {
    conversations(botId: string): Promise<Conversation[]>
    messages(conversationId: string): Promise<Message[]>
    start(botId: string): Promise<Conversation>
    send(conversationId: string, text: string): Promise<void>
    removeConversation(conversationId: string): Promise<boolean>
    stop(conversationId: string): Promise<void>
    onEvent(listener: (event: ChatEvent) => void): () => void
  }
  teams: {
    list(): Promise<Team[]>
    create(input: TeamInput): Promise<Team>
    update(id: string, input: TeamInput): Promise<Team>
    remove(id: string): Promise<boolean>
    conversations(teamId: string): Promise<TeamConversation[]>
    messages(conversationId: string): Promise<TeamMessage[]>
    start(teamId: string): Promise<TeamConversation>
    send(conversationId: string, text: string): Promise<void>
    removeConversation(conversationId: string): Promise<boolean>
    stop(conversationId: string): Promise<void>
    onEvent(listener: (event: TeamEvent) => void): () => void
  }
  projects: {
    list(): Promise<Project[]>
    create(input: ProjectInput): Promise<Project>
    update(id: string, input: ProjectInput): Promise<Project>
    remove(id: string): Promise<boolean>
    /** Opens a system dialog; paths are never chosen by the interface itself. */
    addSources(id: string, kind: ProjectSource['kind']): Promise<Project>
    removeSource(id: string, path: string): Promise<Project>
    preview(id: string): Promise<ProjectPreview>
    /** Downloads (or downloads again) a public GitHub repository. */
    addRepo(id: string, repo: string): Promise<Project>
    /** Asks for the data export of the Claude account. Returns the number of projects, 0 if cancelled. */
    importFromClaude(): Promise<number>
  }
  changes: {
    preview(scope: ChangeScope, messageId: string): Promise<ChangePreview[]>
    apply(scope: ChangeScope, messageId: string, index: number, stamp: string): Promise<ChangePreview[]>
    undo(scope: ChangeScope, messageId: string, index: number): Promise<ChangePreview[]>
  }
  logo: {
    get(): Promise<string | null>
    set(png: string | null): Promise<string | null>
    pick(): Promise<string | null>
  }
  settings: {
    get(): Promise<Settings>
    setProvider(p: ProviderKind): Promise<Settings>
    setTheme(t: Theme): Promise<Settings>
    setApiKey(key: string): Promise<Settings>
    claudeStatus(): Promise<ClaudeStatus>
  }
  claude: {
    /** Asks for a folder, then downloads Claude Code there. False if the user cancels. */
    install(): Promise<boolean>
    login(): Promise<void>
    onProgress(listener: (percent: number) => void): () => void
  }
  updates: {
    get(): Promise<UpdateState>
    check(): Promise<UpdateState>
    download(): Promise<void>
    install(): Promise<void>
    onState(listener: (state: UpdateState) => void): () => void
  }
}
