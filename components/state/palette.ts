import type { Difficulty, PisteStatus } from "@/lib/contracts";

/** Same hex as the @theme tokens in app/globals.css — for MapLibre paint and SVG. */
export const INK_950 = "#070c16";
export const INK_900 = "#0c1422";
export const ACCENT = "#8fd3ff";
export const SNOW = "#f4f8ff";
export const MUTED = "#9aabc2";

export const STATUS_COLOR: Record<PisteStatus, string> = {
  ok: "#3ddbb4",
  watch: "#f6b73c",
  critical: "#ff5c7a",
};

export const DIFFICULTY_COLOR: Record<Difficulty, string> = {
  green: "#3fae5a",
  blue: "#3d7ff0",
  red: "#e5484d",
  black: "#0b0d10",
};

/** Depth ramp stops [cm, hex]: snow gets whiter as it deepens. */
export const DEPTH_STOPS: [number, string][] = [
  [0, "#3b2a4a"],
  [20, "#5a3f78"],
  [40, "#2e5c8a"],
  [80, "#4fa3d9"],
  [140, "#eaf6ff"],
];

function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** Interpolated depth colour, for SVG / DOM (MapLibre uses an `interpolate` expression on DEPTH_STOPS). */
export function depthColor(cmValue: number): string {
  const stops = DEPTH_STOPS;
  if (cmValue <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [c1, h1] = stops[i];
    if (cmValue <= c1) {
      const [c0, h0] = stops[i - 1];
      const t = (cmValue - c0) / (c1 - c0);
      const a = hexToRgb(h0);
      const b = hexToRgb(h1);
      const m = a.map((x, k) => Math.round(x + (b[k] - x) * t));
      return `rgb(${m[0]} ${m[1]} ${m[2]})`;
    }
  }
  return stops[stops.length - 1][1];
}

/** Source colours for per-source lines (dataviz: distinct, not status hues). */
export const SOURCE_COLORS = ["#a78bfa", "#7dd3fc", "#f0abfc", "#cbd5e1"];
