import { useCallback, useEffect, useRef, useState } from 'react'
import type { ErrorCode, Team } from '../../shared/types'
import type { Mood } from './AvatarView'

export interface Live { kind: 'plan' | 'work' | 'final'; text: string }
export interface Run { busy: boolean; active: Record<string, Live>; error?: { code: ErrorCode; detail: string }; version: number }

/** Team runs live here so they continue while the user looks elsewhere. */
export function useTeams(onFinished: () => void) {
  const [teams, setTeams] = useState<Team[]>([])
  const [runs, setRuns] = useState<Record<string, Run>>({})
  const finished = useRef(onFinished)
  finished.current = onFinished
  const refresh = useCallback(async () => setTeams(await window.api.teams.list()), [])

  useEffect(() => { void refresh() }, [refresh])
  useEffect(() => window.api.teams.onEvent((event) => {
    setRuns((all) => {
      const run = all[event.conversationId] ?? { busy: true, active: {}, version: 0 }
      const active = { ...run.active }
      let next: Run = { ...run, active }
      if (event.type === 'start') active[event.botId] = { kind: event.kind, text: '' }
      else if (event.type === 'delta') active[event.botId] = { ...active[event.botId]!, text: (active[event.botId]?.text ?? '') + event.text }
      else if (event.type === 'end') delete active[event.botId]
      else if (event.type === 'message') next.version++
      else next = { busy: false, active: {}, version: run.version + 1, error: event.type === 'error' ? { code: event.code, detail: event.detail } : undefined }
      return { ...all, [event.conversationId]: next }
    })
    if (event.type === 'done' || event.type === 'error') finished.current()
  }), [])

  const send = useCallback(async (conversationId: string, text: string) => {
    setRuns((all) => ({ ...all, [conversationId]: { busy: true, active: {}, version: all[conversationId]?.version ?? 0 } }))
    await window.api.teams.send(conversationId, text)
  }, [])

  const moodOf = (botId: string): Mood | undefined => {
    for (const run of Object.values(runs)) {
      const live = run.active[botId]
      if (live) return live.text ? 'working' : 'thinking'
    }
    return undefined
  }
  return { teams, runs, refresh, send, moodOf }
}
export type TeamsState = ReturnType<typeof useTeams>
