import { NextResponse } from "next/server";

/**
 * The one API response shape (CLAUDE.md §6.1): `{ data }` on success,
 * `{ error: { code, message } }` with the right status otherwise. Every
 * user-triggered route uses these two helpers — no ad-hoc shapes.
 */

export function jsonData<T>(data: T, status = 200) {
  return NextResponse.json({ data }, { status });
}

export function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}
