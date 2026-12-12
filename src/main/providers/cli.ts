import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { createInterface } from 'node:readline'
import { classify, ProviderError, type ModelProvider, type SendRequest, type Usage } from './types'

/** Finds the user's own, unmodified Claude Code binary. It is never bundled. */
export function findClaude(env: NodeJS.ProcessEnv = process.env, platform = process.platform, chosen?: string): string | null {
  if (chosen && existsSync(chosen)) return chosen
  const name = platform === 'win32' ? 'claude.exe' : 'claude'
  const dirs = [join(homedir(), '.local', 'bin'), ...(env.PATH ?? env.Path ?? '').split(delimiter)]
  return dirs.filter(Boolean).map((d) => join(d, name)).find((p) => existsSync(p)) ?? null
}

/** Environment for the child: an API key in the user's env must not silently bill the API. */
export function childEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const copy = { ...env }
  delete copy.ANTHROPIC_API_KEY
  delete copy.ANTHROPIC_AUTH_TOKEN
  return copy
}

export function claudeArgs(model: string, system: string, sessionId: string | null, effort?: string): string[] {
  return [
    '-p',
    '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
    '--model', model,
    ...(effort ? ['--effort', effort] : []),
    '--system-prompt', system,
    // No tools, no MCP servers, no user hooks or settings, no skills.
    '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--disable-slash-commands',
    ...(sessionId ? ['--resume', sessionId] : []),
  ]
}

export function transcriptPrompt(history: SendRequest['history']): string {
  const last = history.at(-1)!.content
  if (history.length === 1) return last
  const past = history.slice(0, -1).map((m) => `${m.role === 'user' ? 'Utilisateur' : 'Toi'} : ${m.content}`).join('\n\n')
  return `Conversation précédente :\n\n${past.slice(-60_000)}\n\nNouveau message :\n${last}`
}

export function createCliProvider(options: { cwd: string; binary?: () => string | null; env?: (binary: string) => NodeJS.ProcessEnv }): ModelProvider {
  const locate = options.binary ?? (() => findClaude())

  const run = (req: SendRequest, sessionId: string | null): Promise<Usage> =>
    new Promise((resolve, reject) => {
      const binary = locate()
      if (!binary) return reject(new ProviderError('claude_missing', 'Claude Code est introuvable'))
      // Arguments are passed as an array, the message goes through stdin: no shell involved.
      const child = spawn(binary, claudeArgs(req.model, req.system, sessionId, req.effort), {
        cwd: options.cwd, env: { ...childEnv(process.env), ...options.env?.(binary) }, shell: false, windowsHide: true, signal: req.signal,
      })
      let stderr = ''
      let result: any = null
      let violation = false
      child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-4000) })
      createInterface({ input: child.stdout }).on('line', (line) => {
        let event: any
        try { event = JSON.parse(line) } catch { return }
        if (event.type === 'system' && event.subtype === 'init') {
          if (event.tools?.length) { violation = true; child.kill(); return }
          if (event.session_id) req.onSession(event.session_id)
        } else if (event.type === 'stream_event' && event.event?.delta?.type === 'text_delta') {
          req.onDelta(event.event.delta.text)
        } else if (event.type === 'result') result = event
      })
      child.on('error', (e) => reject(e.name === 'AbortError' ? e : new ProviderError('unknown', e.message)))
      child.stdin.on('error', () => {})
      child.on('close', () => {
        if (req.signal.aborted) return reject(new DOMException('Arrêté', 'AbortError'))
        if (violation) return reject(new ProviderError('unknown', 'Claude Code a activé des outils : réponse bloquée'))
        if (!result || result.is_error) {
          const detail = String(result?.result ?? result?.errors?.join(' ') ?? stderr).trim()
          if (/unknown option/i.test(detail))
            return reject(new ProviderError('unknown', `Ta version de Claude Code est trop ancienne. Mets-la à jour dans les Réglages. (${detail})`))
          return reject(new ProviderError(classify(detail), detail || 'Claude Code s’est arrêté sans réponse'))
        }
        const u = result.usage ?? {}
        resolve({
          inputTokens: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
          outputTokens: u.output_tokens ?? 0,
        })
      })
      child.stdin.end(sessionId ? req.history.at(-1)!.content : transcriptPrompt(req.history))
    })

  return {
    async send(req) {
      try {
        return await run(req, req.sessionId)
      } catch (error) {
        // A lost session (cleared cache, other machine) is replayed once from our own history.
        if (req.sessionId && error instanceof Error && /no conversation found/i.test(error.message)) return run(req, null)
        throw error
      }
    },
  }
}

/** Uses `claude auth status`; we never read credentials ourselves. */
export function claudeStatus(binary = findClaude()): Promise<{ installed: boolean; loggedIn: boolean; path?: string }> {
  if (!binary) return Promise.resolve({ installed: false, loggedIn: false })
  return new Promise((resolve) => {
    const child = spawn(binary, ['auth', 'status'], { env: childEnv(process.env), windowsHide: true, stdio: 'ignore', timeout: 15_000 })
    child.on('error', () => resolve({ installed: true, loggedIn: false, path: binary }))
    child.on('close', (code) => resolve({ installed: true, loggedIn: code === 0, path: binary }))
  })
}
