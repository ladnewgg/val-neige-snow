import { test, expect } from "@playwright/test";
import type { PisteDetailResponse, PistesResponse, ExplainResponse, SourcesResponse } from "../../lib/contracts";
import { atQ, expectError, expectRounded, getJson } from "./helpers";
import { isoAt, segmentById, sourcesWindow, station } from "./reference";

const BAD_AT = ["foo", "", "2027-01-03T23:00:00Z", "2027-01-11T01:00:00Z"];
const ROUTES = [
  "/api/pistes",
  "/api/pistes/grand-couloir",
  "/api/segments/grand-couloir-1/explain",
];

test.describe("invalid at", () => {
  for (const route of ROUTES) {
    for (const at of BAD_AT) {
      test(`${route}?at=${at || "(empty)"} -> 400`, async ({ request }) => {
        await expectError(request, `${route}?${atQ(at)}`, 400);
      });
    }
  }
});

test.describe("at boundaries", () => {
  test("at = end equals default (pistes, piste, explain)", async ({ request }) => {
    const end = atQ("2027-01-11T00:00:00Z");
    for (const route of ROUTES) {
      const a = await request.get(route);
      const b = await request.get(`${route}?${end}`);
      expect(a.status()).toBe(200);
      expect(b.status()).toBe(200);
      expect(await b.json()).toEqual(await a.json());
    }
  });

  test("at=00:30 floors to n=0 (initial values, fresh 0)", async ({ request }) => {
    const q = atQ("2027-01-04T00:30:00Z");
    const list = await getJson<PistesResponse>(request, `/api/pistes?${q}`);
    expect(list.every((p) => p.fresh24hCm === 0)).toBe(true);
    const d = await getJson<PisteDetailResponse>(request, `/api/pistes/grand-couloir?${q}`);
    for (const s of d.segments) {
      expect(s.depthCm).toBe(Math.round(segmentById(s.id).initialDepthCm * 10) / 10);
      expect(s.fresh24hCm).toBe(0);
    }
    const e = await getJson<ExplainResponse>(request, `/api/segments/grand-couloir-1/explain?${q}`);
    expect(e.n).toBe(0);
    expect(e.depthCm).toBe(e.initialDepthCm);
    expect(e.at).toBe("2027-01-04T00:00:00Z");
  });
});

test.describe("/api/sources", () => {
  test("invalid params -> 400", async ({ request }) => {
    await expectError(request, "/api/sources?from=foo", 400);
    await expectError(request, "/api/sources?to=foo", 400);
    await expectError(request, `/api/sources?to=${encodeURIComponent("2027-01-11T01:00:00Z")}`, 400);
    await expectError(request, `/api/sources?from=${encodeURIComponent("2027-01-03T23:00:00Z")}`, 400);
    await expectError(
      request,
      `/api/sources?from=${encodeURIComponent(isoAt(48))}&to=${encodeURIComponent(isoAt(24))}`,
      400,
    );
  });

  function check(body: SourcesResponse, from: number, to: number) {
    const ref = sourcesWindow(from, to);
    expect(body.sources.map((s) => s.id)).toEqual(ref.sources.map((s) => s.id));
    for (const [i, s] of ref.sources.entries()) {
      expectRounded(body.sources[i].snowfallTotalCm, s.snowfallTotalCm, s.id);
    }
    expectRounded(body.spreadCm, ref.spreadCm, "spread");
    expect(body.confidence).toBe(ref.confidence);
  }

  test("default = whole period", async ({ request }) => {
    check(await getJson<SourcesResponse>(request, "/api/sources"), 0, 168);
  });

  test("window [2027-01-05T00, 2027-01-06T00)", async ({ request }) => {
    const url = `/api/sources?from=${encodeURIComponent("2027-01-05T00:00:00Z")}&to=${encodeURIComponent("2027-01-06T00:00:00Z")}`;
    check(await getJson<SourcesResponse>(request, url), 24, 48);
  });

  test("station sources are reported with weights", async ({ request }) => {
    const s = await getJson<{ sources: { id: string; weight: number }[] }>(request, "/api/station");
    expect(s.sources).toEqual(station.sources.map(({ id, weight }) => expect.objectContaining({ id, weight })));
  });
});

test.describe("404", () => {
  for (const url of [
    "/api/pistes/nope",
    "/api/segments/nope/series",
    "/api/segments/nope/explain",
  ]) {
    test(`${url} -> 404`, async ({ request }) => {
      await expectError(request, url, 404);
    });
  }
});
