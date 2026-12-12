import { useState } from 'react'
import { teamInputSchema } from '../../shared/schema'
import type { Bot, Team } from '../../shared/types'
import { Tile } from './AvatarView'

export function TeamForm({ bots, team, onDone, onNewBot }: { bots: Bot[]; team?: Team; onDone: (saved: Team | null) => void; onNewBot: () => void }) {
  const [name, setName] = useState(team?.name ?? '')
  const [managerId, setManager] = useState(team?.managerId ?? '')
  const [memberIds, setMembers] = useState<string[]>(team?.memberIds ?? [])
  const parsed = teamInputSchema.safeParse({ name, managerId, memberIds: memberIds.filter((id) => id !== managerId) })

  if (bots.length < 2) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-start gap-4 p-8">
        <h1 className="font-serif text-3xl">Nouvelle équipe</h1>
        <p>Il faut au moins deux bots : un manager et un membre.</p>
        <button className="btn-primary" onClick={onNewBot}>Créer un bot</button>
      </div>
    )
  }

  const save = async () => {
    if (!parsed.success) return
    onDone(team ? await window.api.teams.update(team.id, parsed.data) : await window.api.teams.create(parsed.data))
  }
  const toggle = (id: string) => setMembers((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-8">
      <h1 className="font-serif text-3xl">{team ? `Modifier ${team.name}` : 'Nouvelle équipe'}</h1>
      <label className="flex flex-col gap-1">Nom de l’équipe<input className="field" maxLength={40} placeholder="Atelier" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="flex flex-col gap-1">Manager
        <select className="field" value={managerId} onChange={(e) => setManager(e.target.value)}>
          <option value="">Choisis un bot</option>
          {bots.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1">Membres (6 maximum)</legend>
        {bots.filter((b) => b.id !== managerId).map((b) => (
          <label key={b.id} className="card flex cursor-pointer items-center gap-3 p-3">
            <input type="checkbox" className="size-5 accent-[var(--acc)]" checked={memberIds.includes(b.id)} onChange={() => toggle(b.id)} />
            <Tile avatar={b.avatar} size={40} />
            <span className="min-w-0"><strong>{b.name}</strong><span className="block truncate text-sm text-mut">{b.role}</span></span>
          </label>
        ))}
      </fieldset>
      <p className="text-sm text-mut">Chaque mission coûte un appel par membre sollicité, plus deux pour le manager.</p>
      <button className="btn-primary" disabled={!parsed.success} onClick={() => void save()}>{team ? 'Enregistrer' : 'Créer l’équipe'}</button>
      <button className="btn-soft" onClick={() => onDone(null)}>Annuler</button>
      {team && <button className="btn text-err" onClick={async () => { if (await window.api.teams.remove(team.id)) onDone(null) }}>Supprimer l’équipe</button>}
    </div>
  )
}
