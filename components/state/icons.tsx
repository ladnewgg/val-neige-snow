import type { Difficulty, PisteStatus } from "@/lib/contracts";
import { DIFFICULTY_COLOR, STATUS_COLOR } from "./palette";

/**
 * Status shape (colour + shape, colour-blind safe): ok = filled circle,
 * watch = triangle, critical = diamond with a bar. Always aria-hidden: the
 * caller provides the text (legend label or STATUS_PHRASE).
 */
export function StatusGlyph({
  status,
  size = 12,
}: {
  status: PisteStatus;
  size?: number;
}) {
  const c = STATUS_COLOR[status];
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 12 12"
      className="shrink-0"
    >
      {status === "ok" && <circle cx="6" cy="6" r="5" fill={c} />}
      {status === "watch" && (
        <path d="M6 1 L11.2 10.5 H0.8 Z" fill={c} strokeLinejoin="round" />
      )}
      {status === "critical" && (
        <>
          <path d="M6 0.5 L11.5 6 L6 11.5 L0.5 6 Z" fill={c} />
          <rect x="5.2" y="3" width="1.6" height="4" rx="0.5" fill="#070c16" />
          <rect x="5.2" y="7.9" width="1.6" height="1.6" rx="0.5" fill="#070c16" />
        </>
      )}
    </svg>
  );
}

const DIFFICULTY_WORD: Record<Difficulty, string> = {
  green: "Verte",
  blue: "Bleue",
  red: "Rouge",
  black: "Noire",
};

/**
 * Piste difficulty as a small neutral text pill (« Verte », « Bleue »…), border
 * tinted with the difficulty colour. A word, not a shape: it can never be read
 * as a status glyph. aria-hidden — give the difficulty to assistive tech with
 * DIFFICULTY_LABEL (aria-describedby or sr-only text).
 */
export function DifficultyTag({ difficulty }: { difficulty: Difficulty }) {
  const c = DIFFICULTY_COLOR[difficulty];
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-[18px] shrink-0 items-center rounded-full border px-1.5 text-[10.5px] font-medium leading-none text-muted"
      style={{ borderColor: difficulty === "black" ? "rgb(233 239 247 / 0.45)" : `${c}99` }}
    >
      {DIFFICULTY_WORD[difficulty]}
    </span>
  );
}

type IconName =
  | "play"
  | "pause"
  | "close"
  | "chevron-left"
  | "chevron-right"
  | "snowflake"
  | "thermometer"
  | "wind"
  | "sun"
  | "mountain"
  | "layers"
  | "info"
  | "refresh";

/** Line icons, 1.5 stroke, 24 grid. aria-hidden; the control carries the name. */
export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="shrink-0"
    >
      {name === "play" && <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none" />}
      {name === "pause" && (
        <g fill="currentColor" stroke="none">
          <rect x="6.5" y="5" width="4" height="14" rx="1" />
          <rect x="13.5" y="5" width="4" height="14" rx="1" />
        </g>
      )}
      {name === "close" && <path d="M6 6l12 12M18 6L6 18" {...common} />}
      {name === "chevron-left" && <path d="M15 5l-7 7 7 7" {...common} />}
      {name === "chevron-right" && <path d="M9 5l7 7-7 7" {...common} />}
      {name === "snowflake" && (
        <path
          d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5"
          {...common}
        />
      )}
      {name === "thermometer" && (
        <path d="M14 14.8V4.5a2 2 0 1 0-4 0v10.3a4 4 0 1 0 4 0zM12 9v8" {...common} />
      )}
      {name === "wind" && (
        <path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8" {...common} />
      )}
      {name === "sun" && (
        <g {...common}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </g>
      )}
      {name === "mountain" && <path d="M2 20l7-12 4 6 3-4 6 10z" {...common} />}
      {name === "layers" && (
        <path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5" {...common} />
      )}
      {name === "info" && (
        <g {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v6M12 7.5v.5" />
        </g>
      )}
      {name === "refresh" && (
        <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" {...common} />
      )}
    </svg>
  );
}
