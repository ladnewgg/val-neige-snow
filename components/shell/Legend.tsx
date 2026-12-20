import type { PisteStatus } from "@/lib/contracts";
import { STATUS_LABEL } from "../state/format";
import { DEPTH_STOPS } from "../state/palette";
import { StatusGlyph } from "../state/icons";
import type { MapColorMode } from "../state/types";

export interface LegendProps {
  colorMode: MapColorMode;
  onColorModeChange: (mode: MapColorMode) => void;
}

const ROWS: { status: PisteStatus; threshold: string }[] = [
  { status: "ok", threshold: "≥ 40 cm" },
  { status: "watch", threshold: "20–40 cm" },
  { status: "critical", threshold: "< 20 cm" },
];

const MODES: { mode: MapColorMode; label: string }[] = [
  { mode: "status", label: "État" },
  { mode: "depth", label: "Hauteur" },
];

const MAX_CM = 140;
const GRADIENT = `linear-gradient(to right, ${DEPTH_STOPS.map(
  ([c, hex]) => `${hex} ${(c / MAX_CM) * 100}%`,
).join(", ")})`;
const TICKS: { cm: number; label: string }[] = [
  { cm: 0, label: "0" },
  { cm: 40, label: "40" },
  { cm: 80, label: "80" },
  { cm: 140, label: "140+ cm" },
];

export default function Legend({ colorMode, onColorModeChange }: LegendProps) {
  return (
    <div
      role="group"
      aria-label="Légende"
      className="flex w-fit max-w-[calc(100vw-24px)] flex-wrap items-center gap-x-2.5 gap-y-2 rounded-[var(--radius-panel)] border border-line bg-ink-900/95 px-2.5 py-1.5 shadow-[var(--shadow-float)] lg:block lg:w-[236px] lg:p-3"
    >
      <ul className="flex items-center gap-x-2.5 lg:flex-col lg:items-stretch lg:gap-y-2">
        {ROWS.map(({ status, threshold }) => (
          <li key={status} className="flex items-center gap-1 text-xs lg:gap-2 lg:text-[13px]">
            <StatusGlyph status={status} />
            <span className="font-medium text-text">{STATUS_LABEL[status]}</span>
            <span className="tabular text-xs text-muted max-lg:hidden lg:ml-auto">{threshold}</span>
          </li>
        ))}
      </ul>

      <div className="flex rounded-[var(--radius-row)] bg-ink-800 p-0.5 lg:mt-3">
        {MODES.map(({ mode, label }) => {
          const active = colorMode === mode;
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={active}
              onClick={() => onColorModeChange(mode)}
              className={`h-6 flex-1 rounded-[8px] px-2 text-[11px] lg:h-8 lg:text-xs font-medium transition-colors duration-[var(--dur-fast)] ease-[var(--ease-out-expo)] ${
                active ? "bg-ink-700 text-text" : "text-muted hover:text-text"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {colorMode === "depth" && (
        <div className="basis-full lg:mt-3">
          <div
            aria-hidden="true"
            className="h-2 rounded-full border border-line"
            style={{ background: GRADIENT }}
          />
          <div className="tabular relative mt-1 h-4 text-[11px] text-muted">
            {TICKS.map(({ cm: v, label }, i) => (
              <span
                key={v}
                className="absolute top-0"
                style={{
                  left: `${(v / MAX_CM) * 100}%`,
                  transform: i === 0 ? "none" : i === TICKS.length - 1 ? "translateX(-100%)" : "translateX(-50%)",
                }}
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
