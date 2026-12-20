import type { Confidence } from "../contracts";
import { CONFIDENCE_HIGH_MAX, CONFIDENCE_MEDIUM_MAX } from "./constants";
import type { SourceDef, SourcesWindow, WeatherHour } from "./types";

/** Step 6 confidence on the unrounded spread. */
export function confidenceFor(spreadCm: number): Confidence {
  if (spreadCm <= CONFIDENCE_HIGH_MAX) return "high";
  if (spreadCm <= CONFIDENCE_MEDIUM_MAX) return "medium";
  return "low";
}

/** Step 6 over hours [fromN, toN) of the raw per-source weather (station order). */
export function sourcesWindow(
  sources: SourceDef[],
  weather: Record<string, WeatherHour[]>,
  fromN: number,
  toN: number,
): SourcesWindow {
  const totals = sources.map((s) => {
    const rows = weather[s.id];
    if (!rows) throw new Error(`sourcesWindow: no weather rows for source "${s.id}"`);
    let sum = 0;
    for (let i = fromN; i < toN; i++) sum += rows[i].snowfallCm;
    return { id: s.id, snowfallTotalCm: sum };
  });
  let spreadCm = 0;
  if (totals.length > 0 && toN > fromN) {
    const vals = totals.map((x) => x.snowfallTotalCm);
    spreadCm = Math.max(...vals) - Math.min(...vals);
  }
  return { sources: totals, spreadCm, confidence: confidenceFor(spreadCm) };
}
