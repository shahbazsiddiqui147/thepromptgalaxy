/** Who is asking, as a key to count attempts by. */
import { clientKey } from '@/lib/api/v1/http'

/**
 * An IPv6 user is handed a whole /64, so those addresses count as one. Without
 * this a guesser gets a fresh count for every address in their own network.
 */
function normalize(ip: string): string {
  if (!ip.includes(':')) return ip
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)
  if (mapped) return mapped[1]
  const [head, tail] = ip.split('%')[0].toLowerCase().split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const groups = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]
  return `${groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':')}::/64`
}

export const addressKey = (headers: Headers): string => normalize(clientKey(headers))
