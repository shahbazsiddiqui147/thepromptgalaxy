'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'

export type PostState = { pending: boolean; sent: boolean; error: string }

/** Posts a public form, adding how long it was open. `check` may refuse before anything is sent. */
export function useFormPost(url: string, onSent: () => void, check?: (data: FormData) => string | null) {
  const opened = useRef(0)
  const [state, setState] = useState<PostState>({ pending: false, sent: false, error: '' })
  useEffect(() => {
    opened.current = Date.now()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const wrong = check?.(data)
    if (wrong) return setState({ pending: false, sent: false, error: wrong })
    data.set('elapsed', String(Date.now() - opened.current))
    setState({ pending: true, sent: false, error: '' })
    try {
      const response = await fetch(url, { method: 'POST', body: data })
      const result = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!result.ok) return setState({ pending: false, sent: false, error: result.error || 'That did not send. Please try again.' })
      form.reset()
      onSent()
      opened.current = Date.now()
      setState({ pending: false, sent: true, error: '' })
    } catch {
      setState({ pending: false, sent: false, error: 'That did not send. Check your connection and try again.' })
    }
  }

  return { ...state, submit }
}
