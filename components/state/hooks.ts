"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { HOURS } from "./types";

/** SSR-safe media query (false on the server). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", cb);
      return () => mql.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export function usePrefersReducedMotion(): boolean {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}

export const PLAYBACK_SPEEDS = [1, 2, 4] as const;
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];
/** ×1 = one hour every 120 ms (a week in ~20 s). */
const BASE_TICK_MS = 120;

/**
 * Week playback: advances `n` by one hour per tick while `playing`; stops at HOURS.
 * Pressing play at the end restarts from 0 (handled by the caller via `play()`).
 */
export function usePlayback(
  n: number,
  setN: (updater: (prev: number) => number) => void,
) {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const nRef = useRef(n);
  useEffect(() => {
    nRef.current = n;
  }, [n]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      if (nRef.current >= HOURS) {
        setPlaying(false);
        return;
      }
      setN((prev) => Math.min(HOURS, prev + 1));
    }, BASE_TICK_MS / speed);
    return () => window.clearInterval(id);
  }, [playing, speed, setN]);

  const toggle = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (nRef.current >= HOURS) setN(() => 0);
    setPlaying(true);
  };

  return { playing, setPlaying, toggle, speed, setSpeed };
}
