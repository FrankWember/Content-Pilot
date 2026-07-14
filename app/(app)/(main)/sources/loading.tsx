export default function SourcesLoading() {
  return (
    <section className="space-y-8" aria-busy>
      <div className="space-y-2">
        <div className="h-8 w-40 animate-pulse rounded-md bg-muted" />
        <div className="h-5 w-96 animate-pulse rounded-md bg-muted" />
      </div>
      <div className="h-9 w-full animate-pulse rounded-md bg-muted" />
      <div className="space-y-px overflow-hidden rounded-lg border">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-16 animate-pulse bg-muted/50" />
        ))}
      </div>
    </section>
  );
}
