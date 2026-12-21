export function App() {
  return (
    <main
      style={{
        display: 'grid',
        placeItems: 'center',
        height: '100vh',
        background: 'var(--bg-void)',
      }}
    >
      <section className="rpg-gold-frame" style={{ padding: '24px 32px', textAlign: 'center' }}>
        <h1 style={{ fontFamily: 'var(--font-title)', color: 'var(--ui-gold-bright)', margin: 0 }}>
          SURVIVOR HARDCORE
        </h1>
        <p style={{ color: 'var(--log-system)', fontSize: '12px', marginTop: '12px' }}>
          Core 60 Hz simulation engine initialized. Renderer &amp; HUD coming in Milestones 1.2–1.3.
        </p>
      </section>
    </main>
  );
}
