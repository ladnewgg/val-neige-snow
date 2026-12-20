import { cm, meters, STATUS_PHRASE } from "../state/format";
import { StatusGlyph } from "../state/icons";
import type { ValNeigeData } from "../state/types";
import type { HoverInfo } from "./mapShared";

/** Hover card following the pointer. pointer-events none, positioned in the map wrapper. */
export default function MapTooltip({
  hover,
  data,
  n,
}: {
  hover: HoverInfo | null;
  data: ValNeigeData;
  n: number;
}) {
  if (!hover) return null;
  const seg = data.segmentsById.get(hover.segmentId);
  const piste = seg ? data.pistesById.get(seg.pisteId) : undefined;
  if (!seg || !piste) return null;
  const status = piste.status[n] ?? "critical";
  return (
    <div
      role="presentation"
      className="pointer-events-none absolute left-0 top-0 z-20 w-max max-w-[240px] rounded-[10px] border border-line-strong bg-ink-900/95 px-3 py-2 shadow-lg backdrop-blur-md"
      style={{
        transform: `translate(${hover.flipX ? "calc(-100% - 14px)" : "14px"}, ${hover.flipY ? "calc(-100% - 14px)" : "14px"}) translate(${hover.x}px, ${hover.y}px)`,
      }}
    >
      <div className="text-[13px] font-medium text-text">{piste.name}</div>
      <div className="text-xs text-muted">
        {seg.name} · <span className="tabular whitespace-nowrap">{meters(seg.altitudeMid)}</span>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <StatusGlyph status={status} />
        <span className="tabular whitespace-nowrap text-sm font-medium text-text">{cm(seg.depthCm[n] ?? 0)}</span>
      </div>
      <div className="mt-0.5 text-[11px] text-faint">{STATUS_PHRASE[status]}</div>
    </div>
  );
}
