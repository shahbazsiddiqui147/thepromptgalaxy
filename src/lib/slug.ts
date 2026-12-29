export function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '')
}

/** `base`, or `base-2`, `base-3`… : the first one `taken` does not claim. */
export async function freeSlug(base: string, taken: (candidate: string) => Promise<boolean>): Promise<string> {
  let candidate = base
  for (let suffix = 2; await taken(candidate); suffix++) candidate = `${base}-${suffix}`
  return candidate
}
