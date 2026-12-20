/** Domain types of the pure snow model (no I/O, nothing rounded). */
import type { Confidence, Difficulty, PisteStatus } from "../contracts";

export interface WeatherHour {
  t: string;
  temperatureC: number;
  snowfallCm: number;
  windSpeedKmh: number;
  windDirDeg: number;
  sunshine: number;
}

export interface SourceDef {
  id: string;
  name: string;
  weight: number;
}

export interface SegmentDef {
  id: string;
  pisteId: string;
  name: string;
  altitudeTop: number;
  altitudeBottom: number;
  slopeDeg: number;
  aspectDeg: number;
  initialDepthCm: number;
}

export interface PisteDef {
  id: string;
  name: string;
  difficulty: Difficulty;
  /** Segment ids in piste order. */
  segmentIds: string[];
}

export interface ModelInput {
  start: string;
  /** 168 */
  hours: number;
  /** Station order (tie-break for the wind direction). */
  sources: SourceDef[];
  /** Station order. */
  pistes: PisteDef[];
  /** Station order. */
  segments: SegmentDef[];
  /** hours rows per source id, hour order. */
  weather: Record<string, WeatherHour[]>;
}

/** Static per-segment factors (step 2). */
export interface SegmentGeo {
  altitudeMid: number;
  dz: number;
  /** −LAPSE × dz */
  tempOffsetC: number;
  /** 1 + OROG × dz */
  orographicFactor: number;
  /** (1 − cos(aspectDeg)) / 2 */
  sunExposure: number;
}

/** One simulated hour i (step 3); `depthCm` is the depth after hour i. */
export interface HourStep {
  tz: number;
  /** Weather snowfallCm of the hour (at 2000 m). */
  refSnowfallCm: number;
  /** Tz > RAIN_T */
  rain: boolean;
  /** Snow after the rain/orographic rule, before wind. */
  snowBeforeWindCm: number;
  /** Which wind rule applied (wind ≥ WIND_MIN and in sector), else null. */
  wind: "lee" | "windward" | null;
  /** Model `snow`. */
  snowCm: number;
  /** Model `melt` (0 if Tz ≤ 0). */
  meltCm: number;
  /** DDF × Tz × SUN_K × sunshine × sunExposure if Tz > 0, else 0. */
  sunMeltCm: number;
  /** max(0, −(depthBefore + snow − melt)): melt not applied because depth hit 0. */
  clippedCm: number;
  /** max(0, depthBefore + snow − melt) × COMPACT */
  compactionCm: number;
  depthCm: number;
}

export interface SegmentRun {
  segmentId: string;
  /** 169 values; [0] = initialDepthCm, [n] = depth after hour n−1. */
  depthCm: number[];
  /** 168 steps. */
  steps: HourStep[];
  /** 169 values; [n] = Σ snowCm over hours max(0, n−24)…n−1 ([0] = 0). */
  fresh24hCm: number[];
}

export interface PisteState {
  depthMinCm: number;
  depthAvgCm: number;
  fresh24hCm: number;
  status: PisteStatus;
}

export interface SourcesWindow {
  /** Station order. */
  sources: { id: string; snowfallTotalCm: number }[];
  spreadCm: number;
  confidence: Confidence;
}

export interface ExplainResult {
  n: number;
  geo: SegmentGeo;
  initialDepthCm: number;
  depthCm: number;
  totals: {
    refSnowfallCm: number;
    rainLossCm: number;
    orographicCm: number;
    windCm: number;
    snowfallCm: number;
    meltCm: number;
    sunMeltCm: number;
    compactionCm: number;
    clippedCm: number;
  };
  hoursRain: number;
  hoursLee: number;
  hoursWindward: number;
  hoursMelting: number;
}

export interface SegmentModel {
  def: SegmentDef;
  geo: SegmentGeo;
  /** Run on the fused weather. */
  run: SegmentRun;
  /** Run on each single source (weight 1, its own wind direction). */
  bySource: Record<string, SegmentRun>;
}

export interface ModelResult {
  input: ModelInput;
  /** 168 fused hours. */
  fused: WeatherHour[];
  /** Keyed by segment id; iteration follows station order. */
  segments: Map<string, SegmentModel>;
  /** Keyed by piste id; [n] for n = 0…168. Iteration follows station order. */
  pistes: Map<string, PisteState[]>;
  /** 169 entries; [n] = sources window [max(0, n−24), n). */
  confidence: SourcesWindow[];
}
