import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import sharp from 'sharp'
import { FaqAccordion } from '../src/components/FaqAccordion'
import { DEFAULT_SOCIAL_IMAGE, pageAddress } from '../src/lib/seo'

test('every FAQ answer is in the HTML, and only the open one is shown', () => {
  const faqs = [1, 2, 3].map((n) => ({ question: `Question ${n}?`, answer: `Answer number ${n}.` }))
  const html = renderToStaticMarkup(createElement(FaqAccordion, { faqs }))
  const answers = [...html.matchAll(/<p id="faq-answer-(\d)"([^>]*)>([^<]*)<\/p>/g)]
  assert.deepEqual(answers.map((match) => match[3]), faqs.map((faq) => faq.answer))
  assert.deepEqual(answers.map((match) => match[2].includes('hidden=""')), [false, true, true])
})

test('a page address gives the canonical, og:url and both card images together', () => {
  const meta = pageAddress('/about/')
  assert.equal(meta.alternates?.canonical, 'https://thepromptgalaxy.com/about/')
  assert.equal((meta.openGraph as { url: string }).url, 'https://thepromptgalaxy.com/about/')
  assert.deepEqual(meta.openGraph?.images, [DEFAULT_SOCIAL_IMAGE])
  assert.deepEqual(meta.twitter, { card: 'summary_large_image', images: [DEFAULT_SOCIAL_IMAGE] })

  const image = { url: 'https://media.example.test/a.webp', width: 1024, height: 1280, alt: 'A' }
  assert.deepEqual(pageAddress('/x/', image).openGraph?.images, [image])
})

test('the site default card image is the size the tags say', async () => {
  assert.equal(DEFAULT_SOCIAL_IMAGE.url, 'https://thepromptgalaxy.com/og-default.png')
  const file = await sharp(fileURLToPath(new URL('../public/og-default.png', import.meta.url))).metadata()
  assert.deepEqual([file.width, file.height], [DEFAULT_SOCIAL_IMAGE.width, DEFAULT_SOCIAL_IMAGE.height])
})
