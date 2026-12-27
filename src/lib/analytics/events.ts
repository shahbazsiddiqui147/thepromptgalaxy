// The site's own events. An element opts in with data-track="<name>"; TrackClicks does the rest.
// Flowetra records the name and the page it happened on, nothing else.

export const EVENTS = ['prompt_copy', 'tool_pick', 'save_click', 'compare_open'] as const
export type EventName = (typeof EVENTS)[number]

type Tracker = { q?: unknown[]; track?: (name: string) => void }
type Host = { saga?: Tracker }

/** Calls window.saga.track, or queues the call if /t.js has not run yet. Never throws. */
export function track(name: EventName, host: Host | undefined = typeof window === 'undefined' ? undefined : (window as Host)): void {
  if (!host) return
  try {
    const saga = (host.saga ??= {})
    if (saga.track) saga.track(name)
    else (saga.q ??= []).push([name])
  } catch {
    // Analytics must never break the page.
  }
}

type Clicked = { closest?: (selector: string) => { getAttribute: (name: string) => string | null } | null }

export function eventFromTarget(target: unknown): EventName | null {
  const name = (target as Clicked | null)?.closest?.('[data-track]')?.getAttribute('data-track')
  return EVENTS.find((event) => event === name) ?? null
}
