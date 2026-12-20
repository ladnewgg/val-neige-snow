import { FRESH_WINDOW_H } from "./constants";
import { pisteState } from "./aggregate";
import { fuseWeather } from "./fusion";
import { segmentGeo, simulateSegment } from "./simulate";
import { sourcesWindow } from "./sources";
import type { ModelInput, ModelResult, PisteState, SegmentModel, SegmentRun } from "./types";

/** Whole model: fusion, every segment (fused + each source), pistes and confidence for n = 0…hours. */
export function runModel(input: ModelInput): ModelResult {
  for (const s of input.sources) {
    const rows = input.weather[s.id];
    if (!rows || rows.length === 0) throw new Error(`runModel: source "${s.id}" has no weather rows`);
  }
  const fused = fuseWeather(input.sources, input.weather);

  const segments = new Map<string, SegmentModel>();
  for (const def of input.segments) {
    const bySource: Record<string, SegmentRun> = {};
    for (const s of input.sources) bySource[s.id] = simulateSegment(def, input.weather[s.id]);
    segments.set(def.id, { def, geo: segmentGeo(def), run: simulateSegment(def, fused), bySource });
  }

  const pistes = new Map<string, PisteState[]>();
  for (const piste of input.pistes) {
    const runs = piste.segmentIds.map((id) => {
      const m = segments.get(id);
      if (!m) throw new Error(`runModel: piste "${piste.id}" references unknown segment "${id}"`);
      return m.run;
    });
    const states: PisteState[] = [];
    for (let n = 0; n <= input.hours; n++) states.push(pisteState(runs, n));
    pistes.set(piste.id, states);
  }

  const confidence = [];
  for (let n = 0; n <= input.hours; n++) {
    confidence.push(sourcesWindow(input.sources, input.weather, Math.max(0, n - FRESH_WINDOW_H), n));
  }
  return { input, fused, segments, pistes, confidence };
}
