import { contextBridge, ipcRenderer } from 'electron'
import type { Api, ChatEvent, TeamEvent } from '../shared/types'

// Minimal bridge: one function per allowed operation, no generic channel access.
const call = (channel: string) => (...args: unknown[]) => ipcRenderer.invoke(channel, ...args)

const listen = <T>(channel: string) => (listener: (value: T) => void) => {
  const wrapped = (_: unknown, value: T) => listener(value)
  ipcRenderer.on(channel, wrapped)
  return () => void ipcRenderer.removeListener(channel, wrapped)
}

const api: Api = {
  bots: {
    list: call('bots:list'), create: call('bots:create'), update: call('bots:update'), duplicate: call('bots:duplicate'),
    remove: call('bots:remove'), exportToFile: call('bots:export'), importFromFile: call('bots:import'),
  },
  chat: {
    conversations: call('chat:conversations'), messages: call('chat:messages'), start: call('chat:start'),
    send: call('chat:send'), removeConversation: call('chat:removeConversation'), stop: call('chat:stop'),
    onEvent: listen<ChatEvent>('chat:event'),
  },
  teams: {
    list: call('teams:list'), create: call('teams:create'), update: call('teams:update'), remove: call('teams:remove'),
    conversations: call('teams:conversations'), messages: call('teams:messages'), start: call('teams:start'),
    send: call('teams:send'), removeConversation: call('teams:removeConversation'), stop: call('teams:stop'), onEvent: listen<TeamEvent>('teams:event'),
  },
  projects: {
    list: call('projects:list'), create: call('projects:create'), update: call('projects:update'), remove: call('projects:remove'),
    addSources: call('projects:addSources'), removeSource: call('projects:removeSource'), preview: call('projects:preview'), addRepo: call('projects:addRepo'), importFromClaude: call('projects:importFromClaude'),
  },
  changes: { preview: call('changes:preview'), apply: call('changes:apply'), undo: call('changes:undo') },
  logo: { get: call('logo:get'), set: call('logo:set'), pick: call('logo:pick') },
  settings: {
    get: call('settings:get'), setProvider: call('settings:provider'), setTheme: call('settings:theme'),
    setApiKey: call('settings:apiKey'), claudeStatus: call('claude:status'),
  },
  claude: { install: call('claude:install'), login: call('claude:login'), onProgress: listen<number>('claude:progress') },
  updates: {
    get: call('updates:get'), check: call('updates:check'), download: call('updates:download'), install: call('updates:install'),
    onState: listen('updates:state'),
  },
}
contextBridge.exposeInMainWorld('api', api)
