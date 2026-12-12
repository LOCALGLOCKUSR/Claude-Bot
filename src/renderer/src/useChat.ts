import { useCallback, useEffect, useRef, useState } from 'react'
import type { ErrorCode } from '../../shared/types'
import type { Mood } from './AvatarView'

export interface Stream { botId: string; text: string; busy: boolean; error?: { code: ErrorCode; detail: string }; version: number }

/** Streams live here so an answer keeps arriving while the user looks elsewhere. */
export function useChat(onFinished: () => void) {
  const [streams, setStreams] = useState<Record<string, Stream>>({})
  const finished = useRef(onFinished)
  finished.current = onFinished

  useEffect(() => window.api.chat.onEvent((event) => {
    setStreams((all) => {
      const s = all[event.conversationId]
      if (!s) return all
      const next: Stream =
        event.type === 'delta' ? { ...s, text: s.text + event.text }
        : event.type === 'done' ? { ...s, busy: false, text: '', version: s.version + 1 }
        : { ...s, busy: false, text: '', version: s.version + 1, error: { code: event.code, detail: event.detail } }
      return { ...all, [event.conversationId]: next }
    })
    if (event.type !== 'delta') finished.current()
  }), [])

  const send = useCallback(async (botId: string, conversationId: string, text: string) => {
    setStreams((all) => ({ ...all, [conversationId]: { botId, text: '', busy: true, version: all[conversationId]?.version ?? 0 } }))
    try {
      await window.api.chat.send(conversationId, text)
    } catch (e) {
      // Refused before any event was sent: leave the busy state and say why.
      setStreams((all) => ({ ...all, [conversationId]: { ...all[conversationId]!, busy: false, error: { code: 'unknown', detail: String((e as Error).message) } } }))
    }
    // Bump the version so the view reloads and shows the stored user message.
    setStreams((all) => ({ ...all, [conversationId]: { ...all[conversationId]!, version: all[conversationId]!.version + 1 } }))
  }, [])

  const moodOf = (botId: string): Mood => {
    const mine = Object.values(streams).filter((s) => s.botId === botId)
    const busy = mine.find((s) => s.busy)
    if (busy) return busy.text ? 'working' : 'thinking'
    return mine.some((s) => s.error) ? 'error' : 'idle'
  }
  return { streams, send, moodOf }
}
export type ChatState = ReturnType<typeof useChat>
