import { useEffect, useState } from 'react'
import type { ClaudeStatus, ProviderKind, Settings, Theme } from '../../shared/types'
import { ClaudeHelp, needsSetup } from './ClaudeHelp'

export function SettingsView({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const [status, setStatus] = useState<ClaudeStatus>()
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const check = () => void window.api.settings.claudeStatus().then(setStatus)
  useEffect(check, [])

  const provider = (value: ProviderKind, title: string, text: string) => (
    <label className="card flex cursor-pointer items-start gap-3 p-5">
      <input type="radio" name="provider" className="mt-1 size-5 accent-[var(--acc)]" checked={settings.provider === value}
        onChange={async () => onChange(await window.api.settings.setProvider(value))} />
      <span><strong>{title}</strong><br /><span className="text-mut">{text}</span></span>
    </label>
  )
  const saveKey = async (value: string) => {
    setError('')
    try { onChange(await window.api.settings.setApiKey(value)); setKey('') }
    catch { setError('Impossible d’enregistrer la clé sur cet ordinateur.') }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-8">
      <h1 className="font-serif text-3xl">Réglages</h1>
      <h2 className="font-semibold">Connexion à Claude</h2>
      {provider('subscription', 'Mon abonnement, via Claude Code', 'Tu te connectes toi-même dans Claude Code. L’application ne voit jamais tes identifiants.')}
      {provider('api', 'Ma clé API', 'Facturée à l’usage. La clé est chiffrée sur ton ordinateur.')}
      {settings.provider === 'api' && (
        <div className="card flex flex-col gap-2 p-5">
          <label className="flex flex-col gap-1">Clé API
            <input className="field" type="password" autoComplete="off" value={key} placeholder={settings.hasApiKey ? 'Clé enregistrée' : 'sk-ant-…'} onChange={(e) => setKey(e.target.value)} />
          </label>
          <div className="flex gap-2">
            <button className="btn-primary" disabled={!key.trim()} onClick={() => void saveKey(key)}>Enregistrer</button>
            {settings.hasApiKey && <button className="btn-soft" onClick={() => void saveKey('')}>Effacer</button>}
          </div>
          {error && <p role="alert" className="text-err">{error}</p>}
        </div>
      )}
      {needsSetup(settings, status) ? <ClaudeHelp settings={settings} status={status} onRetry={check} />
        : settings.provider === 'subscription' && status && <p className="text-acc">Claude Code est installé et connecté.</p>}
      <h2 className="mt-2 font-semibold">Apparence</h2>
      <select className="field w-60" aria-label="Thème" value={settings.theme} onChange={async (e) => onChange(await window.api.settings.setTheme(e.target.value as Theme))}>
        <option value="light">Clair</option><option value="dark">Sombre</option>
      </select>
      <p className="mt-4 text-sm text-mut">Projet open source non officiel, sans lien avec Anthropic. Claude et Claude Code sont des marques d’Anthropic.</p>
    </div>
  )
}
