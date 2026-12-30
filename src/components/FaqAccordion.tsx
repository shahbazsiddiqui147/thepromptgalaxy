'use client'

import { useState } from 'react'
import { JsonLd } from './JsonLd'

type Faq = { question: string; answer: string }

export function FaqAccordion({ faqs }: { faqs: Faq[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0)

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  }

  return (
    <div style={{ marginTop: 40 }}>
      <JsonLd data={schema} />
      <h2 className="mono" style={{ margin: '0 0 4px', fontFamily: 'var(--font-body)', fontWeight: 400, lineHeight: 1.55, fontSize: 11, color: 'var(--color-neutral-700)', letterSpacing: '0.15em' }}>
        FREQUENTLY ASKED QUESTIONS
      </h2>
      {faqs.map((f, i) => (
        <div key={f.question} style={{ borderBottom: '1px solid var(--color-divider)' }}>
          <button
            onClick={() => setOpenIndex(openIndex === i ? null : i)}
            aria-expanded={openIndex === i}
            aria-controls={`faq-answer-${i}`}
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'space-between',
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              padding: '14px 4px',
              textAlign: 'left',
              color: 'var(--color-text)',
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            <span>{f.question}</span>
            <span style={{ color: 'var(--color-accent)' }}>{openIndex === i ? '−' : '+'}</span>
          </button>
          {/* Always in the page, so it can be read without a click. */}
          <p id={`faq-answer-${i}`} hidden={openIndex !== i} style={{ color: 'var(--color-neutral-700)', fontSize: 13.5, lineHeight: 1.55, margin: '0 4px 16px' }}>
            {f.answer}
          </p>
        </div>
      ))}
    </div>
  )
}
