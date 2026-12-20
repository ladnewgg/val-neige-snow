/**
 * API response shapes of Val Neige (PLAN §Contracts — frozen for the run).
 * Type-only module: safe to import from client code (`import type`).
 * Every number is rounded to 0.1 at the route edge, except GeoJSON coordinates.
 */

export type SourceId = string;
export type Difficulty = "green" | "blue" | "red" | "black";
export type PisteStatus = "ok" | "watch" | "critical";
export type Confidence = "high" | "medium" | "low";

/** Body of every 400 / 404 response. */
export interface ApiError {
  error: string;
}

// GET /api/station
export interface StationSource {
  id: SourceId;
  name: string;
  weight: number;
}
export interface StationResponse {
  id: string;
  name: string;
  /** [lon, lat] */
  center: [number, number];
  /** ISO 8601 `…Z`, instant n = 0 */
  start: string;
  /** start + 168 h, ISO 8601 `…Z`, instant n = 168 */
  end: string;
  sources: StationSource[];
}

// GET /api/pistes?at=
export interface PisteSummary {
  id: string;
  name: string;
  difficulty: Difficulty;
  depthMinCm: number;
  depthAvgCm: number;
  fresh24hCm: number;
  status: PisteStatus;
}
export type PistesResponse = PisteSummary[];

// GET /api/pistes/:id?at=
export interface PisteSegmentState {
  id: string;
  name: string;
  altitudeMid: number;
  aspectDeg: number;
  depthCm: number;
  fresh24hCm: number;
}
export interface PisteDetailResponse extends PisteSummary {
  /** In the piste's `segmentIds` order. */
  segments: PisteSegmentState[];
}

// GET /api/segments/:id/series
export interface SeriesHour {
  /** That hour's `t` in weather.json. */
  t: string;
  /** Depth after this hour (fused sources). */
  depthCm: number;
  /** Model `snow` of this hour. */
  snowfallCm: number;
  /** Model `melt` of this hour. */
  meltCm: number;
  /** Depth after this hour according to each single source. */
  bySource: Record<SourceId, number>;
}
export interface SegmentSeriesResponse {
  segmentId: string;
  /** 168 entries; hours[i] = state after hour i. */
  hours: SeriesHour[];
}

// GET /api/sources?from=&to=
export interface SourceTotal {
  id: SourceId;
  snowfallTotalCm: number;
}
export interface SourcesResponse {
  sources: SourceTotal[];
  spreadCm: number;
  confidence: Confidence;
}

// GET /api/geometry (extra)
export interface SegmentFeatureProperties {
  segmentId: string;
  pisteId: string;
  pisteName: string;
  name: string;
  difficulty: Difficulty;
  altitudeTop: number;
  altitudeBottom: number;
  altitudeMid: number;
  slopeDeg: number;
  aspectDeg: number;
}
export interface SegmentFeature {
  type: "Feature";
  /** = segment id */
  id: string;
  geometry: { type: "LineString"; coordinates: [number, number][] };
  properties: SegmentFeatureProperties;
}
export interface GeometryResponse {
  type: "FeatureCollection";
  features: SegmentFeature[];
}

// GET /api/timeline (extra) — index n = instant n (0…168)
export interface TimelinePiste {
  id: string;
  depthMinCm: number[];
  depthAvgCm: number[];
  fresh24hCm: number[];
  status: PisteStatus[];
}
export interface TimelineSegment {
  id: string;
  pisteId: string;
  depthCm: number[];
  fresh24hCm: number[];
}
export interface TimelineConfidence {
  spreadCm: number;
  confidence: Confidence;
}
export interface FusedWeatherHour {
  t: string;
  temperatureC: number;
  snowfallCm: number;
  windSpeedKmh: number;
  windDirDeg: number;
  sunshine: number;
}
export interface TimelineResponse {
  start: string;
  hours: 168;
  /** Station order; arrays of 169 values. */
  pistes: TimelinePiste[];
  /** Station order; arrays of 169 values. */
  segments: TimelineSegment[];
  /** 169 entries; [n] = /api/sources over [max(0, n−24), n). */
  confidence: TimelineConfidence[];
  /** 168 fused hourly values (at the 2000 m reference). */
  weather: FusedWeatherHour[];
}

// GET /api/segments/:id/explain?at= (extra) — sums over hours 0…n−1
export interface ExplainTotals {
  /** Σ fused snowfall at 2000 m. */
  refSnowfallCm: number;
  /** Σ fused snowfall × orographic factor on hours where Tz > RAIN_T. */
  rainLossCm: number;
  /** Σ fused snowfall × (orographic factor − 1): extra (or deficit) from altitude. */
  orographicCm: number;
  /** Σ (snow after wind − snow before wind), signed. */
  windCm: number;
  /** Σ model `snow`. */
  snowfallCm: number;
  /** Σ model `melt` (before clipping at 0). */
  meltCm: number;
  /** Part of meltCm due to the sun term. */
  sunMeltCm: number;
  /** Depth lost to the × (1 − COMPACT) step. */
  compactionCm: number;
  /** Melt not applied because the depth hit 0. */
  clippedCm: number;
}
/** Identity (before rounding): initialDepthCm + snowfallCm − meltCm + clippedCm − compactionCm = depthCm. */
export interface ExplainResponse {
  segmentId: string;
  /** Instant n, ISO 8601 `…Z` (floored to the hour). */
  at: string;
  n: number;
  altitudeMid: number;
  dz: number;
  /** = −LAPSE × dz */
  tempOffsetC: number;
  /** = 1 + OROG × dz */
  orographicFactor: number;
  /** (1 − cos aspect) / 2 */
  sunExposure: number;
  initialDepthCm: number;
  depthCm: number;
  totals: ExplainTotals;
  /** Hours with Tz > RAIN_T while snowfall > 0 (precipitation fell as rain). */
  hoursRain: number;
  /** Hours where the lee multiplier changed a non-zero snow. */
  hoursLee: number;
  /** Hours where the windward multiplier changed a non-zero snow. */
  hoursWindward: number;
  /** Hours with Tz > 0 (melt > 0). */
  hoursMelting: number;
}
