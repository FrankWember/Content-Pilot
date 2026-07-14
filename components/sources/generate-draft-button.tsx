"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import type { SourceItemStatus } from "@/lib/types";
import { Button } from "@/components/ui/button";

type State =
  | { phase: "idle" }
  | { phase: "generating" }
  | { phase: "done"; skipped: boolean }
  | { phase: "error"; message: string };

export function GenerateDraftButton({
  itemId,
  status,
}: {
  itemId: string;
  status: SourceItemStatus;
}) {
  const router = useRouter();
  const [state, setState] = useState<State>({ phase: "idle" });

  if (status === "used") {
    return <span className="text-sm text-muted-foreground">Drafted</span>;
  }
  if (status === "skipped") {
    return <span className="text-sm text-muted-foreground">Skipped — banned topic</span>;
  }
  if (status === "new") {
    return <span className="text-sm text-muted-foreground">Awaiting summary</span>;
  }

  async function generate() {
    setState({ phase: "generating" });
    const res = await fetch(`/api/source-items/${itemId}/generate`, {
      method: "POST",
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      setState({
        phase: "error",
        message: body?.error?.message ?? "We couldn't generate that draft — try again.",
      });
      return;
    }
    const body = await res.json();
    setState({ phase: "done", skipped: !!body.data?.skipped });
    router.refresh();
  }

  if (state.phase === "done") {
    return state.skipped ? (
      <span className="text-sm text-muted-foreground">Skipped — banned topic</span>
    ) : (
      <Link href="/drafts" className="text-sm font-medium text-primary hover:underline">
        Draft created — review it →
      </Link>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variant="outline"
        size="sm"
        onClick={generate}
        disabled={state.phase === "generating"}
      >
        {state.phase === "generating" ? "Generating…" : "Generate draft"}
      </Button>
      {state.phase === "error" && (
        <p className="max-w-64 text-right text-xs text-destructive">{state.message}</p>
      )}
    </div>
  );
}
