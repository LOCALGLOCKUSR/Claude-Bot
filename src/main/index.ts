import { app, BrowserWindow, dialog, ipcMain, nativeImage, safeStorage, shell } from 'electron'
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { z } from 'zod'
import { APP_NAME } from '../shared/config'
import { botExportSchema, botInputSchema, idSchema, messageSchema, providerSchema, teamInputSchema, themeSchema, logoSchema, projectInputSchema, sourceKindSchema, scopeSchema, indexSchema, stampSchema } from '../shared/schema'
import type { ChatEvent, Settings, TeamEvent } from '../shared/types'
import { createChanges } from './changes'
import { createChatService } from './chat'
import { importProjects, readExport } from './claudeImport'
import { downloadClaude, writeLoginScript } from './claudeInstall'
import { openStore, type Store } from './db'
import { createApiProvider } from './providers/api'
import { claudeStatus, createCliProvider, findClaude } from './providers/cli'
import { createFakeProvider } from './providers/fake'
import { createLogo } from './logo'
import { downloadRepo } from './github'
import { projectContext, readSources } from './projects'
import { createTeamRunner } from './teamRun'
import { createUpdater } from './updater'

let window: BrowserWindow | null = null

function createWindow(): void {
  window = new BrowserWindow({
    width: 1280, height: 820, minWidth: 900, minHeight: 600, title: APP_NAME, autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  })
  // No remote page is ever loaded in the app; https links open in the user's browser.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (e) => e.preventDefault())
  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) void window.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void window.loadFile(join(__dirname, '../renderer/index.html'))
}

function register(store: Store): void {
  const data = app.getPath('userData')
  const cwd = join(data, 'sandbox') // empty working directory: no CLAUDE.md is picked up
  mkdirSync(cwd, { recursive: true })

  const apiKey = (): string | null => {
    const stored = store.getSetting('apiKey')
    return stored ? safeStorage.decryptString(Buffer.from(stored, 'base64')) : null
  }
  const claudePath = () => findClaude(process.env, process.platform, store.getSetting('claudePath') || undefined)
  // A copy installed in a chosen folder must not update itself into the user profile.
  const cli = createCliProvider({
    cwd, binary: claudePath,
    env: (binary): NodeJS.ProcessEnv => (binary === store.getSetting('claudePath') ? { DISABLE_AUTOUPDATER: '1' } : {}),
  })
  const api = createApiProvider(apiKey)
  const fake = !app.isPackaged && process.env.CLAUDE_BOT_FAKE ? createFakeProvider(process.env.CLAUDE_BOT_FAKE === '1' ? 'Voici une réponse de démonstration.' : process.env.CLAUDE_BOT_FAKE, 60) : null
  const settings = (): Settings => ({
    provider: providerSchema.catch('subscription').parse(store.getSetting('provider')),
    theme: themeSchema.catch('light').parse(store.getSetting('theme')),
    hasApiKey: Boolean(store.getSetting('apiKey')),
  })
  const provider = () => fake ?? (settings().provider === 'api' ? api : cli)
  const changes = createChanges(store)
  const chat = createChatService(store, provider, (event: ChatEvent) => window?.webContents.send('chat:event', event),
    (botId) => projectContext(store.listProjects().filter((p) => p.botIds.includes(botId))),
    (messageId) => changes.autoApply('chat', messageId))
  const teams = createTeamRunner(store, provider, (event: TeamEvent) => window?.webContents.send('teams:event', event),
    (teamId) => projectContext(store.listProjects().filter((p) => p.teamIds.includes(teamId))),
    (messageId) => changes.autoApply('team', messageId))
  const logo = createLogo(() => window)
  app.on('browser-window-created', () => setImmediate(logo.apply))
  app.on('before-quit', () => { chat.stopAll(); teams.stopAll() })

  // Every argument coming from the renderer is validated here.
  const handle = <A extends z.ZodType[]>(channel: string, schemas: [...A], fn: (...args: any[]) => unknown) =>
    ipcMain.handle(channel, (event, ...args) => {
      if (event.sender !== window?.webContents) throw new Error('Expéditeur refusé')
      return fn(...schemas.map((s, i) => s.parse(args[i])))
    })

  handle('bots:list', [], () => store.listBots())
  handle('bots:create', [botInputSchema], (input) => store.createBot(input))
  handle('bots:update', [idSchema, botInputSchema], (id, input) => store.updateBot(id, input))
  handle('bots:duplicate', [idSchema], (id) => {
    const bot = store.getBot(id)
    return store.createBot({ ...botInputSchema.parse(bot), name: `${bot.name} (copie)`.slice(0, 40) })
  })
  handle('bots:remove', [idSchema], async (id) => {
    const { response } = await dialog.showMessageBox(window!, {
      type: 'warning', buttons: ['Annuler', 'Supprimer'], cancelId: 0, defaultId: 0,
      message: `Supprimer ${store.getBot(id).name} ?`, detail: 'Ses conversations seront effacées. C’est définitif.',
    })
    if (response !== 1) return false
    store.listConversations(id).forEach((c) => chat.stop(c.id))
    teams.stopAll()
    store.removeBot(id)
    return true
  })
  handle('bots:export', [idSchema], async (id) => {
    const bot = store.getBot(id)
    const { filePath } = await dialog.showSaveDialog(window!, {
      defaultPath: `${bot.name.replace(/[^\p{L}\p{N} _-]/gu, '')}.bot.json`, filters: [{ name: 'Bot', extensions: ['json'] }],
    })
    if (!filePath) return false
    // botInputSchema strips ids and usage; no secret is part of a bot.
    writeFileSync(filePath, JSON.stringify({ format: 'claude-bot/v1', bot: botInputSchema.parse(bot) }, null, 2))
    return true
  })
  handle('bots:import', [], async () => {
    const { filePaths } = await dialog.showOpenDialog(window!, { properties: ['openFile'], filters: [{ name: 'Bot', extensions: ['json'] }] })
    if (!filePaths[0]) return null
    if (statSync(filePaths[0]).size > 100_000) throw new Error('Fichier trop volumineux')
    return store.createBot(botExportSchema.parse(JSON.parse(readFileSync(filePaths[0], 'utf8'))).bot)
  })

  handle('chat:conversations', [idSchema], (botId) => store.listConversations(botId))
  handle('chat:messages', [idSchema], (id) => store.listMessages(id))
  handle('chat:start', [idSchema], (botId) => store.createConversation(botId))
  handle('chat:send', [idSchema, messageSchema], (id, text) => void chat.send(id, text).catch((error) => console.error(error.message)))
  handle('chat:stop', [idSchema], (id) => void chat.stop(id))

  handle('teams:list', [], () => store.listTeams())
  handle('teams:create', [teamInputSchema], (input) => store.createTeam(input))
  handle('teams:update', [idSchema, teamInputSchema], (id, input) => store.updateTeam(id, input))
  handle('teams:remove', [idSchema], async (id) => {
    const { response } = await dialog.showMessageBox(window!, {
      type: 'warning', buttons: ['Annuler', 'Supprimer'], cancelId: 0, defaultId: 0,
      message: `Supprimer l’équipe ${store.getTeam(id).name} ?`, detail: 'Ses missions seront effacées. Les bots sont conservés.',
    })
    if (response !== 1) return false
    store.listTeamConversations(id).forEach((c) => teams.stop(c.id))
    store.removeTeam(id)
    return true
  })
  handle('teams:conversations', [idSchema], (id) => store.listTeamConversations(id))
  handle('teams:messages', [idSchema], (id) => store.listTeamMessages(id))
  handle('teams:start', [idSchema], (id) => store.createTeamConversation(id))
  handle('teams:send', [idSchema, messageSchema], (id, text) => void teams.run(id, text).catch((error) =>
    window?.webContents.send('teams:event', { conversationId: id, type: 'error', code: 'unknown', detail: error.message } satisfies TeamEvent)))
  handle('teams:stop', [idSchema], (id) => void teams.stop(id))

  handle('projects:list', [], () => store.listProjects())
  handle('projects:create', [projectInputSchema], (input) => store.createProject(input))
  handle('projects:update', [idSchema, projectInputSchema], (id, input) => store.updateProject(id, input))
  handle('projects:remove', [idSchema], async (id) => {
    const { response } = await dialog.showMessageBox(window!, {
      type: 'warning', buttons: ['Annuler', 'Supprimer'], cancelId: 0, defaultId: 0,
      message: `Supprimer le projet ${store.getProject(id).name} ?`, detail: 'Tes fichiers ne sont pas touchés.',
    })
    if (response !== 1) return false
    store.removeProject(id)
    rmSync(join(data, 'repos', id), { recursive: true, force: true }) // downloaded copies only
    return true
  })
  handle('projects:addSources', [idSchema, sourceKindSchema], async (id, kind: 'file' | 'folder') => {
    const { filePaths } = await dialog.showOpenDialog(window!, {
      properties: [kind === 'folder' ? 'openDirectory' : 'openFile', 'multiSelections'],
    })
    return store.setProjectSources(id, [...store.getProject(id).sources, ...filePaths.map((path) => ({ path, kind }))])
  })
  handle('projects:removeSource', [idSchema, z.string().max(1000)], (id, path: string) => {
    const sources = store.getProject(id).sources
    const source = sources.find((s) => s.path === path)
    if (source?.repo || source?.claude) rmSync(source.path, { recursive: true, force: true }) // our own copy
    return store.setProjectSources(id, sources.filter((s) => s !== source))
  })
  handle('projects:addRepo', [idSchema, z.string().max(200)], async (id, input: string) => {
    store.getProject(id)
    const { path, repo } = await downloadRepo(input, join(data, 'repos', id))
    return store.setProjectSources(id, [...store.getProject(id).sources.filter((s) => s.path !== path), { path, kind: 'folder', repo }])
  })

  handle('projects:importFromClaude', [], async () => {
    const { filePaths } = await dialog.showOpenDialog(window!, {
      title: 'Choisis l’export de données de ton compte Claude',
      properties: ['openFile', 'multiSelections'], filters: [{ name: 'Export Claude', extensions: ['zip', 'json'] }],
    })
    return filePaths.length ? importProjects(store, readExport(filePaths), join(data, 'repos')) : 0
  })

  const confirmDelete = async (message: string) =>
    (await dialog.showMessageBox(window!, { type: 'warning', buttons: ['Annuler', 'Supprimer'], cancelId: 0, defaultId: 0, message })).response === 1
  handle('chat:removeConversation', [idSchema], async (id) => {
    if (!(await confirmDelete('Supprimer cette conversation ?'))) return false
    chat.stop(id)
    store.removeConversation(id)
    return true
  })
  handle('teams:removeConversation', [idSchema], async (id) => {
    if (!(await confirmDelete('Supprimer cette mission ?'))) return false
    teams.stop(id)
    store.removeTeamConversation(id)
    return true
  })
  handle('projects:preview', [idSchema], (id) => {
    const { contents: _, ...preview } = readSources(store.getProject(id).sources)
    return preview
  })

  handle('changes:preview', [scopeSchema, idSchema], changes.preview)
  handle('changes:apply', [scopeSchema, idSchema, indexSchema, stampSchema], changes.apply)
  handle('changes:undo', [scopeSchema, idSchema, indexSchema], changes.undo)

  handle('logo:get', [], logo.get)
  handle('logo:set', [logoSchema], (png: string | null) => { logo.set(png ? nativeImage.createFromDataURL(png) : null); return logo.get() })
  handle('logo:pick', [], async () => {
    const { filePaths } = await dialog.showOpenDialog(window!, { properties: ['openFile'], filters: [{ name: 'Image', extensions: ['png', 'jpg', 'jpeg'] }] })
    if (!filePaths[0]) return logo.get()
    if (statSync(filePaths[0]).size > 5_000_000) throw new Error('Image trop volumineuse (5 Mo maximum)')
    logo.set(nativeImage.createFromPath(filePaths[0]))
    return logo.get()
  })

  handle('settings:get', [], settings)
  handle('settings:provider', [providerSchema], (p) => { store.setSetting('provider', p); return settings() })
  handle('settings:theme', [themeSchema], (t) => { store.setSetting('theme', t); return settings() })
  handle('settings:apiKey', [z.string().trim().max(300)], (key: string) => {
    if (key && !safeStorage.isEncryptionAvailable()) throw new Error('Chiffrement indisponible : clé non enregistrée')
    store.setSetting('apiKey', key ? safeStorage.encryptString(key).toString('base64') : '')
    return settings()
  })
  handle('claude:status', [], () => claudeStatus(claudePath()))

  let installing = false
  handle('claude:install', [], async () => {
    if (process.platform !== 'win32') throw new Error('Installation automatique disponible sur Windows uniquement')
    if (installing) return false
    const { filePaths } = await dialog.showOpenDialog(window!, {
      title: 'Où installer Claude Code ? (environ 300 Mo)', buttonLabel: 'Installer ici', properties: ['openDirectory', 'createDirectory'],
    })
    if (!filePaths[0]) return false
    installing = true
    try {
      const folder = basename(filePaths[0]) === 'ClaudeCode' ? filePaths[0] : join(filePaths[0], 'ClaudeCode')
      const path = await downloadClaude(folder, {
        onProgress: (percent) => window?.webContents.send('claude:progress', percent),
      })
      store.setSetting('claudePath', path)
      return true
    } finally {
      installing = false
    }
  })
  handle('claude:login', [], async () => {
    const binary = claudePath()
    if (!binary || process.platform !== 'win32') throw new Error('Claude Code est introuvable')
    const failure = await shell.openPath(await writeLoginScript(data, binary))
    if (failure) throw new Error(failure)
  })

  const updater = createUpdater((state) => window?.webContents.send('updates:state', state))
  handle('updates:get', [], updater.get)
  handle('updates:check', [], updater.check)
  handle('updates:download', [], updater.download)
  handle('updates:install', [], updater.install)
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { window?.restore(); window?.focus() })
  void app.whenReady().then(() => {
    register(openStore(join(app.getPath('userData'), 'claude-bot.db')))
    createWindow()
  })
  app.on('window-all-closed', () => app.quit())
}
