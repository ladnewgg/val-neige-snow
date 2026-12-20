import { test, expect } from "@playwright/test";
import type {
  ExplainResponse,
  PisteDetailResponse,
  PistesResponse,
  SegmentSeriesResponse,
  SourcesResponse,
  TimelineResponse,
} from "../../lib/contracts";
import { NS, atQ, getJson } from "./helpers";
import { isoAt, station, segments, fusedWeather, N_HOURS } from "./reference";

test.describe.configure({ mode: "serial" });

test("timeline shape", async ({ request }) => {
  const t = await getJson<TimelineResponse>(request, "/api/timeline");
  expect(t.start).toBe(station.start);
  expect(t.hours).toBe(168);
  expect(t.pistes.map((p) => p.id)).toEqual(station.pistes.map((p) => p.id));
  expect(t.segments.map((s) => s.id)).toEqual(station.segments.map((s) => s.id));
  for (const p of t.pistes) {
    for (const k of ["depthMinCm", "depthAvgCm", "fresh24hCm", "status"] as const) {
      expect(p[k]).toHaveLength(169);
    }
  }
  for (const s of t.segments) {
    expect(s.depthCm).toHaveLength(169);
    expect(s.fresh24hCm).toHaveLength(169);
  }
  expect(t.confidence).toHaveLength(169);
  expect(t.weather).toHaveLength(N_HOURS);
  expect(t.weather[0].t).toBe(fusedWeather[0].t);
});

for (const n of NS) {
  test(`timeline[${n}] is consistent with the other routes`, async ({ request }) => {
    const t = await getJson<TimelineResponse>(request, "/api/timeline");
    const q = atQ(isoAt(n));
    const list = await getJson<PistesResponse>(request, `/api/pistes?${q}`);

    for (const [i, p] of list.entries()) {
      const tp = t.pistes[i];
      expect(tp.id).toBe(p.id);
      expect(tp.depthMinCm[n]).toBe(p.depthMinCm);
      expect(tp.depthAvgCm[n]).toBe(p.depthAvgCm);
      expect(tp.fresh24hCm[n]).toBe(p.fresh24hCm);
      expect(tp.status[n]).toBe(p.status);

      const d = await getJson<PisteDetailResponse>(request, `/api/pistes/${p.id}?${q}`);
      for (const s of d.segments) {
        const ts = t.segments.find((x) => x.id === s.id);
        expect(ts?.depthCm[n], s.id).toBe(s.depthCm);
        expect(ts?.fresh24hCm[n], s.id).toBe(s.fresh24hCm);
      }
    }

    const conf = t.confidence[n];
    if (n === 0) {
      expect(conf).toEqual({ spreadCm: 0, confidence: "high" });
    } else {
      const from = encodeURIComponent(isoAt(Math.max(0, n - 24)));
      const to = encodeURIComponent(isoAt(n));
      const src = await getJson<SourcesResponse>(request, `/api/sources?from=${from}&to=${to}`);
      expect(conf).toEqual({ spreadCm: src.spreadCm, confidence: src.confidence });
    }
  });
}

for (const id of ["grand-couloir-1", "soleil-dor-4"]) {
  test(`series and explain of ${id} agree with pistes`, async ({ request }) => {
    const seg = segments.find((s) => s.id === id)!;
    const series = await getJson<SegmentSeriesResponse>(request, `/api/segments/${id}/series`);
    for (const n of NS) {
      const q = atQ(isoAt(n));
      const d = await getJson<PisteDetailResponse>(request, `/api/pistes/${seg.pisteId}?${q}`);
      const depth = d.segments.find((s) => s.id === id)!.depthCm;
      if (n >= 1) expect(series.hours[n - 1].depthCm).toBe(depth);

      const e = await getJson<ExplainResponse>(request, `/api/segments/${id}/explain?${q}`);
      expect(e.segmentId).toBe(id);
      expect(e.n).toBe(n);
      expect(e.at).toBe(isoAt(n));
      expect(e.depthCm).toBe(depth);
      const t = e.totals;
      const sum = e.initialDepthCm + t.snowfallCm - t.meltCm + t.clippedCm - t.compactionCm;
      expect(Math.abs(sum - e.depthCm), `identity n=${n}`).toBeLessThanOrEqual(0.3);
    }
  });
}
