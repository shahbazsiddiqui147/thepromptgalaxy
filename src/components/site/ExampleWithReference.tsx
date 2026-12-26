'use client'

import Image from 'next/image'
import { useState } from 'react'

export type PanelImage = { url: string; alt: string; width: number; height: number; thumbUrl: string; fullUrl: string }

/**
 * The example output, plus the photo it was made from. Collapsed, the reference is a small card under
 * the result; expanded, the two sit side by side as before and after.
 */
export function ExampleWithReference({ example, reference }: { example: PanelImage; reference: PanelImage }) {
  const [comparing, setComparing] = useState(false)
  // Each column grows in proportion to its image's shape, so both pictures end up the same height.
  const beforeRatio = reference.width / reference.height
  const afterRatio = example.width / example.height

  return (
    <div data-output-image={example.fullUrl} data-reference-image={reference.fullUrl}>
      <div
        className={comparing ? 'compare-stage' : undefined}
        style={comparing ? { maxWidth: `calc(${((beforeRatio + afterRatio) * 75).toFixed(2)}vh + 12px)` } : undefined}
      >
        {comparing && (
          <figure style={{ flexGrow: beforeRatio }}>
            <Image src={reference.url} alt={reference.alt} width={reference.width} height={reference.height} sizes="(max-width: 1100px) 50vw, 25vw" />
            <figcaption>Before · Original reference</figcaption>
          </figure>
        )}
        <figure style={comparing ? { flexGrow: afterRatio } : undefined}>
          <Image src={example.url} alt={example.alt} width={example.width} height={example.height} sizes="(max-width: 1100px) 100vw, 50vw" priority />
          <figcaption>{comparing ? 'After · Example output' : 'Example output'}</figcaption>
        </figure>
      </div>

      <button type="button" className="reference-toggle" aria-expanded={comparing} onClick={() => setComparing((value) => !value)}>
        {!comparing && <Image src={reference.thumbUrl} alt="" width={44} height={55} />}
        <span>
          <span className="reference-toggle-label">Original reference</span>
          <span className="reference-toggle-action">{comparing ? 'Hide comparison' : 'Compare before and after'}</span>
        </span>
      </button>
    </div>
  )
}
