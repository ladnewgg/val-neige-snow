import { segmentGeo } from "./simulate";
import type { ExplainResult, SegmentDef, SegmentRun } from "./types";

/** Explain totals over hours 0…n−1 of a fused run. */
export function explainSegment(segment: SegmentDef, run: SegmentRun, n: number): ExplainResult {
  if (!Number.isInteger(n) || n < 0 || n > run.steps.length) {
    throw new Error(`explainSegment: n=${n} out of range`);
  }
  const geo = segmentGeo(segment);
  const t = {
    refSnowfallCm: 0, rainLossCm: 0, orographicCm: 0, windCm: 0, snowfallCm: 0,
    meltCm: 0, sunMeltCm: 0, compactionCm: 0, clippedCm: 0,
  };
  let hoursRain = 0;
  let hoursLee = 0;
  let hoursWindward = 0;
  let hoursMelting = 0;
  for (let i = 0; i < n; i++) {
    const s = run.steps[i];
    t.refSnowfallCm += s.refSnowfallCm;
    if (s.rain) t.rainLossCm += s.refSnowfallCm * geo.orographicFactor;
    t.orographicCm += s.refSnowfallCm * (geo.orographicFactor - 1);
    t.windCm += s.snowCm - s.snowBeforeWindCm;
    t.snowfallCm += s.snowCm;
    t.meltCm += s.meltCm;
    t.sunMeltCm += s.sunMeltCm;
    t.compactionCm += s.compactionCm;
    t.clippedCm += s.clippedCm;
    if (s.rain && s.refSnowfallCm > 0) hoursRain++;
    if (s.wind === "lee" && s.snowBeforeWindCm > 0) hoursLee++;
    if (s.wind === "windward" && s.snowBeforeWindCm > 0) hoursWindward++;
    if (s.tz > 0) hoursMelting++;
  }
  return {
    n,
    geo,
    initialDepthCm: segment.initialDepthCm,
    depthCm: run.depthCm[n],
    totals: t,
    hoursRain,
    hoursLee,
    hoursWindward,
    hoursMelting,
  };
}
