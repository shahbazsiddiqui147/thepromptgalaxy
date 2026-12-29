import { JsonLd } from '@/components/JsonLd'
import { STATIC_PAGES, pageSchema } from '@/lib/seo'
import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  ...STATIC_PAGES['/privacy/'],
  alternates: { canonical: 'https://thepromptgalaxy.com/privacy/' },
}

const SECTIONS = [
  {
    id: 'collect',
    title: '1. Information we collect',
    body: 'When you create an account we collect your email and a display name. What the contact and submit forms collect is described under Contact and submission forms. If you subscribe to Premium, payment is processed by our payment provider — we do not store card details.',
  },
  {
    id: 'use',
    title: '2. How we use it',
    body: 'We use your account information to run saves, submissions and Premium access, and your email to send service updates. We do not sell your data to third parties.',
  },
  {
    id: 'cookies',
    title: '3. Cookies',
    body: 'We use cookies to keep you signed in and to remember filter preferences like your last selected tool or category. Google Analytics, loaded through Google Tag Manager (see Analytics and tags below), sets cookies only if you choose Accept on our cookie bar. You can change that choice at any time with Cookie settings at the foot of the page; we remember it in your browser’s local storage. You can disable or delete cookies in your browser, though parts of the site may stop working correctly.',
  },
  {
    id: 'analytics',
    title: '4. Analytics and tags',
    body: 'We measure visits with Flowetra, our own analytics service, which sets no cookies. It records the page you viewed, campaign or ad tags in the link you followed, the referring site, your country, your browser, device type and screen size range, and actions such as copying or saving a prompt. Visitors are counted with a one-way code made from your IP address and browser details that changes every day; the IP address itself is not stored. Flowetra does not record you if your browser sends Do Not Track. Automated crawlers that request our pages are logged separately. We also use Google Tag Manager to load third-party tags, currently Google Analytics. Until you accept, and if you decline, Google’s tags set no cookies but still send Google limited signals about your visit, such as the page address. If you accept, Google Analytics sets cookies and sends Google information about your visit.',
  },
  {
    id: 'content',
    title: '5. Contact and submission forms',
    body: 'If you use the contact form we store your name, email address, the reason you chose and your message. If you submit a prompt we store its title and text, your category, tool and style choices, the example image and, if you give one, your email address. Information inside the image file, such as where a photo was taken, is removed. To limit spam we also store a one-way code made from your IP address, not the address itself, and clear it from older entries as new ones arrive. We keep what you send until we delete it, and delete the image of a submission we turn down. Nothing you send is shown publicly unless we approve and publish it, and your email address is never shown.',
  },
  {
    id: 'rights',
    title: '6. Your rights',
    body: 'You can request a copy of your data or ask us to delete your account at any time by contacting us. Deleting your account removes your saved prompts; published submissions remain unless you request removal separately.',
  },
  {
    id: 'contact',
    title: '7. Contact',
    body: 'Questions about this policy can be sent through the contact page or to privacy@thepromptgalaxy.com.',
  },
]

export default function PrivacyPage() {
  return (
    <div className="privacy-layout">
      <JsonLd data={pageSchema('WebPage', '/privacy/')} />
      <div className="privacy-nav">
        <span className="footer-label">On this page</span>
        {SECTIONS.map((section) => (
          <a key={section.id} href={`#${section.id}`}>
            {section.title}
          </a>
        ))}
      </div>
      <div style={{ padding: '48px 32px' }}>
        <span className="kicker">Legal</span>
        <h1 style={{ fontSize: 44, letterSpacing: '-0.03em', margin: '10px 0 8px' }}>Privacy policy</h1>
        <p style={{ margin: '0 0 32px', fontSize: 13, color: 'var(--color-neutral-600)' }}>Last updated December 30, 2026</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28, fontSize: 15, color: 'var(--color-neutral-800)', lineHeight: 1.6 }}>
          {SECTIONS.map((section) => (
            <div key={section.id} id={section.id}>
              <h2 style={{ fontSize: 20, margin: '0 0 8px' }}>{section.title}</h2>
              <p style={{ margin: 0 }}>
                {section.id === 'contact' ? (
                  <>
                    Questions about this policy can be sent through <Link href="/contact/">our contact page</Link> or to privacy@thepromptgalaxy.com.
                  </>
                ) : (
                  section.body
                )}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
