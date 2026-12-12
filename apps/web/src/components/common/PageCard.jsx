export function PageCard({ title, description, children }) {
  return (
    <section
      style={{
        background: "var(--market-surface, #ffffff)",
        color: "var(--market-text, #0f172a)",
        border: "1px solid var(--market-border, #e2e8f0)",
        borderRadius: 24,
        padding: 28,
        boxShadow: "var(--v2-shadow-md, 0 12px 32px rgba(15, 23, 42, 0.08))",
        backdropFilter: "blur(16px)"
      }}
    >
      <div style={{ display: "grid", gap: 8, marginBottom: description ? 20 : 14 }}>
        <h2 style={{ margin: 0, fontSize: 32, lineHeight: 1.15, letterSpacing: "-0.03em", color: "var(--market-text, #0f172a)", fontWeight: 900 }}>{title}</h2>
        {description ? <p style={{ margin: 0, color: "var(--market-muted, #64748b)", fontSize: 15, lineHeight: 1.6 }}>{description}</p> : null}
      </div>
      {children}
    </section>
  );
}
