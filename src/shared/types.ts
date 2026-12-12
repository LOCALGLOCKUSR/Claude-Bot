import type { z } from 'zod'
import type { botInputSchema, modelSchema, providerSchema, themeSchema } from './schema'

export type BotInput = z.infer<typeof botInputSchema>
export type Model = z.infer<typeof modelSchema>
export type ProviderKind = z.infer<typeof providerSchema>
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

export interface Settings { provider: ProviderKind; theme: Theme; hasApiKey: boolean }
export interface ClaudeStatus { installed: boolean; loggedIn: boolean }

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
    stop(conversationId: string): Promise<void>
    onEvent(listener: (event: ChatEvent) => void): () => void
  }
  settings: {
    get(): Promise<Settings>
    setProvider(p: ProviderKind): Promise<Settings>
    setTheme(t: Theme): Promise<Settings>
    setApiKey(key: string): Promise<Settings>
    claudeStatus(): Promise<ClaudeStatus>
  }
}
