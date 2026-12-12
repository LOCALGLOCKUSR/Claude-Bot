import { app, nativeImage, shell, type BrowserWindow, type NativeImage } from 'electron'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { APP_NAME } from '../shared/config'

/** A .ico holding one 256px PNG, which Windows shortcuts accept. */
export function pngToIco(png: Buffer): Buffer {
  const header = Buffer.alloc(22)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(1, 4)
  header.writeUInt16LE(1, 10)
  header.writeUInt16LE(32, 12)
  header.writeUInt32LE(png.length, 14)
  header.writeUInt32LE(22, 18)
  return Buffer.concat([header, png])
}

export function createLogo(window: () => BrowserWindow | null) {
  const file = () => join(app.getPath('userData'), 'logo.png')
  const icoFile = () => join(app.getPath('userData'), 'logo.ico')

  /** The installer recreates shortcuts on each update, so this also runs at start. */
  const shortcuts = (icon: string) => {
    if (process.platform !== 'win32' || !app.isPackaged) return
    const places = [app.getPath('desktop'), join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs')]
    for (const place of places) {
      const link = join(place, `${APP_NAME}.lnk`)
      try {
        if (existsSync(link) && shell.readShortcutLink(link).target === process.execPath)
          shell.writeShortcutLink(link, 'update', { target: process.execPath, icon, iconIndex: 0 })
      } catch { /* a shortcut we cannot edit keeps its icon */ }
    }
  }

  const apply = () => {
    const custom = existsSync(file())
    const image = nativeImage.createFromPath(custom ? file() : join(app.getAppPath(), 'config', 'icon.png'))
    window()?.setIcon(image)
    shortcuts(custom ? icoFile() : process.execPath)
  }

  return {
    apply,
    get: (): string | null => (existsSync(file()) ? `data:image/png;base64,${readFileSync(file()).toString('base64')}` : null),
    set(image: NativeImage | null): void {
      if (!image) {
        rmSync(file(), { force: true })
        rmSync(icoFile(), { force: true })
      } else {
        if (image.isEmpty()) throw new Error('Image illisible')
        const png = image.resize({ width: 256, height: 256, quality: 'best' }).toPNG()
        writeFileSync(file(), png)
        writeFileSync(icoFile(), pngToIco(png))
      }
      apply()
    },
  }
}
