'use client'

import { useEffect } from 'react'

// The browser never asks again for an image that failed, so one short network or DNS failure leaves
// grey boxes until the visitor reloads. This asks again a few times, waiting longer each time.
const DELAYS_MS = [1_000, 5_000, 20_000]

export function ImageRetry() {
  useEffect(() => {
    const attempts = new WeakMap<HTMLImageElement, number>()
    const timers = new Set<number>()

    const retry = (img: HTMLImageElement) => {
      const attempt = attempts.get(img) ?? 0
      const src = img.getAttribute('src')
      if (!src || attempt >= DELAYS_MS.length) return
      attempts.set(img, attempt + 1)
      const timer = window.setTimeout(() => {
        timers.delete(timer)
        // Setting src again, even to the same address, makes the browser fetch it again.
        if (img.isConnected) img.setAttribute('src', src)
      }, DELAYS_MS[attempt])
      timers.add(timer)
    }

    // Image errors do not bubble, so listen on the way down.
    const onError = (event: Event) => {
      if (event.target instanceof HTMLImageElement) retry(event.target)
    }
    document.addEventListener('error', onError, true)

    // Images that failed before this code started will not raise the error again.
    for (const img of document.images) {
      if (img.complete && img.naturalWidth === 0) retry(img)
    }

    return () => {
      document.removeEventListener('error', onError, true)
      timers.forEach((timer) => window.clearTimeout(timer))
    }
  }, [])

  return null
}
