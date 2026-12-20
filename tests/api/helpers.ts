import { expect, type APIRequestContext } from "@playwright/test";

export const NS = [0, 1, 24, 100, 168];

export const r1 = (x: number): number => Math.round(x * 10) / 10;

/** api must equal r1(ref); tolerate one rounding step when ref sits on a .x5 boundary. */
export function expectRounded(api: number, ref: number, label = ""): void {
  const exact = r1(ref);
  if (api === exact) return;
  expect(Math.abs(api - ref), `${label} api=${api} ref=${ref}`).toBeLessThanOrEqual(0.05 + 1e-9);
}

const cache = new Map<string, unknown>();

/** GET a JSON route that must answer 200; cached per worker to spare the Pi. */
export async function getJson<T>(request: APIRequestContext, url: string): Promise<T> {
  if (cache.has(url)) return cache.get(url) as T;
  const res = await request.get(url);
  expect(res.status(), url).toBe(200);
  const body = (await res.json()) as T;
  cache.set(url, body);
  return body;
}

/** Expects an error status with { error: string } and no stack trace. */
export async function expectError(
  request: APIRequestContext,
  url: string,
  status: number,
): Promise<void> {
  const res = await request.get(url);
  expect(res.status(), url).toBe(status);
  const text = await res.text();
  const body = JSON.parse(text) as { error?: unknown };
  expect(typeof body.error, url).toBe("string");
  expect(Object.keys(body)).toEqual(["error"]);
  expect(text).not.toMatch(/\bat\s+\S+\s*\(|node_modules|\.tsx?:\d+|Error:/);
}

export const atQ = (iso: string): string => `at=${encodeURIComponent(iso)}`;
