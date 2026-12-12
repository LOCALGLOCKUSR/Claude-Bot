import { app, BrowserWindow, dialog, ipcMain, safeStorage, shell } from 'electron'
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { APP_NAME } from '../shared/config'
import { botExportSchema, botInputSchema, idSchema, messageSchema, providerSchema, themeSchema } from '../shared/schema'
import type { ChatEvent, Settings } from '../shared/types'
import { createChatService } from './chat'
import { openStore, type Store } from './db'
import { createApiProvider } from './providers/api'
import { claudeStatus, createCliProvider } from './providers/cli'
import { createFakeProvider } from './providers/fake'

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
  const cli = createCliProvider({ cwd })
  const api = createApiProvider(apiKey)
  const fake = !app.isPackaged && process.env.CLAUDE_BOT_FAKE ? createFakeProvider('Voici une réponse de démonstration.', 60) : null
  const settings = (): Settings => ({
    provider: providerSchema.catch('subscription').parse(store.getSetting('provider')),
    theme: themeSchema.catch('light').parse(store.getSetting('theme')),
    hasApiKey: Boolean(store.getSetting('apiKey')),
  })
  const chat = createChatService(
    store,
    () => fake ?? (settings().provider === 'api' ? api : cli),
    (event: ChatEvent) => window?.webContents.send('chat:event', event),
  )
  app.on('before-quit', () => chat.stopAll())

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

  handle('settings:get', [], settings)
  handle('settings:provider', [providerSchema], (p) => { store.setSetting('provider', p); return settings() })
  handle('settings:theme', [themeSchema], (t) => { store.setSetting('theme', t); return settings() })
  handle('settings:apiKey', [z.string().trim().max(300)], (key: string) => {
    if (key && !safeStorage.isEncryptionAvailable()) throw new Error('Chiffrement indisponible : clé non enregistrée')
    store.setSetting('apiKey', key ? safeStorage.encryptString(key).toString('base64') : '')
    return settings()
  })
  handle('claude:status', [], claudeStatus)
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
