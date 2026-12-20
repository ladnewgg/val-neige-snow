import { DEPTH_STOPS, STATUS_COLOR } from "../state/palette";
import type { MapColorMode, ValNeigeData } from "../state/types";

type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function rgbToHex([r, g, b]: Rgb): string {
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Interpolated depth colour as #rrggbb (MapLibre-safe, same ramp as depthColor). */
export function depthHex(cmValue: number): string {
  const stops = DEPTH_STOPS;
  if (cmValue <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [c1, h1] = stops[i];
    if (cmValue <= c1) {
      const [c0, h0] = stops[i - 1];
      const t = (cmValue - c0) / (c1 - c0);
      const a = hexToRgb(h0);
      const b = hexToRgb(h1);
      return rgbToHex([0, 1, 2].map((k) => Math.round(a[k] + (b[k] - a[k]) * t)) as Rgb);
    }
  }
  return stops[stops.length - 1][1];
}

/** Colour of a segment at instant n, identical on the 3D map and the SVG fallback. */
export function segmentColor(
  data: ValNeigeData,
  segmentId: string,
  n: number,
  mode: MapColorMode,
): string {
  const seg = data.segmentsById.get(segmentId);
  if (!seg) return "#5b6c85";
  if (mode === "depth") return depthHex(seg.depthCm[n] ?? 0);
  const piste = data.pistesById.get(seg.pisteId);
  return STATUS_COLOR[piste?.status[n] ?? "critical"];
}

type Bounds = [[number, number], [number, number]];

/** Bounds of the segments of one piste. */
export function pisteBounds(data: ValNeigeData, pisteId: string): Bounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const f of data.geometry.features) {
    if (f.properties.pisteId !== pisteId) continue;
    for (const [x, y] of f.geometry.coordinates) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  return Number.isFinite(minX) ? [[minX, minY], [maxX, maxY]] : null;
}

/**
 * Camera bearing. Pistes radiate downhill in every direction (dome), so no bearing shows all of
 * them face-on. We put the camera on the low side looking up-slope and pick the bearing that
 * minimises the length-weighted squared angle between the view direction and each piste's
 * up-slope vector (top = first vertex of its first segment, flipped if altitudes say otherwise).
 */
export function uphillBearing(data: ValNeigeData): number {
  const k = Math.cos((data.station.center[1] * Math.PI) / 180);
  const ups: { az: number; w: number }[] = [];
  for (const p of data.pistes) {
    const first = data.geometry.features.find((f) => f.properties.segmentId === p.segmentIds[0]);
    const last = data.geometry.features.find(
      (f) => f.properties.segmentId === p.segmentIds[p.segmentIds.length - 1],
    );
    if (!first || !last) continue;
    const a = first.geometry.coordinates[0];
    const lc = last.geometry.coordinates;
    const b = lc[lc.length - 1];
    let de = (b[0] - a[0]) * k; // first vertex -> last vertex (east, north)
    let dn = b[1] - a[1];
    if (first.properties.altitudeTop < last.properties.altitudeBottom) {
      de = -de;
      dn = -dn;
    }
    // (de, dn) is now the downhill vector; up-slope azimuth is its opposite.
    const len = Math.hypot(de, dn);
    if (len < 1e-9) continue;
    ups.push({ az: (Math.atan2(-de, -dn) * 180) / Math.PI, w: len });
  }
  if (ups.length === 0) return 0;
  let best = 0;
  let bestCost = Infinity;
  for (let b = 0; b < 360; b += 2) {
    let cost = 0;
    for (const u of ups) {
      const d = Math.abs(((u.az - b + 540) % 360) - 180);
      cost += u.w * d * d;
    }
    if (cost < bestCost) {
      bestCost = cost;
      best = b;
    }
  }
  return best;
}

export interface HoverInfo {
  segmentId: string;
  x: number;
  y: number;
  flipX: boolean;
  flipY: boolean;
}

const TIP_W = 240;
const TIP_H = 112;
const TIP_GAP = 14;

/** Tooltip anchor kept inside the w x h box (MapTooltip adds the 14 px offset itself). */
export function placeHover(segmentId: string, x: number, y: number, w: number, h: number): HoverInfo {
  let left = x + TIP_GAP;
  if (left + TIP_W > w - 8) left = Math.max(8, x - TIP_GAP - TIP_W);
  let topPos = y + TIP_GAP;
  if (topPos + TIP_H > h - 8) topPos = Math.max(8, y - TIP_GAP - TIP_H);
  return { segmentId, x: left - TIP_GAP, y: topPos - TIP_GAP, flipX: false, flipY: false };
}

const EARTH_M = 40_075_016;
const M_PER_DEG = 111_320;

/**
 * Camera (centre, zoom) that fits the pistes (or one piste) in an aw x ah px area at the given
 * pitch / bearing. Ground extent is measured in the view frame; depth is foreshortened by cos(pitch).
 */
export function frameFor(
  data: ValNeigeData,
  pisteId: string | null,
  aw: number,
  ah: number,
  pitch: number,
  bearing: number,
): { center: [number, number]; zoom: number } {
  const lat0 = data.station.center[1];
  const lon0 = data.station.center[0];
  const kx = M_PER_DEG * Math.cos((lat0 * Math.PI) / 180);
  const b = (bearing * Math.PI) / 180;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const f of data.geometry.features) {
    if (pisteId && f.properties.pisteId !== pisteId) continue;
    for (const [lon, lat] of f.geometry.coordinates) {
      const e = (lon - lon0) * kx;
      const n = (lat - lat0) * M_PER_DEG;
      const u = e * Math.cos(b) - n * Math.sin(b);
      const v = e * Math.sin(b) + n * Math.cos(b);
      u0 = Math.min(u0, u); u1 = Math.max(u1, u);
      v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
  }
  if (!Number.isFinite(u0)) return { center: data.station.center, zoom: 12.5 };
  const gw = Math.max(u1 - u0, 60);
  const gd = Math.max(v1 - v0, 60);
  const fit = 0.8;
  const pxPerM = Math.min((aw * fit) / gw, (ah * fit) / (gd * Math.cos((pitch * Math.PI) / 180)));
  const zoom = Math.min(16, Math.max(9, Math.log2((pxPerM * EARTH_M * Math.cos((lat0 * Math.PI) / 180)) / 512)));
  const uc = (u0 + u1) / 2;
  const vc = (v0 + v1) / 2;
  const e = uc * Math.cos(b) + vc * Math.sin(b);
  const n = -uc * Math.sin(b) + vc * Math.cos(b);
  return { center: [lon0 + e / kx, lat0 + n / M_PER_DEG], zoom };
}
