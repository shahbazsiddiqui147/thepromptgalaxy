/**
 * One plain address and nothing else. A reply link is built from what a stranger
 * typed, and characters such as ? & , ; and % would let them add hidden
 * recipients or a ready-written body to the reply.
 */
const PLAIN = /^[\p{L}\p{M}\p{N}._+'-]+@(?:[\p{L}\p{M}\p{N}-]+\.)+[\p{L}\p{M}\p{N}-]{2,}$/u

export const isPlainEmail = (value: string): boolean => PLAIN.test(value)

/** Null for anything that is not a plain address: show it as text instead. */
export function mailtoHref(value: string): string | null {
  if (!isPlainEmail(value)) return null
  const at = value.indexOf('@')
  return `mailto:${encodeURIComponent(value.slice(0, at))}@${encodeURIComponent(value.slice(at + 1))}`
}
