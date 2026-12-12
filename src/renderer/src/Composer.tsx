import { useState, type ReactNode } from 'react'
import { MAX_MESSAGE } from '../../shared/config'

export function Composer({ placeholder, onSend, onStop, busy, footer }: { placeholder: string; onSend: (text: string) => void; onStop?: () => void; busy?: boolean; footer?: ReactNode }) {
  const [text, setText] = useState('')
  const submit = () => {
    const value = text.trim()
    if (!value || busy) return
    setText('')
    onSend(value)
  }
  return (
    <div className="card flex flex-col gap-2 p-3">
      <textarea rows={2} autoFocus aria-label="Message" placeholder={placeholder} maxLength={MAX_MESSAGE} value={text}
        className="w-full resize-none bg-transparent p-2 text-base outline-none"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit() } }} />
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm text-mut">{footer}</div>
        {busy ? <button className="btn-soft" onClick={onStop}>Arrêter</button> : <button className="btn-primary" onClick={submit} disabled={!text.trim()}>Envoyer</button>}
      </div>
    </div>
  )
}
