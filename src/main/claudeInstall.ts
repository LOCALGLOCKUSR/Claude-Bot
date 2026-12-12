import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'

/** Anthropic's official release server, the same one install.ps1 uses. Nothing is redistributed by us. */
export const RELEASES_URL = 'https://downloads.claude.ai/claude-code-releases'

/** Downloads claude.exe into `directory`, checking the published SHA-256. Returns its path. */
export async function downloadClaude(
  directory: string,
  options: { onProgress?: (percent: number) => void; baseUrl?: string; platform?: string; fetcher?: typeof fetch; verify?: (file: string) => Promise<void> } = {},
): Promise<string> {
  const { baseUrl = RELEASES_URL, fetcher = fetch, platform = `win32-${process.arch === 'arm64' ? 'arm64' : 'x64'}` } = options
  const get = async (url: string) => {
    const response = await fetcher(url)
    if (!response.ok || !response.body) throw new Error(`Téléchargement impossible (${response.status})`)
    return response
  }

  const version = (await (await get(`${baseUrl}/latest`)).text()).trim()
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Version de Claude Code illisible')
  const manifest = (await (await get(`${baseUrl}/${version}/manifest.json`)).json()) as { platforms?: Record<string, { checksum?: string; size?: number }> }
  const entry = manifest.platforms?.[platform]
  if (!entry?.checksum || !/^[a-f0-9]{64}$/.test(entry.checksum)) throw new Error('Cette version n’existe pas pour ton PC')

  await mkdir(directory, { recursive: true })
  const target = join(directory, 'claude.exe')
  // Keeps the .exe extension so Windows can check its signature before it takes its final name.
  const partial = join(directory, 'claude.download.exe')
  const response = await get(`${baseUrl}/${version}/${platform}/claude.exe`)
  const total = entry.size ?? Number(response.headers.get('content-length')) ?? 0
  const hash = createHash('sha256')
  let received = 0
  let shown = -1
  const meter = new Transform({
    transform(chunk: Buffer, _, done) {
      hash.update(chunk)
      received += chunk.length
      const percent = total ? Math.min(100, Math.floor((received / total) * 100)) : 0
      if (percent !== shown) options.onProgress?.((shown = percent))
      done(null, chunk)
    },
  })
  try {
    await pipeline(Readable.fromWeb(response.body as never), meter, createWriteStream(partial))
    if (hash.digest('hex') !== entry.checksum) throw new Error('Fichier corrompu : empreinte différente, rien n’a été installé')
    await (options.verify ?? verifySignature)(partial)
    await rename(partial, target)
  } finally {
    await rm(partial, { force: true })
  }
  return target
}

/** On Windows, also require Anthropic's code signature. The path travels in an env var, never in the script. */
export async function verifySignature(file: string): Promise<void> {
  if (process.platform !== 'win32') return
  const { stdout } = await promisify(execFile)(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', '$s = Get-AuthenticodeSignature -LiteralPath $env:CB_FILE; "$($s.Status)|$($s.SignerCertificate.Subject)"'],
    { env: { ...process.env, CB_FILE: file, PSModulePath: '' }, windowsHide: true, timeout: 120_000 },
  )
  const [status, subject = ''] = stdout.trim().split('|')
  if (status !== 'Valid' || !subject.includes('Anthropic')) throw new Error('Signature Windows invalide, rien n’a été installé')
}

/** A visible console running the unmodified Claude Code sign-in; the app never sees what happens in it. */
export function loginScript(binary: string): string {
  return ['@echo off', 'chcp 65001 >nul', 'set ANTHROPIC_API_KEY=', `"${binary.replaceAll('%', '%%')}" auth login`, 'pause', ''].join('\r\n')
}
export async function writeLoginScript(directory: string, binary: string): Promise<string> {
  const path = join(directory, 'connexion-claude.cmd')
  await writeFile(path, loginScript(binary))
  return path
}
