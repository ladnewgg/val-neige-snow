"use client";

import { useEffect, useRef, useState } from "react";
import type { ExpressionSpecification, Map as MlMap, StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { usePrefersReducedMotion } from "../state/hooks";
import { ACCENT, INK_950 } from "../state/palette";
import type { MapColorMode, ValNeigeData } from "../state/types";
import MapFallback from "./MapFallback";
import MapSkeleton from "./MapSkeleton";
import MapTooltip from "./MapTooltip";
import { frameFor, placeHover, segmentColor, uphillBearing, type HoverInfo } from "./mapShared";

export interface PisteMapProps {
  /** null while loading: render a calm skeleton inside the region. */
  data: ValNeigeData | null;
  /** Instant 0…168. */
  n: number;
  selectedPisteId: string | null;
  onSelectPiste: (id: string) => void;
  colorMode: MapColorMode;
  /** Camera padding (px) so fitBounds / flyTo centre the visible area between floating panels. */
  padding: { top: number; right: number; bottom: number; left: number };
}

const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";
const DEM_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
const LOAD_TIMEOUT_MS = 5000;
const PITCH = 42;
const PITCH_SELECTED = 46;
const FLY_MS = 1200;

const LOCAL_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: "bg", type: "background", paint: { "background-color": INK_950 } }],
};

type Mode = "pending" | "map" | "fallback";

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/** True only for a hardware-accelerated WebGL context (software rendering makes the page unusable). */
function hasHardwareWebGl(): boolean {
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2", { failIfMajorPerformanceCaveat: true }) ??
      c.getContext("webgl", { failIfMajorPerformanceCaveat: true })) as WebGLRenderingContext | null;
    if (!gl) return false;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(
      gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "",
    );
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return !SOFTWARE_RENDERER.test(renderer);
  } catch {
    return false;
  }
}

const flag = (key: string): ExpressionSpecification => ["boolean", ["feature-state", key], false];
/** Zoom-scaled width (z11 / z13 / z15 base px), plus `extra`, with selection / hover boost. */
function widthExpr(stops: [number, number, number], extra: number, mult = 1): ExpressionSpecification {
  const at = (px: number): ExpressionSpecification => [
    "case",
    flag("selected"),
    (px * 1.3 + extra) * mult,
    flag("hover"),
    (px * 1.15 + extra) * mult,
    (px + extra) * mult,
  ];
  return ["interpolate", ["linear"], ["zoom"], 11, at(stops[0]), 13, at(stops[1]), 15, at(stops[2])];
}

const LINE_STOPS: [number, number, number] = [3.5, 7, 11];

/** Retint the OpenFreeMap dark style to the Val Neige palette and drop clutter. */
function retint(map: MlMap) {
  for (const layer of map.getStyle().layers) {
    const id = layer.id;
    try {
      // Sprites are not shipped offline: drop pattern fills and icons (avoids "Image could not be loaded").
      for (const key of Object.keys(layer.paint ?? {})) {
        if (key.endsWith("-pattern")) map.setPaintProperty(id, key as "fill-pattern", undefined);
      }
      if (layer.type === "symbol" && layer.layout && "icon-image" in layer.layout) {
        map.setLayoutProperty(id, "icon-image", undefined);
      }
      if (/poi|housenumber|building|aeroway|airport|mountain_peak|transit/.test(id) || layer.type === "fill-extrusion") {
        map.setLayoutProperty(id, "visibility", "none");
      } else if (layer.type === "background") {
        map.setPaintProperty(id, "background-color", "#0a111e");
      } else if (layer.type === "fill") {
        map.setPaintProperty(id, "fill-color", /water/.test(id) ? "#0f1a2c" : "#0b1322");
        map.setPaintProperty(id, "fill-outline-color", "rgba(0,0,0,0)");
      } else if (layer.type === "line") {
        map.setPaintProperty(id, "line-color", /water/.test(id) ? "#13213a" : "#18233a");
        map.setPaintProperty(id, "line-opacity", 0.7);
      } else if (layer.type === "symbol") {
        // Place names are other resorts: only our piste labels remain.
        map.setLayoutProperty(id, "visibility", "none");
      }
    } catch {
      /* a layer with an unexpected shape: leave it as is */
    }
  }
}

interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Pitch-aware framing: view-aligned ground extent, foreshortened by cos(pitch), fitted in the padded area. */
function frame(
  map: MlMap,
  data: ValNeigeData,
  pisteId: string | null,
  padding: Padding,
  pitch: number,
  duration: number,
) {
  const bearing = uphillBearing(data);
  const el = map.getContainer();
  const aw = Math.max(el.clientWidth - padding.left - padding.right, 80);
  const ah = Math.max(el.clientHeight - padding.top - padding.bottom, 80);
  const view = frameFor(data, pisteId, aw, ah, pitch, bearing);
  map.easeTo({ ...view, pitch, bearing, padding, duration, essential: false });
}

function applyColors(
  map: MlMap,
  data: ValNeigeData,
  n: number,
  mode: MapColorMode,
  selectedPisteId: string | null,
) {
  for (const p of data.pistes) {
    map.setFeatureState(
      { source: "labels", id: p.id },
      { dim: selectedPisteId !== null && selectedPisteId !== p.id },
    );
  }
  for (const seg of data.segmentsById.values()) {
    map.setFeatureState(
      { source: "pistes", id: seg.id },
      {
        color: segmentColor(data, seg.id, n, mode),
        selected: selectedPisteId === seg.pisteId,
        dim: selectedPisteId !== null && selectedPisteId !== seg.pisteId,
      },
    );
  }
}

export default function PisteMap(props: PisteMapProps) {
  const { data, n, selectedPisteId, onSelectPiste, colorMode, padding } = props;
  const reduced = usePrefersReducedMotion();
  const [mode, setMode] = useState<Mode>("pending");
  const [ready, setReady] = useState(false);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const latest = useRef({ data, n, selectedPisteId, onSelectPiste, colorMode, padding, reduced });
  const lastSelected = useRef<string | null>(null);
  const cameraDone = useRef(false);
  const hoveredId = useRef<string | null>(null);

  useEffect(() => {
    latest.current = { data, n, selectedPisteId, onSelectPiste, colorMode, padding, reduced };
  });

  // Map lifecycle: created once per loaded data set.
  useEffect(() => {
    if (!data) return;
    let cancelled = false;
    let timer: number | undefined;
    let current: MlMap | null = null;

    const dispose = () => {
      window.clearTimeout(timer);
      if (current) {
        current.remove();
        current = null;
        mapRef.current = null;
      }
      setReady(false);
    };

    (async () => {
      const carte = new URLSearchParams(window.location.search).get("carte");
      const canvasOk = carte === "3d" ? true : hasHardwareWebGl();
      if (carte === "simple" || !canvasOk) {
        if (!cancelled) setMode("fallback");
        return;
      }
      let maplibregl: typeof import("maplibre-gl");
      try {
        maplibregl = await import("maplibre-gl");
      } catch {
        if (!cancelled) setMode("fallback");
        return;
      }
      if (cancelled || !containerRef.current) return;
      try {
        // Bundlers break the worker URL maplibre derives from its own chunk: point it at the real file.
        maplibregl.setWorkerUrl(
          new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href,
        );
      } catch {
        /* keep the default */
      }

      const build = (remote: boolean) => {
        let loaded = false;
        let map: MlMap;
        try {
          map = new maplibregl.Map({
            container: containerRef.current as HTMLElement,
            style: remote ? STYLE_URL : LOCAL_STYLE,
            center: data.station.center,
            zoom: 12.5,
            pitch: PITCH,
            bearing: uphillBearing(data),
            maxPitch: 78,
            attributionControl: remote ? { compact: true } : false,
            fadeDuration: 0,
          });
        } catch {
          setMode("fallback");
          return;
        }
        current = map;
        // Offline-safe: the style references sprites we do not ship; give them a 1x1 transparent image.
        // Retint as soon as the style is parsed, before the first frame requests sprites.
        if (remote) map.once("style.load", () => retint(map));
        map.on("styleimagemissing", (e) => {
          if (!map.hasImage(e.id)) {
            map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) });
          }
        });
        mapRef.current = map;

        const fail = () => {
          if (loaded || cancelled) return;
          dispose();
          if (remote) build(false);
          else setMode("fallback");
        };
        timer = window.setTimeout(fail, LOAD_TIMEOUT_MS);

        map.on("error", (e) => {
          // Tile / DEM / glyph errors are expected offline: swallow. Style errors before load switch style.
          const ev = e as unknown as { sourceId?: string; tile?: unknown };
          if (!loaded && !ev.sourceId && !ev.tile) fail();
        });

        map.on("load", () => {
          loaded = true;
          window.clearTimeout(timer);
          try {
            setupLayers(map, remote);
          } catch {
            if (remote) {
              loaded = false;
              fail();
              return;
            }
          }
          const cur = latest.current;
          applyColors(map, data, cur.n, cur.colorMode, cur.selectedPisteId);
          frame(map, data, cur.selectedPisteId, cur.padding, cur.selectedPisteId ? PITCH_SELECTED : PITCH, 0);
          lastSelected.current = cur.selectedPisteId;
          cameraDone.current = true;
          map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
          setMode("map");
          setReady(true);
        });
      };

      const setupLayers = (map: MlMap, remote: boolean) => {
        const hasGlyphs = remote && !!map.getStyle().glyphs;
        if (remote) {
          map.addSource("dem", {
            type: "raster-dem",
            tiles: [DEM_URL],
            encoding: "terrarium",
            tileSize: 256,
            maxzoom: 15,
          });
          map.setTerrain({ source: "dem", exaggeration: 1.35 });
          map.addLayer({
            id: "hillshade",
            type: "hillshade",
            source: "dem",
            paint: {
              "hillshade-exaggeration": 0.3,
              "hillshade-shadow-color": "#04070d",
              "hillshade-highlight-color": "#9db6d3",
              "hillshade-accent-color": "#0a1020",
              "hillshade-illumination-direction": 315,
              "hillshade-illumination-anchor": "map",
            },
          });
          try {
            map.setSky({
              "sky-color": "#0a1530",
              "horizon-color": "#1b3a63",
              "fog-color": "#0c1422",
              "sky-horizon-blend": 0.6,
              "horizon-fog-blend": 0.5,
              "fog-ground-blend": 0.35,
            });
          } catch {
            /* sky unsupported: ignore */
          }
        }

        map.addSource("pistes", {
          type: "geojson",
          data: data.geometry as unknown as GeoJSON.FeatureCollection,
          promoteId: "segmentId",
        });
        // One label point per piste, at the middle vertex of its longest segment.
        const labelPoints = data.pistes.flatMap((p) => {
          let best: number[][] | null = null;
          let bestLen = -1;
          for (const f of data.geometry.features) {
            if (f.properties.pisteId !== p.id) continue;
            const c = f.geometry.coordinates;
            const len = c.reduce((t, q, i) => (i ? t + Math.hypot(q[0] - c[i - 1][0], q[1] - c[i - 1][1]) : 0), 0);
            if (len > bestLen) {
              bestLen = len;
              best = c;
            }
          }
          if (!best) return [];
          const mid = best[Math.floor(best.length / 2)];
          return [{ type: "Feature" as const, id: p.id, properties: { pisteId: p.id, name: p.name }, geometry: { type: "Point" as const, coordinates: [mid[0], mid[1]] } }];
        });
        map.addSource("labels", {
          type: "geojson",
          data: { type: "FeatureCollection", features: labelPoints } as unknown as GeoJSON.FeatureCollection,
          promoteId: "pisteId",
        });
        const dimOpacity: ExpressionSpecification = ["case", flag("dim"), 0.35, 1];
        const lineColor: ExpressionSpecification = ["coalesce", ["feature-state", "color"], "#52627b"];
        const round = { "line-cap": "round", "line-join": "round" } as const;
        map.addLayer({
          id: "pistes-accent",
          type: "line",
          source: "pistes",
          layout: round,
          paint: {
            "line-color": ACCENT,
            "line-width": widthExpr(LINE_STOPS, 0, 2.6),
            "line-opacity": ["case", flag("selected"), 0.5, 0],
            "line-blur": 3,
          },
        });
        map.addLayer({
          id: "pistes-glow",
          type: "line",
          source: "pistes",
          layout: round,
          paint: {
            "line-color": lineColor,
            "line-width": widthExpr(LINE_STOPS, 0, 2.5),
            "line-blur": 4,
            "line-opacity": ["case", flag("dim"), 0.1, 0.35],
          },
        });
        map.addLayer({
          id: "pistes-casing",
          type: "line",
          source: "pistes",
          layout: round,
          paint: {
            "line-color": INK_950,
            "line-width": widthExpr(LINE_STOPS, 3),
            "line-opacity": dimOpacity,
          },
        });
        map.addLayer({
          id: "pistes-line",
          type: "line",
          source: "pistes",
          layout: round,
          paint: {
            "line-color": lineColor,
            "line-width": widthExpr(LINE_STOPS, 0),
            "line-opacity": dimOpacity,
          },
        });
        if (hasGlyphs) {
          // Reuse a font the dark style already declares (so the glyph request does not 404).
          let font = "Noto Sans Regular";
          for (const l of map.getStyle().layers) {
            const tf = l.type === "symbol" ? l.layout?.["text-font"] : undefined;
            if (Array.isArray(tf) && typeof tf[0] === "string") {
              font = tf[0];
              break;
            }
          }
          map.addLayer({
            id: "pistes-labels",
            type: "symbol",
            source: "labels",
            minzoom: 10,
            layout: {
              "text-field": ["get", "name"],
              "text-font": [font],
              "text-size": ["interpolate", ["linear"], ["zoom"], 11, 13, 14, 16],
              "text-letter-spacing": 0.03,
              "text-anchor": "bottom",
              "text-offset": [0, -0.9],
              "text-allow-overlap": true,
              "text-ignore-placement": true,
              "text-pitch-alignment": "viewport",
              "text-rotation-alignment": "viewport",
            },
            paint: {
              "text-color": "#e9eff7",
              "text-halo-color": INK_950,
              "text-halo-width": 2,
              "text-halo-blur": 0.5,
              "text-opacity": ["case", flag("dim"), 0.35, 1],
            },
          });
        }
        map.addLayer({
          id: "pistes-hit",
          type: "line",
          source: "pistes",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": "#000000", "line-width": 20, "line-opacity": 0 },
        });

        const clearHover = () => {
          if (hoveredId.current) {
            map.setFeatureState({ source: "pistes", id: hoveredId.current }, { hover: false });
            hoveredId.current = null;
          }
          map.getCanvas().style.cursor = "";
          setHover(null);
        };
        map.on("mousemove", "pistes-hit", (e) => {
          const f = e.features?.[0];
          const id = f?.properties?.segmentId as string | undefined;
          if (!id) return;
          if (hoveredId.current !== id) {
            if (hoveredId.current) map.setFeatureState({ source: "pistes", id: hoveredId.current }, { hover: false });
            map.setFeatureState({ source: "pistes", id }, { hover: true });
            hoveredId.current = id;
          }
          map.getCanvas().style.cursor = "pointer";
          const w = map.getContainer().clientWidth;
          const h = map.getContainer().clientHeight;
          setHover(placeHover(id, e.point.x, e.point.y, w, h));
        });
        map.on("mouseleave", "pistes-hit", clearHover);
        map.on("click", "pistes-hit", (e) => {
          const pisteId = e.features?.[0]?.properties?.pisteId as string | undefined;
          if (pisteId) latest.current.onSelectPiste(pisteId);
        });
      };

      build(true);
    })();

    return () => {
      cancelled = true;
      dispose();
    };
  }, [data]);

  // Feature-state colours / dimming: no source reset, no per-segment React work.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !data) return;
    applyColors(map, data, n, colorMode, selectedPisteId);
  }, [ready, data, n, colorMode, selectedPisteId]);

  // Camera: station view, fly to the selected piste, and padding changes.
  const { top, right, bottom, left } = padding;
  useEffect(() => {
    const map = mapRef.current;
    const cur = latest.current;
    if (!ready || !map || !cur.data) return;
    const pad = { top, right, bottom, left };
    const duration = cur.reduced || !cameraDone.current ? 0 : FLY_MS;
    const selectionChanged = lastSelected.current !== cur.selectedPisteId || !cameraDone.current;
    lastSelected.current = cur.selectedPisteId;
    cameraDone.current = true;
    if (selectionChanged) {
      frame(map, cur.data, cur.selectedPisteId, pad, cur.selectedPisteId ? PITCH_SELECTED : PITCH, duration);
    } else {
      map.easeTo({ padding: pad, duration: cur.reduced ? 0 : 400 });
    }
  }, [ready, selectedPisteId, top, right, bottom, left]);

  if (!data) return <MapSkeleton />;
  if (mode === "fallback") {
    return (
      <MapFallback
        data={data}
        n={n}
        selectedPisteId={selectedPisteId}
        onSelectPiste={onSelectPiste}
        colorMode={colorMode}
        padding={padding}
      />
    );
  }
  return (
    <>
      <div
        className={`absolute inset-0 bg-ink-950 transition-opacity duration-500 motion-reduce:transition-none ${ready ? "opacity-100" : "opacity-0"}`}
      >
        <div ref={containerRef} className="h-full w-full" />
      </div>
      {!ready && <MapSkeleton />}
      <MapTooltip hover={hover} data={data} n={n} />
    </>
  );
}
