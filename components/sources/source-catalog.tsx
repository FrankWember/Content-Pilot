"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { STARTER_CATALOG } from "@/lib/ingest/starter-catalog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type FeedState =
  | { status: "idle" }
  | { status: "adding" }
  | { status: "added" }
  | { status: "error"; message: string };

export function SourceCatalog({
  existingUrls,
  atCap,
}: {
  existingUrls: string[];
  atCap: boolean;
}) {
  const router = useRouter();
  const [states, setStates] = useState<Record<string, FeedState>>({});

  const stateOf = (url: string): FeedState =>
    states[url] ??
    (existingUrls.includes(url) ? { status: "added" } : { status: "idle" });

  async function add(url: string) {
    setStates((s) => ({ ...s, [url]: { status: "adding" } }));
    const res = await fetch("/api/sources", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      setStates((s) => ({
        ...s,
        [url]: {
          status: "error",
          message:
            body?.error?.message ?? "We couldn't add that feed — try again.",
        },
      }));
      return;
    }
    setStates((s) => ({ ...s, [url]: { status: "added" } }));
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Starter catalog</CardTitle>
        <CardDescription>
          Not sure where to start? Add well-known feeds for your industry with
          one click.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {STARTER_CATALOG.map(({ industry, feeds }) => (
          <div key={industry} className="space-y-2">
            <h3 className="text-sm font-semibold">{industry}</h3>
            <ul className="divide-y rounded-md border">
              {feeds.map((feed) => {
                const state = stateOf(feed.url);
                return (
                  <li
                    key={feed.url}
                    className="flex items-center justify-between gap-4 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm">{feed.title}</p>
                      {state.status === "error" && (
                        <p className="text-xs text-destructive">
                          {state.message}
                        </p>
                      )}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => add(feed.url)}
                      disabled={
                        state.status === "adding" ||
                        state.status === "added" ||
                        atCap
                      }
                    >
                      {state.status === "added"
                        ? "Added"
                        : state.status === "adding"
                          ? "Adding…"
                          : "Add"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {atCap && (
          <p className="text-sm text-muted-foreground">
            You&apos;re at the feed limit — remove a feed to add more from the
            catalog.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
