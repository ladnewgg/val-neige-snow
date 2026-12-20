"use client";

import { useMemo } from "react";
import { compass, cm, meters } from "../state/format";
import { depthColor } from "../state/palette";
import type { SegmentInfo } from "../state/types";


interface Props {
  segments: SegmentInfo[];
  n: number;
  selectedId: string;
  onSelect: (id: string) => void;
}

export default function SegmentList({ segments, n, selectedId, onSelect }: Props) {
  // Fixed scale for the whole week so bars only move with the data, never rescale.
  const max = useMemo(() => {
    let m = 50;
    for (const s of segments) for (const v of s.depthCm) m = Math.max(m, v);
    return Math.ceil(m / 50) * 50;
  }, [segments]);

  return (
    <ul className="flex flex-col gap-1" aria-label="Tronçons">
      {segments.map((s) => {
        const d = s.depthCm[n];
        const selected = s.id === selectedId;
        return (
          <li key={s.id}>
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(s.id)}
              className={`block min-h-11 w-full rounded-[var(--radius-row)] border px-3 py-2 text-left transition-colors duration-[var(--dur-fast)] ease-[var(--ease-out-expo)] ${
                selected
                  ? "border-accent/50 bg-ink-800"
                  : "border-transparent hover:bg-ink-850"
              }`}
            >
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-medium">{s.name}</span>
                  <span className="tabular block text-xs text-muted">
                    {meters(s.altitudeMid)} · exposé {compass(s.aspectDeg)}
                  </span>
                </span>
                <span className="tabular shrink-0 whitespace-nowrap text-[15px] font-semibold">{cm(d)}</span>
              </span>
              <span
                aria-hidden="true"
                className="relative mt-2 block h-1.5 rounded-full bg-ink-700"
              >
                <span
                  className="absolute inset-y-0 left-0 block rounded-full transition-[width,background-color] duration-[var(--dur-fast)] ease-[var(--ease-out-expo)]"
                  style={{ width: `${(Math.min(d, max) / max) * 100}%`, background: depthColor(d) }}
                />
                {[20, 40].map((t) => (
                  <span
                    key={t}
                    className="absolute -inset-y-0.5 block w-px bg-line-strong"
                    style={{ left: `${(t / max) * 100}%` }}
                  />
                ))}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
