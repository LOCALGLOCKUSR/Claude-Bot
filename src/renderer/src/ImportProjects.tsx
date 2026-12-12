import { useState } from 'react'

export function ImportProjects({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  const run = async () => {
    setBusy(true)
    setError('')
    setResult('')
    try {
      const count = await window.api.projects.importFromClaude()
      if (count) {
        setResult(`${count} projet${count > 1 ? 's importés' : ' importé'}. Ouvre-en un pour choisir quels bots peuvent le lire.`)
        onDone()
      }
    } catch (e) {
      setError(String((e as Error).message).replace(/^.*Error: /, ''))
    }
    setBusy(false)
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-8">
      <h1 className="font-serif text-3xl">Importer tes projets Claude</h1>
      <p>Claude n’offre pas d’accès direct à tes projets. L’import passe par l’export de données de ton compte.</p>
      <ol className="card flex list-decimal flex-col gap-2 p-4 pl-9">
        <li>Ouvre <a className="underline" href="https://claude.ai/settings/data-privacy-controls" target="_blank" rel="noreferrer">les réglages de confidentialité de claude.ai</a> et clique sur « Exporter les données ».</li>
        <li>Tu reçois un e-mail : télécharge le fichier ZIP.</li>
        <li>Choisis ce ZIP ici.</li>
      </ol>
      <button className="btn-primary self-start" disabled={busy} onClick={() => void run()}>{busy ? 'Import…' : 'Choisir le fichier ZIP'}</button>
      {result && <p role="status">{result}</p>}
      {error && <p role="alert" className="text-err">{error}</p>}
      <p className="text-sm text-mut">Seuls les projets sont lus, pas tes conversations ni ta mémoire. C’est une copie : refais un export pour l’actualiser. Le ZIP contient toutes tes données, supprime-le après l’import.</p>
    </div>
  )
}
