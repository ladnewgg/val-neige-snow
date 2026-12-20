import type { Confidence, Difficulty, PisteStatus } from "@/lib/contracts";

/** No-break space between a number and its unit ("10 km/h"). */
export const NBSP = "\u00a0";
/** Narrow no-break space: fr-FR thousands separator ("2 000"). */
export const NNBSP = "\u202f";

/**
 * "N cm" with N = Math.round(API value). PLAIN space on purpose: it is the
 * tested invariant (list min depth, dialog segment depths). Prevent the line
 * break with `whitespace-nowrap` on the element instead.
 */
export function cm(value: number): string {
  return `${Math.round(value)} cm`;
}

/** French number, fixed decimals, thousands with U+202F, minus U+2212: 1500.5 → "1 500,5". */
export function fr(value: number, digits = 1): string {
  return value
    .toLocaleString("fr-FR", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
    .replace(/[\u00a0 ]/g, NNBSP)
    .replace("-", "−");
}

/** Number + unit joined by a no-break space: unit(3.2, "cm") → "3,2 cm". */
export function unit(value: number, u: string, digits = 1): string {
  return `${fr(value, digits)}${NBSP}${u}`;
}

/** Signed, one decimal, French comma, no-break: "+3,2 cm", "−1,0 cm". */
export function signedCm(value: number, digits = 1): string {
  const abs = fr(Math.abs(value), digits);
  if (value > 0) return `+${abs}${NBSP}cm`;
  if (value < 0) return `−${abs}${NBSP}cm`;
  return `${abs}${NBSP}cm`;
}

/** Altitude: "2 825 m" (U+202F thousands, NBSP before the unit). */
export function meters(value: number): string {
  return unit(Math.round(value), "m", 0);
}

/** Temperature: "−3,2 °C". */
export function celsius(value: number): string {
  return unit(value, "°C");
}

/** Percentage: "28 %". */
export function percent(value: number): string {
  return unit(Math.round(value), "%", 0);
}

/** Legend / status labels — the ONLY place these strings live. Render them once (legend). */
export const STATUS_LABEL: Record<PisteStatus, string> = {
  ok: "OK",
  watch: "À surveiller",
  critical: "Critique",
};

/**
 * Wording for per-piste status outside the legend (sr-only text, tooltips):
 * must not contain "ok", "à surveiller" or "critique" (tests query the legend by text).
 */
export const STATUS_PHRASE: Record<PisteStatus, string> = {
  ok: "enneigement suffisant, 40 cm et plus",
  watch: "enneigement limite, entre 20 et 40 cm",
  critical: "enneigement insuffisant, moins de 20 cm",
};

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  high: "élevée",
  medium: "moyenne",
  low: "faible",
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  green: "Piste verte",
  blue: "Piste bleue",
  red: "Piste rouge",
  black: "Piste noire",
};

const HOUR_MS = 3_600_000;

/** Epoch ms of instant n (start + n h). */
export function instantMs(startIso: string, n: number): number {
  return Date.parse(startIso) + n * HOUR_MS;
}

/** ISO `…Z` (no ms) of instant n, for `?at=`. */
export function instantIso(startIso: string, n: number): string {
  return new Date(instantMs(startIso, n)).toISOString().replace(".000Z", "Z");
}

// The station is in the Alps: show local time (Europe/Paris), always the same zone.
const TZ = "Europe/Paris";
const dayFmt = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: TZ,
});
const shortDayFmt = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  timeZone: TZ,
});
const hourFmt = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TZ,
});

/** "lundi 4 janvier" */
export function formatDay(startIso: string, n: number): string {
  return dayFmt.format(instantMs(startIso, n));
}
/** "lun. 4" */
export function formatShortDay(startIso: string, n: number): string {
  return shortDayFmt.format(instantMs(startIso, n));
}
/** "14:00" */
export function formatHour(startIso: string, n: number): string {
  return hourFmt.format(instantMs(startIso, n));
}
/** "lundi 4 janvier, 14:00" — used as aria-valuetext of the Date slider. */
export function formatInstant(startIso: string, n: number): string {
  return `${formatDay(startIso, n)}, ${formatHour(startIso, n)}`;
}

/** Instants (0…168) that fall on local midnight, for day ticks. */
export function dayTicks(startIso: string, hours: number): number[] {
  const ticks: number[] = [];
  for (let n = 0; n <= hours; n++) {
    if (formatHour(startIso, n) === "00:00") ticks.push(n);
  }
  return ticks;
}

/** Compass label of an aspect / wind direction in degrees: "N", "NE", … */
export function compass(deg: number): string {
  const names = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
  return names[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}
