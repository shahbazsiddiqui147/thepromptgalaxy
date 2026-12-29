'use client'

export default function AdminErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="dash-panel">
      <h1>Could not load this page</h1>
      <p>Something went wrong while reading the database. Nothing was changed.</p>
      <button className="btn btn-primary" type="button" onClick={() => reset()}>
        Try again
      </button>
    </div>
  )
}
