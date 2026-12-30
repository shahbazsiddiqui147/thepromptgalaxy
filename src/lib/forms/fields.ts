/** What the public forms and the server agree on. Safe to import in the browser. */
export const HONEYPOT = 'company_fax'
export const REASONS = ['General', 'Submission', 'Billing'] as const
export const NAME_MAX = 100
export const EMAIL_MAX = 254
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 200
export const MESSAGE_MAX = 5000
export const TITLE_MAX = 120
export const PROMPT_MAX = 8000
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024
