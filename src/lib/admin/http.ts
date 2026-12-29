/** Small form and page helpers for the admin screens. */
import { notFound } from 'next/navigation'

export type FormState = { error: string | null; message: string | null }

export const failed = (error: string): FormState => ({ error, message: null })
export const done = (message: string): FormState => ({ error: null, message })

export type SearchParams = Promise<Record<string, string | string[] | undefined>>

export function one(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? ''
  return value ?? ''
}

export function readPage(value: string | string[] | undefined): number {
  const n = Number(one(value))
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1
}

export function optionalId(value: FormDataEntryValue | string | null | undefined): number | null {
  if (typeof value !== 'string' || !/^\s*\d+\s*$/.test(value)) return null
  const id = Number(value)
  return id > 0 && id <= 2147483647 ? id : null
}

export function readId(value: string): number {
  return optionalId(value) ?? notFound()
}

export function textValue(formData: FormData, name: string): string {
  const value = formData.get(name)
  return typeof value === 'string' ? value.trim() : ''
}

export const checked = (formData: FormData, name: string) => formData.get(name) === 'on'

export function numberValue(formData: FormData, name: string): number {
  const n = Number(textValue(formData, name))
  return Number.isFinite(n) ? n : 0
}

export function stringList(formData: FormData, name: string): string[] {
  try {
    const parsed: unknown = JSON.parse(textValue(formData, name) || '[]')
    return Array.isArray(parsed) ? parsed.flatMap((item) => (typeof item === 'string' && item.trim() ? [item.trim()] : [])) : []
  } catch {
    return []
  }
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function formatWhen(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

export function pageHref(pathname: string, params: Record<string, string | undefined>, page: number): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value)
  if (page > 1) search.set('page', String(page))
  const query = search.toString()
  return query ? `${pathname}?${query}` : pathname
}

/** Where to go after signing in: only ever a page of this admin. */
export function safeNextPath(value: FormDataEntryValue | string | null | undefined): string {
  if (typeof value !== 'string' || !/^\/admin(\/|$|\?)/.test(value)) return '/admin/'
  if (value.includes('://') || value.includes('\\') || value.includes('..') || /^\/admin\/login(\/|$|\?)/.test(value)) return '/admin/'
  return value
}
