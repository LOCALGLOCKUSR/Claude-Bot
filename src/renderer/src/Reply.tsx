import { useEffect, useState } from 'react'
import { diffLines, parseReply } from '../../shared/changes'
import type { ChangePreview, ChangeScope } from '../../shared/types'
import { CopyButton } from './CopyButton'
import { Markdown } from './Markdown'

/** A bot reply: text, plus one card for each file it proposes. */
export function Reply({ scope, messageId, content }: { scope: ChangeScope; messageId: string; content: string }) {
  const segments = parseReply(content)
  const proposes = segments.some((s) => s.type === 'change')
  const [previews, setPreviews] = useState<ChangePreview[]>([])
  const [error, setError] = useState('')

  const load = () => window.api.changes.preview(scope, messageId).then(setPreviews)
  useEffect(() => { if (proposes) void load() }, [messageId])

  const run = async (action: () => Promise<ChangePreview[]>) => {
    setError('')
    try { setPreviews(await action()) }
    catch (e) {
      setError(String((e as Error).message).replace(/^.*Error: /, ''))
      await load()
    }
  }

  let index = -1
  return (
    <>
      {segments.map((s, i) => {
        if (s.type === 'text') return <Markdown key={i}>{s.text}</Markdown>
        if (!s.complete) return <p key={i} className="text-sm text-mut">Fichier incomplet, non proposé : {s.path}</p>
        const preview = previews[++index]
        return preview && (
          <Card key={i} preview={preview}
            onApply={() => run(() => window.api.changes.apply(scope, messageId, preview.index, preview.stamp))}
            onUndo={() => run(() => window.api.changes.undo(scope, messageId, preview.index))} />
        )
      })}
      {error && <p role="alert" className="text-sm text-err">{error}</p>}
      <div><CopyButton text={() => content} /></div>
    </>
  )
}

function Card({ preview, onApply, onUndo }: { preview: ChangePreview; onApply: () => void; onUndo: () => void }) {
  const [busy, setBusy] = useState(false)
  const lines = preview.status === 'refused' ? [] : diffLines(preview.before ?? '', preview.after)
  const added = lines.filter((l) => l.kind === '+').length
  const removed = lines.filter((l) => l.kind === '-').length
  // Show the changed lines with two lines around them.
  const near = lines.map((_, i) => lines.slice(Math.max(0, i - 2), i + 3).some((l) => l.kind !== ' '))
  const act = async (action: () => void) => { setBusy(true); await action(); setBusy(false) }

  return (
    <div className="card my-3 flex flex-col gap-2 p-4 font-sans text-sm" aria-label={`Changement : ${preview.path}`}>
      <div className="flex flex-wrap items-center gap-2">
        <strong className="min-w-0 break-all">{preview.path}</strong>
        {preview.status !== 'refused' && <span className="text-mut">{preview.before === null ? 'nouveau fichier' : `+${added} −${removed}`}</span>}
      </div>
      {preview.status === 'refused' && <p className="text-err">Refusé : {preview.reason}.</p>}
      {preview.pause && <p className="text-err">En pause : {preview.pause}. À toi de décider.</p>}
      {preview.risky && !preview.pause && preview.status !== 'refused' && <p className="text-err">Ce fichier peut lancer des commandes quand tu l’exécutes. Relis-le avant d’appliquer.</p>}
      {preview.status !== 'refused' && (
        <details>
          <summary className="cursor-pointer">Voir les changements</summary>
          <pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-bg p-2 font-mono text-xs">
            {lines.map((l, i) => near[i]
              ? <div key={i} className={l.kind === '+' ? 'bg-acc/20' : l.kind === '-' ? 'bg-err/20' : ''}>{l.kind} {l.text}</div>
              : near[i - 1] ? <div key={i} className="text-mut">…</div> : null)}
          </pre>
        </details>
      )}
      <div className="flex items-center gap-2">
        {preview.status === 'ready' && <button className="btn-primary" disabled={busy} onClick={() => void act(onApply)}>Appliquer</button>}
        {preview.status === 'applied' && <span>Appliqué</span>}
        {preview.canUndo && <button className="btn-soft" disabled={busy} onClick={() => void act(onUndo)}>Annuler ce changement</button>}
      </div>
    </div>
  )
}
