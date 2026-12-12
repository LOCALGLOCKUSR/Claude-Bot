import { useState } from 'react'
import { ACCESSORIES, BODIES, bodyPath, COLORS, DEFAULT_AVATAR, EYE_OFFSET, EYES, MOUTHS, rectPath, type Avatar } from '../../shared/avatar'
import { Tile } from './AvatarView'

const BODY_NAMES = ['Blob', 'Robot', 'Fantôme', 'Champignon', 'Crabe', 'Chat', 'Poulpe', 'Grenouille', 'Alien']
const COLOR_NAMES = ['Vert', 'Violet', 'Orange', 'Cyan', 'Rose', 'Rouge', 'Jaune', 'Bleu', 'Blanc']

/** Draws a creature as a 256px PNG, on the same dark tile as in the app. */
async function toPng(a: Avatar): Promise<string> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="-2 -2 20 20" shape-rendering="crispEdges">
    <rect x="-2" y="-2" width="20" height="20" rx="4" fill="#20231F"/>
    <path d="${bodyPath(BODIES[a.body])}" fill="${a.color}"/>
    <path d="${rectPath(EYES[a.eyes])}" fill="#0B1410" transform="translate(0 ${EYE_OFFSET[a.body] ?? 0})"/>
    <path d="${rectPath(MOUTHS[a.mouth])}" fill="#0B1410"/>
    <path d="${rectPath(ACCESSORIES[a.accessory])}" fill="#FFD166"/></svg>`
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  canvas.getContext('2d')!.drawImage(image, 0, 0)
  return canvas.toDataURL('image/png')
}

export function LogoSettings({ logo, onChange }: { logo: string | null; onChange: (logo: string | null) => void }) {
  const [avatar, setAvatar] = useState<Avatar>({ ...DEFAULT_AVATAR, accessory: 'none' })
  const [error, setError] = useState('')
  const run = async (action: () => Promise<string | null>) => {
    setError('')
    try { onChange(await action()) } catch { setError('Impossible d’utiliser cette image.') }
  }
  const choice = (patch: Partial<Avatar>, label: string) => (
    <button key={label} aria-label={label} title={label} className="cursor-pointer rounded-2xl" onClick={() => {
      const next = { ...avatar, ...patch }
      setAvatar(next)
      void run(async () => window.api.logo.set(await toPng(next)))
    }}>
      <Tile avatar={{ ...avatar, ...patch }} size={44} />
    </button>
  )

  return (
    <div className="card flex flex-col gap-3 p-5">
      <div className="flex items-center gap-3">
        {logo ? <img src={logo} alt="Logo actuel" className="size-16 rounded-xl" /> : <Tile avatar={DEFAULT_AVATAR} size={64} />}
        <p className="text-sm text-mut">Utilisé dans la fenêtre, la barre des tâches et les raccourcis.</p>
      </div>
      <div className="flex flex-wrap gap-2">{(Object.keys(BODIES) as Avatar['body'][]).map((body, i) => choice({ body }, BODY_NAMES[i]!))}</div>
      <div className="flex flex-wrap gap-2">{COLORS.map((color, i) => choice({ color }, COLOR_NAMES[i]!))}</div>
      <div className="flex flex-wrap gap-2">
        <button className="btn-soft" onClick={() => void run(() => window.api.logo.pick())}>Choisir une image…</button>
        <button className="btn-soft" disabled={!logo} onClick={() => void run(() => window.api.logo.set(null))}>Logo d’origine</button>
      </div>
      {error && <p role="alert" className="text-err">{error}</p>}
    </div>
  )
}
