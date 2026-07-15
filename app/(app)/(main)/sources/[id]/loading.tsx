import { Skeleton } from "@/components/ui/skeleton";

export default function SourceDetailLoading() {
  return (
    <section className="space-y-6" aria-busy>
      <div className="space-y-2">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-5 w-96" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-16 rounded-xl" />
        ))}
      </div>
    </section>
  );
}
