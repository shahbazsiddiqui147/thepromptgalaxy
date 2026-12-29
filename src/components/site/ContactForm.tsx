'use client'

import { useState } from 'react'
import { EMAIL_MAX, MESSAGE_MAX, NAME_MAX, REASONS } from '@/lib/forms/fields'
import { Honeypot } from './Honeypot'
import { useFormPost } from './useFormPost'

export function ContactForm() {
  const [reason, setReason] = useState<string>(REASONS[0])
  const { pending, sent, error, submit } = useFormPost('/api/forms/contact/', () => setReason(REASONS[0]))

  return (
    <form method="post" className="form-stack" style={{ maxWidth: 420 }} onSubmit={submit}>
      <Honeypot />
      <div className="field">
        <label htmlFor="contact-name">Name</label>
        <input id="contact-name" className="input" name="name" placeholder="Your name" maxLength={NAME_MAX} required />
      </div>
      <div className="field">
        <label htmlFor="contact-email">Email</label>
        <input id="contact-email" className="input" type="email" name="email" placeholder="you@example.com" maxLength={EMAIL_MAX} required />
      </div>
      <div className="field">
        <label>Reason</label>
        <div className="seg" style={{ width: 'fit-content' }}>
          {REASONS.map((item) => (
            <label key={item} className="seg-opt">
              <input type="radio" name="reason" value={item} checked={reason === item} onChange={() => setReason(item)} />
              {item}
            </label>
          ))}
        </div>
      </div>
      <div className="field">
        <label htmlFor="contact-message">Message</label>
        <textarea id="contact-message" className="input" name="message" rows={5} placeholder="How can we help?" maxLength={MESSAGE_MAX} required />
      </div>
      <button type="submit" className="btn btn-primary" style={{ padding: '13px 22px', fontSize: 15, alignSelf: 'flex-start' }} disabled={pending}>
        {pending ? 'Sending…' : 'Send message'}
      </button>
      {error && (
        <p className="form-note" role="alert">
          {error}
        </p>
      )}
      {sent && (
        <p className="form-note" role="status">
          Your message has been received.
        </p>
      )}
    </form>
  )
}
