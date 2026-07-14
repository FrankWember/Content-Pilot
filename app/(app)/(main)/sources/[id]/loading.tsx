export default function SourceDetailLoading() {
  return (
    <section className="space-y-6" aria-busy>
      <div className="space-y-2">
        <div className="h-5 w-24 animate-pulse rounded-md bg-muted" />
        <div className="h-8 w-64 animate-pulse rounded-md bg-muted" />
        <div className="h-5 w-96 animate-pulse rounded-md bg-muted" />
      </div>
      <div className="space-y-px overflow-hidden rounded-lg border">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-14 animate-pulse bg-muted/50" />
        ))}
      </div>
    </section>
  );
}
