import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { isSecretName, LIMITS, SKIPPED_DIRS } from './projects'

const MAX_BYTES = 600_000

/** Accepts « owner/name » or a github.com address. Nothing else reaches the network. */
export function parseRepo(input: string): { owner: string; name: string } {
  const match = /^(?:https:\/\/github\.com\/)?([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\/?$/.exec(input.trim())
  if (!match || /^\.+$/.test(match[2]!)) throw new Error('Écris le dépôt sous la forme proprietaire/nom')
  return { owner: match[1]!, name: match[2]! }
}

// A path from the network must not leave the folder, on Windows either.
const safePath = (path: string) => path.split('/').every((part) =>
  part && !part.startsWith('.') && !/[<>:"\\|?*\x00-\x1f]|[. ]$/.test(part) && !/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(part))

/** Copies the readable files of a public repository into `parent/<name>` and returns that folder. */
export async function downloadRepo(input: string, parent: string, get: typeof fetch = fetch): Promise<{ path: string; repo: string }> {
  const { owner, name } = parseRepo(input)
  const request = async (url: string) => {
    const response = await get(url, { headers: { 'User-Agent': 'claude-bot' }, signal: AbortSignal.timeout(20_000) })
    if (response.status === 404) throw new Error('Dépôt introuvable ou privé')
    if (response.status === 403 || response.status === 429) throw new Error('GitHub limite les demandes. Réessaie dans une heure.')
    if (!response.ok) throw new Error(`GitHub a répondu ${response.status}`)
    return response
  }
  const tree = (await (await request(`https://api.github.com/repos/${owner}/${name}/git/trees/HEAD?recursive=1`)).json()) as
    { tree: { path: string; type: string; mode: string; size?: number }[] }

  let bytes = 0
  const files = tree.tree
    .filter((e) => e.type === 'blob' && e.mode !== '120000' && (e.size ?? 0) <= LIMITS.fileBytes && safePath(e.path))
    .filter((e) => !e.path.split('/').slice(0, -1).some((d) => SKIPPED_DIRS.has(d)) && !isSecretName(e.path.split('/').at(-1)!))
    .filter((e) => !/\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|exe|dll|woff2?|ttf|mp[34]|lock)$|(^|\/)package-lock\.json$/i.test(e.path))
    .filter((e) => (bytes += e.size ?? 0) <= MAX_BYTES)
    .slice(0, LIMITS.files)
  if (!files.length) throw new Error('Aucun fichier texte lisible dans ce dépôt')

  const target = join(parent, name)
  const temp = `${target}.tmp`
  rmSync(temp, { recursive: true, force: true })
  try {
    for (let i = 0; i < files.length; i += 8) {
      await Promise.all(files.slice(i, i + 8).map(async (file) => {
        const url = `https://raw.githubusercontent.com/${owner}/${name}/HEAD/${file.path.split('/').map(encodeURIComponent).join('/')}`
        const content = Buffer.from(await (await request(url)).arrayBuffer())
        const out = join(temp, file.path)
        mkdirSync(dirname(out), { recursive: true })
        writeFileSync(out, content)
      }))
    }
    rmSync(target, { recursive: true, force: true })
    renameSync(temp, target)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
  return { path: target, repo: `${owner}/${name}` }
}
