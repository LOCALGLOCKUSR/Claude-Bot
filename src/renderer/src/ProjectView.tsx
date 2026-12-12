import { useEffect, useState } from 'react'
import { MAX_INSTRUCTIONS } from '../../shared/config'
import type { Bot, Project, ProjectInput, ProjectPreview, ProjectSource, Team } from '../../shared/types'

const ACCESS = [
  { id: 'read', label: 'Lecture seule', hint: 'Les bots lisent les fichiers, sans proposer de les écrire.' },
  { id: 'manual', label: 'Manuel', hint: 'Les bots proposent, tu vois les différences et tu cliques sur « Appliquer ».' },
  { id: 'auto', label: 'Auto', hint: 'Les changements sont appliqués tout seuls. Pause pour les scripts et les grosses suppressions. Tu peux annuler.' },
] as const

interface Props { project?: Project; bots: Bot[]; teams: Team[]; onSaved: (project: Project) => void; onClosed: () => void }

export function ProjectView({ project, bots, teams, onSaved, onClosed }: Props) {
  const [form, setForm] = useState<ProjectInput>({
    name: project?.name ?? '', instructions: project?.instructions ?? '', botIds: project?.botIds ?? [], teamIds: project?.teamIds ?? [], access: project?.access ?? 'read',
  })
  const [preview, setPreview] = useState<ProjectPreview>()
  const [saved, setSaved] = useState(false)
  const [repo, setRepo] = useState('')
  const [importing, setImporting] = useState(false)
  const [repoError, setRepoError] = useState('')
  const addRepo = async (name: string) => {
    setImporting(true)
    setRepoError('')
    try {
      onSaved(await window.api.projects.addRepo(project!.id, name))
      setRepo('')
    } catch (e) {
      setRepoError(String((e as Error).message).replace(/^.*Error: /, ''))
    }
    setImporting(false)
  }
  const set = (patch: Partial<ProjectInput>) => { setSaved(false); setForm((f) => ({ ...f, ...patch })) }
  const input = () => ({
    ...form, name: form.name.trim(),
    // Forget bots and teams that no longer exist.
    botIds: form.botIds.filter((id) => bots.some((b) => b.id === id)), teamIds: form.teamIds.filter((id) => teams.some((t) => t.id === id)),
  })

  useEffect(() => { if (project) void window.api.projects.preview(project.id).then(setPreview) }, [project])

  const save = async () => {
    const result = project ? await window.api.projects.update(project.id, input()) : await window.api.projects.create(input())
    onSaved(result)
    setSaved(true)
  }
  const add = async (kind: ProjectSource['kind']) => onSaved(await window.api.projects.addSources(project!.id, kind))
  const toggle = (key: 'botIds' | 'teamIds', id: string) => set({ [key]: form[key].includes(id) ? form[key].filter((x) => x !== id) : [...form[key], id] })
  const access = (key: 'botIds' | 'teamIds', id: string, name: string) => (
    <label key={id} className="card flex min-h-11 cursor-pointer items-center gap-2 px-3">
      <input type="checkbox" className="size-5 accent-[var(--acc)]" checked={form[key].includes(id)} onChange={() => toggle(key, id)} />
      {name}
    </label>
  )

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-8">
      <h1 className="font-serif text-3xl">{project ? project.name : 'Nouveau projet'}</h1>
      <label className="flex flex-col gap-1">Nom<input className="field" maxLength={40} placeholder="Mon site" value={form.name} onChange={(e) => set({ name: e.target.value })} /></label>
      <label className="flex flex-col gap-1">Contexte à connaître
        <textarea className="field" rows={5} maxLength={MAX_INSTRUCTIONS} placeholder="Le but du projet, les règles à suivre…" value={form.instructions} onChange={(e) => set({ instructions: e.target.value })} />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1">Qui peut lire ce projet</legend>
        <div className="flex flex-wrap gap-2">
          {teams.map((t) => access('teamIds', t.id, `Équipe ${t.name}`))}
          {bots.map((b) => access('botIds', b.id, b.name))}
        </div>
        <p className="text-sm text-mut">Cocher une équipe donne accès pendant ses missions. Cocher un bot donne accès dans sa discussion privée.</p>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1">Changements dans les fichiers</legend>
        {ACCESS.map((a) => (
          <label key={a.id} className={`card flex cursor-pointer items-start gap-3 p-3 ${form.access === a.id ? 'border-acc' : ''}`}>
            <input type="radio" name="access" className="mt-1 size-5 accent-[var(--acc)]" checked={form.access === a.id} onChange={() => set({ access: a.id })} />
            <span><strong>{a.label}</strong><span className="block text-sm text-mut">{a.hint}</span></span>
          </label>
        ))}
      </fieldset>
      <button className="btn-primary" disabled={!form.name.trim()} onClick={() => void save()}>{project ? (saved ? 'Enregistré' : 'Enregistrer') : 'Créer le projet'}</button>

      {project && (
        <section className="flex flex-col gap-3">
          <h2 className="font-serif text-xl">Fichiers</h2>
          <div className="flex gap-2">
            <button className="btn-soft" onClick={() => void add('folder')}>Ajouter un dossier</button>
            <button className="btn-soft" onClick={() => void add('file')}>Ajouter des fichiers</button>
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void addRepo(repo) }}>
            <input className="field min-w-0 flex-1" aria-label="Dépôt GitHub" placeholder="Dépôt GitHub public : proprietaire/nom" value={repo} onChange={(e) => setRepo(e.target.value)} />
            <button className="btn-soft shrink-0" disabled={!repo.trim() || importing}>{importing ? 'Téléchargement…' : 'Importer'}</button>
          </form>
          {repoError && <p role="alert" className="text-sm text-err">{repoError}</p>}
          {project.sources.map((s) => (
            <div key={s.path} className="card flex items-center justify-between gap-3 px-4 py-2">
              <span className="min-w-0 truncate" title={s.path}>{s.claude ? 'Documents du projet Claude (copie, lecture seule)' : s.repo ? `GitHub : ${s.repo} (copie, lecture seule)` : `${s.kind === 'folder' ? 'Dossier' : 'Fichier'} : ${s.path}`}</span>
              {s.repo && <button className="btn-soft ml-auto shrink-0" disabled={importing} onClick={() => void addRepo(s.repo!)}>Actualiser</button>}
              <button className="btn-soft shrink-0" onClick={async () => onSaved(await window.api.projects.removeSource(project.id, s.path))}>Retirer</button>
            </div>
          ))}
          {preview && project.sources.length > 0 && (
            <div className="card flex flex-col gap-2 p-4 text-sm">
              <p><strong>{preview.files.length} fichiers lus</strong>, environ {Math.ceil(preview.chars / 4).toLocaleString('fr-FR')} tokens ajoutés à chaque appel.</p>
              {preview.skipped > 0 && <p className="text-mut">{preview.skipped} ignorés (secrets, binaires ou trop gros).</p>}
              {preview.truncated && <p className="text-err">Trop de contenu : une partie n’est pas envoyée. Choisis un dossier plus petit.</p>}
              {preview.missing.length > 0 && <p className="text-err">Introuvables : {preview.missing.join(', ')}</p>}
              <details><summary className="cursor-pointer">Voir la liste</summary><ul className="mt-2 max-h-48 overflow-y-auto">{preview.files.map((f) => <li key={f}>{f}</li>)}</ul></details>
            </div>
          )}
          <p className="text-sm text-mut">Ces fichiers sont envoyés à Claude quand un bot autorisé répond. N’ajoute rien de confidentiel.</p>
          <button className="btn text-err self-start" onClick={async () => { if (await window.api.projects.remove(project.id)) onClosed() }}>Supprimer le projet</button>
        </section>
      )}
    </div>
  )
}
