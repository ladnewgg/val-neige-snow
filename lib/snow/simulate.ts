import {
  COMPACT, DDF, FRESH_WINDOW_H, LAPSE, LEE_MAX, OROG, RAIN_T, SECTOR, SUN_K, WIND_K, WIND_MIN, WINDWARD_MIN, Z_REF,
} from "./constants";
import { angularGap } from "./fusion";
import type { HourStep, SegmentDef, SegmentGeo, SegmentRun, WeatherHour } from "./types";

/** Step 2. */
export function segmentGeo(segment: SegmentDef): SegmentGeo {
  const altitudeMid = (segment.altitudeTop + segment.altitudeBottom) / 2;
  const dz = altitudeMid - Z_REF;
  return {
    altitudeMid,
    dz,
    tempOffsetC: -LAPSE * dz,
    orographicFactor: 1 + OROG * dz,
    sunExposure: (1 - Math.cos((segment.aspectDeg * Math.PI) / 180)) / 2,
  };
}

/** Step 3 over every hour of `weather`, starting at initialDepthCm. */
export function simulateSegment(segment: SegmentDef, weather: WeatherHour[]): SegmentRun {
  const geo = segmentGeo(segment);
  const hours = weather.length;
  const depthCm: number[] = [segment.initialDepthCm];
  const steps: HourStep[] = [];
  let depth = segment.initialDepthCm;

  for (let i = 0; i < hours; i++) {
    const w = weather[i];
    const tz = w.temperatureC - LAPSE * geo.dz;
    const rain = tz > RAIN_T;
    const snowBeforeWindCm = rain ? 0 : Math.max(0, w.snowfallCm * (1 + OROG * geo.dz));
    let snow = snowBeforeWindCm;
    let wind: "lee" | "windward" | null = null;
    if (w.windSpeedKmh >= WIND_MIN) {
      const excess = w.windSpeedKmh - WIND_MIN;
      const lee = (w.windDirDeg + 180) % 360;
      if (angularGap(segment.aspectDeg, lee) <= SECTOR) {
        snow *= Math.min(LEE_MAX, 1 + WIND_K * excess);
        wind = "lee";
      } else if (angularGap(segment.aspectDeg, w.windDirDeg) <= SECTOR) {
        snow *= Math.max(WINDWARD_MIN, 1 - WIND_K * excess);
        wind = "windward";
      }
    }
    let meltCm = 0;
    let sunMeltCm = 0;
    if (tz > 0) {
      meltCm = DDF * tz * (1 + SUN_K * w.sunshine * geo.sunExposure);
      sunMeltCm = DDF * tz * SUN_K * w.sunshine * geo.sunExposure;
    }
    const raw = depth + snow - meltCm;
    const clippedCm = raw < 0 ? -raw : 0;
    const pre = Math.max(0, raw);
    const compactionCm = pre * COMPACT;
    depth = pre * (1 - COMPACT);
    depthCm.push(depth);
    steps.push({
      tz, refSnowfallCm: w.snowfallCm, rain, snowBeforeWindCm, wind, snowCm: snow,
      meltCm, sunMeltCm, clippedCm, compactionCm, depthCm: depth,
    });
  }

  const fresh24hCm: number[] = [0];
  for (let n = 1; n <= hours; n++) {
    let sum = 0;
    for (let i = Math.max(0, n - FRESH_WINDOW_H); i < n; i++) sum += steps[i].snowCm;
    fresh24hCm.push(sum);
  }
  return { segmentId: segment.id, depthCm, steps, fresh24hCm };
}
