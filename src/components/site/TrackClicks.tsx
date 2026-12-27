'use client'

import { useEffect } from 'react'
import { eventFromTarget, track } from '@/lib/analytics/events'

// One listener for every data-track element, so server components only need the attribute.
// It listens on the way down, before React's own handlers can re-render the element.
export function TrackClicks() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const name = eventFromTarget(event.target)
      if (name) track(name)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])

  return null
}
