export default function ProvidersLoading(): React.JSX.Element {
  return (
    <main className="min-h-screen bg-background px-3 py-5 sm:px-4 sm:py-6">
      <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-5 lg:flex-row">
        <aside className="hidden w-64 shrink-0 space-y-2 lg:block">
          <div className="h-8 animate-pulse rounded bg-muted" />
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="h-9 animate-pulse rounded bg-card" />
          ))}
        </aside>
        <section className="min-w-0 flex-1 space-y-4">
          <div className="h-16 animate-pulse rounded-lg bg-card" />
          <div className="h-32 animate-pulse rounded-lg bg-card" />
          <div className="space-y-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-14 animate-pulse rounded-lg bg-card" />
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
