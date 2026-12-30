'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { RESERVED_SLUGS } from '@/lib/slug'

export function NavLinks({ guides }: { guides: boolean }) {
  const pathname = usePathname() || '/'
  const first = pathname.split('/').filter(Boolean)[0] ?? ''
  const onCategory = first !== '' && !RESERVED_SLUGS.has(first)
  const onTool = first === 'tool'
  const onStyle = first === 'style'
  const onGuides = first === 'guides' || first === 'authors'

  return (
    <>
      <Link href="/#categories" className="nav-link" aria-current={onCategory ? 'page' : undefined}>
        By category
      </Link>
      <Link href="/tool/" className="nav-link" aria-current={onTool ? 'page' : undefined}>
        By tool
      </Link>
      <Link href="/style/" className="nav-link" aria-current={onStyle ? 'page' : undefined}>
        Styles
      </Link>
      {guides && (
        <Link href="/guides/" className="nav-link" aria-current={onGuides ? 'page' : undefined}>
          Guides
        </Link>
      )}
    </>
  )
}
