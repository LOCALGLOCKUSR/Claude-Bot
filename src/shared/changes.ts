/** A bot proposes a file by writing it between these two markers, each alone on its line. */
export const OPEN = /^<<<FICHIER (.+)>>>\s*$/
export const CLOSE = /^<<<FIN>>>\s*$/

export type Segment = { type: 'text'; text: string } | { type: 'change'; path: string; content: string; complete: boolean }

export function parseReply(reply: string): Segment[] {
  const segments: Segment[] = []
  let text: string[] = []
  let change: { path: string; lines: string[] } | null = null
  const flush = () => {
    if (text.join('\n').trim()) segments.push({ type: 'text', text: text.join('\n') })
    text = []
  }
  for (const line of reply.split(/\r?\n/)) {
    if (change) {
      if (CLOSE.test(line)) {
        segments.push({ type: 'change', path: change.path, content: change.lines.join('\n'), complete: true })
        change = null
      } else change.lines.push(line)
      continue
    }
    const open = OPEN.exec(line)
    if (open) {
      flush()
      change = { path: open[1]!.trim(), lines: [] }
    } else text.push(line)
  }
  if (change) segments.push({ type: 'change', path: change.path, content: change.lines.join('\n'), complete: false })
  flush()
  return segments
}

/** The reply as shown while it is being written: file contents are replaced by their name. */
export function summarize(reply: string): string {
  return parseReply(reply).map((s) => (s.type === 'text' ? s.text : `[Fichier proposé : ${s.path}]`)).join('\n')
}

export type DiffLine = { kind: ' ' | '+' | '-'; text: string }

export function diffLines(before: string, after: string): DiffLine[] {
  const split = (s: string) => (s ? s.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n') : [])
  const a = split(before), b = split(after)
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let end = 0
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++
  const x = a.slice(start, a.length - end), y = b.slice(start, b.length - end)
  const line = (kind: DiffLine['kind']) => (text: string): DiffLine => ({ kind, text })

  let middle: DiffLine[]
  if (x.length * y.length > 4_000_000) middle = [...x.map(line('-')), ...y.map(line('+'))]
  else {
    // Longest common subsequence, filled from the end.
    const n = y.length + 1
    const t = new Uint32Array((x.length + 1) * n)
    for (let i = x.length - 1; i >= 0; i--)
      for (let j = y.length - 1; j >= 0; j--)
        t[i * n + j] = x[i] === y[j] ? t[(i + 1) * n + j + 1]! + 1 : Math.max(t[(i + 1) * n + j]!, t[i * n + j + 1]!)
    middle = []
    let i = 0, j = 0
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) { middle.push({ kind: ' ', text: x[i]! }); i++; j++ }
      else if (i < x.length && (j >= y.length || t[(i + 1) * n + j]! >= t[i * n + j + 1]!)) middle.push({ kind: '-', text: x[i++]! })
      else middle.push({ kind: '+', text: y[j++]! })
    }
  }
  return [...a.slice(0, start).map(line(' ')), ...middle, ...a.slice(a.length - end).map(line(' '))]
}
