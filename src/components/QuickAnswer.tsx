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
      <div className="mono" style={{ fontSize: 10, color: 'var(--color-accent-700)', letterSpacing: '0.15em', marginBottom: 6 }}>
        QUICK ANSWER
      </div>
      <p style={{ color: 'var(--color-text)', fontSize: 14, lineHeight: 1.55, margin: 0 }}>{text}</p>
    </div>
  )
}
