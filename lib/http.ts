import type { NextRequest } from "next/server";
import type { ApiError } from "@/lib/contracts";
import { getModel } from "@/lib/model";
import { parseInstantParam } from "@/lib/time";

/** Rounds to 0.1. */
export const r1 = (x: number): number => Math.round(x * 10) / 10;

export function json<T>(body: T): Response {
  return Response.json(body);
}

export function badRequest(message: string): Response {
  return Response.json({ error: message } satisfies ApiError, { status: 400 });
}

export function notFound(message: string): Response {
  return Response.json({ error: message } satisfies ApiError, { status: 404 });
}

/** Absent param → defaultN; present but empty/invalid/out of period → { ok: false }. */
export function instantParam(request: NextRequest, name: string, defaultN: number) {
  const { start, hours } = getModel().station;
  return parseInstantParam(request.nextUrl.searchParams.get(name), start, hours, defaultN);
}
