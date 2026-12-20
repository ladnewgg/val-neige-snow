"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SegmentSeriesResponse } from "@/lib/contracts";
import { fetchSeries } from "./api";
import { cm, fr, formatShortDay, dayTicks } from "../state/format";
import { ACCENT, MUTED, SNOW, SOURCE_COLORS } from "../state/palette";
import { HOURS, type SegmentInfo, type ValNeigeData } from "../state/types";

const H = 204;
const M = { top: 12, right: 46, bottom: 24, left: 34 };

type SeriesState =
  | { id: string; status: "error" }
  | { id: string; status: "ready"; series: SegmentSeriesResponse };

interface Props {
  data: ValNeigeData;
  segment: SegmentInfo;
  n: number;
  onSeek: (n: number) => void;
  /** Reports the per-source depths at n (for SourceCompare) once the series is loaded. */
  onSeries?: (series: SegmentSeriesResponse | null) => void;
}

export default function DepthChart({ data, segment, n, onSeek, onSeries }: Props) {
  const { sources, start } = data.station;
  const [state, setState] = useState<SeriesState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [hover, setHover] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(400);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.max(240, el.clientWidth)));
    setWidth(Math.max(240, el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let alive = true; // fetchSeries is cached/shared: "abort" = ignore the result
    fetchSeries(segment.id).then(
      (series) => {
        if (!alive) return;
        setState({ id: segment.id, status: "ready", series });
        onSeries?.(series);
      },
      () => alive && setState({ id: segment.id, status: "error" }),
    );
    return () => {
      alive = false;
      onSeries?.(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segment.id, attempt]);

  const current = state && state.id === segment.id ? state : null; // null = loading
  const series = current?.status === "ready" ? current.series : null;
  const innerW = width - M.left - M.right;
  const innerH = H - M.top - M.bottom;

  const geo = useMemo(() => {
    if (!series) return null;
    const val = (id: string, i: number) =>
      i === 0 ? segment.depthCm[0] : series.hours[i - 1].bySource[id];
    const lo: number[] = [];
    const hi: number[] = [];
    let ymax = 50;
    for (let i = 0; i <= HOURS; i++) {
      let a = Infinity;
      let b = -Infinity;
      for (const s of sources) {
        const v = val(s.id, i);
        a = Math.min(a, v);
        b = Math.max(b, v);
      }
      lo.push(a);
      hi.push(b);
      ymax = Math.max(ymax, b, segment.depthCm[i]);
    }
    ymax = Math.ceil(ymax / 50) * 50;
    return { val, lo, hi, ymax };
  }, [series, segment, sources]);

  const x = useCallback((i: number) => M.left + (i / HOURS) * innerW, [innerW]);
  const ticks = useMemo(() => dayTicks(start, HOURS), [start]);

  const seekFromEvent = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left - M.left) / innerW) * HOURS);
    onSeek(Math.max(0, Math.min(HOURS, i)));
  };

  if (current?.status === "error") {
    return (
      <div
        className="flex items-center justify-between gap-3 rounded-[var(--radius-row)] bg-ink-850 px-3 text-sm text-muted"
        style={{ height: H }}
      >
        <span>La courbe n’a pas pu être chargée.</span>
        <button
          type="button"
          onClick={() => {
            setState(null);
            setAttempt((a) => a + 1);
          }}
          className="h-10 rounded-[var(--radius-row)] bg-ink-700 px-3 font-medium text-text hover:bg-ink-800"
        >
          Réessayer
        </button>
      </div>
    );
  }

  const y = (v: number) => M.top + innerH - (v / (geo?.ymax ?? 50)) * innerH;
  const dims = (s: (typeof sources)[number], k: number) => ({
    color: SOURCE_COLORS[k % SOURCE_COLORS.length],
    opacity: hover === null ? 0.7 : hover === s.id ? 1 : 0.15,
  });

  let body: React.ReactNode = null;
  let label = "Courbe de hauteur en cours de chargement";
  if (geo) {
    const bandPath =
      geo.hi.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("") +
      geo.lo
        .map((_, k) => {
          const i = HOURS - k;
          return `L${x(i).toFixed(1)} ${y(geo.lo[i]).toFixed(1)}`;
        })
        .join("") +
      "Z";
    const line = (f: (i: number) => number) =>
      Array.from({ length: HOURS + 1 }, (_, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(f(i)).toFixed(1)}`).join("");
    const yTicks: number[] = [];
    for (let v = 0; v <= geo.ymax; v += 50) yTicks.push(v);
    const cur = segment.depthCm[n];
    const cx = x(n);
    const flip = cx > M.left + innerW * 0.75;
    const all = segment.depthCm;
    label = `Hauteur du tronçon ${segment.name} : ${Math.round(cur)} cm à l'instant choisi, de ${Math.round(Math.min(...all))} à ${Math.round(Math.max(...all))} cm sur la semaine ; écart entre modèles ${fr(geo.hi[n] - geo.lo[n])} cm`;
    body = (
      <>
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={M.left} x2={width - M.right} y1={y(v)} y2={y(v)} stroke="rgb(186 210 240 / 0.08)" />
            <text x={M.left - 6} y={y(v) + 3.5} textAnchor="end" fontSize="10.5" fill={MUTED} className="tabular">
              {v}
            </text>
          </g>
        ))}
        {[20, 40].map((v) => (
          <g key={v}>
            <line x1={M.left} x2={width - M.right} y1={y(v)} y2={y(v)} stroke={MUTED} strokeOpacity="0.45" strokeDasharray="3 4" />
            <text x={width - M.right + 4} y={y(v) + 3.5} fontSize="10" fill={MUTED} className="tabular">
              {v} cm
            </text>
          </g>
        ))}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={M.top + innerH} y2={M.top + innerH + 4} stroke={MUTED} strokeOpacity="0.5" />
            <text x={x(t)} y={H - 6} textAnchor="middle" fontSize="10.5" fill={MUTED}>
              {formatShortDay(start, t)}
            </text>
          </g>
        ))}
        <path d={bandPath} fill={ACCENT} fillOpacity="0.18" />
        {sources.map((s, k) => {
          const d = dims(s, k);
          return (
            <path
              key={s.id}
              d={line((i) => geo.val(s.id, i))}
              fill="none"
              stroke={d.color}
              strokeOpacity={d.opacity}
              strokeWidth={hover === s.id ? 1.75 : 1}
              strokeLinejoin="round"
            />
          );
        })}
        <path
          d={line((i) => all[i])}
          fill="none"
          stroke={SNOW}
          strokeOpacity={hover === null || hover === "fusion" ? 1 : 0.35}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <line x1={cx} x2={cx} y1={M.top} y2={M.top + innerH} stroke={ACCENT} strokeWidth="1.5" />
        <circle cx={cx} cy={y(cur)} r="4.5" fill={SNOW} stroke={ACCENT} strokeWidth="2" />
        {(() => {
          const txt = cm(cur);
          const w = txt.length * 6.8 + 12;
          const ty = Math.max(M.top + 9, Math.min(M.top + innerH - 9, y(cur) - 14));
          const tx = flip ? cx - 10 - w : cx + 10;
          return (
            <g>
              <rect x={tx} y={ty - 9} width={w} height={18} rx="4" fill="#0c1422" />
              <text x={tx + w / 2} y={ty + 4} textAnchor="middle" fontSize="11.5" fontWeight="600" fill={SNOW} className="tabular">
                {txt}
              </text>
            </g>
          );
        })()}
      </>
    );
  }

  return (
    <div>
      <div ref={wrapRef} style={{ height: H }} className="relative w-full">
        {!geo ? (
          <div className="h-full w-full animate-pulse rounded-[var(--radius-row)] bg-ink-850" aria-hidden="true" />
        ) : (
          <svg
            role="img"
            aria-label={label}
            width={width}
            height={H}
            className="block cursor-ew-resize select-none"
            style={{ touchAction: "pan-y" }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              seekFromEvent(e);
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) seekFromEvent(e);
            }}
          >
            {body}
          </svg>
        )}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-1 gap-y-1">
        <Chip id="fusion" label="Fusion" color={SNOW} thick active={hover} setHover={setHover} />
        {sources.map((s, k) => (
          <Chip
            key={s.id}
            id={s.id}
            label={`${s.name} ${Math.round(s.weight * 100)} %`}
            color={SOURCE_COLORS[k % SOURCE_COLORS.length]}
            active={hover}
            setHover={setHover}
          />
        ))}
      </ul>
    </div>
  );
}

function Chip({
  id,
  label,
  color,
  thick,
  active,
  setHover,
}: {
  id: string;
  label: string;
  color: string;
  thick?: boolean;
  active: string | null;
  setHover: (id: string | null) => void;
}) {
  return (
    <li>
      <span
        onPointerEnter={() => setHover(id)}
        onPointerLeave={() => setHover(null)}
        className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2 text-xs transition-colors ${
          active === id ? "bg-ink-700 text-text" : "text-muted"
        }`}
      >
        <span aria-hidden="true" className="block w-4 rounded-full" style={{ height: thick ? 2 : 1.5, background: color }} />
        {label}
      </span>
    </li>
  );
}
