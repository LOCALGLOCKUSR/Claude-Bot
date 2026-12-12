import { useEffect, useState } from 'react'
import type { UpdateState } from '../../shared/types'

export function useUpdates() {
  const [state, setState] = useState<UpdateState>()
  useEffect(() => {
    void window.api.updates.get().then(setState)
    return window.api.updates.onState(setState)
  }, [])
  return state
}

/** Sidebar card, only shown when there is something to do. */
export function UpdateCard({ state }: { state?: UpdateState }) {
  if (!state || !['available', 'downloading', 'ready'].includes(state.status)) return null
  return (
    <div className="card mb-1 flex flex-col gap-2 p-3 text-sm" role="status">
      <strong>Version {state.version} disponible</strong>
      {state.status === 'available' && <button className="btn-primary" onClick={() => void window.api.updates.download()}>Mettre à jour</button>}
      {state.status === 'downloading' && <span className="text-mut">Téléchargement {state.percent} %</span>}
      {state.status === 'ready' && <button className="btn-primary" onClick={() => void window.api.updates.install()}>Redémarrer et installer</button>}
    </div>
  )
}

export function VersionInfo({ state }: { state?: UpdateState }) {
  const text = { idle: '', latest: 'Tu as la dernière version.', available: 'Une mise à jour est disponible.', downloading: 'Téléchargement en cours.', ready: 'Prête à installer.', error: 'Vérification impossible, réessaie plus tard.' }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span>Version {state?.current}</span>
      <button className="btn-soft" onClick={() => void window.api.updates.check()}>Rechercher une mise à jour</button>
      {state && <span className="text-sm text-mut">{text[state.status]}</span>}
    </div>
  )
}
