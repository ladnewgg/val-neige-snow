import type { PisteStatus } from "@/lib/contracts";
import { cm, DIFFICULTY_LABEL, NBSP, STATUS_PHRASE } from "../state/format";
import { DifficultyTag, StatusGlyph } from "../state/icons";
import { depthColor } from "../state/palette";
import type { PisteInfo, ValNeigeData } from "../state/types";

export interface PisteListProps {
  data: ValNeigeData | null;
  n: number;
  selectedPisteId: string | null;
  onSelect: (id: string) => void;
}

const STATUSES: PisteStatus[] = ["ok", "watch", "critical"];
const BAR_MAX_CM = 200;
const BAR_H = 24;

function MiniBars({ piste, n, data }: { piste: PisteInfo; n: number; data: ValNeigeData }) {
  return (
    <span
      aria-hidden="true"
      className="relative flex items-end gap-[3px]"
      style={{ height: BAR_H }}
    >
      <span
        className="absolute inset-x-0 border-t border-line-strong"
        style={{ bottom: `${(40 / BAR_MAX_CM) * 100}%` }}
      />
      {piste.segmentIds.map((sid) => {
        const d = data.segmentsById.get(sid)?.depthCm[n] ?? 0;
        return (
          <span
            key={sid}
            className="relative w-[5px] rounded-[2px] transition-[height,background-color] duration-[var(--dur-base)] ease-[var(--ease-out-expo)]"
            style={{
              height: Math.max(1, (Math.min(d, BAR_MAX_CM) / BAR_MAX_CM) * BAR_H),
              backgroundColor: depthColor(d),
            }}
          />
        );
      })}
    </span>
  );
}

function Skeleton() {
  return (
    <>
      <p className="sr-only">Chargement des pistes…</p>
      <ul aria-hidden="true" className="flex flex-col gap-1.5">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="h-[68px] animate-pulse rounded-[var(--radius-row)] bg-ink-800/70" />
        ))}
      </ul>
    </>
  );
}

export default function PisteList({ data, n, selectedPisteId, onSelect }: PisteListProps) {
  const counts: Record<PisteStatus, number> = { ok: 0, watch: 0, critical: 0 };
  data?.pistes.forEach((p) => {
    counts[p.status[n]]++;
  });

  return (
    <section aria-label="Pistes">
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="text-[13px] font-semibold text-muted">Pistes</h2>
        {data && (
          <div className="flex items-center gap-3">
            {STATUSES.map((s) => (
              <span key={s} className="tabular flex items-center gap-1 text-xs text-muted">
                <StatusGlyph status={s} size={10} />
                <span aria-hidden="true">{counts[s]}</span>
                <span className="sr-only">
                  {counts[s]} {counts[s] > 1 ? "pistes" : "piste"} : {STATUS_PHRASE[s]}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>
      {!data ? (
        <Skeleton />
      ) : (
        <ul className="flex flex-col gap-1.5">
          {data.pistes.map((p) => {
            const selected = p.id === selectedPisteId;
            const status = p.status[n];
            const fresh = p.fresh24hCm[n];
            return (
              <li key={p.id}>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-describedby={`diff-${p.id}`}
                  onClick={() => onSelect(p.id)}
                  className={`group block min-h-11 w-full rounded-[var(--radius-row)] border px-3 py-2.5 text-left transition-colors duration-[var(--dur-base)] ease-[var(--ease-out-expo)] hover:bg-ink-800 ${
                    selected ? "border-accent/60 bg-ink-800" : "border-transparent"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-text">
                      {p.name}
                    </span>
                    <span className="text-[11px] text-faint">min.</span>
                    <span className="tabular whitespace-nowrap text-lg font-semibold leading-none text-text">
                      {cm(p.depthMinCm[n])}
                    </span>
                    <span className="sr-only">{STATUS_PHRASE[status]}</span>
                    <span
                      className="transition-opacity duration-[var(--dur-base)]"
                      key={status}
                    >
                      <StatusGlyph status={status} size={14} />
                    </span>
                  </span>
                  <span className="mt-1.5 flex items-end gap-3">
                    <span className="tabular flex min-w-0 flex-1 items-center gap-2 text-xs text-muted">
                      <DifficultyTag difficulty={p.difficulty} />
                      <span className="min-w-0">
                        moy.{NBSP}
                        <span className="whitespace-nowrap">{cm(p.depthAvgCm[n])}</span>
                        {fresh > 0 && ` · +${Math.round(fresh)}${NBSP}cm en${NBSP}24${NBSP}h`}
                      </span>
                    </span>
                    <span className="shrink-0">
                      <MiniBars piste={p} n={n} data={data} />
                    </span>
                  </span>
                </button>
                <span id={`diff-${p.id}`} hidden>
                  {DIFFICULTY_LABEL[p.difficulty]}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
