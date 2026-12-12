import Anthropic from '@anthropic-ai/sdk'
import type { Model } from '../../shared/types'
import { classify, ProviderError, type ModelProvider } from './types'

export const API_MODELS: Record<Model, string> = {
  sonnet: 'claude-sonnet-5-5',
  haiku: 'claude-haiku-5-5',
  opus: 'claude-opus-5-5',
  fable: 'claude-fable-5-2',
}

export function createApiProvider(getKey: () => string | null, client?: (key: string) => Anthropic): ModelProvider {
  return {
    async send(req) {
      const apiKey = getKey()
      if (!apiKey) throw new ProviderError('no_api_key', 'Aucune clé API enregistrée')
      const anthropic = client?.(apiKey) ?? new Anthropic({ apiKey })
      try {
        // Plain Messages API call: no `tools` field, so the model cannot act on the machine.
        const stream = anthropic.messages.stream(
          {
            model: API_MODELS[req.model],
            max_tokens: 32_000, // thinking and whole files count towards this
            ...(req.effort ? { output_config: { effort: req.effort } } : {}),
            system: req.system,
            messages: req.history.map((m) => ({ role: m.role, content: m.content })),
          },
          { signal: req.signal },
        )
        stream.on('text', (text) => req.onDelta(text))
        const final = await stream.finalMessage()
        if (final.stop_reason === 'max_tokens') req.onDelta('\n\n_Réponse coupée : limite de longueur atteinte._')
        return { inputTokens: final.usage.input_tokens, outputTokens: final.usage.output_tokens }
      } catch (error) {
        if (req.signal.aborted) throw new DOMException('Arrêté', 'AbortError')
        const detail = error instanceof Error ? error.message : String(error)
        throw new ProviderError(classify(detail), detail)
      }
    },
  }
}
