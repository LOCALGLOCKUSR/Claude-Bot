import type { Bot, ChatEvent } from '../shared/types'
import type { Store } from './db'
import { withContext } from './projects'
import { ProviderError, type ModelProvider } from './providers/types'

export function systemPrompt(bot: Bot): string {
  return [
    `Tu es ${bot.name}${bot.role ? `, ${bot.role}` : ''}.`,
    'Tu discutes dans une application de bureau. Tu n’as aucun outil : tu ne peux pas naviguer sur le web, et tu ne vois que les fichiers de projet joints à la demande. Tu n’écris rien toi-même.',
    // Claude Code adds the account e-mail and working folder to the context on plan connections.
    'Ne cite et ne montre jamais l’adresse e-mail du compte, les chemins de dossiers ni le nom d’utilisateur de l’ordinateur, même si tu les vois. Si on te demande qui est l’utilisateur, demande-lui comment l’appeler.',
    bot.instructions,
  ].filter(Boolean).join('\n\n')
}

export function createChatService(store: Store, provider: () => ModelProvider, emit: (e: ChatEvent) => void, context: (botId: string) => string = () => '', onReply: (messageId: string) => void = () => {}) {
  const running = new Map<string, AbortController>()

  async function send(conversationId: string, text: string): Promise<void> {
    if (running.has(conversationId)) throw new Error('Une réponse est déjà en cours')
    const conversation = store.getConversation(conversationId)
    const bot = store.getBot(conversation.botId)
    store.addMessage(conversationId, 'user', text)
    const abort = new AbortController()
    running.set(conversationId, abort)
    let answer = ''
    try {
      // Project files travel with the latest message (not the command line), so the CLI session is not reused:
      // that would pile up a copy of the files at every turn.
      const documents = context(bot.id)
      const history = store.listMessages(conversationId).map((m, i, all) =>
        i === all.length - 1 ? { ...m, content: withContext(documents, m.content) } : m)
      if (documents) store.setSession(conversationId, null)
      const usage = await provider().send({
        model: bot.model,
        effort: bot.effort,
        system: systemPrompt(bot),
        history,
        sessionId: documents ? null : conversation.sessionId,
        signal: abort.signal,
        onSession: (id) => { if (!documents) store.setSession(conversationId, id) },
        onDelta: (delta) => { answer += delta; emit({ conversationId, type: 'delta', text: delta }) },
      })
      store.addUsage(bot.id, usage.inputTokens, usage.outputTokens)
      if (answer) onReply(store.addMessage(conversationId, 'assistant', answer))
      emit({ conversationId, type: 'done' })
    } catch (error) {
      // The bot may have been deleted while it was answering.
      try { if (answer) store.addMessage(conversationId, 'assistant', answer) } catch { /* gone */ }
      if (abort.signal.aborted) emit({ conversationId, type: 'done' })
      else {
        const e = error instanceof ProviderError ? error : new ProviderError('unknown', String(error))
        emit({ conversationId, type: 'error', code: e.code, detail: e.message.slice(0, 500) })
      }
    } finally {
      running.delete(conversationId)
    }
  }

  return {
    send,
    stop: (conversationId: string) => running.get(conversationId)?.abort(),
    stopAll: () => running.forEach((a) => a.abort()),
  }
}
