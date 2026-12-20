"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { SegmentSeriesResponse } from "@/lib/contracts";
import DepthChart from "./DepthChart";
import ExplainPanel from "./ExplainPanel";
import SegmentList from "./SegmentList";
import SourceCompare from "./SourceCompare";
import { cm, DIFFICULTY_LABEL, STATUS_PHRASE, unit } from "../state/format";
import { usePrefersReducedMotion } from "../state/hooks";
import { Icon, StatusGlyph } from "../state/icons";
import type { SegmentInfo, ValNeigeData } from "../state/types";

export interface PisteDialogProps {
  data: ValNeigeData;
  pisteId: string;
  /** Instant 0…168: the dialog follows the slider while open. */
  n: number;
  /** Move the global instant (e.g. click on the chart). */
  onSeek: (n: number) => void;
  onClose: () => void;
  /** "drawer" ≥ 1024 px (right side panel), "sheet" below (bottom sheet above the dock). */
  variant: "drawer" | "sheet";
}

export default function PisteDialog({ data, pisteId, n, onSeek, onClose, variant }: PisteDialogProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const reduced = usePrefersReducedMotion();
  const piste = data.pistesById.get(pisteId);

  const segments = useMemo(
    () =>
      (piste?.segmentIds ?? [])
        .map((id) => data.segmentsById.get(id))
        .filter((s): s is SegmentInfo => Boolean(s)),
    [piste, data.segmentsById],
  );

  // Default selection: the segment that limits the piste at the instant of opening.
  const [selectedId, setSelectedId] = useState(() => {
    let best = segments[0];
    for (const s of segments) if (s.depthCm[n] < best.depthCm[n]) best = s;
    return best?.id ?? "";
  });
  const [series, setSeries] = useState<SegmentSeriesResponse | null>(null);

  // Focus management: focus the heading, give focus back on unmount.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    titleRef.current?.focus({ preventScroll: true });
    return () => {
      if (previous && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Enter motion (Web Animations API: respects reduced motion).
  useEffect(() => {
    const el = panelRef.current;
    if (!el || typeof el.animate !== "function") return;
    const keyframes: Keyframe[] = reduced
      ? [{ opacity: 0 }, { opacity: 1 }]
      : variant === "drawer"
        ? [
            { opacity: 0, transform: "translateX(24px)" },
            { opacity: 1, transform: "translateX(0)" },
          ]
        : [
            { opacity: 0.6, transform: "translateY(100%)" },
            { opacity: 1, transform: "translateY(0)" },
          ];
    const anim = el.animate(keyframes, {
      duration: reduced ? 120 : 320,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    });
    return () => anim.cancel();
  }, [variant, reduced]);

  useEffect(() => {
    if (variant !== "sheet") return;
    const el = backdropRef.current;
    if (el && typeof el.animate === "function")
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduced ? 0 : 200, easing: "ease-out" });
  }, [variant, reduced]);

  if (!piste) return null;
  const segment = data.segmentsById.get(selectedId) ?? segments[0];
  if (!segment) return null;
  const status = piste.status[n];

  const position =
    variant === "drawer"
      ? "right-4 top-4 bottom-4 w-[440px] rounded-[var(--radius-panel)] border border-line shadow-[var(--shadow-float)]"
      : "inset-x-0 top-[8svh] rounded-t-[20px] border-x border-t border-line shadow-[var(--shadow-float)]";

  return (
    <>
      {variant === "sheet" && (
        <div
          ref={backdropRef}
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-ink-950/60"
        />
      )}
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      className={`fixed z-50 flex flex-col overflow-hidden bg-ink-900 text-text ${position}`}
      style={variant === "sheet" ? { bottom: "var(--vn-dock-h)" } : undefined}
    >
      {variant === "sheet" && (
        <div aria-hidden="true" className="flex shrink-0 justify-center pt-2">
          <span className="block h-1 w-10 rounded-full bg-line-strong" />
        </div>
      )}
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 pb-3 pt-3 lg:pt-4">
        <div className="min-w-0">
          <p className="text-xs text-muted">{DIFFICULTY_LABEL[piste.difficulty]}</p>
          <h2
            id={titleId}
            ref={titleRef}
            tabIndex={-1}
            className="mt-0.5 truncate text-xl font-semibold outline-none"
          >
            {piste.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="-mr-2 grid size-11 shrink-0 place-items-center rounded-[var(--radius-row)] text-muted transition-colors hover:bg-ink-800 hover:text-text lg:size-10"
        >
          <Icon name="close" size={18} />
        </button>
      </header>

      <div className="min-h-0 flex-1 divide-y divide-line overflow-y-auto overscroll-contain px-5 [&>*]:first:pt-4">
        <section aria-label="Résumé" className="pb-4">
          <p className="text-xs text-muted">Hauteur minimale</p>
          <p className="tabular whitespace-nowrap text-[32px] font-semibold leading-tight">{cm(piste.depthMinCm[n])}</p>
          <p className="mt-1 flex items-center gap-1.5 text-[13px] text-muted">
            <StatusGlyph status={status} />
            {STATUS_PHRASE[status]}
          </p>
          <dl className="mt-3 grid grid-cols-2 divide-x divide-line border-y border-line py-2 text-sm">
            <div className="pr-3">
              <dt className="text-xs text-muted">moyenne</dt>
              <dd className="tabular whitespace-nowrap font-medium">{cm(piste.depthAvgCm[n])}</dd>
            </div>
            <div className="pl-3">
              <dt className="text-xs text-muted">neige fraîche 24 h</dt>
              <dd className="tabular font-medium">{unit(piste.fresh24hCm[n], "cm")}</dd>
            </div>
          </dl>
        </section>

        <section aria-label="Tronçons" className="py-3">
          <SegmentList segments={segments} n={n} selectedId={segment.id} onSelect={setSelectedId} />
        </section>

        <section aria-label={`Courbe du tronçon ${segment.name}`} className="py-4">
          <h3 className="mb-2 text-sm font-semibold">
            Hauteur sur la semaine <span className="font-normal text-muted">· {segment.name}</span>
          </h3>
          <DepthChart data={data} segment={segment} n={n} onSeek={onSeek} onSeries={setSeries} />
        </section>

        <ExplainPanel data={data} piste={piste} segment={segment} n={n} />
        <SourceCompare data={data} segment={segment} series={series} n={n} />
      </div>
    </div>
    </>
  );
}
