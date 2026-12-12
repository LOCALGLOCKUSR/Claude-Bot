import { useRef, type ComponentProps } from 'react'
import ReactMarkdown from 'react-markdown'
import { CopyButton } from './CopyButton'
import type { ErrorCode } from '../../shared/types'

export const ERRORS: Record<ErrorCode, string> = {
  not_logged_in: 'Tu n’es pas connecté. Dans PowerShell, lance « claude » puis « /login », ou vérifie ta clé API.',
  no_api_key: 'Aucune clé API. Ajoute-la dans les réglages.',
  claude_missing: 'Claude Code est introuvable. Installe-le ou passe en mode clé API.',
  rate_limit: 'Limite atteinte ou service saturé. Réessaie plus tard.',
  network: 'Problème de réseau. Vérifie ta connexion.',
  model_unavailable: 'Ce modèle n’est pas disponible avec ton compte. Choisis-en un autre.',
  unknown: 'La réponse a échoué.',
}

function Code(props: ComponentProps<'pre'>) {
  const pre = useRef<HTMLPreElement>(null)
  return (
    <div>
      <div className="flex justify-end"><CopyButton text={() => pre.current?.textContent ?? ''} /></div>
      <pre ref={pre}>{props.children}</pre>
    </div>
  )
}

/** Model output: no raw HTML, no images, links open in the browser. */
export function Markdown({ children }: { children: string }) {
  return (
    <ReactMarkdown components={{ pre: (p) => <Code>{p.children}</Code>, img: () => null, a: (p) => <a href={p.href} target="_blank" rel="noreferrer">{p.children}</a> }}>
      {children}
    </ReactMarkdown>
  )
}
