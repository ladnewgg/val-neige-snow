"use client";

import { useEffect, useRef } from "react";
import type { PlaybackSpeed } from "../state/hooks";
import { PLAYBACK_SPEEDS } from "../state/hooks";
import { celsius, compass, formatDay, formatHour, formatInstant, NBSP, percent, unit } from "../state/format";
import { Icon } from "../state/icons";
import { HOURS, type ValNeigeData } from "../state/types";
import WeatherStrip from "./WeatherStrip";

export interface TimelineDockProps {
  data: ValNeigeData | null;
  n: number;
  onSeek: (n: number) => void;
  playing: boolean;
  onTogglePlay: () => void;
  speed: PlaybackSpeed;
  onSpeedChange: (speed: PlaybackSpeed) => void;
  /** Called when the user grabs the slider: pauses playback. */
  onScrubStart: () => void;
  /** Mobile layout (< 1024 px): denser, no weather strip labels. */
  compact: boolean;
}

const shortDayFmt = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "Europe/Paris",
});
const shortDay = (startIso: string, n: number) =>
  shortDayFmt.format(Date.parse(startIso) + n * 3_600_000);

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function TimelineDock({
  data,
  n,
  onSeek,
  playing,
  onTogglePlay,
  speed,
  onSpeedChange,
  onScrubStart,
  compact,
}: TimelineDockProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const seekRef = useRef(onSeek);
  const nRef = useRef(n);
  useEffect(() => {
    seekRef.current = onSeek;
    nRef.current = n;
  }, [onSeek, n]);

  // Raw events dispatched programmatically (tests) bypass React's onChange in some cases.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    // A value set before hydration lives only in the DOM: adopt it once on mount.
    const initial = Number(el.value);
    if (Number.isFinite(initial) && initial !== nRef.current) seekRef.current(initial);
    const handler = () => seekRef.current(Number(el.value));
    el.addEventListener("input", handler);
    el.addEventListener("change", handler);
    return () => {
      el.removeEventListener("input", handler);
      el.removeEventListener("change", handler);
    };
  }, []);

  const start = data?.station.start ?? null;
  const w = data ? data.timeline.weather[Math.max(0, n - 1)] : null;
  const nextSpeed = PLAYBACK_SPEEDS[(PLAYBACK_SPEEDS.indexOf(speed) + 1) % PLAYBACK_SPEEDS.length];

  return (
    <div className="@container flex flex-col gap-1.5">
      <div className="flex items-center gap-2 @min-[560px]:gap-3">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={playing ? "Mettre en pause" : "Lire la semaine"}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-ink-950 transition-transform duration-[var(--dur-fast)] ease-[var(--ease-out-expo)] hover:bg-accent-strong active:scale-95 lg:size-10"
        >
          <Icon name={playing ? "pause" : "play"} size={18} />
        </button>
        <button
          type="button"
          onClick={() => onSpeedChange(nextSpeed)}
          aria-label={`Vitesse de lecture ×${speed}`}
          className="tabular h-9 min-w-11 shrink-0 rounded-full border border-line-strong px-2.5 text-xs font-medium text-muted transition-colors duration-[var(--dur-fast)] hover:bg-ink-800 hover:text-text lg:h-8"
        >
          {`×${speed}`}
        </button>

        <div className="min-w-0 flex-1 whitespace-nowrap leading-tight">
          {start ? (
            <>
              <p className="whitespace-nowrap text-sm font-semibold text-text @min-[560px]:hidden">
                {shortDay(start, n)}
              </p>
              <p className="hidden whitespace-nowrap text-[15px] font-semibold text-text @min-[560px]:block">
                {capitalize(formatDay(start, n))}
              </p>
              <p className="tabular text-xs text-muted">{formatHour(start, n)}</p>
            </>
          ) : (
            <div aria-hidden="true" className="space-y-1.5">
              <div className="h-4 w-32 animate-pulse rounded bg-ink-800" />
              <div className="h-3 w-10 animate-pulse rounded bg-ink-800" />
            </div>
          )}
        </div>

        {w && (
          <div
            className="tabular flex shrink-0 items-center gap-3 text-[13px] text-text"
            title="Météo fusionnée de l’heure écoulée, à 2 000 m"
          >
            <span className="flex items-center gap-1">
              <span className="text-muted"><Icon name="thermometer" size={15} /></span>
              {celsius(w.temperatureC)}
            </span>
            <span className="flex items-center gap-1">
              <span className="text-snow"><Icon name="snowflake" size={15} /></span>
              {unit(w.snowfallCm, "cm/h")}
            </span>
            {!compact && (
              <>
                <span className="hidden items-center gap-1 @min-[760px]:flex">
                  <span className="text-muted"><Icon name="wind" size={15} /></span>
                  <svg
                    aria-hidden="true"
                    width={14}
                    height={14}
                    viewBox="0 0 24 24"
                    className="shrink-0 text-muted transition-transform duration-[var(--dur-base)] ease-[var(--ease-out-expo)]"
                    style={{ transform: `rotate(${(w.windDirDeg + 180) % 360}deg)` }}
                  >
                    <path
                      d="M12 3v18M6 15l6 6 6-6"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  {`${unit(Math.round(w.windSpeedKmh), "km/h", 0)}${NBSP}${compass(w.windDirDeg)}`}
                </span>
                <span className="hidden items-center gap-1 @min-[760px]:flex">
                  <span className="text-watch"><Icon name="sun" size={15} /></span>
                  {percent(w.sunshine * 100)}
                </span>
              </>
            )}
          </div>
        )}
      </div>

      <div>
        {data && start && (
          <WeatherStrip
            weather={data.timeline.weather}
            start={start}
            n={n}
            height={compact ? 32 : 44}
            showLabels={!compact}
          />
        )}
        <input
          ref={inputRef}
          type="range"
          className="vn-range"
          aria-label="Date"
          min={0}
          max={HOURS}
          step={1}
          value={n}
          aria-valuetext={start ? formatInstant(start, n) : undefined}
          style={{ ["--vn-progress" as string]: `${(n / HOURS) * 100}%` }}
          onChange={(e) => onSeek(Number(e.target.value))}
          onPointerDown={onScrubStart}
          onKeyDown={onScrubStart}
        />
      </div>
    </div>
  );
}
