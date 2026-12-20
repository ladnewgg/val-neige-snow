/**
 * Parsing of the `at` / `from` / `to` query parameters (PLAN §Snow model, "Instant").
 * An instant is a strict ISO 8601 date-time, floored to the hour; n = whole hours since
 * the start of the period, valid in [0, hours]. No current time is ever read here.
 */

const HOUR_MS = 3_600_000;

// YYYY-MM-DD, optionally followed by Thh:mm[:ss[.fff…]] and an offset (Z, ±hh:mm, ±hhmm).
// A missing offset means UTC. A space before the offset digits is accepted as "+", because
// an unencoded "+" in a query string arrives as a space.
const ISO_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?)?(Z|[+\- ]\d{2}(?::?\d{2})?)?$/;

/** Parses a strict ISO 8601 instant; returns epoch ms, or null if invalid. */
export function parseIsoInstant(raw: string): number | null {
  if (raw.length > 40) return null;
  const m = ISO_RE.exec(raw);
  if (!m) return null;
  const [, y, mo, d, h = "00", mi = "00", s = "00", frac, off] = m;
  const year = Number(y);
  const month = Number(mo);
  const day = Number(d);
  const hour = Number(h);
  const minute = Number(mi);
  const second = Number(s);
  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) return null;
  const ms = frac ? Number(`0.${frac}`) * 1000 : 0;
  const utc = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  // Calendar round-trip: rejects 2027-02-30 and the like.
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return null;
  }
  let offsetMin = 0;
  if (off && off !== "Z") {
    const sign = off[0] === "-" ? -1 : 1;
    const digits = off.slice(1).replace(":", "");
    const oh = Number(digits.slice(0, 2));
    const om = digits.length > 2 ? Number(digits.slice(2, 4)) : 0;
    if (oh > 23 || om > 59) return null;
    offsetMin = sign * (oh * 60 + om);
  }
  const result = utc - offsetMin * 60_000;
  return Number.isFinite(result) ? result : null;
}

export type InstantParse = { ok: true; n: number } | { ok: false };

/**
 * Turns a query parameter into an instant index n ∈ [0, hours].
 * - `raw === null` (parameter absent) → `defaultN`
 * - empty, malformed or out of period → `{ ok: false }` (the route answers 400)
 */
export function parseInstantParam(
  raw: string | null,
  startIso: string,
  hours: number,
  defaultN: number,
): InstantParse {
  if (raw === null) return { ok: true, n: defaultN };
  const ms = parseIsoInstant(raw);
  const startMs = Date.parse(startIso);
  if (ms === null || !Number.isFinite(startMs)) return { ok: false };
  const n = Math.floor((ms - startMs) / HOUR_MS);
  if (!Number.isInteger(n) || n < 0 || n > hours) return { ok: false };
  return { ok: true, n };
}

/** ISO 8601 `…Z` of instant n (start + n hours), without milliseconds. */
export function instantIso(startIso: string, n: number): string {
  return new Date(Date.parse(startIso) + n * HOUR_MS).toISOString().replace(".000Z", "Z");
}
