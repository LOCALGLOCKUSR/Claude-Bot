import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateState } from '../shared/types'

/** Updates come from this repository's GitHub releases. Nothing is downloaded without a click. */
export function createUpdater(emit: (state: UpdateState) => void) {
  const enabled = app.isPackaged && process.platform === 'win32'
  let state: UpdateState = { status: 'idle', current: app.getVersion() }
  const set = (patch: Partial<UpdateState>) => emit((state = { ...state, ...patch }))

  autoUpdater.autoDownload = false
  autoUpdater.on('update-available', (info) => set({ status: 'available', version: info.version }))
  autoUpdater.on('update-not-available', () => set({ status: 'latest' }))
  autoUpdater.on('download-progress', (p) => set({ status: 'downloading', percent: Math.round(p.percent) }))
  autoUpdater.on('update-downloaded', () => set({ status: 'ready' }))
  autoUpdater.on('error', (error) => set({ status: 'error', detail: error.message.slice(0, 200) }))

  const check = () => {
    if (enabled && !['downloading', 'ready'].includes(state.status)) void autoUpdater.checkForUpdates().catch(() => {})
  }
  if (enabled) {
    check()
    setInterval(check, 4 * 60 * 60 * 1000)
  }
  return {
    get: () => state,
    check: () => { check(); return state },
    download: () => { if (enabled && state.version) { set({ status: 'downloading', percent: 0 }); void autoUpdater.downloadUpdate().catch(() => {}) } },
    install: () => { if (state.status === 'ready') autoUpdater.quitAndInstall(true, true) },
  }
}
