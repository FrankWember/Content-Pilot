"use client";

import { useEffect } from "react";
import { AlertCircle } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function SourcesError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Surfaced client-side only; server logging happens where it threw.
    console.error(error);
  }, [error]);

  return (
    <section className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
        <AlertCircle className="h-6 w-6 text-destructive" />
      </div>
      <h1 className="text-lg font-semibold">We couldn&apos;t load your feeds</h1>
      <p className="text-sm text-muted-foreground">
        Something went wrong on our end. Give it another try.
      </p>
      <Button onClick={reset}>Try again</Button>
    </section>
  );
}
