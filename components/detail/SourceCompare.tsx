"use client";

import { useState } from "react";
import type { SegmentSeriesResponse } from "@/lib/contracts";
import { fetchSources } from "./api";
import { useDebouncedFetch } from "./useDebouncedFetch";
import { cm, instantIso, percent, unit } from "../state/format";
import { SOURCE_COLORS } from "../state/palette";
import type { SegmentInfo, ValNeigeData } from "../state/types";

interface Props {
  data: ValNeigeData;
  segment: SegmentInfo;
  series: SegmentSeriesResponse | null;
  n: number;
}

export default function SourceCompare({ data, segment, series, n }: Props) {
  const { sources, start } = data.station;
  const from = instantIso(start, Math.max(0, n - 24));
  const to = instantIso(start, n);
  const [attempt, setAttempt] = useState(0);
  const { data: res, error } = useDebouncedFetch(
    `${from}|${to}`,
    (signal) => fetchSources(from, to, signal),
    200,
    attempt,
  );
  const totals = new Map(res?.sources.map((s) => [s.id, s.snowfallTotalCm]));
  const max = Math.max(1, ...totals.values());
  const depthOf = (id: string): number | null => {
    if (n === 0) return segment.depthCm[0];
    return series?.hours[n - 1]?.bySource[id] ?? null;
  };

  return (
    <section aria-labelledby="vn-sources-h" className="py-4">
      <h3 id="vn-sources-h" className="text-sm font-semibold">
        Modèles météo
      </h3>
      <p className="mt-0.5 text-xs text-muted">Chutes cumulées sur les 24 h précédentes</p>
      <ul className="mt-3 flex flex-col gap-3">
        {sources.map((s, k) => {
          const total = totals.get(s.id);
          const d = depthOf(s.id);
          return (
            <li key={s.id}>
              <div className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="block h-2 w-2 rounded-full"
                    style={{ background: SOURCE_COLORS[k % SOURCE_COLORS.length] }}
                  />
                  <span className="font-medium">{s.name}</span>
                  <span className="tabular text-xs text-muted">{percent(s.weight * 100)}</span>
                </span>
                <span className="tabular min-w-14 text-right">
                  {total === undefined ? "…" : unit(total, "cm")}
                </span>
              </div>
              <div aria-hidden="true" className="mt-1 h-1.5 rounded-full bg-ink-700">
                <div
                  className="h-full rounded-full transition-[width] duration-[var(--dur-fast)] ease-[var(--ease-out-expo)]"
                  style={{
                    width: `${((total ?? 0) / max) * 100}%`,
                    background: SOURCE_COLORS[k % SOURCE_COLORS.length],
                  }}
                />
              </div>
              <p className="tabular mt-1 text-xs text-muted">
                selon {s.name.split(" (")[0]} : <span className="whitespace-nowrap">{d === null ? "…" : cm(d)}</span>
              </p>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 border-t border-line pt-3">
        {error && !res ? (
          <button
            type="button"
            onClick={() => setAttempt((a) => a + 1)}
            className="h-10 rounded-[var(--radius-row)] bg-ink-700 px-3 text-sm font-medium hover:bg-ink-800"
          >
            Réessayer
          </button>
        ) : (
          <p className="tabular text-[13px]">Écart : {res ? unit(res.spreadCm, "cm") : "…"}</p>
        )}
        <p className="mt-1 text-xs text-muted">
          ≤{"\u00a0"}5{"\u00a0"}cm : fiabilité élevée · ≤{"\u00a0"}15{"\u00a0"}cm : moyenne · au-delà : faible
        </p>
      </div>
    </section>
  );
}
