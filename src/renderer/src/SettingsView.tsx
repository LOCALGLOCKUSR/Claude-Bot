import { useEffect, useState } from 'react'
import type { ClaudeStatus, ProviderKind, Settings, Theme, UpdateState } from '../../shared/types'
import { ClaudeHelp, needsSetup } from './ClaudeHelp'
import { LogoSettings } from './LogoSettings'
import { VersionInfo } from './Updates'

interface Props { settings: Settings; onChange: (s: Settings) => void; updates?: UpdateState; logo: string | null; onLogo: (logo: string | null) => void }

export function SettingsView({ settings, onChange, updates, logo, onLogo }: Props) {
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
  const [installing, setInstalling] = useState(false)
  const reinstall = async () => {
    setInstalling(true)
    setError('')
    try { await window.api.claude.install(); check() }
    catch { setError('L’installation a échoué. Vérifie ta connexion et l’espace disque.') }
    finally { setInstalling(false) }
  }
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
        : settings.provider === 'subscription' && status && <p className="text-acc break-all">Claude Code est installé et connecté{status.path ? ` (${status.path})` : ''}.</p>}
      {settings.provider === 'subscription' && status?.installed && (
        <button className="btn-soft self-start" disabled={installing} onClick={() => void reinstall()}>
          {installing ? 'Téléchargement de Claude Code…' : 'Mettre à jour ou déplacer Claude Code'}
        </button>
      )}
      {error && settings.provider === 'subscription' && <p role="alert" className="text-err">{error}</p>}
      <h2 className="mt-2 font-semibold">Apparence</h2>
      <select className="field w-60" aria-label="Thème" value={settings.theme} onChange={async (e) => onChange(await window.api.settings.setTheme(e.target.value as Theme))}>
        <option value="light">Clair</option><option value="dark">Sombre</option>
      </select>
      <h2 className="mt-2 font-semibold">Logo de l’application</h2>
      <LogoSettings logo={logo} onChange={onLogo} />
      <h2 className="mt-2 font-semibold">Mises à jour</h2>
      <VersionInfo state={updates} />
      <p className="mt-4 text-sm text-mut">Projet open source non officiel, sans lien avec Anthropic. Claude et Claude Code sont des marques d’Anthropic.</p>
    </div>
  )
}
