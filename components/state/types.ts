import type {
  Difficulty,
  GeometryResponse,
  PisteStatus,
  SegmentFeatureProperties,
  StationResponse,
  TimelineResponse,
} from "@/lib/contracts";

/** Index of an instant: 0 = start, 168 = end of period (hours since start). */
export type Instant = number;
export const HOURS = 168;

export type MapColorMode = "status" | "depth";

/** One segment, joined from /api/geometry (static) and /api/timeline (per instant). */
export interface SegmentInfo extends SegmentFeatureProperties {
  id: string;
  /** 169 values, index = instant. Already rounded to 0.1 by the API. */
  depthCm: number[];
  fresh24hCm: number[];
}

/** One piste, joined from geometry (name, difficulty, segment order) and timeline (arrays). */
export interface PisteInfo {
  id: string;
  name: string;
  difficulty: Difficulty;
  segmentIds: string[];
  depthMinCm: number[];
  depthAvgCm: number[];
  fresh24hCm: number[];
  status: PisteStatus[];
}

/** Everything the page needs, loaded once (3 requests). */
export interface ValNeigeData {
  station: StationResponse;
  geometry: GeometryResponse;
  timeline: TimelineResponse;
  /** Station order. */
  pistes: PisteInfo[];
  pistesById: Map<string, PisteInfo>;
  segmentsById: Map<string, SegmentInfo>;
  /** [[minLon, minLat], [maxLon, maxLat]] of every segment. */
  bounds: [[number, number], [number, number]];
}

export type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: ValNeigeData };
