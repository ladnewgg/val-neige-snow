import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import type { Difficulty } from "@/lib/contracts";
import type { PisteDef, SegmentDef, SourceDef, WeatherHour } from "@/lib/snow";

export interface StationRow {
  id: string;
  name: string;
  center: [number, number];
  start: string;
  hours: number;
}

type Db = Database.Database;
const KEY = Symbol.for("val-neige.db");
const g = globalThis as unknown as Record<symbol, Db | undefined>;

const DIFFICULTIES: readonly string[] = ["green", "blue", "red", "black"];
const HOUR_MS = 3_600_000;

type Json = Record<string, unknown>;

function fail(message: string): never {
  throw new Error(`Invalid data: ${message}`);
}
function obj(v: unknown, what: string): Json {
  if (typeof v !== "object" || v === null || Array.isArray(v)) fail(`${what} must be an object`);
  return v as Json;
}
function arr(v: unknown, what: string): unknown[] {
  if (!Array.isArray(v)) fail(`${what} must be an array`);
  return v;
}
function str(v: unknown, what: string): string {
  if (typeof v !== "string" || v === "") fail(`${what} must be a non-empty string`);
  return v;
}
function num(v: unknown, what: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) fail(`${what} must be a finite number`);
  return v;
}
function readJson(name: string): Json {
  const file = path.join(/* turbopackIgnore: true */ process.cwd(), "data", name);
  return obj(JSON.parse(fs.readFileSync(file, "utf8")), name);
}

const SCHEMA = `
CREATE TABLE station (id TEXT PRIMARY KEY, name TEXT NOT NULL, center_lon REAL NOT NULL, center_lat REAL NOT NULL, start TEXT NOT NULL, hours INTEGER NOT NULL);
CREATE TABLE sources (id TEXT PRIMARY KEY, name TEXT NOT NULL, weight REAL NOT NULL, ord INTEGER NOT NULL);
CREATE TABLE pistes (id TEXT PRIMARY KEY, name TEXT NOT NULL, difficulty TEXT NOT NULL, ord INTEGER NOT NULL);
CREATE TABLE segments (id TEXT PRIMARY KEY, piste_id TEXT NOT NULL REFERENCES pistes(id), name TEXT NOT NULL,
  altitude_top REAL NOT NULL, altitude_bottom REAL NOT NULL, slope_deg REAL NOT NULL, aspect_deg REAL NOT NULL,
  initial_depth_cm REAL NOT NULL, geometry TEXT NOT NULL, ord INTEGER NOT NULL, piste_ord INTEGER NOT NULL);
CREATE TABLE weather (source_id TEXT NOT NULL REFERENCES sources(id), hour INTEGER NOT NULL, t TEXT NOT NULL,
  temperature_c REAL NOT NULL, snowfall_cm REAL NOT NULL, wind_speed_kmh REAL NOT NULL, wind_dir_deg REAL NOT NULL,
  sunshine REAL NOT NULL, PRIMARY KEY (source_id, hour));
`;

function load(db: Db): void {
  db.exec(SCHEMA);
  const st = readJson("station.json");
  const we = readJson("weather.json");
  const id = str(st.id, "station.id");
  const name = str(st.name, "station.name");
  const center = arr(st.center, "station.center");
  if (center.length !== 2) fail("station.center must have 2 items");
  const lon = num(center[0], "center[0]");
  const lat = num(center[1], "center[1]");
  const start = str(st.start, "station.start");
  const startMs = Date.parse(start);
  if (!Number.isFinite(startMs)) fail("station.start is not a date");
  const hours = num(st.hours, "station.hours");
  if (!Number.isInteger(hours) || hours <= 0) fail("station.hours must be a positive integer");

  const sources = arr(st.sources, "station.sources").map((s, i) => {
    const o = obj(s, `sources[${i}]`);
    return { id: str(o.id, "source.id"), name: str(o.name, "source.name"), weight: num(o.weight, "source.weight") };
  });
  if (sources.length === 0) fail("no sources");
  if (new Set(sources.map((s) => s.id)).size !== sources.length) fail("duplicate source id");
  if (Math.abs(sources.reduce((a, s) => a + s.weight, 0) - 1) > 1e-9) fail("source weights must sum to 1");

  const pistes = arr(st.pistes, "station.pistes").map((p, i) => {
    const o = obj(p, `pistes[${i}]`);
    const difficulty = str(o.difficulty, "piste.difficulty");
    if (!DIFFICULTIES.includes(difficulty)) fail(`piste ${String(o.id)} has an invalid difficulty`);
    const segmentIds = arr(o.segmentIds, "piste.segmentIds").map((x) => str(x, "segmentId"));
    return { id: str(o.id, "piste.id"), name: str(o.name, "piste.name"), difficulty, segmentIds };
  });
  if (new Set(pistes.map((p) => p.id)).size !== pistes.length) fail("duplicate piste id");

  const segments = arr(st.segments, "station.segments").map((s, i) => {
    const o = obj(s, `segments[${i}]`);
    const geometry = obj(o.geometry, "segment.geometry");
    if (geometry.type !== "LineString") fail("segment geometry must be a LineString");
    const coords = arr(geometry.coordinates, "geometry.coordinates").map((c) => {
      const pair = arr(c, "coordinate");
      if (pair.length < 2) fail("coordinate needs 2 numbers");
      return [num(pair[0], "lon"), num(pair[1], "lat")];
    });
    return {
      id: str(o.id, "segment.id"),
      pisteId: str(o.pisteId, "segment.pisteId"),
      name: str(o.name, "segment.name"),
      altitudeTop: num(o.altitudeTop, "altitudeTop"),
      altitudeBottom: num(o.altitudeBottom, "altitudeBottom"),
      slopeDeg: num(o.slopeDeg, "slopeDeg"),
      aspectDeg: num(o.aspectDeg, "aspectDeg"),
      initialDepthCm: num(o.initialDepthCm, "initialDepthCm"),
      geometry: JSON.stringify({ type: "LineString", coordinates: coords }),
    };
  });
  const segById = new Map(segments.map((s) => [s.id, s]));
  if (segById.size !== segments.length) fail("duplicate segment id");
  const pisteOrd = new Map<string, number>();
  for (const p of pistes) {
    p.segmentIds.forEach((sid, k) => {
      const seg = segById.get(sid);
      if (!seg) fail(`piste ${p.id} references unknown segment ${sid}`);
      if (seg.pisteId !== p.id) fail(`segment ${sid} pisteId does not match piste ${p.id}`);
      pisteOrd.set(sid, k);
    });
  }
  for (const s of segments) if (!pisteOrd.has(s.id)) fail(`segment ${s.id} belongs to no piste list`);

  const wSources = obj(we.sources, "weather.sources");
  const weather = sources.map((s) => {
    const rows = arr(wSources[s.id], `weather.sources.${s.id}`);
    if (rows.length !== hours) fail(`source ${s.id} must have ${hours} rows`);
    return {
      id: s.id,
      rows: rows.map((r, i) => {
        const o = obj(r, `weather ${s.id}[${i}]`);
        const t = str(o.t, "weather.t");
        if (Date.parse(t) !== startMs + i * HOUR_MS) fail(`source ${s.id} row ${i} has an unexpected t`);
        return {
          t,
          temperatureC: num(o.temperatureC, "temperatureC"),
          snowfallCm: num(o.snowfallCm, "snowfallCm"),
          windSpeedKmh: num(o.windSpeedKmh, "windSpeedKmh"),
          windDirDeg: num(o.windDirDeg, "windDirDeg"),
          sunshine: num(o.sunshine, "sunshine"),
        };
      }),
    };
  });

  const insert = db.transaction(() => {
    db.prepare("INSERT INTO station VALUES (?,?,?,?,?,?)").run(id, name, lon, lat, start, hours);
    const iSrc = db.prepare("INSERT INTO sources VALUES (?,?,?,?)");
    sources.forEach((s, i) => iSrc.run(s.id, s.name, s.weight, i));
    const iPiste = db.prepare("INSERT INTO pistes VALUES (?,?,?,?)");
    pistes.forEach((p, i) => iPiste.run(p.id, p.name, p.difficulty, i));
    const iSeg = db.prepare("INSERT INTO segments VALUES (?,?,?,?,?,?,?,?,?,?,?)");
    segments.forEach((s, i) =>
      iSeg.run(s.id, s.pisteId, s.name, s.altitudeTop, s.altitudeBottom, s.slopeDeg, s.aspectDeg, s.initialDepthCm, s.geometry, i, pisteOrd.get(s.id)),
    );
    const iW = db.prepare("INSERT INTO weather VALUES (?,?,?,?,?,?,?,?)");
    for (const w of weather) {
      w.rows.forEach((r, h) => iW.run(w.id, h, r.t, r.temperatureC, r.snowfallCm, r.windSpeedKmh, r.windDirDeg, r.sunshine));
    }
  });
  insert();
}

export function getDb(): Db {
  let db = g[KEY];
  if (!db) {
    const fresh = new Database(":memory:");
    try {
      load(fresh);
    } catch (e) {
      fresh.close();
      throw e;
    }
    db = fresh;
    g[KEY] = db;
  }
  return db;
}

export function readStation(): StationRow {
  const r = getDb().prepare("SELECT id, name, center_lon, center_lat, start, hours FROM station").get() as {
    id: string; name: string; center_lon: number; center_lat: number; start: string; hours: number;
  };
  return { id: r.id, name: r.name, center: [r.center_lon, r.center_lat], start: r.start, hours: r.hours };
}

export function readSources(): SourceDef[] {
  return getDb().prepare("SELECT id, name, weight FROM sources ORDER BY ord").all() as SourceDef[];
}

export function readPistes(): PisteDef[] {
  const db = getDb();
  const pistes = db.prepare("SELECT id, name, difficulty FROM pistes ORDER BY ord").all() as {
    id: string; name: string; difficulty: Difficulty;
  }[];
  const segs = db.prepare("SELECT id, piste_id FROM segments ORDER BY piste_id, piste_ord").all() as { id: string; piste_id: string }[];
  return pistes.map((p) => ({ ...p, segmentIds: segs.filter((s) => s.piste_id === p.id).map((s) => s.id) }));
}

export function readSegments(): SegmentDef[] {
  return getDb()
    .prepare(
      `SELECT id, piste_id AS pisteId, name, altitude_top AS altitudeTop, altitude_bottom AS altitudeBottom,
       slope_deg AS slopeDeg, aspect_deg AS aspectDeg, initial_depth_cm AS initialDepthCm FROM segments ORDER BY ord`,
    )
    .all() as SegmentDef[];
}

export type LineStringGeometry = { type: "LineString"; coordinates: [number, number][] };

export function readGeometries(): Map<string, LineStringGeometry> {
  const rows = getDb().prepare("SELECT id, geometry FROM segments ORDER BY ord").all() as { id: string; geometry: string }[];
  return new Map(rows.map((r) => [r.id, JSON.parse(r.geometry) as LineStringGeometry]));
}

export function readWeather(): Record<string, WeatherHour[]> {
  const rows = getDb()
    .prepare(
      `SELECT source_id AS sourceId, t, temperature_c AS temperatureC, snowfall_cm AS snowfallCm,
       wind_speed_kmh AS windSpeedKmh, wind_dir_deg AS windDirDeg, sunshine FROM weather ORDER BY source_id, hour`,
    )
    .all() as (WeatherHour & { sourceId: string })[];
  const out: Record<string, WeatherHour[]> = {};
  for (const { sourceId, ...h } of rows) (out[sourceId] ??= []).push(h);
  return out;
}
