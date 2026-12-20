import type { Confidence, StationResponse, TimelineConfidence } from "@/lib/contracts";
import { CONFIDENCE_LABEL, NBSP, unit } from "../state/format";

export interface HeaderProps {
  station: StationResponse | null;
  /** timeline.confidence[n]; null while loading. */
  confidence: TimelineConfidence | null;
}

const DOT: Record<Confidence, string> = {
  high: "bg-accent",
  medium: "bg-watch",
  low: "bg-critical",
};

export default function Header({ station, confidence }: HeaderProps) {
  const sourceCount = station?.sources.length ?? 3;
  return (
    <div className="flex items-center justify-between gap-3 lg:flex-col lg:items-start lg:gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold leading-tight tracking-[-0.02em] text-text">
          Val Neige
        </h1>
        <p className="mt-0.5 hidden text-[13px] leading-snug text-muted lg:block">
          Enneigement estimé par tronçon · {sourceCount} modèles météo
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 lg:w-full lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-3">
        {confidence ? (
          <p
            className="inline-flex h-7 shrink-0 items-center whitespace-nowrap gap-2 rounded-full border border-line-strong bg-ink-800 px-3 text-[13px] font-medium text-text"
            aria-live="polite"
          >
            <span
              aria-hidden="true"
              className={`size-2 rounded-full transition-colors duration-[var(--dur-base)] ${DOT[confidence.confidence]}`}
            />
            {`Confiance : ${CONFIDENCE_LABEL[confidence.confidence]}`}
          </p>
        ) : (
          <div
            aria-hidden="true"
            className="h-7 w-36 animate-pulse rounded-full bg-ink-800"
          />
        )}
        {confidence && (
          <p className="tabular hidden text-xs text-muted min-[400px]:block">
            Écart entre modèles sur 24{NBSP}h : {unit(confidence.spreadCm, "cm")}
          </p>
        )}
      </div>
    </div>
  );
}
