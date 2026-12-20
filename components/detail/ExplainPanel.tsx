"use client";

import { useState } from "react";
import type { ExplainResponse } from "@/lib/contracts";
import { fetchExplain } from "./api";
import { useDebouncedFetch } from "./useDebouncedFetch";
import { celsius, instantIso, meters, NBSP, percent, signedCm, unit } from "../state/format";
import { ACCENT, SNOW } from "../state/palette";
import type { PisteInfo, SegmentInfo, ValNeigeData } from "../state/types";

const GAIN = ACCENT;
const LOSS = "#e8a27c";

interface Effect {
  key: "altitude" | "rain" | "wind" | "melt" | "compaction";
  cm: number;
}

function effects(e: ExplainResponse): Effect[] {
  const t = e.totals;
  return [
    { key: "altitude", cm: t.orographicCm },
    { key: "rain", cm: -t.rainLossCm },
    { key: "wind", cm: t.windCm },
    { key: "melt", cm: -(t.meltCm - t.clippedCm) },
    { key: "compaction", cm: -t.compactionCm },
  ];
}

function clause(e: ExplainResponse, k: Effect["key"], first: boolean): string {
  const who = first ? "ce tronçon" : "il";
  const t = e.totals;
  switch (k) {
    case "altitude": {
      const pct = Math.round(Math.abs(e.orographicFactor - 1) * 100);
      const alt = meters(e.altitudeMid);
      const more = e.orographicFactor >= 1;
      const temp =
        Math.abs(e.tempOffsetC) >= 1
          ? ` et y fait ${celsius(Math.abs(e.tempOffsetC))} de ${e.tempOffsetC < 0 ? "moins" : "plus"}`
          : "";
      const head = first ? `À ${alt}, ${who}` : `à ${alt}, ${who}`;
      if (pct === 0) return `${head} reçoit autant de neige qu'à ${meters(2000)}${temp}`;
      return `${head} reçoit ${percent(pct)} de neige de ${more ? "plus" : "moins"} qu'à ${meters(2000)}${temp}`;
    }
    case "rain":
      return `${who} a perdu ${unit(t.rainLossCm, "cm")} de neige sous la pluie (${e.hoursRain}${NBSP}h de précipitations liquides)`;
    case "wind":
      return t.windCm >= 0
        ? `${who} a été chargé par le vent (${signedCm(t.windCm)})`
        : `${who} a été dégarni par le vent (${signedCm(t.windCm)})`;
    case "melt": {
      const net = t.meltCm - t.clippedCm;
      const sun = t.meltCm > 0 ? Math.round((t.sunMeltCm / t.meltCm) * 100) : 0;
      const side =
        e.sunExposure < 0.3 ? "exposé au nord" : e.sunExposure > 0.7 ? "exposé au sud" : "mi-ombre";
      return net < 0.5
        ? `${side}, ${who} n'a presque pas fondu`
        : `${who} a fondu de ${unit(net, "cm")} (${percent(sun)} dus au soleil, ${side})`;
    }
    case "compaction":
      return `${who} s'est tassé de ${unit(t.compactionCm, "cm")}`;
  }
}

export function sentence(e: ExplainResponse): string {
  if (e.n === 0) return "Au départ de la période : le tronçon porte sa hauteur initiale.";
  const top = effects(e)
    .filter((x) => Math.abs(x.cm) >= 0.5)
    .sort((a, b) => Math.abs(b.cm) - Math.abs(a.cm))
    .slice(0, 2);
  if (top.length === 0) return "Depuis le départ, aucun effet notable : la hauteur est restée stable.";
  const parts = top.map((x, i) => clause(e, x.key, i === 0));
  const s = parts.join(" ; ");
  return `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;
}

interface Step {
  label: string;
  delta: number | null; // null = total bar from 0
  from: number;
  to: number;
}

function waterfall(e: ExplainResponse): Step[] {
  const t = e.totals;
  const raw: [string, number][] = [
    [`Chutes à ${meters(2000)}`, t.refSnowfallCm],
    ["Altitude", t.orographicCm],
    ["Pluie", -t.rainLossCm],
    ["Vent", t.windCm],
    ["Fonte", -(t.meltCm - t.clippedCm)],
    ["Tassement", -t.compactionCm],
  ];
  const steps: Step[] = [{ label: "Départ", delta: null, from: 0, to: e.initialDepthCm }];
  let run = e.initialDepthCm;
  for (const [label, d] of raw) {
    if (Math.abs(d) < 0.05) continue;
    steps.push({ label, delta: d, from: run, to: run + d });
    run += d;
  }
  steps.push({ label: "À cet instant", delta: null, from: 0, to: e.depthCm });
  return steps;
}

interface Props {
  data: ValNeigeData;
  piste: PisteInfo;
  segment: SegmentInfo;
  n: number;
}

export default function ExplainPanel({ data, piste, segment, n }: Props) {
  const at = instantIso(data.station.start, n);
  const [attempt, setAttempt] = useState(0);
  const { data: res, error } = useDebouncedFetch(
    `${segment.id}|${at}`,
    (signal) => fetchExplain(segment.id, at, signal),
    200,
    attempt,
  );
  const e = res && res.segmentId === segment.id ? res : null;

  return (
    <section aria-labelledby="vn-explain-h" className="py-4">
      <h3 id="vn-explain-h" className="text-sm font-semibold">
        Pourquoi ce tronçon ?
      </h3>
      {!e ? (
        error ? (
          <p className="mt-2 flex items-center justify-between gap-3 text-sm text-muted">
            L’explication n’a pas pu être chargée.
            <button
              type="button"
              onClick={() => setAttempt((a) => a + 1)}
              className="h-10 rounded-[var(--radius-row)] bg-ink-700 px-3 font-medium text-text hover:bg-ink-800"
            >
              Réessayer
            </button>
          </p>
        ) : (
          <div className="mt-2 h-[200px] animate-pulse rounded-[var(--radius-row)] bg-ink-850" aria-hidden="true" />
        )
      ) : (
        <>
          <p className="mt-2 min-h-[3.75rem] text-[15px] leading-snug text-text">
            {sentence(e)}
          </p>
          <Compare data={data} piste={piste} segment={segment} n={n} />
          <Waterfall steps={waterfall(e)} />
        </>
      )}
    </section>
  );
}

function Compare({ data, piste, segment, n }: Props) {
  const segs = piste.segmentIds
    .map((id) => data.segmentsById.get(id))
    .filter((s): s is SegmentInfo => Boolean(s));
  if (segs.length < 2) return null;
  const deepest = segs.reduce((a, b) => (b.depthCm[n] > a.depthCm[n] ? b : a));
  const lowest = segs.reduce((a, b) => (b.altitudeMid < a.altitudeMid ? b : a));
  const southest = segs.reduce((a, b) => {
    const sa = (1 - Math.cos((a.aspectDeg * Math.PI) / 180)) / 2;
    const sb = (1 - Math.cos((b.aspectDeg * Math.PI) / 180)) / 2;
    return sb > sa ? b : a;
  });
  let text: string;
  if (deepest.id === segment.id) {
    text = "C'est le tronçon le plus enneigé de la piste.";
  } else {
    const why = [
      lowest.id === segment.id ? "le plus bas" : null,
      southest.id === segment.id ? "le plus exposé au sud" : null,
    ].filter(Boolean);
    text = `${unit(Math.round(deepest.depthCm[n] - segment.depthCm[n]), "cm", 0)} de moins que « ${deepest.name} », le plus enneigé de la piste${
      why.length ? ` ; c'est aussi le tronçon ${why.join(" et ")}` : ""
    }.`;
  }
  return <p className="mt-1.5 text-[13px] text-muted">{text}</p>;
}

function Waterfall({ steps }: { steps: Step[] }) {
  const max = Math.max(1, ...steps.flatMap((s) => [s.from, s.to]));
  return (
    <ul className="mt-3 flex flex-col gap-1.5" aria-label="Bilan de la neige du tronçon">
      {steps.map((s) => {
        const lo = Math.min(s.from, s.to);
        const hi = Math.max(s.from, s.to);
        const total = s.delta === null;
        return (
          <li key={s.label} className="grid grid-cols-[112px_minmax(0,1fr)_72px] items-center gap-2 text-xs">
            <span className={total ? "font-medium text-text" : "text-muted"}>{s.label}</span>
            <span aria-hidden="true" className="relative block h-3 rounded-sm bg-ink-850">
              <span
                className="absolute inset-y-0 block rounded-sm transition-[left,width] duration-[var(--dur-fast)] ease-[var(--ease-out-expo)]"
                style={{
                  left: `${(lo / max) * 100}%`,
                  width: `max(2px, ${((hi - lo) / max) * 100}%)`,
                  background: total ? SNOW : (s.delta as number) > 0 ? GAIN : LOSS,
                  opacity: total ? 0.85 : 1,
                }}
              />
            </span>
            <span className="tabular text-right text-text">
              {total ? unit(s.to, "cm") : signedCm(s.delta as number)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
