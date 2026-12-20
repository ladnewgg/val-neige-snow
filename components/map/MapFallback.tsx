"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ACCENT, INK_950, SNOW } from "../state/palette";
import type { MapColorMode, ValNeigeData } from "../state/types";
import MapTooltip from "./MapTooltip";
import { placeHover, segmentColor, type HoverInfo } from "./mapShared";
import { buildField, contourPath, tintDataUrl, type AltSample } from "./relief";

interface Props {
  data: ValNeigeData;
  n: number;
  selectedPisteId: string | null;
  onSelectPiste: (id: string) => void;
  colorMode: MapColorMode;
  padding: { top: number; right: number; bottom: number; left: number };
}

/** Share of the visible area kept free around the pistes. */
const MARGIN = 0.08;
const M_PER_DEG_LAT = 111_320;

interface PistePlan {
  id: string;
  segs: { id: string; points: string }[];
  dot: [number, number] | null;
  chev: { x: number; y: number; angle: number } | null;
  label: { x: number; y: number; anchor: "start" | "middle" | "end"; text: string } | null;
}

type Pt = [number, number];
const LABEL_H = 14;
const CHAR_W = 6.4;

function polyLen(pts: Pt[]): number {
  return pts.reduce((t, p, i) => (i ? t + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
}

/** Point at half the length of the polyline, with the unit tangent there. */
function midpoint(pts: Pt[]): { p: Pt; t: Pt } {
  const half = polyLen(pts) / 2;
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (acc + d >= half && d > 0) {
      const f = (half - acc) / d;
      return {
        p: [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f],
        t: [(pts[i][0] - pts[i - 1][0]) / d, (pts[i][1] - pts[i - 1][1]) / d],
      };
    }
    acc += d;
  }
  return { p: pts[0], t: [0, 1] };
}

type Rect = [number, number, number, number];
const overlaps = (a: Rect, b: Rect) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** Place short labels beside the lines: perpendicular offset, inside `area`, no overlap with other labels or lines. */
function placeLabels(
  items: { id: string; name: string; pts: Pt[] }[],
  allPts: Pt[],
  area: Rect,
): Map<string, NonNullable<PistePlan["label"]>> {
  const out = new Map<string, NonNullable<PistePlan["label"]>>();
  const taken: Rect[] = [];
  const sorted = [...items].sort((a, b) => polyLen(b.pts) - polyLen(a.pts));
  for (const it of sorted) {
    const { p, t } = midpoint(it.pts);
    const nrm: Pt = [-t[1], t[0]];
    const variants = [it.name, it.name.replace(/^(?:(?:Les|Le|La)\s+|L')/i, "")];
    let done = false;
    for (const strict of [true, false]) {
    for (const text of variants) {
      const w = text.length * CHAR_W;
      for (const off of [14, 22, 32, 44]) {
        for (const side of [1, -1]) {
          const cx = p[0] + nrm[0] * off * side;
          const cy = p[1] + nrm[1] * off * side;
          const anchor: "start" | "middle" | "end" = Math.abs(nrm[0]) > 0.5 ? (nrm[0] * side > 0 ? "start" : "end") : "middle";
          const x0 = anchor === "start" ? cx : anchor === "end" ? cx - w : cx - w / 2;
          const rect: Rect = [x0 - 2, cy - LABEL_H / 2, x0 + w + 2, cy + LABEL_H / 2];
          if (rect[0] < area[0] || rect[2] > area[2] || rect[1] < area[1] || rect[3] > area[3]) continue;
          if (taken.some((r) => overlaps(r, rect))) continue;
          const grown: Rect = [rect[0] - 5, rect[1] - 5, rect[2] + 5, rect[3] + 5];
          if (strict && allPts.some((q) => q[0] > grown[0] && q[0] < grown[2] && q[1] > grown[1] && q[1] < grown[3])) continue;
          taken.push(rect);
          out.set(it.id, { x: cx, y: cy, anchor, text });
          done = true;
          break;
        }
        if (done) break;
      }
      if (done) break;
    }
      if (done) break;
    }
  }
  return out;
}

/** Plan des pistes: SVG, no WebGL. Pistes fitted into the visible area, relief derived from the segment altitudes. */
export default function MapFallback({
  data,
  n,
  selectedPisteId,
  onSelectPiste,
  colorMode,
  padding,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<HoverInfo | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const { top, right, bottom, left } = padding;
  const plan = useMemo(() => {
    const { w, h } = size;
    if (w < 10 || h < 10) return null;
    const [[minX, minY], [maxX, maxY]] = data.bounds;
    const k = Math.cos((((minY + maxY) / 2) * Math.PI) / 180);
    const dx = Math.max((maxX - minX) * k, 1e-9);
    const dy = Math.max(maxY - minY, 1e-9);
    const aw = Math.max(w - left - right, 80);
    const ah = Math.max(h - top - bottom, 80);
    const s = Math.min((aw * (1 - 2 * MARGIN)) / dx, (ah * (1 - 2 * MARGIN)) / dy);
    const ox = left + (aw - dx * s) / 2;
    const oy = top + (ah - dy * s) / 2;
    const px = (lon: number) => ox + (lon - minX) * k * s;
    const py = (lat: number) => oy + (maxY - lat) * s;

    const samples: AltSample[] = [];
    const featById = new Map(data.geometry.features.map((f) => [f.properties.segmentId, f]));
    for (const f of data.geometry.features) {
      const c = f.geometry.coordinates;
      c.forEach(([lon, lat], i) => {
        const t = c.length > 1 ? i / (c.length - 1) : 0;
        const { altitudeTop, altitudeBottom } = f.properties;
        samples.push({ x: px(lon), y: py(lat), z: altitudeTop + (altitudeBottom - altitudeTop) * t });
      });
    }
    const field = buildField(samples, w, h);
    const levels: number[] = [];
    for (let z = Math.ceil(field.min / 100) * 100; z <= field.max; z += 100) levels.push(z);
    const minor = levels.filter((z) => z % 500 !== 0).map((z) => contourPath(field, z)).join("");
    const major = levels.filter((z) => z % 500 === 0).map((z) => contourPath(field, z)).join("");

    const pistePts = new Map<string, Pt[]>();
    const pistes: PistePlan[] = data.pistes.map((p) => {
      const segs = p.segmentIds.flatMap((id) => {
        const f = featById.get(id);
        if (!f) return [];
        const pts: Pt[] = f.geometry.coordinates.map(([lon, lat]) => [px(lon), py(lat)]);
        pistePts.set(id, pts);
        return [{ id, points: pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ") }];
      });
      const first = featById.get(p.segmentIds[0])?.geometry.coordinates[0];
      const midF = featById.get(p.segmentIds[Math.floor(p.segmentIds.length / 2)]);
      let chev: PistePlan["chev"] = null;
      const mc = midF?.geometry.coordinates;
      if (mc && mc.length > 1) {
        const m = Math.floor(mc.length / 2);
        const a = mc[Math.max(0, m - 1)];
        const b = mc[Math.min(mc.length - 1, m + 1)];
        chev = {
          x: px(mc[m][0]),
          y: py(mc[m][1]),
          angle: (Math.atan2(py(b[1]) - py(a[1]), px(b[0]) - px(a[0])) * 180) / Math.PI,
        };
      }
      return { id: p.id, segs, dot: first ? [px(first[0]), py(first[1])] : null, chev, label: null };
    });

    const dense: Pt[] = [];
    for (const pts of pistePts.values()) {
      pts.forEach((q, i) => {
        dense.push(q);
        if (i) dense.push([(q[0] + pts[i - 1][0]) / 2, (q[1] + pts[i - 1][1]) / 2]);
      });
    }
    const items = data.pistes.flatMap((p) => {
      const best = p.segmentIds
        .map((id) => ({ id, pts: pistePts.get(id) }))
        .filter((x): x is { id: string; pts: Pt[] } => !!x.pts)
        .sort((a, b) => polyLen(b.pts) - polyLen(a.pts))[0];
      return best ? [{ id: p.id, name: p.name, pts: best.pts }] : [];
    });
    const labels = placeLabels(items, dense, [left + 6, top + 6, w - right - 6, h - bottom - 6]);
    for (const pl of pistes) pl.label = labels.get(pl.id) ?? null;

    return {
      pistes,
      tint: tintDataUrl(field),
      minor,
      major,
      px500: (500 / M_PER_DEG_LAT) * s,
    };
  }, [data, size, top, right, bottom, left]);

  const onMove = (e: React.PointerEvent, segmentId: string) => {
    const r = wrapRef.current?.getBoundingClientRect();
    if (!r) return;
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    setHover(placeHover(segmentId, x, y, r.width, r.height));
  };

  return (
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden bg-ink-950">
      {plan && (
        <svg aria-hidden="true" focusable="false" className="absolute inset-0 h-full w-full">
          {plan.tint && (
            <image href={plan.tint} x={0} y={0} width={size.w} height={size.h} preserveAspectRatio="none" />
          )}
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={plan.minor} stroke="rgb(186 210 240 / 0.07)" strokeWidth={1} />
            <path d={plan.major} stroke="rgb(186 210 240 / 0.14)" strokeWidth={1} />
          </g>
          {plan.pistes.map((p) => {
            const selected = p.id === selectedPisteId;
            const dim = selectedPisteId !== null && !selected;
            return (
              <g key={p.id} opacity={dim ? 0.35 : 1} style={{ transition: "opacity 200ms" }}>
                {p.segs.map((l) => (
                  <g key={l.id} fill="none" strokeLinecap="round" strokeLinejoin="round">
                    {selected && (
                      <polyline points={l.points} stroke={ACCENT} strokeOpacity="0.55" strokeWidth={14} />
                    )}
                    <polyline points={l.points} stroke={INK_950} strokeWidth={selected ? 11 : 9} />
                    <polyline
                      points={l.points}
                      stroke={segmentColor(data, l.id, n, colorMode)}
                      strokeWidth={selected ? 6.5 : 5}
                      style={{ transition: "stroke 200ms" }}
                    />
                  </g>
                ))}
                {p.chev && (
                  <path
                    d="M-2.5 -3.5 L2 0 L-2.5 3.5"
                    transform={`translate(${p.chev.x.toFixed(1)} ${p.chev.y.toFixed(1)}) rotate(${p.chev.angle.toFixed(1)})`}
                    fill="none"
                    stroke={INK_950}
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {p.label && (
                  <text
                    x={p.label.x}
                    y={p.label.y}
                    textAnchor={p.label.anchor}
                    dominantBaseline="central"
                    fontSize={12}
                    fontWeight={500}
                    fill="#e9eff7"
                    stroke={INK_950}
                    strokeWidth={3}
                    strokeLinejoin="round"
                    paintOrder="stroke"
                  >
                    {p.label.text}
                  </text>
                )}
                {p.dot && (
                  <circle cx={p.dot[0]} cy={p.dot[1]} r={3.6} fill={SNOW} stroke={INK_950} strokeWidth={1.6} />
                )}
                {p.segs.map((l) => (
                  <polyline
                    key={`hit-${l.id}`}
                    points={l.points}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={22}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pointerEvents="stroke"
                    className="cursor-pointer"
                    onPointerMove={(e) => onMove(e, l.id)}
                    onPointerLeave={() => setHover(null)}
                    onClick={() => onSelectPiste(p.id)}
                  />
                ))}
              </g>
            );
          })}
        </svg>
      )}
      <MapTooltip hover={hover} data={data} n={n} />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute flex items-end gap-3 text-[11px] text-faint"
        style={{ bottom: bottom + 8, right: right + 12 }}
      >
        <p className="mr-1">Vue simplifiée — relief 3D indisponible</p>
        {plan && (
          <div className="flex flex-col items-start gap-1">
            <span className="tabular">500 m</span>
            <svg width={Math.max(plan.px500, 8)} height="6" className="overflow-visible">
              <path d={`M0 0V6H${Math.max(plan.px500, 8)}V0`} fill="none" stroke="currentColor" strokeWidth="1.2" />
            </svg>
          </div>
        )}
        <div className="flex flex-col items-center gap-0.5 text-muted">
          <svg width="10" height="12" viewBox="0 0 10 12">
            <path d="M5 0.5 L9 11 L5 8.5 L1 11 Z" fill="currentColor" />
          </svg>
          <span>N</span>
        </div>
      </div>
    </div>
  );
}
