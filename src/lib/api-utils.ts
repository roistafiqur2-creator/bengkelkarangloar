import { NextResponse } from "next/server";
import { AuthError } from "./auth";

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  const message =
    err instanceof Error ? err.message : "Terjadi kesalahan pada server.";
  console.error("[API ERROR]", err);
  return NextResponse.json({ error: message }, { status: 500 });
}
