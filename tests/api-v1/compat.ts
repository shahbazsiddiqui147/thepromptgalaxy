// Lists the ways `next` breaks clients built against `previous`. Additions are
// fine; removing, retyping or changing the allowed values of anything is not.
type Json = unknown

const IGNORED = new Set(['description', 'summary'])

export function breakingChanges(previous: Json, next: Json, path = '$'): string[] {
  if (Array.isArray(previous)) {
    if (!Array.isArray(next)) return [`${path}: no longer a list`]
    const key = path.slice(path.lastIndexOf('.') + 1)
    // Every field that was guaranteed stays guaranteed.
    if (key === 'required') {
      return previous.filter((name) => !next.includes(name)).map((name) => `${path}: "${name}" is no longer required`)
    }
    if (key === 'parameters') {
      return previous.flatMap((old: any) => {
        const match = next.find((item: any) => item.name === old.name && item.in === old.in)
        return match ? breakingChanges(old, match, `${path}.${old.name}`) : [`${path}: parameter "${old.name}" removed`]
      })
    }
    // enum, anyOf and similar: same members in the same order.
    if (previous.length !== next.length) return [`${path}: changed from ${previous.length} to ${next.length} entries`]
    return previous.flatMap((item, i) => breakingChanges(item, next[i], `${path}.${i}`))
  }
  if (previous && typeof previous === 'object') {
    if (!next || typeof next !== 'object' || Array.isArray(next)) return [`${path}: no longer an object`]
    return Object.entries(previous).flatMap(([key, value]) => {
      if (IGNORED.has(key)) return []
      if (!(key in next)) return [`${path}.${key}: removed`]
      return breakingChanges(value, (next as Record<string, Json>)[key], `${path}.${key}`)
    })
  }
  return previous === next ? [] : [`${path}: changed from ${JSON.stringify(previous)} to ${JSON.stringify(next)}`]
}
