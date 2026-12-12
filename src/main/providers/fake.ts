import type { ModelProvider } from './types'

/** Offline provider for tests and development (never used in a packaged app). */
export function createFakeProvider(reply = 'Réponse de test.', delayMs = 5): ModelProvider {
  return {
    async send(req) {
      req.onSession('fake-session')
      // Lets the team screens be tried offline: the manager hands out two tasks.
      if (req.system.includes('"assignments"')) {
        req.onDelta('{"assignments":[{"member":1,"task":"Préparer la première partie (démo)"},{"member":2,"task":"Préparer la seconde partie (démo)"}]}')
        return { inputTokens: 10, outputTokens: 5 }
      }
      for (const word of reply.split(/(?<= )/)) {
        await new Promise((r) => setTimeout(r, delayMs))
        if (req.signal.aborted) throw new DOMException('Arrêté', 'AbortError')
        req.onDelta(word)
      }
      return { inputTokens: 10, outputTokens: 5 }
    },
  }
}
