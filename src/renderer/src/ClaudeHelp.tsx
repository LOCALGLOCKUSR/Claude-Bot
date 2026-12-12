import { useEffect, useState } from 'react'
import type { ClaudeStatus, Settings } from '../../shared/types'

export function needsSetup(settings: Settings, status?: ClaudeStatus): boolean {
  if (settings.provider === 'api') return !settings.hasApiKey
  return !!status && (!status.installed || !status.loggedIn)
}

export function ClaudeHelp({ settings, status, onRetry, onSettings }: { settings: Settings; status?: ClaudeStatus; onRetry: () => void; onSettings?: () => void }) {
  const [percent, setPercent] = useState<number>()
  const [error, setError] = useState('')
  useEffect(() => window.api.claude.onProgress(setPercent), [])

  const run = async (action: () => Promise<unknown>) => {
    setError('')
    try { await action(); onRetry() }
    catch (e) { setError(e instanceof Error ? e.message.replace(/^.*Error: /, '') : 'Échec') }
    finally { setPercent(undefined) }
  }
  const busy = percent !== undefined

  return (
    <section className="card flex flex-col gap-3 p-5">
      <h2 className="font-serif text-lg">Connecter Claude</h2>
      {settings.provider === 'api' ? (
        <p>Ajoute ta clé API dans les réglages.</p>
      ) : !status?.installed ? (
        <>
          <p>Il manque Claude Code, l’outil officiel d’Anthropic. Choisis le disque ou le dossier : prévois environ 300 Mo. Il est téléchargé depuis le serveur d’Anthropic et soumis à <a className="text-acc underline" href="https://code.claude.com/docs/en/legal-and-compliance" target="_blank" rel="noreferrer">leurs conditions</a>.</p>
          <button className="btn-primary self-start" disabled={busy} onClick={() => void run(() => { setPercent(0); return window.api.claude.install() })}>
            {busy ? `Téléchargement ${percent} %` : 'Installer Claude Code'}
          </button>
          {busy && <progress className="w-full" max={100} value={percent} />}
        </>
      ) : (
        <>
          <p>Il reste à te connecter. Une fenêtre noire s’ouvre et te guide dans Claude Code : cette application ne voit jamais tes identifiants.</p>
          <button className="btn-primary self-start" onClick={() => void run(() => window.api.claude.login())}>Me connecter</button>
        </>
      )}
      {error && <p role="alert" className="text-err">{error}</p>}
      <div className="flex gap-2">
        <button className="btn-soft" onClick={onRetry}>Vérifier à nouveau</button>
        {onSettings && <button className="btn-soft" onClick={onSettings}>Réglages</button>}
      </div>
    </section>
  )
}
