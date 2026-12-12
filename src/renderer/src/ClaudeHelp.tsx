import type { ClaudeStatus, Settings } from '../../shared/types'

export function needsSetup(settings: Settings, status?: ClaudeStatus): boolean {
  if (settings.provider === 'api') return !settings.hasApiKey
  return !!status && (!status.installed || !status.loggedIn)
}

export function ClaudeHelp({ settings, status, onRetry, onSettings }: { settings: Settings; status?: ClaudeStatus; onRetry: () => void; onSettings?: () => void }) {
  return (
    <section className="card flex flex-col gap-2 p-5">
      <h2 className="font-serif text-lg">Connecter Claude</h2>
      {settings.provider === 'api' ? (
        <p>Ajoute ta clé API dans les réglages.</p>
      ) : !status?.installed ? (
        <p>Installe Claude Code : ouvre PowerShell et colle <code className="select-all rounded bg-sel px-1">irm https://claude.ai/install.ps1 | iex</code></p>
      ) : (
        <p>Ouvre PowerShell, tape <code className="rounded bg-sel px-1">claude</code> puis <code className="rounded bg-sel px-1">/login</code>. Cette application ne voit jamais tes identifiants.</p>
      )}
      <div className="flex gap-2">
        <button className="btn-soft" onClick={onRetry}>Vérifier à nouveau</button>
        {onSettings && <button className="btn-soft" onClick={onSettings}>Réglages</button>}
      </div>
    </section>
  )
}
