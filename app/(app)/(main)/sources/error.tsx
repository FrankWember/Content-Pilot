"use client";

import { useEffect } from "react";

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
    <section className="space-y-4 rounded-lg border border-dashed p-8 text-center">
      <h1 className="text-lg font-semibold">We couldn&apos;t load your feeds</h1>
      <p className="text-sm text-muted-foreground">
        Something went wrong on our end. Give it another try.
      </p>
      <Button onClick={reset}>Try again</Button>
    </section>
  );
}
