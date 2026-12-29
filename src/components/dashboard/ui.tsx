'use client'

import { useFormStatus } from 'react-dom'
import { Fragment, useActionState, useEffect, useState } from 'react'
import type { FormState } from '@/lib/admin/http'

export function SubmitButton({
  children,
  pendingLabel = 'Saving…',
  className = 'btn btn-primary',
  name,
  value,
}: {
  children: React.ReactNode
  pendingLabel?: string
  className?: string
  name?: string
  value?: string
}) {
  const { pending } = useFormStatus()
  return (
    <button className={className} type="submit" name={name} value={value} disabled={pending} aria-busy={pending}>
      {pending ? pendingLabel : children}
    </button>
  )
}

export function ActionForm({
  action,
  children,
  className,
  formKey,
  clearWhenDone = false,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>
  children: React.ReactNode
  className?: string
  formKey?: string
  /** Empty the fields after a successful submit. */
  clearWhenDone?: boolean
}) {
  const [state, formAction] = useActionState(action, { error: null, message: null })
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (clearWhenDone && state.message) setRound((n) => n + 1)
  }, [clearWhenDone, state])
  return (
    // onReset: React would otherwise empty the fields after every submit, including a refused one.
    <form key={formKey} action={formAction} className={className} onReset={(event) => event.preventDefault()}>
      {state.error ? (
        <p className="dash-error" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.message ? (
        <p className="dash-banner" role="status">
          {state.message}
        </p>
      ) : null}
      <Fragment key={round}>{children}</Fragment>
    </form>
  )
}

/** A delete button that asks first, and shows why if the server refuses. */
export function ConfirmForm({
  action,
  message,
  label,
  hidden,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>
  message: string
  label: string
  hidden?: Record<string, string>
}) {
  const [state, formAction] = useActionState(action, { error: null, message: null })
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm(message)) event.preventDefault()
      }}
    >
      {hidden
        ? Object.entries(hidden).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)
        : null}
      {state.error ? (
        <p className="dash-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <SubmitButton className="btn btn-secondary dash-danger" pendingLabel="Deleting…">
        {label}
      </SubmitButton>
    </form>
  )
}

export function Field({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string
  hint?: string
  htmlFor?: string
  children: React.ReactNode
}) {
  return (
    <div className="field">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint ? <p className="dash-hint">{hint}</p> : null}
    </div>
  )
}

export function SavedNote({ saved, deleted }: { saved?: string; deleted?: string }) {
  if (saved === '1') return <p className="dash-banner" role="status">Saved.</p>
  if (deleted === '1') return <p className="dash-banner" role="status">Deleted.</p>
  return null
}
