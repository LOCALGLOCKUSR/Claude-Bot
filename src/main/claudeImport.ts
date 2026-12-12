import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import { z } from 'zod'
import { MAX_INSTRUCTIONS } from '../shared/config'
import type { Store } from './db'

// Only these entries are ever opened: conversations, memory and account files stay unread.
const PROJECT_FILE = /(^|\/)(projects\.json|projects\/[^/]+\.json)$/
const MAX_ARCHIVE = 500_000_000
const MAX_ENTRY = 50_000_000

const projectSchema = z.object({
  uuid: z.string().min(1).max(100),
  name: z.string(),
  description: z.string().nullish(),
  prompt_template: z.string().nullish(),
  is_starter_project: z.boolean().nullish(),
  docs: z.array(z.object({ filename: z.string(), content: z.string() })).nullish(),
})
export type ExportedProject = z.infer<typeof projectSchema>

/** A small ZIP reader (stored and deflated entries, no ZIP64) that opens the wanted names only. */
export function readZipEntries(zip: Buffer, wanted: RegExp): string[] {
  let end = zip.length - 22
  while (end >= 0 && end > zip.length - 66_000 && zip.readUInt32LE(end) !== 0x06054b50) end--
  if (end < 0 || zip.readUInt32LE(end) !== 0x06054b50) throw new Error('Ce fichier n’est pas une archive ZIP lisible')
  const count = zip.readUInt16LE(end + 10)
  let at = zip.readUInt32LE(end + 16)
  if (count === 0xffff || at === 0xffffffff) throw new Error('Archive trop grosse : décompresse-la et choisis les fichiers des projets')
  const found: string[] = []
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw new Error('Archive abîmée')
    const method = zip.readUInt16LE(at + 10)
    const size = zip.readUInt32LE(at + 20)
    const nameLength = zip.readUInt16LE(at + 28)
    const local = zip.readUInt32LE(at + 42)
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength)
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32)
    if (!wanted.test(name)) continue
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
    const data = zip.subarray(start, start + size)
    if (method !== 0 && method !== 8) throw new Error('Compression non prise en charge')
    found.push((method === 8 ? inflateRawSync(data, { maxOutputLength: MAX_ENTRY }) : data).toString('utf8'))
  }
  return found
}

export function readExport(paths: string[]): ExportedProject[] {
  const texts = paths.flatMap((path) => {
    if (statSync(path).size > MAX_ARCHIVE) throw new Error('Fichier trop volumineux (500 Mo maximum)')
    if (/\.zip$/i.test(path)) return readZipEntries(readFileSync(path), PROJECT_FILE)
    // Loose files after unzipping: refuse the private ones by name.
    if (/^(conversations|memories|users|login_history)/i.test(basename(path))) return []
    return [readFileSync(path, 'utf8')]
  })
  const projects = texts.flatMap((text) => {
    let json: unknown
    try { json = JSON.parse(text) } catch { return [] }
    return (Array.isArray(json) ? json : [json]).flatMap((item) => {
      const parsed = projectSchema.safeParse(item)
      return parsed.success && !parsed.data.is_starter_project ? [parsed.data] : []
    })
  })
  if (!projects.length) throw new Error('Aucun projet trouvé dans ce fichier')
  return [...new Map(projects.map((p) => [p.uuid, p])).values()].slice(0, 200)
}

/** A name that is safe as a single file or folder on Windows too. */
export function safeName(name: string, fallback: string): string {
  const clean = name.replace(/[<>:"/\\|?*\x00-\x1f~]/g, '-').slice(0, 80).replace(/^[.\s]+|[.\s]+$/g, '')
  return !clean || /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(clean) ? fallback : clean
}

/**
 * Creates one app project per Claude project, or refreshes it: documents become read-only copies.
 * Who can read a project is never changed here.
 */
export function importProjects(store: Store, projects: ExportedProject[], folder: string): number {
  for (const exported of projects) {
    const name = exported.name.trim().slice(0, 40).trim() || 'Projet Claude'
    const prompt = exported.prompt_template ?? ''
    const instructions = [exported.description, prompt].filter(Boolean).join('\n\n')
    const current = store.listProjects().find((p) => p.claudeId === exported.uuid)
    const project = current
      ? store.updateProject(current.id, { ...current, name, instructions: instructions.slice(0, MAX_INSTRUCTIONS) })
      : store.createProject({ name, instructions: instructions.slice(0, MAX_INSTRUCTIONS), botIds: [], teamIds: [], access: 'read' }, exported.uuid)

    const target = join(folder, project.id, 'claude', safeName(name, 'projet'))
    rmSync(join(folder, project.id, 'claude'), { recursive: true, force: true })
    mkdirSync(target, { recursive: true })
    const used = new Set<string>()
    const write = (filename: string, content: string) => {
      const base = safeName(filename, 'document.txt')
      let unique = base
      for (let i = 2; used.has(unique.toLowerCase()); i++) unique = `${i}-${base}`
      used.add(unique.toLowerCase())
      writeFileSync(join(target, unique), content)
    }
    for (const doc of (exported.docs ?? []).slice(0, 300)) write(doc.filename, doc.content)
    // Instructions too long for the field are kept whole as a document.
    if (instructions.length > MAX_INSTRUCTIONS) write('instructions-completes.md', instructions)

    const others = project.sources.filter((s) => !s.claude)
    store.setProjectSources(project.id, used.size ? [...others, { path: target, kind: 'folder', claude: true }] : others)
  }
  return projects.length
}
