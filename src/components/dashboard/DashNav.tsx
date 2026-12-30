'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

const GROUPS: { label: string; items: { href: string; label: string }[] }[] = [
  {
    label: 'Library',
    items: [
      { href: '/admin/', label: 'Home' },
      { href: '/admin/prompts/', label: 'Prompts' },
      { href: '/admin/chains/', label: 'Chains' },
      { href: '/admin/guides/', label: 'Guides' },
      { href: '/admin/authors/', label: 'Authors' },
      { href: '/admin/media/', label: 'Media' },
      { href: '/admin/import/', label: 'Import' },
    ],
  },
  {
    label: 'Inbox',
    items: [
      { href: '/admin/messages/', label: 'Messages' },
      { href: '/admin/submissions/', label: 'Submissions' },
    ],
  },
  {
    label: 'Taxonomy',
    items: [
      { href: '/admin/subjects/', label: 'Subjects' },
      { href: '/admin/art-styles/', label: 'Art styles' },
      { href: '/admin/tools/', label: 'Tools' },
      { href: '/admin/content-types/', label: 'Content types' },
    ],
  },
  {
    label: 'People',
    items: [
      { href: '/admin/customers/', label: 'Customers' },
      { href: '/admin/users/', label: 'Users' },
      { href: '/admin/password/', label: 'My password' },
    ],
  },
  {
    label: 'Settings',
    items: [
      { href: '/admin/site-settings/', label: 'Site settings' },
      { href: '/admin/ad-settings/', label: 'Ad settings' },
    ],
  },
]

function normalize(path: string): string {
  if (path.length > 1 && path.endsWith('/')) return path.slice(0, -1)
  return path
}

function isActive(pathname: string, href: string): boolean {
  const current = normalize(pathname)
  const target = normalize(href)
  if (target === '/admin') return current === '/admin'
  return current === target || current.startsWith(`${target}/`)
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

export function DashNav({ waiting }: { waiting: { messages: number; submissions: number } }) {
  const badges: Record<string, number> = { '/admin/messages/': waiting.messages, '/admin/submissions/': waiting.submissions }
  const pathname = usePathname()

  useEffect(() => {
    const box = document.getElementById('dash-nav') as HTMLInputElement | null
    if (box) box.checked = false
  }, [pathname])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const box = document.getElementById('dash-nav') as HTMLInputElement | null
        if (box) box.checked = false
      }
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !isTypingTarget(event.target)) {
        const search = document.getElementById('dash-search')
        if (search instanceof HTMLElement) {
          event.preventDefault()
          search.focus()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <nav className="dash-nav" aria-label="Admin">
      {GROUPS.map((group) => (
        <div key={group.label} className="dash-nav-group">
          <p className="dash-nav-label">{group.label}</p>
          {group.items.map((item) => (
            <Link key={item.href} href={item.href} aria-current={isActive(pathname, item.href) ? 'page' : undefined}>
              {item.label}
              {badges[item.href] ? (
                <span className="dash-count" aria-label={`${badges[item.href]} waiting`}>
                  {badges[item.href]}
                </span>
              ) : null}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  )
}
