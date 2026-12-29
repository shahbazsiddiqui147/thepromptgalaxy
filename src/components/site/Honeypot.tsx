import { HONEYPOT } from '@/lib/forms/fields'

/** Off screen and out of the tab order: a person never fills it, a form-filling script does. */
export function Honeypot() {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', left: -10000, width: 1, height: 1, overflow: 'hidden' }}>
      <label>
        Leave this empty
        <input type="text" name={HONEYPOT} tabIndex={-1} autoComplete="off" />
      </label>
    </div>
  )
}
