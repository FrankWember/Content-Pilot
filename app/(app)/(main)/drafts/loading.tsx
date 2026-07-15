export default function DraftsLoading() {
  return (
    <section className="mx-auto max-w-3xl space-y-6" aria-busy>
      <div className="space-y-2">
        <div className="h-8 w-32 animate-pulse rounded-md bg-muted" />
        <div className="h-5 w-80 animate-pulse rounded-md bg-muted" />
      </div>
      {Array.from({ length: 2 }).map((_, i) => (
        <div key={i} className="h-72 animate-pulse rounded-xl border bg-muted/50" />
      ))}
    </section>
  );
}
