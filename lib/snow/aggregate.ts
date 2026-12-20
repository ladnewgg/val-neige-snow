import type { PisteStatus } from "../contracts";
import { STATUS_OK_MIN, STATUS_WATCH_MIN } from "./constants";
import type { PisteState, SegmentRun } from "./types";

/** Step 5 status on the unrounded minimum depth. */
export function pisteStatus(depthMinCm: number): PisteStatus {
  if (depthMinCm >= STATUS_OK_MIN) return "ok";
  if (depthMinCm >= STATUS_WATCH_MIN) return "watch";
  return "critical";
}

/** Step 5 at instant n, from the fused runs of the piste's segments (piste order). */
export function pisteState(runs: SegmentRun[], n: number): PisteState {
  if (runs.length === 0) throw new Error("pisteState: piste has no segments");
  let min = Infinity;
  let depthSum = 0;
  let freshSum = 0;
  for (const r of runs) {
    const d = r.depthCm[n];
    if (d === undefined) throw new Error(`pisteState: n=${n} out of range for segment "${r.segmentId}"`);
    if (d < min) min = d;
    depthSum += d;
    freshSum += r.fresh24hCm[n];
  }
  return {
    depthMinCm: min,
    depthAvgCm: depthSum / runs.length,
    fresh24hCm: freshSum / runs.length,
    status: pisteStatus(min),
  };
}
