import type { SourceDef, WeatherHour } from "./types";

/** Shortest angular gap between two bearings, in [0, 180]. */
export function angularGap(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Step 1: hour-by-hour weighted mean; windDirDeg of the largest weight (tie → first in `sources`). */
export function fuseWeather(sources: SourceDef[], weather: Record<string, WeatherHour[]>): WeatherHour[] {
  if (sources.length === 0) throw new Error("fuseWeather: no sources");
  const rows = sources.map((s) => {
    const r = weather[s.id];
    if (!r || r.length === 0) throw new Error(`fuseWeather: no weather rows for source "${s.id}"`);
    return r;
  });
  const hours = rows[0].length;
  for (let k = 1; k < rows.length; k++) {
    if (rows[k].length !== hours) {
      throw new Error(`fuseWeather: source "${sources[k].id}" has ${rows[k].length} rows, expected ${hours}`);
    }
  }
  let dominant = 0;
  for (let k = 1; k < sources.length; k++) {
    if (sources[k].weight > sources[dominant].weight) dominant = k;
  }
  const out: WeatherHour[] = [];
  for (let i = 0; i < hours; i++) {
    let temperatureC = 0;
    let snowfallCm = 0;
    let windSpeedKmh = 0;
    let sunshine = 0;
    for (let k = 0; k < sources.length; k++) {
      const w = sources[k].weight;
      const row = rows[k][i];
      temperatureC += w * row.temperatureC;
      snowfallCm += w * row.snowfallCm;
      windSpeedKmh += w * row.windSpeedKmh;
      sunshine += w * row.sunshine;
    }
    out.push({
      t: rows[0][i].t,
      temperatureC,
      snowfallCm,
      windSpeedKmh,
      windDirDeg: rows[dominant][i].windDirDeg,
      sunshine,
    });
  }
  return out;
}
