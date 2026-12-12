import { useState } from 'react'
import { ACCESSORIES, BODIES, COLORS, DEFAULT_AVATAR, EYES, MOUTHS, type Avatar } from '../../shared/avatar'
import { MAX_INSTRUCTIONS } from '../../shared/config'
import { botInputSchema } from '../../shared/schema'
import type { Bot, BotInput } from '../../shared/types'
import { AvatarView, Tile } from './AvatarView'

const PARTS = [
  { key: 'body', label: 'Corps', options: Object.keys(BODIES), names: ['Blob', 'Robot', 'Fantôme', 'Champignon', 'Crabe', 'Chat', 'Poulpe', 'Grenouille', 'Alien'] },
  { key: 'eyes', label: 'Yeux', options: Object.keys(EYES), names: ['Ronds', 'Traits', 'Grands', 'Visière'] },
  { key: 'mouth', label: 'Bouche', options: Object.keys(MOUTHS), names: ['Sourire', 'Neutre', 'Ouverte'] },
  { key: 'accessory', label: 'Accessoire', options: Object.keys(ACCESSORIES), names: ['Aucun', 'Antenne', 'Couronne', 'Casque', 'Nœud', 'Cornes', 'Casquette'] },
  { key: 'color', label: 'Couleur', options: [...COLORS], names: ['Vert', 'Violet', 'Orange', 'Cyan', 'Rose', 'Rouge', 'Jaune', 'Bleu', 'Blanc'] },
] as const

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!

export function BotForm({ bot, onDone }: { bot?: Bot; onDone: (saved: Bot | null) => void }) {
  const [form, setForm] = useState<BotInput>(bot ?? { name: '', role: '', instructions: '', model: 'sonnet', avatar: DEFAULT_AVATAR })
  const [saving, setSaving] = useState(false)
  const set = (patch: Partial<BotInput>) => setForm((f) => ({ ...f, ...patch }))
  const parsed = botInputSchema.safeParse(form)

  const save = async () => {
    if (!parsed.success) return
    setSaving(true)
    onDone(bot ? await window.api.bots.update(bot.id, parsed.data) : await window.api.bots.create(parsed.data))
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 p-8">
      <h1 className="font-serif text-3xl">{bot ? `Modifier ${bot.name}` : 'Créer un bot'}</h1>
      <div className="flex flex-wrap items-start gap-6">
        <section aria-label="Avatar" className="card flex-1 basis-96 overflow-hidden">
          <div className="flex justify-center bg-[#20231F] py-7"><span className="float"><AvatarView avatar={form.avatar} size={160} /></span></div>
          <div className="flex flex-col gap-3 p-5">
            {PARTS.map((part) => (
              <div key={part.key} role="group" aria-label={part.label}>
                <div className="mb-1 text-xs text-mut">{part.label}</div>
                <div className="flex flex-wrap gap-2">
                  {part.options.map((option, i) => {
                    const avatar = { ...form.avatar, [part.key]: option } as Avatar
                    const on = form.avatar[part.key] === option
                    return (
                      <button key={option} aria-pressed={on} aria-label={part.names[i]} title={part.names[i]} onClick={() => set({ avatar })}
                        className={`cursor-pointer rounded-2xl border-[3px] ${on ? 'border-acc' : 'border-transparent'}`}>
                        <Tile avatar={avatar} size={52} />
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
            <button className="btn-soft" onClick={() => set({ avatar: Object.fromEntries(PARTS.map((p) => [p.key, pick<string>(p.options)])) as unknown as Avatar })}>Surprends-moi</button>
          </div>
        </section>
        <section aria-label="Identité" className="flex flex-1 basis-80 flex-col gap-4">
          <label className="flex flex-col gap-1">Nom<input className="field" maxLength={40} placeholder="Pixou" value={form.name} onChange={(e) => set({ name: e.target.value })} /></label>
          <label className="flex flex-col gap-1">Rôle<input className="field" maxLength={80} placeholder="Assistant général" value={form.role} onChange={(e) => set({ role: e.target.value })} /></label>
          <label className="flex flex-col gap-1">Instructions<textarea className="field" rows={8} maxLength={MAX_INSTRUCTIONS} placeholder="Direct, répond en français, explique ses choix." value={form.instructions} onChange={(e) => set({ instructions: e.target.value })} /></label>
          <label className="flex flex-col gap-1">Modèle
            <select className="field" value={form.model} onChange={(e) => set({ model: e.target.value as BotInput['model'] })}>
              <option value="sonnet">Équilibré (Sonnet)</option><option value="haiku">Rapide (Haiku)</option><option value="opus">Puissant (Opus)</option>
            </select>
          </label>
          <button className="btn-primary" disabled={!parsed.success || saving} onClick={() => void save()}>{bot ? 'Enregistrer' : 'Créer le bot'}</button>
          <button className="btn-soft" onClick={() => onDone(null)}>Annuler</button>
          {bot && <button className="btn text-err" onClick={async () => { if (await window.api.bots.remove(bot.id)) onDone(null) }}>Supprimer ce bot</button>}
        </section>
      </div>
    </div>
  )
}
