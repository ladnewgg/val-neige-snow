import { test, expect } from "@playwright/test";
import type { GeometryResponse } from "../../lib/contracts";
import { NS, atQ, getJson, r1 } from "./helpers";
import { isoAt, station } from "./reference";

/** Walk every number; `skip` receives the key path and returns true to ignore a subtree. */
function walk(v: unknown, p: string, skip: (p: string) => boolean, bad: string[]): void {
  if (skip(p)) return;
  if (typeof v === "number") {
    if (r1(v) !== v) bad.push(`${p}=${v}`);
  } else if (Array.isArray(v)) {
    v.forEach((x, i) => walk(x, `${p}[${i}]`, skip, bad));
  } else if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) walk(x, `${p}.${k}`, skip, bad);
  }
}

const routes: { url: string; skip?: (p: string) => boolean }[] = [
  { url: "/api/station", skip: (p) => p === "$.center" },
  ...NS.flatMap((n) => [
    { url: `/api/pistes?${atQ(isoAt(n))}` },
    ...station.pistes.map((p) => ({ url: `/api/pistes/${p.id}?${atQ(isoAt(n))}` })),
  ]),
  { url: "/api/segments/grand-couloir-1/series" },
  { url: "/api/segments/soleil-dor-4/series" },
  { url: "/api/sources" },
  { url: `/api/sources?from=${encodeURIComponent(isoAt(24))}&to=${encodeURIComponent(isoAt(48))}` },
  { url: "/api/timeline" },
  { url: `/api/segments/les-cretes-2/explain?${atQ(isoAt(100))}` },
  { url: `/api/segments/bois-joli-1/explain?${atQ(isoAt(168))}` },
  { url: "/api/geometry", skip: (p) => /\.geometry\.coordinates$/.test(p) },
];

test("every numeric value is rounded to 0.1", async ({ request }) => {
  const bad: string[] = [];
  for (const r of routes) {
    const body = await getJson<unknown>(request, r.url);
    const local: string[] = [];
    walk(body, "$", r.skip ?? (() => false), local);
    bad.push(...local.slice(0, 5).map((x) => `${r.url} ${x}`));
  }
  expect(bad).toEqual([]);
});

test("/api/geometry: 20 features with unchanged coordinates", async ({ request }) => {
  const g = await getJson<GeometryResponse>(request, "/api/geometry");
  expect(g.type).toBe("FeatureCollection");
  expect(g.features).toHaveLength(20);
  expect(g.features.map((f) => f.id)).toEqual(station.segments.map((s) => s.id));
  for (const [i, f] of g.features.entries()) {
    expect(f.geometry.type).toBe("LineString");
    expect(f.geometry.coordinates).toEqual(station.segments[i].geometry.coordinates);
  }
});
