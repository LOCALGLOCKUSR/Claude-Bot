import { createHash } from 'node:crypto'
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createChatService, systemPrompt } from '../src/main/chat'
import { downloadClaude, loginScript } from '../src/main/claudeInstall'
import { createTeamRunner, parsePlan } from '../src/main/teamRun'
import { projectContext, readSources } from '../src/main/projects'
import { createChanges, resolveTarget } from '../src/main/changes'
import { diffLines, parseReply, summarize } from '../src/shared/changes'
import { importProjects, readExport, safeName } from '../src/main/claudeImport'
import { downloadRepo, parseRepo } from '../src/main/github'
import { deflateRawSync } from 'node:zlib'
import { openStore } from '../src/main/db'
import { createApiProvider } from '../src/main/providers/api'
import { childEnv, findClaude, claudeArgs, createCliProvider, transcriptPrompt } from '../src/main/providers/cli'
import { createFakeProvider } from '../src/main/providers/fake'
import type { ModelProvider } from '../src/main/providers/types'
import { BODIES, DEFAULT_AVATAR } from '../src/shared/avatar'
import { botInputSchema } from '../src/shared/schema'
import type { BotInput, ChatEvent, TeamEvent } from '../src/shared/types'

const input: BotInput = { name: 'Pixou', role: 'Assistant', instructions: 'Sois bref.', model: 'sonnet', avatar: DEFAULT_AVATAR }
const setup = (provider: ModelProvider) => {
  const store = openStore(':memory:')
  const events: ChatEvent[] = []
  const chat = createChatService(store, () => provider, (e) => events.push(e))
  const bot = store.createBot(input)
  return { store, events, chat, bot, conversation: store.createConversation(bot.id) }
}
const request = (over: object = {}) => ({
  model: 'sonnet' as const, system: 's', history: [{ role: 'user' as const, content: 'salut' }], sessionId: null,
  signal: new AbortController().signal, onDelta: () => {}, onSession: () => {}, ...over,
})

describe('store', () => {
  it('creates, updates and deletes bots with their conversations', () => {
    const { store, bot, conversation } = setup(createFakeProvider())
    store.addMessage(conversation.id, 'user', 'bonjour')
    expect(store.updateBot(bot.id, { ...input, name: 'Boulon' }).name).toBe('Boulon')
    expect(store.listConversations(bot.id)[0]!.title).toBe('bonjour')
    store.removeBot(bot.id)
    expect(store.listBots()).toEqual([])
    expect(store.listMessages(conversation.id)).toEqual([])
  })
  it('keeps data between launches and strips unknown fields', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'bot-')), 'a.db')
    const first = openStore(path)
    first.createBot({ ...input, apiKey: 'sk-secret' } as BotInput)
    first.close()
    const second = openStore(path)
    expect(second.listBots()).toHaveLength(1)
    expect(JSON.stringify(second.listBots())).not.toContain('sk-secret')
  })
  it('rejects invalid bots', () => {
    expect(botInputSchema.safeParse({ ...input, name: ' ' }).success).toBe(false)
    expect(botInputSchema.safeParse({ ...input, avatar: { ...DEFAULT_AVATAR, body: 'dragon' } }).success).toBe(false)
  })
})

describe('chat', () => {
  it('streams, stores the answer and counts usage', async () => {
    const { store, events, chat, bot, conversation } = setup(createFakeProvider('un deux trois'))
    await chat.send(conversation.id, 'compte')
    expect(store.listMessages(conversation.id).map((m) => m.content)).toEqual(['compte', 'un deux trois'])
    expect(events.at(-1)?.type).toBe('done')
    expect(store.getBot(bot.id).outputTokens).toBe(5)
  })
  it('stops on request and keeps the partial answer', async () => {
    const { store, events, chat, conversation } = setup(createFakeProvider('a b c d e f g h', 20))
    const pending = chat.send(conversation.id, 'va')
    await new Promise((r) => setTimeout(r, 70))
    chat.stop(conversation.id)
    await pending
    const answer = store.listMessages(conversation.id)[1]!.content
    expect(answer.length).toBeGreaterThan(0)
    expect(answer).not.toContain('h')
    expect(events.at(-1)?.type).toBe('done')
  })
  it('reports errors', async () => {
    const { events, chat, conversation } = setup(createApiProvider(() => null))
    await chat.send(conversation.id, 'salut')
    expect(events.at(-1)).toMatchObject({ type: 'error', code: 'no_api_key' })
  })
})

describe('bots have no tools', () => {
  it('passes restrictive flags to Claude Code', () => {
    const args = claudeArgs('sonnet', 'sys', null)
    expect(args[args.indexOf('--tools') + 1]).toBe('')
    expect(args).toContain('--strict-mcp-config')
    expect(args[args.indexOf('--setting-sources') + 1]).toBe('')
    expect(args).not.toContain('--dangerously-skip-permissions')
  })
  it('sends no tools field to the API', async () => {
    let body: Record<string, unknown> = {}
    const fake = { messages: { stream: (b: Record<string, unknown>) => { body = b; return { on: () => {}, finalMessage: async () => ({ usage: { input_tokens: 1, output_tokens: 1 } }) } } } }
    await createApiProvider(() => 'sk-test', () => fake as never).send(request())
    expect(body).not.toHaveProperty('tools')
    expect(body).not.toHaveProperty('mcp_servers')
  })
  it('does not leak an API key from the environment into subscription mode', () => {
    expect(childEnv({ ANTHROPIC_API_KEY: 'x', PATH: 'p' })).toEqual({ PATH: 'p' })
  })
  it('tells the bot it cannot act', () => {
    const prompt = systemPrompt({ ...input, id: 'x', createdAt: 0, inputTokens: 0, outputTokens: 0 })
    expect(prompt).toContain('aucun outil')
    expect(prompt).toContain('adresse e-mail')
  })
})

// A stand-in "claude" executable (POSIX shebang, so skipped on Windows).
describe.skipIf(process.platform === 'win32')('claude process', () => {
  const script = (tools: string[]) => {
    const dir = mkdtempSync(join(tmpdir(), 'claude-'))
    const binary = join(dir, 'claude')
    const lines = [
      { type: 'system', subtype: 'init', session_id: 'abc', tools },
      { type: 'stream_event', event: { delta: { type: 'text_delta', text: 'Salut' } } },
      { type: 'result', is_error: false, usage: { input_tokens: 3, output_tokens: 2 } },
    ].map((l) => JSON.stringify(l))
    writeFileSync(binary, `#!/bin/sh\ncat > "${dir}/stdin"\n${lines.map((l) => `echo '${l}'`).join('\n')}\n`)
    chmodSync(binary, 0o755)
    return { dir, provider: createCliProvider({ cwd: dir, binary: () => binary }) }
  }
  it('parses the stream and sends the message on stdin', async () => {
    const { dir, provider } = script([])
    let text = '', session = ''
    const usage = await provider.send(request({ onDelta: (t: string) => (text += t), onSession: (s: string) => (session = s) }))
    expect([text, session, usage.outputTokens]).toEqual(['Salut', 'abc', 2])
    expect(readFileSync(join(dir, 'stdin'), 'utf8')).toBe('salut')
  })
  it('blocks the answer if any tool gets enabled', async () => {
    await expect(script(['Bash']).provider.send(request())).rejects.toThrow('outils')
  })
  it('replays history when there is no session', () => {
    expect(transcriptPrompt([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'c' }])).toContain('Toi : b')
  })
})

describe('installing Claude Code', () => {
  const content = 'fake binary'
  const server = (checksum: string) => (async (url: string) => {
    if (url.endsWith('/latest')) return new Response('9.9.9\n')
    if (url.endsWith('/manifest.json')) return Response.json({ platforms: { 'win32-x64': { checksum, size: content.length } } })
    return new Response(content)
  }) as typeof fetch
  const sha = createHash('sha256').update(content).digest('hex')
  const options = { baseUrl: 'http://x', platform: 'win32-x64', verify: async () => {} }

  it('downloads into the chosen folder and is then found', async () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'cc-')), 'ClaudeCode')
    const seen: number[] = []
    const path = await downloadClaude(dir, { ...options, fetcher: server(sha), onProgress: (p) => seen.push(p) })
    expect(readFileSync(path, 'utf8')).toBe(content)
    expect(seen.at(-1)).toBe(100)
    expect(findClaude({ PATH: '' }, 'win32', path)).toBe(path)
  })
  it('keeps nothing when the checksum or signature is wrong', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cc-'))
    await expect(downloadClaude(dir, { ...options, fetcher: server('0'.repeat(64)) })).rejects.toThrow('empreinte')
    await expect(downloadClaude(dir, { ...options, fetcher: server(sha), verify: async () => { throw new Error('Signature') } })).rejects.toThrow('Signature')
    expect(readdirSync(dir)).toEqual([])
  })
  it('quotes the path in the sign-in script', () => {
    expect(loginScript('D:\\Mes outils & 100%\\claude.exe')).toContain('"D:\\Mes outils & 100%%\\claude.exe" auth login')
  })
  it('has 16x16 creatures', () => {
    for (const rows of Object.values(BODIES)) {
      expect(rows.length).toBeLessThanOrEqual(16)
      for (const row of rows) expect([0, 16]).toContain(row.length)
    }
  })
})

describe('teams', () => {
  const team = (reply: (system: string, prompt: string) => Promise<string> | string) => {
    const store = openStore(':memory:')
    const seen: { system: string; prompt: string }[] = []
    const events: TeamEvent[] = []
    const provider: ModelProvider = {
      async send(req) {
        seen.push({ system: req.system, prompt: req.history.at(-1)!.content })
        req.onDelta(await reply(req.system, req.history.at(-1)!.content))
        if (req.signal.aborted) throw new DOMException('stop', 'AbortError')
        return { inputTokens: 1, outputTokens: 1 }
      },
    }
    const [boss, a, b] = ['Chef', 'Alpha', 'Beta'].map((name) => store.createBot({ ...input, name }))
    const { id } = store.createTeam({ name: 'Atelier', managerId: boss!.id, memberIds: [a!.id, b!.id] })
    const conversation = store.createTeamConversation(id)
    const runner = createTeamRunner(store, () => provider, (e) => events.push(e))
    const kinds = () => store.listTeamMessages(conversation.id).map((m) => `${m.kind}:${m.author}`)
    return { store, seen, events, runner, conversation, kinds, boss: boss!, a: a!, teamId: id }
  }
  const planFor = '{"assignments":[{"member":1,"task":"un"},{"member":2,"task":"deux"},{"member":9,"task":"x"}]}'

  it('plans, delegates and summarises', async () => {
    const t = team((system) => (system.includes('"assignments"') ? planFor : system.includes('rédige la réponse finale') ? 'synthèse' : 'fait'))
    await t.runner.run(t.conversation.id, 'construis')
    expect(t.kinds()).toEqual(['user:Toi', 'plan:Chef', 'work:Alpha', 'work:Beta', 'final:Chef'])
    expect(t.seen.at(-1)!.prompt).toContain('### Beta : deux\nfait')
    expect(t.events.at(-1)?.type).toBe('done')
    expect(t.store.getBot(t.boss.id).inputTokens).toBe(2)
  })
  it('lets the manager answer alone', async () => {
    const t = team(() => '{"reply":"Salut !"}')
    await t.runner.run(t.conversation.id, 'bonjour')
    expect(t.kinds()).toEqual(['user:Toi', 'final:Chef'])
    expect(t.seen).toHaveLength(1)
  })
  it('keeps going when one member fails', async () => {
    const t = team((system) => {
      if (system.includes('"assignments"')) return planFor
      if (system.startsWith('Tu es Alpha')) throw new Error('429 rate limit')
      return 'ok'
    })
    await t.runner.run(t.conversation.id, 'go')
    expect(t.kinds().at(-1)).toBe('final:Chef')
    expect(t.store.listTeamMessages(t.conversation.id).find((m) => m.author === 'Alpha')!.content).toContain('pas pu répondre')
  })
  it('stops the whole team', async () => {
    let t: ReturnType<typeof team>
    t = team((system) => {
      if (system.includes('"assignments"')) return planFor
      t.runner.stop(t.conversation.id)
      return 'partiel'
    })
    await t.runner.run(t.conversation.id, 'go')
    expect(t.kinds()).not.toContain('final:Chef')
    expect(t.events.at(-1)?.type).toBe('done')
  })
  it('gives team members no extra powers and forgets deleted bots', async () => {
    const t = team(() => 'x')
    t.store.removeBot(t.boss.id)
    expect(t.store.getTeam(t.teamId).managerId).toBe('')
    await expect(t.runner.run(t.conversation.id, 'go')).rejects.toThrow('incomplète')
    expect(parsePlan('pas du json', [t.a])).toEqual({ reply: 'pas du json' })
  })
})

describe('projects', () => {
  const folder = () => {
    const root = join(mkdtempSync(join(tmpdir(), 'proj-')), 'site')
    mkdirSync(join(root, 'src'), { recursive: true })
    mkdirSync(join(root, 'node_modules'))
    writeFileSync(join(root, 'src', 'app.ts'), 'export const ok = 1')
    writeFileSync(join(root, 'node_modules', 'dep.js'), 'dependency')
    writeFileSync(join(root, '.env'), 'TOKEN=abc')
    writeFileSync(join(root, 'server.pem'), 'key material')
    writeFileSync(join(root, 'config.ts'), 'const k = "sk-ant-api03-abcdefghij"')
    writeFileSync(join(root, 'photo.bin'), Buffer.from([0, 1, 2]))
    return root
  }
  it('reads text files and leaves secrets, binaries and dependencies out', () => {
    const read = readSources([{ path: folder(), kind: 'folder' }, { path: '/does/not/exist', kind: 'file' }])
    expect(read.files).toEqual(['site/src/app.ts'])
    expect(read.missing).toEqual(['exist'])
    expect(read.skipped).toBe(3)
  })
  it.skipIf(process.platform === 'win32')('does not follow links', () => {
    const root = folder()
    writeFileSync(join(root, '..', 'outside.txt'), 'private')
    symlinkSync(join(root, '..', 'outside.txt'), join(root, 'link.txt'))
    expect(readSources([{ path: root, kind: 'folder' }]).files).toEqual(['site/src/app.ts'])
  })
  it('stops at the size budget', () => {
    expect(readSources([{ path: folder(), kind: 'folder' }], 3)).toMatchObject({ files: [], truncated: true })
  })
  it('sends files with the request only to bots that have access, without absolute paths', async () => {
    const root = folder()
    const seen: { content: string; sessionId: string | null }[] = []
    const provider: ModelProvider = { async send(r) { seen.push({ content: r.history.at(-1)!.content, sessionId: r.sessionId }); r.onSession('s1'); return { inputTokens: 1, outputTokens: 1 } } }
    const store = openStore(':memory:')
    const bot = store.createBot(input)
    const project = store.createProject({ name: 'Site', instructions: 'Rester simple', botIds: [bot.id], teamIds: [], access: 'read' })
    store.setProjectSources(project.id, [{ path: root, kind: 'folder' }])
    const chat = createChatService(store, () => provider, () => {}, (id) => projectContext(store.listProjects().filter((p) => p.botIds.includes(id))))
    const conversation = store.createConversation(bot.id)
    await chat.send(conversation.id, 'relis')
    await chat.send(conversation.id, 'encore')
    expect(seen[1]!.content).toContain('export const ok = 1')
    expect(seen[1]!.content).not.toContain(tmpdir())
    expect(seen[1]!.sessionId).toBeNull()
    expect(store.listMessages(conversation.id)[0]!.content).toBe('relis')
    expect(projectContext([])).toBe('')
  })
})

describe('proposed file changes', () => {
  const block = (path: string, content: string) => `<<<FICHIER ${path}>>>\n${content}\n<<<FIN>>>`
  const setup = (access: 'read' | 'manual' | 'auto') => {
    const base = mkdtempSync(join(tmpdir(), 'chg-'))
    const root = join(base, 'site')
    mkdirSync(join(root, 'src'), { recursive: true })
    writeFileSync(join(root, 'src', 'a.ts'), 'un\r\ndeux\r\n')
    writeFileSync(join(root, '.env'), 'X=1')
    writeFileSync(join(root, 'long.txt'), Array.from({ length: 40 }, (_, i) => `l${i}`).join('\n'))
    const store = openStore(':memory:')
    const bot = store.createBot(input)
    const project = store.createProject({ name: 'Site', instructions: '', botIds: [bot.id], teamIds: [], access })
    store.setProjectSources(project.id, [{ path: root, kind: 'folder' }])
    const conversation = store.createConversation(bot.id)
    const reply = (text: string) => store.addMessage(conversation.id, 'assistant', text)
    return { base, root, store, reply, changes: createChanges(store), conversation }
  }

  it('parses blocks and hides file contents while streaming', () => {
    const reply = `Voici.\n${block('site/a', 'x')}\n<<<FICHIER site/b>>>\npartiel`
    expect(parseReply(reply).map((s) => (s.type === 'change' ? [s.path, s.complete] : 'text'))).toEqual(['text', ['site/a', true], ['site/b', false]])
    expect(summarize(reply)).not.toContain('partiel')
    expect(diffLines('a\nb\n', 'a\nc\n').map((l) => l.kind + l.text)).toEqual([' a', '-b', '+c'])
  })

  it('ignores code fences the model adds inside or around a block', () => {
    const inside = parseReply(block('s/a.ts', '```ts\nx\n```'))
    expect(inside).toEqual([{ type: 'change', path: 's/a.ts', content: 'x', complete: true }])
    const around = parseReply(`Voici :\n\`\`\`\n${block('s/a.ts', 'x')}\n\`\`\`\nFini.`)
    expect(around.map((s) => (s.type === 'text' ? s.text : s.content))).toEqual(['Voici :', 'x', 'Fini.'])
    const own = parseReply(`\`\`\`js\n1\n\`\`\`\n${block('s/r.md', '```\ny\n```')}`)
    expect(own.map((s) => (s.type === 'text' ? s.text : s.content))).toEqual(['```js\n1\n```', '```\ny\n```'])
  })

  it('writes only on request, keeps line endings, and can undo', () => {
    const { root, reply, changes } = setup('manual')
    const id = reply(block('site/src/a.ts', 'un\ntrois'))
    const [preview] = changes.preview('chat', id)
    expect(preview).toMatchObject({ status: 'ready', canUndo: false })
    changes.autoApply('chat', id)
    expect(readFileSync(join(root, 'src', 'a.ts'), 'utf8')).toBe('un\r\ndeux\r\n')
    expect(changes.apply('chat', id, 0, preview!.stamp)[0]).toMatchObject({ status: 'applied', canUndo: true })
    expect(readFileSync(join(root, 'src', 'a.ts'), 'utf8')).toBe('un\r\ntrois\r\n')
    writeFileSync(join(root, 'src', 'a.ts'), 'plus récent')
    expect(changes.preview('chat', id)[0]!.pause).toContain('reviendrait en arrière')
    writeFileSync(join(root, 'src', 'a.ts'), 'un\r\ntrois\r\n')
    changes.undo('chat', id, 0)
    expect(readFileSync(join(root, 'src', 'a.ts'), 'utf8')).toBe('un\r\ndeux\r\n')
  })

  it('refuses a file that changed after the preview', () => {
    const { root, reply, changes } = setup('manual')
    const id = reply(block('site/src/a.ts', 'neuf'))
    const stamp = changes.preview('chat', id)[0]!.stamp
    writeFileSync(join(root, 'src', 'a.ts'), 'modifié ailleurs')
    expect(() => changes.apply('chat', id, 0, stamp)).toThrow('a changé')
  })

  it('refuses paths outside the project, hidden files and secrets', () => {
    const { reply, changes } = setup('manual')
    const paths = ['site/../x', '/etc/passwd', 'autre/x', 'site/.env', 'site/.git/config', 'site/GIT~1/config', 'site/a:b', 'site/nul', 'site/x.exe', 'site/secrets.json', 'site/node_modules/x', 'site/x.', 'site']
    const previews = changes.preview('chat', reply(paths.map((p) => block(p, 'x')).join('\n')))
    expect(previews.filter((p) => p.status !== 'refused').map((p) => p.path)).toEqual([])
  })

  it.skipIf(process.platform === 'win32')('does not write through a link', () => {
    const { base, root, reply, changes } = setup('auto')
    mkdirSync(join(base, 'dehors'))
    symlinkSync(join(base, 'dehors'), join(root, 'lien'))
    const id = reply(block('site/lien/x.txt', 'x'))
    changes.autoApply('chat', id)
    expect(changes.preview('chat', id)[0]!.status).toBe('refused')
    expect(readdirSync(join(base, 'dehors'))).toEqual([])
  })

  it('in automatic mode writes safe files and pauses on dangerous ones', () => {
    const { root, reply, changes } = setup('auto')
    const id = reply([block('site/docs/n.md', 'note'), block('site/run.bat', 'del x'), block('site/long.txt', 'vide')].join('\n'))
    changes.autoApply('chat', id)
    expect(readFileSync(join(root, 'docs', 'n.md'), 'utf8')).toBe('note\n')
    expect(changes.preview('chat', id).map((p) => [p.status, Boolean(p.pause)])).toEqual([['applied', false], ['ready', true], ['ready', true]])
  })

  it('writes nothing for read-only projects or user messages', () => {
    const { reply, changes, store, conversation } = setup('read')
    expect(changes.preview('chat', reply(block('site/n.md', 'x')))[0]!.status).toBe('refused')
    const mine = store.addMessage(conversation.id, 'user', block('site/n.md', 'x'))
    expect(() => changes.preview('chat', mine)).toThrow('introuvable')
  })
})

describe('GitHub repositories', () => {
  it('accepts only a repository name or github.com address', () => {
    expect(parseRepo('https://github.com/a/b.git')).toEqual({ owner: 'a', name: 'b' })
    for (const bad of ['a', 'a/..', 'https://evil.test/a/b', 'a/b/c', 'a/b?x=1']) expect(() => parseRepo(bad)).toThrow()
  })
  it('keeps text files and nothing that could leave the folder', async () => {
    const entry = (path: string, extra = {}) => ({ path, type: 'blob', mode: '100644', size: 3, ...extra })
    const urls: string[] = []
    const get = (async (url: string) => {
      urls.push(url)
      if (url.includes('api.github.com')) return Response.json({ tree: [entry('src/a b.ts'), entry('../x'), entry('a\\b'), entry('.env'), entry('logo.png'), entry('link', { mode: '120000' }), entry('node_modules/d.js'), entry('big.ts', { size: 900_000 })] })
      return new Response('abc')
    }) as typeof fetch
    const parent = mkdtempSync(join(tmpdir(), 'repo-'))
    const { path, repo } = await downloadRepo('me/demo', parent, get)
    expect(repo).toBe('me/demo')
    expect(readSources([{ path, kind: 'folder' }]).files).toEqual(['demo/src/a b.ts'])
    expect(urls.slice(1)).toEqual(['https://raw.githubusercontent.com/me/demo/HEAD/src/a%20b.ts'])
  })
})

describe('Claude data export', () => {
  /** Builds a real ZIP with deflated entries. */
  const zip = (files: Record<string, string>) => {
    const locals: Buffer[] = [], central: Buffer[] = []
    let offset = 0
    for (const [name, text] of Object.entries(files)) {
      const n = Buffer.from(name), data = deflateRawSync(Buffer.from(text))
      const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(data.length, 18); local.writeUInt16LE(n.length, 26)
      const entry = Buffer.alloc(46); entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(data.length, 20); entry.writeUInt16LE(n.length, 28); entry.writeUInt32LE(offset, 42)
      locals.push(local, n, data); central.push(entry, n); offset += 30 + n.length + data.length
    }
    const directory = Buffer.concat(central)
    const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16)
    const path = join(mkdtempSync(join(tmpdir(), 'exp-')), 'data.zip')
    writeFileSync(path, Buffer.concat([...locals, directory, end]))
    return path
  }
  const project = { uuid: 'u1', name: 'Mon boulot', description: 'Desc', prompt_template: 'Sois bref', docs: [{ filename: '../../evil', content: 'x' }, { filename: 'notes.md', content: 'un' }, { filename: 'Notes.md', content: 'deux' }] }

  it('reads only project files, from both layouts', () => {
    const path = zip({ 'conversations.json': 'PAS DU JSON PRIVÉ', 'projects/u1.json': JSON.stringify(project), 'projects.json': JSON.stringify([{ uuid: 'u2', name: 'Exemple', is_starter_project: true, docs: [] }]) })
    expect(readExport([path]).map((p) => p.name)).toEqual(['Mon boulot'])
    expect(() => readExport([zip({ 'users.json': '[]' })])).toThrow('Aucun projet')
    expect(safeName('..', 'x')).toBe('x')
  })

  it('imports read-only copies and keeps access when imported again', () => {
    const store = openStore(':memory:')
    const bot = store.createBot(input)
    const folder = mkdtempSync(join(tmpdir(), 'imp-'))
    importProjects(store, [project], folder)
    const [first] = store.listProjects()
    expect(first).toMatchObject({ name: 'Mon boulot', access: 'read', botIds: [], claudeId: 'u1', instructions: 'Desc\n\nSois bref' })
    store.updateProject(first!.id, { ...first!, botIds: [bot.id], access: 'auto' })
    importProjects(store, [{ ...project, docs: [{ filename: 'neuf.md', content: 'n' }] }], folder)
    const projects = store.listProjects()
    expect(projects).toHaveLength(1)
    expect(projects[0]).toMatchObject({ botIds: [bot.id], access: 'auto', claudeId: 'u1' })
    expect(readSources(projects[0]!.sources).files).toEqual(['Mon boulot/neuf.md'])
    expect(() => resolveTarget(projects, 'Mon boulot/neuf.md')).toThrow('lecture seule')
  })
})
