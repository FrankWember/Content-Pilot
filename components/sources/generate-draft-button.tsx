"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";

import type { SourceItemStatus } from "@/lib/types";
import { Button } from "@/components/ui/button";

type State =
  | { phase: "idle" }
  | { phase: "generating" }
  | { phase: "done"; skipped: boolean };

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
      toast.error(body?.error?.message ?? "We couldn't generate that draft — try again.");
      setState({ phase: "idle" });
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
    <Button
      variant="outline"
      size="sm"
      onClick={generate}
      disabled={state.phase === "generating"}
    >
      <Sparkles className="h-4 w-4" />
      {state.phase === "generating" ? "Generating…" : "Generate draft"}
    </Button>
  );
}
