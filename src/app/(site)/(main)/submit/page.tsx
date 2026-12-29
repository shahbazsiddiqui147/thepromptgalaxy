import { JsonLd } from '@/components/JsonLd'
import { STATIC_PAGES, pageSchema } from '@/lib/seo'
import type { Metadata } from 'next'
import { SubmitForm } from '@/components/site/SubmitForm'
import { getArtStyles, getSubjects, getTools } from '@/lib/queries'

export const metadata: Metadata = {
  ...STATIC_PAGES['/submit/'],
  alternates: { canonical: 'https://thepromptgalaxy.com/submit/' },
}

export const dynamic = 'force-dynamic'

export default async function SubmitPage() {
  const [subjects, tools, styles] = await Promise.all([getSubjects(), getTools(), getArtStyles()])

  return (
    <div style={{ maxWidth: 760, margin: '0 auto', padding: '56px 32px 80px' }}>
      <JsonLd data={pageSchema('WebPage', '/submit/')} />
      <span className="kicker">Submit a prompt</span>
      <h1 style={{ fontSize: 48, letterSpacing: '-0.03em', margin: '10px 0 8px' }}>Share a prompt you&apos;ve tested.</h1>
      <p style={{ margin: '0 0 32px', fontSize: 15 }}>Send us a prompt you&apos;ve tested, with an example of what it made. We choose what to publish, so not every one will appear.</p>
      <h2 style={{ fontSize: 17, letterSpacing: 'normal', margin: '0 0 12px' }}>Your prompt</h2>
      <SubmitForm
        subjects={subjects.map(({ id, name, slug }) => ({ id, name, slug }))}
        tools={tools.map(({ id, name, slug }) => ({ id, name, slug }))}
        styles={styles.map(({ id, name, slug }) => ({ id, name, slug }))}
      />
    </div>
  )
}
