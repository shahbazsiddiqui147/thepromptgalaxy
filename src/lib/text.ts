/** Visitors' text, without the control characters nobody types. PostgreSQL cannot store a NUL at all. */
export const cleanText = (value: string): string => value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
