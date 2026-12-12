import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync, type Stats } from 'node:fs'
import { basename, dirname, join, sep } from 'node:path'
import { CLOSE, diffLines, parseReply } from '../shared/changes'
import type { ChangePreview, ChangeScope, Project } from '../shared/types'
import type { Store } from './db'
import { isSecretName, LIMITS, readSources, SECRET_TEXT, SKIPPED_DIRS } from './projects'

// Names Windows treats specially, or that run when double-clicked without being readable.
const BAD_CHARS = /[<>:"\\|?*\x00-\x1f]/
const DEVICE = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i
const SHORT_NAME = /~\d/
const BINARY = /\.(exe|dll|msi|scr|com|lnk|pif|cpl|jar)$/i
const RISKY = /\.(bat|cmd|ps1|psm1|sh|vbs|vbe|wsf|hta|reg|js|mjs|cjs|py)$|^(package\.json|makefile|dockerfile)$/i

class Refused extends Error {}
const refuse = (reason: string): never => { throw new Refused(reason) }

const statOf = (path: string): Stats | null => {
  try { return lstatSync(path) }
  catch (error) { return (error as NodeJS.ErrnoException).code === 'ENOENT' ? null : refuse('Chemin illisible') }
}

/** Turns the name a bot wrote into a real path inside one of the writable projects, or refuses. */
export function resolveTarget(projects: Project[], shown: string): { path: string; project: Project } {
  const parts = shown.split('/')
  parts.forEach((part, i) => {
    if (!part || part.startsWith('.') || /[. ]$/.test(part) || BAD_CHARS.test(part) || DEVICE.test(part) || SHORT_NAME.test(part)) refuse('Nom de fichier interdit')
    if (i > 0 && i < parts.length - 1 && SKIPPED_DIRS.has(part.toLowerCase())) refuse('Ce dossier n’est pas modifiable')
  })
  const name = parts.at(-1)!
  if (isSecretName(name) || BINARY.test(name)) refuse('Ce type de fichier n’est pas modifiable')

  const matches = projects.flatMap((project) => project.sources
    .filter((s) => basename(s.path) === parts[0] && (s.kind === 'folder' ? parts.length > 1 : parts.length === 1))
    .map((source) => ({ project, source })))
  if (!matches.length) refuse('Ce fichier n’est dans aucun projet que ce bot peut modifier')
  if (new Set(matches.map((m) => m.source.path)).size > 1) refuse('Deux dossiers de projet portent ce nom')
  const { project, source } = matches[0]!
  if (source.repo || source.claude) refuse('Cette copie (GitHub ou projet Claude) est en lecture seule')

  const root = statOf(source.path) ?? refuse('Le dossier du projet est introuvable')
  if (root.isSymbolicLink()) refuse('Les liens ne sont pas suivis')
  let path = source.path
  let existing = source.path
  for (const [i, part] of parts.slice(1).entries()) {
    path = join(path, part)
    const stat = statOf(path)
    if (!stat) continue
    if (stat.isSymbolicLink()) refuse('Les liens ne sont pas suivis')
    if (i < parts.length - 2 && !stat.isDirectory()) refuse('Chemin invalide')
    existing = path
  }
  if (source.kind === 'folder') {
    const real = realpathSync(existing), base = realpathSync(source.path)
    if (real !== base && !real.startsWith(base.endsWith(sep) ? base : base + sep)) refuse('Hors du dossier du projet')
  }
  return { path, project }
}

interface Plan { target: string; before: string | null; after: string; project: Project }

function plan(projects: Project[], shown: string, content: string): Plan {
  const { path, project } = resolveTarget(projects, shown)
  const stat = statOf(path)
  let before: string | null = null
  if (stat) {
    if (!stat.isFile() || stat.size > LIMITS.fileBytes) refuse('Fichier trop gros pour être modifié')
    before = readFileSync(path, 'utf8')
    if (before.includes('\0') || before.includes('\uFFFD')) refuse('Ce n’est pas un fichier texte UTF-8')
    if (SECRET_TEXT.test(before)) refuse('Ce fichier contient un secret')
    if (before.split(/\r?\n/).some((line) => CLOSE.test(line))) refuse('Ce fichier contient le marqueur de fin')
    // A file the bot never received would be rewritten blind.
    if (!readSources(project.sources).files.includes(shown)) refuse('Le bot n’a pas lu ce fichier en entier')
  }
  // Keep the file's own line endings, byte order mark and final newline.
  let after = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  if ((before === null || before.endsWith('\n')) && !after.endsWith('\n')) after += '\n'
  if (before?.includes('\r\n')) after = after.replace(/\n/g, '\r\n')
  if (before?.startsWith('\uFEFF')) after = `\uFEFF${after}`
  if (after.includes('\0') || Buffer.byteLength(after) > LIMITS.fileBytes) refuse('Contenu proposé trop gros ou illisible')
  return { target: path, before, after, project }
}

/** Why the automatic mode must not write this on its own, if anything. */
function danger(shown: string, p: Plan): string | undefined {
  if (RISKY.test(shown.split('/').at(-1)!)) return 'ce fichier peut lancer des commandes'
  if (p.before === null) return undefined
  const lines = diffLines(p.before, p.after)
  const removed = lines.filter((l) => l.kind === '-').length
  if (removed > 10 && removed > lines.filter((l) => l.kind !== '+').length / 2) return 'plus de la moitié du fichier serait supprimée'
  return undefined
}

const hash = (...parts: (string | null)[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex')

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true })
  const temp = `${path}.claudebot-tmp`
  writeFileSync(temp, content, { flag: 'wx' })
  try { renameSync(temp, path) }
  catch (error) { rmSync(temp, { force: true }); throw error }
}

export function createChanges(store: Store) {
  /** The proposal is read again from the database: the interface never supplies a path or a content. */
  const load = (scope: ChangeScope, messageId: string) => {
    const message = store.getReply(scope, messageId)
    const projects = store.listProjects().filter((p) => (p.access === 'manual' || p.access === 'auto') && (scope === 'chat' ? p.botIds : p.teamIds).includes(message.ownerId))
    const proposals = parseReply(message.content).flatMap((s) => (s.type === 'change' && s.complete ? [s] : []))
    return { projects, proposals }
  }

  const preview = (scope: ChangeScope, messageId: string): ChangePreview[] => {
    const { projects, proposals } = load(scope, messageId)
    return proposals.map(({ path, content }, index) => {
      const empty = { index, path, before: null, after: content, stamp: '', canUndo: false, risky: RISKY.test(path.split('/').at(-1)!) }
      try {
        const p = plan(projects, path, content)
        const record = store.getChange(`${messageId}:${index}`)
        const applied = p.before === p.after
        return {
          ...empty, status: applied ? 'applied' as const : 'ready' as const,
          before: applied && record ? record.before : p.before, after: p.after,
          pause: applied ? undefined
            : record ? 'déjà appliqué, et le fichier a changé depuis : appliquer reviendrait en arrière'
            : p.project.access === 'auto' ? danger(path, p) : undefined,
          stamp: hash(p.target, p.before), canUndo: Boolean(record && record.target === p.target && record.afterHash === hash(p.before)),
        }
      } catch (error) {
        return { ...empty, status: 'refused' as const, reason: error instanceof Refused ? error.message : 'Lecture impossible' }
      }
    })
  }

  function apply(scope: ChangeScope, messageId: string, index: number, stamp: string): ChangePreview[] {
      const { projects, proposals } = load(scope, messageId)
      const proposal = proposals[index]
      if (!proposal) throw new Error('Proposition introuvable')
      const p = plan(projects, proposal.path, proposal.content)
      if (hash(p.target, p.before) !== stamp) throw new Error('Le fichier a changé depuis l’aperçu')
      // Saved first, so a change can always be undone.
      store.saveChange(`${messageId}:${index}`, { target: p.target, before: p.before, afterHash: hash(p.after) })
      write(p.target, p.after)
      return preview(scope, messageId)
  }

  return {
    preview,
    apply,
    /** Called once when a reply is saved: writes what belongs to an automatic project and is not dangerous. */
    autoApply(scope: ChangeScope, messageId: string): void {
      // Never throws: the reply is already saved and must not be reported as failed.
      try {
        const { projects, proposals } = load(scope, messageId)
        proposals.forEach(({ path, content }, index) => {
          try {
            const p = plan(projects, path, content)
            if (p.project.access === 'auto' && p.before !== p.after && !danger(path, p)) apply(scope, messageId, index, hash(p.target, p.before))
          } catch { /* refused or failed: the card shows why */ }
        })
      } catch { /* nothing to apply */ }
    },
    undo(scope: ChangeScope, messageId: string, index: number): ChangePreview[] {
      const { projects, proposals } = load(scope, messageId)
      const proposal = proposals[index]
      const record = store.getChange(`${messageId}:${index}`)
      if (!proposal || !record) throw new Error('Rien à annuler')
      const { path } = resolveTarget(projects, proposal.path)
      if (path !== record.target || !statOf(path) || hash(readFileSync(path, 'utf8')) !== record.afterHash)
        throw new Error('Le fichier a été modifié depuis : annulation refusée')
      if (record.before === null) rmSync(path)
      else write(path, record.before)
      store.removeChange(`${messageId}:${index}`)
      return preview(scope, messageId)
    },
  }
}
