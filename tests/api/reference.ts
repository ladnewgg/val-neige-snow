/**
 * Reference snow model, written from the spec only (unrounded).
 * Built from data/*.json; shares no code with the application.
 */
import fs from "node:fs";
import path from "node:path";

const Z_REF = 2000;
const LAPSE = 0.0065;
const OROG = 0.0008;
const RAIN_T = 1.0;
const WIND_MIN = 20;
const WIND_K = 0.01;
const LEE_MAX = 1.5;
const WINDWARD_MIN = 0.5;
const SECTOR = 60;
const DDF = 0.06;
const SUN_K = 0.8;
const COMPACT = 0.0015;

export const N_HOURS = 168;

interface RawSegment {
  id: string;
  pisteId: string;
  name: string;
  altitudeTop: number;
  altitudeBottom: number;
  aspectDeg: number;
  initialDepthCm: number;
  geometry: { type: string; coordinates: [number, number][] };
}
interface RawPiste {
  id: string;
  name: string;
  difficulty: string;
  segmentIds: string[];
}
interface RawSource {
  id: string;
  name: string;
  weight: number;
}
export interface RawStation {
  id: string;
  name: string;
  center: [number, number];
  start: string;
  hours: number;
  sources: RawSource[];
  pistes: RawPiste[];
  segments: RawSegment[];
}
interface WeatherRow {
  t: string;
  temperatureC: number;
  snowfallCm: number;
  windSpeedKmh: number;
  windDirDeg: number;
  sunshine: number;
}

export type RefStatus = "ok" | "watch" | "critical";
export type RefConfidence = "high" | "medium" | "low";

export interface SegmentRef {
  id: string;
  pisteId: string;
  name: string;
  altitudeMid: number;
  aspectDeg: number;
  initialDepthCm: number;
  depth: number[]; // 169
  snow: number[]; // 168
  melt: number[]; // 168
  fresh: number[]; // 169
  bySource: Record<string, number[]>; // 169 each
}
export interface PisteRef {
  id: string;
  name: string;
  difficulty: string;
  segmentIds: string[];
  depthMin: number[];
  depthAvg: number[];
  fresh24h: number[];
  status: RefStatus[];
}

const readJson = <T>(file: string): T =>
  JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", file), "utf8")) as T;

export const station = readJson<RawStation>("station.json");
const weather = readJson<{ sources: Record<string, WeatherRow[]> }>("weather.json");

/** Shortest angular gap, 0..180. */
const gap = (a: number, b: number): number => {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
};

const topSource = station.sources.reduce((a, b) => (b.weight > a.weight ? b : a));

function fuse(): WeatherRow[] {
  const rows: WeatherRow[] = [];
  for (let i = 0; i < N_HOURS; i++) {
    const acc = { temperatureC: 0, snowfallCm: 0, windSpeedKmh: 0, sunshine: 0 };
    for (const s of station.sources) {
      const w = weather.sources[s.id][i];
      acc.temperatureC += s.weight * w.temperatureC;
      acc.snowfallCm += s.weight * w.snowfallCm;
      acc.windSpeedKmh += s.weight * w.windSpeedKmh;
      acc.sunshine += s.weight * w.sunshine;
    }
    rows.push({
      t: weather.sources[topSource.id][i].t,
      ...acc,
      windDirDeg: weather.sources[topSource.id][i].windDirDeg,
    });
  }
  return rows;
}

export const fusedWeather = fuse();

function simulate(seg: RawSegment, rows: WeatherRow[]) {
  const z = (seg.altitudeTop + seg.altitudeBottom) / 2;
  const dz = z - Z_REF;
  const sunExposure = (1 - Math.cos((seg.aspectDeg * Math.PI) / 180)) / 2;
  const depth = [seg.initialDepthCm];
  const snowArr: number[] = [];
  const meltArr: number[] = [];
  let d = seg.initialDepthCm;
  for (let i = 0; i < N_HOURS; i++) {
    const w = rows[i];
    const tz = w.temperatureC - LAPSE * dz;
    let snow = tz > RAIN_T ? 0 : Math.max(0, w.snowfallCm * (1 + OROG * dz));
    if (w.windSpeedKmh >= WIND_MIN) {
      const excess = w.windSpeedKmh - WIND_MIN;
      const lee = (w.windDirDeg + 180) % 360;
      if (gap(seg.aspectDeg, lee) <= SECTOR) snow *= Math.min(LEE_MAX, 1 + WIND_K * excess);
      else if (gap(seg.aspectDeg, w.windDirDeg) <= SECTOR)
        snow *= Math.max(WINDWARD_MIN, 1 - WIND_K * excess);
    }
    const melt = tz > 0 ? DDF * tz * (1 + SUN_K * w.sunshine * sunExposure) : 0;
    d = Math.max(0, d + snow - melt) * (1 - COMPACT);
    snowArr.push(snow);
    meltArr.push(melt);
    depth.push(d);
  }
  return { depth, snow: snowArr, melt: meltArr, altitudeMid: z };
}

/** Per-source rows: weight 1, the source's own wind direction. */
const singleRows = (id: string): WeatherRow[] => weather.sources[id].slice(0, N_HOURS);

export const segments: SegmentRef[] = station.segments.map((seg) => {
  const main = simulate(seg, fusedWeather);
  const fresh = [0];
  for (let n = 1; n <= N_HOURS; n++) {
    let s = 0;
    for (let h = Math.max(0, n - 24); h < n; h++) s += main.snow[h];
    fresh.push(s);
  }
  const bySource: Record<string, number[]> = {};
  for (const s of station.sources) bySource[s.id] = simulate(seg, singleRows(s.id)).depth;
  return {
    id: seg.id,
    pisteId: seg.pisteId,
    name: seg.name,
    altitudeMid: main.altitudeMid,
    aspectDeg: seg.aspectDeg,
    initialDepthCm: seg.initialDepthCm,
    depth: main.depth,
    snow: main.snow,
    melt: main.melt,
    fresh,
    bySource,
  };
});

export const segmentById = (id: string): SegmentRef => {
  const s = segments.find((x) => x.id === id);
  if (!s) throw new Error(`unknown segment ${id}`);
  return s;
};

const statusOf = (depthMin: number): RefStatus =>
  depthMin >= 40 ? "ok" : depthMin >= 20 ? "watch" : "critical";

export const pistes: PisteRef[] = station.pistes.map((p) => {
  const segs = p.segmentIds.map(segmentById);
  const depthMin: number[] = [];
  const depthAvg: number[] = [];
  const fresh24h: number[] = [];
  const status: RefStatus[] = [];
  for (let n = 0; n <= N_HOURS; n++) {
    const ds = segs.map((s) => s.depth[n]);
    const m = Math.min(...ds);
    depthMin.push(m);
    depthAvg.push(ds.reduce((a, b) => a + b, 0) / ds.length);
    fresh24h.push(segs.reduce((a, s) => a + s.fresh[n], 0) / segs.length);
    status.push(statusOf(m));
  }
  return {
    id: p.id,
    name: p.name,
    difficulty: p.difficulty,
    segmentIds: p.segmentIds,
    depthMin,
    depthAvg,
    fresh24h,
    status,
  };
});

/** Sources over hour indexes [from, to) (0..168). */
export function sourcesWindow(from: number, to: number) {
  const totals = station.sources.map((s) => {
    let sum = 0;
    for (let i = from; i < to; i++) sum += weather.sources[s.id][i].snowfallCm;
    return { id: s.id, snowfallTotalCm: sum };
  });
  const v = totals.map((x) => x.snowfallTotalCm);
  const spreadCm = Math.max(...v) - Math.min(...v);
  const confidence: RefConfidence =
    spreadCm <= 5 ? "high" : spreadCm <= 15 ? "medium" : "low";
  return { sources: totals, spreadCm, confidence };
}

/** Instant n -> ISO `…Z` without milliseconds. */
export const isoAt = (n: number): string =>
  new Date(Date.parse(station.start) + n * 3_600_000).toISOString().replace(".000Z", "Z");
