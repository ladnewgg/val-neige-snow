import { test, expect } from "@playwright/test";
import type {
  PisteDetailResponse,
  PistesResponse,
  SegmentSeriesResponse,
} from "../../lib/contracts";
import { NS, atQ, expectRounded, getJson } from "./helpers";
import { isoAt, pistes, segmentById, segments } from "./reference";

test.describe.configure({ mode: "serial" });

for (const n of NS) {
  test(`pistes list and details match the reference at n=${n}`, async ({ request }) => {
    const q = atQ(isoAt(n));
    const list = await getJson<PistesResponse>(request, `/api/pistes?${q}`);
    expect(list.map((p) => p.id)).toEqual(pistes.map((p) => p.id));
    for (const [i, p] of pistes.entries()) {
      const a = list[i];
      expect(a.name).toBe(p.name);
      expect(a.difficulty).toBe(p.difficulty);
      expectRounded(a.depthMinCm, p.depthMin[n], `${p.id} min`);
      expectRounded(a.depthAvgCm, p.depthAvg[n], `${p.id} avg`);
      expectRounded(a.fresh24hCm, p.fresh24h[n], `${p.id} fresh`);
      // status is computed on the unrounded minimum; skip only if ref sits on a threshold
      expect(a.status, `${p.id} status`).toBe(p.status[n]);

      const d = await getJson<PisteDetailResponse>(request, `/api/pistes/${p.id}?${q}`);
      expect(d.status).toBe(p.status[n]);
      expectRounded(d.depthMinCm, p.depthMin[n]);
      expect(d.segments.map((s) => s.id)).toEqual(p.segmentIds);
      for (const s of d.segments) {
        const r = segmentById(s.id);
        expect(s.name).toBe(r.name);
        expectRounded(s.altitudeMid, r.altitudeMid, `${s.id} alt`);
        expect(s.aspectDeg).toBe(r.aspectDeg);
        expectRounded(s.depthCm, r.depth[n], `${s.id} depth n=${n}`);
        expectRounded(s.fresh24hCm, r.fresh[n], `${s.id} fresh n=${n}`);
      }
    }
  });
}

// north-facing high, south-facing low
for (const id of ["grand-couloir-1", "soleil-dor-4", "les-cretes-2"]) {
  test(`full series of ${id} matches the reference`, async ({ request }) => {
    const r = segmentById(id);
    const s = await getJson<SegmentSeriesResponse>(request, `/api/segments/${id}/series`);
    expect(s.segmentId).toBe(id);
    expect(s.hours).toHaveLength(168);
    for (let i = 0; i < 168; i++) {
      const h = s.hours[i];
      expect(h.t).toMatch(/^\d{4}-\d\d-\d\dT/);
      expectRounded(h.depthCm, r.depth[i + 1], `${id} depth[${i}]`);
      expectRounded(h.snowfallCm, r.snow[i], `${id} snow[${i}]`);
      expectRounded(h.meltCm, r.melt[i], `${id} melt[${i}]`);
      for (const [src, arr] of Object.entries(r.bySource)) {
        expectRounded(h.bySource[src], arr[i + 1], `${id} ${src}[${i}]`);
      }
      expect(Object.keys(h.bySource).sort()).toEqual(Object.keys(r.bySource).sort());
    }
  });
}

test("reference covers all 20 segments", () => {
  expect(segments).toHaveLength(20);
});
