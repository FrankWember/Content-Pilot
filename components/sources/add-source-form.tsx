"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { MAX_SOURCES } from "@/lib/constants";
import { AddSourceBodySchema, type AddSourceBody } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AddSourceForm({ sourceCount }: { sourceCount: number }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AddSourceBody>({ resolver: zodResolver(AddSourceBodySchema) });

  const atCap = sourceCount >= MAX_SOURCES;

  async function onSubmit(values: AddSourceBody) {
    setServerError(null);
    const res = await fetch("/api/sources", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(values),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      setServerError(
        body?.error?.message ?? "We couldn't add that feed — try again."
      );
      return;
    }
    reset();
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-2" noValidate>
      <div className="flex items-center justify-between">
        <Label htmlFor="feed-url">Add an RSS feed</Label>
        <span className="text-xs text-muted-foreground">
          {sourceCount} of {MAX_SOURCES} feeds used
        </span>
      </div>
      <div className="flex gap-2">
        <Input
          id="feed-url"
          type="url"
          placeholder="https://example.com/feed.xml"
          aria-invalid={!!errors.url}
          disabled={atCap}
          {...register("url")}
        />
        <Button type="submit" disabled={isSubmitting || atCap}>
          {isSubmitting ? "Checking…" : "Add feed"}
        </Button>
      </div>
      {errors.url && (
        <p className="text-sm text-destructive">{errors.url.message}</p>
      )}
      {serverError && <p className="text-sm text-destructive">{serverError}</p>}
      {atCap && (
        <p className="text-sm text-muted-foreground">
          You&apos;ve reached the {MAX_SOURCES}-feed limit — remove a feed to
          add another.
        </p>
      )}
    </form>
  );
}
