import { instantIso } from "@/lib/time";
import { readGeometries, readPistes, readSegments, readSources, readStation, readWeather } from "@/lib/db";
import type { LineStringGeometry } from "@/lib/db";
import { runModel } from "@/lib/snow";
import type { ModelInput, ModelResult, PisteDef, SegmentDef } from "@/lib/snow";

export interface Model {
  station: { id: string; name: string; center: [number, number]; start: string; end: string; hours: number };
  result: ModelResult;
  pistesById: Map<string, PisteDef>;
  segmentsById: Map<string, SegmentDef>;
  geometryById: Map<string, LineStringGeometry>;
}

const KEY = Symbol.for("val-neige.model");
const g = globalThis as unknown as Record<symbol, Model | undefined>;

export function getModel(): Model {
  let model = g[KEY];
  if (!model) {
    const st = readStation();
    const pistes = readPistes();
    const segments = readSegments();
    const input: ModelInput = {
      start: st.start,
      hours: st.hours,
      sources: readSources(),
      pistes,
      segments,
      weather: readWeather(),
    };
    model = {
      station: { id: st.id, name: st.name, center: st.center, start: st.start, end: instantIso(st.start, st.hours), hours: st.hours },
      result: runModel(input),
      pistesById: new Map(pistes.map((p) => [p.id, p])),
      segmentsById: new Map(segments.map((s) => [s.id, s])),
      geometryById: readGeometries(),
    };
    g[KEY] = model;
  }
  return model;
}
