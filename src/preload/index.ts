import { contextBridge, ipcRenderer } from 'electron'
import type { Api, ChatEvent } from '../shared/types'

// Minimal bridge: one function per allowed operation, no generic channel access.
const call = (channel: string) => (...args: unknown[]) => ipcRenderer.invoke(channel, ...args)

const api: Api = {
  bots: {
    list: call('bots:list'), create: call('bots:create'), update: call('bots:update'), duplicate: call('bots:duplicate'),
    remove: call('bots:remove'), exportToFile: call('bots:export'), importFromFile: call('bots:import'),
  },
  chat: {
    conversations: call('chat:conversations'), messages: call('chat:messages'), start: call('chat:start'),
    send: call('chat:send'), stop: call('chat:stop'),
    onEvent(listener) {
      const wrapped = (_: unknown, event: ChatEvent) => listener(event)
      ipcRenderer.on('chat:event', wrapped)
      return () => void ipcRenderer.removeListener('chat:event', wrapped)
    },
  },
  settings: {
    get: call('settings:get'), setProvider: call('settings:provider'), setTheme: call('settings:theme'),
    setApiKey: call('settings:apiKey'), claudeStatus: call('claude:status'),
  },
}
contextBridge.exposeInMainWorld('api', api)
