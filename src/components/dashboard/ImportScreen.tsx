'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { ImportPlan, PlanItem } from '@/lib/admin/import'

async function send<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, { method: 'POST', ...init })
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null
  if (!response.ok || !body) throw new Error(body?.error || `The server answered ${response.status}.`)
  return body
}

const ACTIONS: Record<PlanItem['action'], string> = { create: 'New draft', attach: 'Add images to draft', skip: 'Already there' }

export function ImportScreen() {
  const [manifest, setManifest] = useState<string | null>(null)
  const [images, setImages] = useState<File[]>([])
  const [onlyWithImages, setOnlyWithImages] = useState(false)
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  const [log, setLog] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const changed = () => {
    setPlan(null)
    setLog([])
    setError(null)
  }

  async function preview() {
    if (!manifest) return
    setBusy(true)
    changed()
    try {
      setPlan(
        await send<ImportPlan>('/admin/api/import/plan/', {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ manifest, files: images.map((file) => file.name), onlyWithImages }),
        }),
      )
    } catch (err) {
      setError((err as Error).message)
    }
    setBusy(false)
  }

  async function run(items: PlanItem[]) {
    setBusy(true)
    setError(null)
    setLog([])
    for (const [index, item] of items.entries()) {
      const form = new FormData()
      form.append('manifest', manifest!)
      form.append('slug', item.slug)
      for (const name of [item.image, item.cover, item.reference?.file]) {
        const file = images.find((image) => image.name === name)
        if (file) form.append('files', file)
      }
      try {
        const result = await send<{ action: string }>('/admin/api/import/apply/', { body: form })
        setLog((lines) => [...lines, `${index + 1}/${items.length} ${item.slug}: ${result.action}`])
      } catch (err) {
        setError(`Stopped at ${item.slug}: ${(err as Error).message} Fix it and import again; what is done is skipped.`)
        break
      }
    }
    setPlan(null)
    setBusy(false)
  }

  const todo = plan?.items.filter((item) => item.action !== 'skip') ?? []

  return (
    <div className="dash-stack dash-panel">
      <div className="field">
        <label htmlFor="import-manifest">Manifest (manifest.json)</label>
        <input
          id="import-manifest"
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={async (event) => {
            changed()
            setManifest((await event.target.files?.[0]?.text()) ?? null)
          }}
        />
      </div>
      <div className="field">
        <label htmlFor="import-images">Images and reference faces</label>
        <input
          id="import-images"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          disabled={busy}
          onChange={(event) => {
            changed()
            setImages(Array.from(event.target.files ?? []))
          }}
        />
        <p className="dash-hint">
          {images.length} chosen. Name them <code>slug.png</code> (example), <code>slug-cover.jpg</code> (optional card crop) and, for a face named in the manifest, <code>face-name.png</code>.
        </p>
      </div>
      <label className="dash-check">
        <input
          type="checkbox"
          checked={onlyWithImages}
          disabled={busy}
          onChange={(event) => {
            changed()
            setOnlyWithImages(event.target.checked)
          }}
        />
        Only import prompts that have an image here
      </label>
      <div className="dash-inline">
        <button type="button" className="btn btn-secondary" disabled={!manifest || busy} onClick={preview}>
          {busy && !plan ? 'Working…' : 'Preview'}
        </button>
        {plan && plan.errors.length === 0 && todo.length > 0 ? (
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => run(todo)}>
            {busy ? 'Importing…' : `Import ${todo.length} as drafts`}
          </button>
        ) : null}
      </div>

      {error ? (
        <p className="dash-error" role="alert">
          {error}
        </p>
      ) : null}
      {log.length > 0 ? (
        <div role="status">
          <ul>
            {log.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {!busy ? <Link href="/admin/prompts/?status=draft">Review the drafts</Link> : null}
        </div>
      ) : null}

      {plan ? (
        <>
          {plan.errors.length > 0 ? (
            <div className="dash-error" role="alert">
              <p>Fix these first. Nothing has been written.</p>
              <ul>
                {plan.errors.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {plan.newSubjects.length || plan.newStyles.length ? (
            <p className="dash-banner">
              Also creates, visible on the site at once: {[...plan.newSubjects.map((name) => `subject “${name}”`), ...plan.newStyles.map((name) => `art style “${name}”`)].join(', ')}.
            </p>
          ) : null}
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Prompt</th>
                  <th>What happens</th>
                  <th>Image</th>
                  <th>Card crop</th>
                  <th>Face</th>
                </tr>
              </thead>
              <tbody>
                {plan.items.map((item) => (
                  <tr key={item.slug}>
                    <td data-label="Prompt">{item.title}</td>
                    <td data-label="What happens">{ACTIONS[item.action]}</td>
                    <td data-label="Image">{item.image ?? '—'}</td>
                    <td data-label="Card crop">{item.cover ?? '—'}</td>
                    <td data-label="Face">{item.reference?.name ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {plan.unmatched.length ? <p className="dash-hint">Files that match nothing: {plan.unmatched.join(', ')}</p> : null}
          {plan.withoutImage.length ? <p className="dash-hint">No image here for: {plan.withoutImage.join(', ')}</p> : null}
          <p className="dash-hint">Uploaded images are publicly reachable by their address at once, even while the prompt is a draft.</p>
        </>
      ) : null}
    </div>
  )
}
