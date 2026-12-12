import type { Effort, ErrorCode, Message, Model } from '../../shared/types'

export interface SendRequest {
  model: Model
  effort?: Effort
  system: string
  /** Previous turns plus the new user message (last). */
  history: Pick<Message, 'role' | 'content'>[]
  sessionId: string | null
  signal: AbortSignal
  onDelta: (text: string) => void
  onSession: (sessionId: string) => void
}
export interface Usage { inputTokens: number; outputTokens: number }
/** Chat only: implementations must never give the model any tool. */
export interface ModelProvider { send(request: SendRequest): Promise<Usage> }

export class ProviderError extends Error {
  constructor(readonly code: ErrorCode, message: string) { super(message) }
}

export function classify(text: string): ErrorCode {
  const t = text.toLowerCase()
  if (/not logged in|please run \/login|authentication|invalid api key|401/.test(t)) return 'not_logged_in'
  if (/rate.?limit|usage limit|429|overloaded|529/.test(t)) return 'rate_limit'
  if (/model.*(not found|not available|not exist)|404.*model/.test(t)) return 'model_unavailable'
  if (/enotfound|econnrefused|econnreset|etimedout|network|connection error|fetch failed/.test(t)) return 'network'
  return 'unknown'
}
