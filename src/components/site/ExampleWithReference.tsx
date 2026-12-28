'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'

export type PanelImage = { url: string; alt: string; width: number; height: number; thumbUrl: string; fullUrl: string }

/**
 * The example output, plus the photo it was made from. Collapsed, the reference sits as a small
 * picture-in-picture on the bottom-right corner; expanded, the two sit side by side as before and after.
 */
export function ExampleWithReference({ example, reference }: { example: PanelImage; reference: PanelImage }) {
  const [comparing, setComparing] = useState(false)
  const openButton = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const toggled = useRef(false)
  // Each column grows in proportion to its image's shape, so both pictures end up the same height.
  const beforeRatio = reference.width / reference.height
  const afterRatio = example.width / example.height

  // The pressed button leaves the page, so move keyboard focus to the one that replaces it.
  useEffect(() => {
    if (!toggled.current) return
    ;(comparing ? closeButton : openButton).current?.focus()
  }, [comparing])

  const toggle = () => {
    toggled.current = true
    setComparing((value) => !value)
  }

  return (
    <div data-output-image={example.fullUrl} data-reference-image={reference.fullUrl}>
      {comparing ? (
        <>
          <div className="compare-stage" style={{ maxWidth: `calc(${((beforeRatio + afterRatio) * 75).toFixed(2)}vh + 12px)` }}>
            <figure style={{ flexGrow: beforeRatio }}>
              <Image src={reference.url} alt={reference.alt} width={reference.width} height={reference.height} sizes="(max-width: 1100px) 50vw, 25vw" />
              <figcaption>
                Before · Original reference
                <span className="sample-note">AI-generated sample face</span>
              </figcaption>
            </figure>
            <figure style={{ flexGrow: afterRatio }}>
              <Image src={example.url} alt={example.alt} width={example.width} height={example.height} sizes="(max-width: 1100px) 50vw, 25vw" />
              <figcaption>After · Example output</figcaption>
            </figure>
          </div>
          <button ref={closeButton} type="button" className="compare-close" aria-expanded="true" onClick={toggle}>
            Hide comparison
          </button>
        </>
      ) : (
        <figure className={afterRatio > 1 ? 'pip-figure pip-figure-wide' : 'pip-figure'}>
          <span className="pip-frame">
            <Image src={example.url} alt={example.alt} width={example.width} height={example.height} sizes="(max-width: 1100px) 100vw, 50vw" priority />
            <button
              ref={openButton}
              type="button"
              className="pip-button"
              data-track="compare_open"
              aria-expanded="false"
              aria-label="Compare before and after. The original reference is an AI-generated sample face."
              onClick={toggle}
            >
              <Image src={reference.thumbUrl} alt={reference.alt} width={reference.width} height={reference.height} sizes="120px" />
              <span className="pip-label">Sample face</span>
            </button>
          </span>
          <figcaption>Example output</figcaption>
        </figure>
      )}
    </div>
  )
}
