// The site's own events. An element opts in with data-track="<name>"; TrackClicks does the rest.
// Flowetra records the name and the page it happened on, nothing else.

export const EVENTS = ['prompt_copy', 'save_click', 'compare_open'] as const
// Flowetra keeps only the name, so the tool picked is part of it: tool_pick_chatgpt.
export type EventName = (typeof EVENTS)[number] | `tool_pick_${string}`

// Flowetra accepts names of up to 80 characters.
const TOOL_PICK = /^tool_pick_[a-z0-9-]{1,70}$/

export function toolPickEvent(slug: string | null | undefined): EventName | undefined {
  return slug ? (`tool_pick_${slug}`.slice(0, 80) as EventName) : undefined
}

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
  if (name && TOOL_PICK.test(name)) return name as EventName
  return EVENTS.find((event) => event === name) ?? null
}
