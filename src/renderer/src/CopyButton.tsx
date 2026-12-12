import { useState } from 'react'

export function CopyButton({ text }: { text: () => string }) {
  const [done, setDone] = useState(false)
  return (
    <button className="cursor-pointer rounded-lg px-2 py-1 font-sans text-xs text-mut hover:bg-sel" onClick={async () => {
      await navigator.clipboard.writeText(text())
      setDone(true)
      setTimeout(() => setDone(false), 1500)
    }}>{done ? 'Copié' : 'Copier'}</button>
  )
}
