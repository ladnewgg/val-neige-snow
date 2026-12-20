"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  GeometryResponse,
  StationResponse,
  TimelineResponse,
} from "@/lib/contracts";
import type { LoadState, PisteInfo, SegmentInfo, ValNeigeData } from "./types";

async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return (await res.json()) as T;
}

export function buildData(
  station: StationResponse,
  geometry: GeometryResponse,
  timeline: TimelineResponse,
): ValNeigeData {
  const segmentsById = new Map<string, SegmentInfo>();
  const timelineSeg = new Map(timeline.segments.map((s) => [s.id, s]));
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  const pisteMeta = new Map<
    string,
    { name: string; difficulty: PisteInfo["difficulty"]; segmentIds: string[] }
  >();

  for (const f of geometry.features) {
    const t = timelineSeg.get(f.id);
    if (!t) continue;
    segmentsById.set(f.id, {
      ...f.properties,
      id: f.id,
      depthCm: t.depthCm,
      fresh24hCm: t.fresh24hCm,
    });
    for (const [lon, lat] of f.geometry.coordinates) {
      minLon = Math.min(minLon, lon);
      maxLon = Math.max(maxLon, lon);
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
    }
    const meta = pisteMeta.get(f.properties.pisteId) ?? {
      name: f.properties.pisteName,
      difficulty: f.properties.difficulty,
      segmentIds: [],
    };
    meta.segmentIds.push(f.id);
    pisteMeta.set(f.properties.pisteId, meta);
  }

  const pistes: PisteInfo[] = timeline.pistes.flatMap((p) => {
    const meta = pisteMeta.get(p.id);
    if (!meta) return [];
    return [
      {
        id: p.id,
        name: meta.name,
        difficulty: meta.difficulty,
        segmentIds: meta.segmentIds,
        depthMinCm: p.depthMinCm,
        depthAvgCm: p.depthAvgCm,
        fresh24hCm: p.fresh24hCm,
        status: p.status,
      },
    ];
  });

  return {
    station,
    geometry,
    timeline,
    pistes,
    pistesById: new Map(pistes.map((p) => [p.id, p])),
    segmentsById,
    bounds: [
      [minLon, minLat],
      [maxLon, maxLat],
    ],
  };
}

/** Loads /api/station, /api/geometry and /api/timeline once; `retry` reloads after an error. */
export function useValNeigeData(): { state: LoadState; retry: () => void } {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    Promise.all([
      getJson<StationResponse>("/api/station", ctrl.signal),
      getJson<GeometryResponse>("/api/geometry", ctrl.signal),
      getJson<TimelineResponse>("/api/timeline", ctrl.signal),
    ])
      .then(([station, geometry, timeline]) => {
        setState({ status: "ready", data: buildData(station, geometry, timeline) });
      })
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        setState({
          status: "error",
          message: err instanceof Error ? err.message : "Erreur inconnue",
        });
      });
    return () => ctrl.abort();
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((a) => a + 1);
  }, []);

  return { state, retry };
}
