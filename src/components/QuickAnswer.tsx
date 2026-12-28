export function QuickAnswer({ text }: { text: string }) {
  return (
    <div
      style={{
        background: 'var(--color-surface)',
        borderLeft: '3px solid var(--color-accent)',
        padding: '14px 16px',
        marginBottom: 24,
      }}
    >
      <h2 className="mono" style={{ margin: '0 0 6px', fontFamily: 'var(--font-body)', fontWeight: 400, lineHeight: 1.55, fontSize: 10, color: 'var(--color-accent-700)', letterSpacing: '0.15em' }}>
        QUICK ANSWER
      </h2>
      <p style={{ color: 'var(--color-text)', fontSize: 14, lineHeight: 1.55, margin: 0 }}>{text}</p>
    </div>
  )
}
