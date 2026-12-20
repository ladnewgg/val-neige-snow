"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import PisteMap from "./map/PisteMap";
import PisteDialog from "./detail/PisteDialog";
import Header from "./shell/Header";
import Legend from "./shell/Legend";
import PisteList from "./shell/PisteList";
import TimelineDock from "./shell/TimelineDock";
import { useMediaQuery, usePlayback } from "./state/hooks";
import { Icon } from "./state/icons";
import { HOURS, type MapColorMode } from "./state/types";
import { useValNeigeData } from "./state/useValNeigeData";

/** Desktop rail and drawer widths (px) — mirrored in the grid classes and in PisteDialog. */
const RAIL_W = 372;
const DRAWER_W = 440;
const GAP = 16;

/**
 * Page state owner: instant n (0…168, default 168), playback, selected piste,
 * map colour mode. Every child reads `data` + `n`; nothing fetches per tick.
 *
 * One DOM tree for every width (the map never remounts):
 * - < lg: header (sticky top) → map 44svh → piste list; the timeline dock is fixed
 *   at the bottom (thumb reach) and the dialog is a sheet that stops above it.
 * - ≥ lg: the map fills the screen; header + list form the left rail; the dock
 *   floats at the bottom; the dialog is a right drawer and the dock shrinks.
 */
export default function ValNeigeApp() {
  const { state, retry } = useValNeigeData();
  const data = state.status === "ready" ? state.data : null;

  const [n, setNState] = useState<number>(HOURS);
  const setN = useCallback((updater: (prev: number) => number) => {
    setNState((prev) => {
      const next = Math.round(updater(prev));
      return Math.max(0, Math.min(HOURS, Number.isFinite(next) ? next : prev));
    });
  }, []);
  const seek = useCallback((value: number) => setN(() => value), [setN]);

  const playback = usePlayback(n, setN);
  const { setPlaying } = playback;
  const pause = useCallback(() => setPlaying(false), [setPlaying]);
  const [selectedPisteId, setSelectedPisteId] = useState<string | null>(null);
  const [colorMode, setColorMode] = useState<MapColorMode>("status");
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  const selectPiste = useCallback((id: string | null) => setSelectedPisteId(id), []);
  const closeDialog = useCallback(() => setSelectedPisteId(null), []);

  const confidence = data ? data.timeline.confidence[n] : null;
  const dialogOpen = Boolean(data && selectedPisteId);

  // Mobile: the dock is fixed at the bottom; expose its height to the list and the sheet.
  const dockRef = useRef<HTMLDivElement>(null);
  const [dockH, setDockH] = useState(128);
  useEffect(() => {
    const el = dockRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setDockH(Math.round(el.getBoundingClientRect().height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const mapPadding = isDesktop
    ? {
        top: 80,
        left: RAIL_W + GAP * 2,
        right: (dialogOpen ? DRAWER_W + GAP : 0) + GAP * 2,
        bottom: dockH + GAP * 2,
      }
    : { top: 24, left: 24, right: 24, bottom: 56 };

  return (
    <main
      className="relative grid min-h-svh grid-cols-1 content-start bg-ink-950 text-text lg:h-svh lg:grid-cols-[372px_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)] lg:content-stretch lg:gap-x-4 lg:overflow-hidden lg:p-4"
      style={{ ["--vn-dock-h" as string]: `${dockH}px` }}
    >
      {/* Header: h1 + station + confidence */}
      <div className="sticky top-0 z-30 border-b border-line bg-ink-900/95 px-4 py-3 backdrop-blur-md lg:relative lg:col-start-1 lg:row-start-1 lg:rounded-t-[var(--radius-panel)] lg:border lg:border-b-line lg:px-5 lg:pb-4 lg:pt-5 lg:shadow-[var(--shadow-float)]">
        <Header station={data?.station ?? null} confidence={confidence} />
      </div>

      {/* Map — behind everything on desktop */}
      <section
        role="region"
        aria-label="Carte"
        className="relative h-[44svh] min-h-[280px] w-full overflow-hidden bg-ink-950 lg:absolute lg:inset-0 lg:h-auto"
      >
        <PisteMap
          data={data}
          n={n}
          selectedPisteId={selectedPisteId}
          onSelectPiste={selectPiste}
          colorMode={colorMode}
          padding={mapPadding}
        />
        <div
          className="absolute bottom-3 left-3 z-10 lg:bottom-auto lg:top-4"
          style={isDesktop ? { left: RAIL_W + GAP * 2 } : undefined}
        >
          <Legend colorMode={colorMode} onColorModeChange={setColorMode} />
        </div>
      </section>

      {/* Piste list (rail body on desktop) */}
      <div
        className="relative z-20 px-3 pt-4 lg:col-start-1 lg:row-start-2 lg:min-h-0 lg:self-start lg:max-h-full lg:overflow-y-auto lg:rounded-b-[var(--radius-panel)] lg:border lg:border-t-0 lg:border-line lg:bg-ink-900/95 lg:px-3 lg:py-3 lg:shadow-[var(--shadow-float)] lg:backdrop-blur-md"
        style={isDesktop ? undefined : { paddingBottom: dockH + 24 }}
      >
        {state.status === "error" && (
          <div
            role="alert"
            className="mb-3 flex items-start gap-3 rounded-[var(--radius-row)] border border-critical/40 bg-critical/10 p-3 text-sm"
          >
            <span className="mt-0.5 text-critical">
              <Icon name="info" />
            </span>
            <div className="flex-1">
              <p className="font-medium">Les données de la station n’ont pas pu être chargées.</p>
              <p className="mt-0.5 text-muted">Vérifiez que le serveur tourne, puis réessayez.</p>
            </div>
            <button
              type="button"
              onClick={retry}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[var(--radius-row)] bg-ink-700 px-3 text-sm font-medium hover:bg-ink-800"
            >
              <Icon name="refresh" />
              Réessayer
            </button>
          </div>
        )}
        <PisteList
          data={data}
          n={n}
          selectedPisteId={selectedPisteId}
          onSelect={selectPiste}
        />
      </div>

      {/* Timeline dock: fixed bottom on mobile, floating over the map on desktop */}
      <div
        ref={dockRef}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ink-900/95 px-3 pb-[max(10px,env(safe-area-inset-bottom))] pt-2 backdrop-blur-md lg:absolute lg:inset-x-auto lg:bottom-4 lg:rounded-[var(--radius-panel)] lg:border lg:px-4 lg:pb-3 lg:pt-3 lg:shadow-[var(--shadow-float)] lg:transition-[right] lg:duration-[var(--dur-sheet)] lg:ease-[var(--ease-out-expo)]"
        style={
          isDesktop
            ? { left: RAIL_W + GAP * 2, right: dialogOpen ? DRAWER_W + GAP * 2 : GAP }
            : undefined
        }
      >
        <TimelineDock
          data={data}
          n={n}
          onSeek={seek}
          playing={playback.playing}
          onTogglePlay={playback.toggle}
          speed={playback.speed}
          onSpeedChange={playback.setSpeed}
          onScrubStart={pause}
          compact={!isDesktop}
        />
      </div>

      {data && selectedPisteId && (
        <PisteDialog
          key={selectedPisteId}
          data={data}
          pisteId={selectedPisteId}
          n={n}
          onSeek={seek}
          onClose={closeDialog}
          variant={isDesktop ? "drawer" : "sheet"}
        />
      )}
    </main>
  );
}
