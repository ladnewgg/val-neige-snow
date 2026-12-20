import type {
  ExplainResponse,
  SegmentSeriesResponse,
  SourcesResponse,
} from "@/lib/contracts";

const seriesCache = new Map<string, Promise<SegmentSeriesResponse>>();

/** Series of a segment: fetched once per id (module cache); failures are evicted so "Réessayer" works. */
export function fetchSeries(id: string): Promise<SegmentSeriesResponse> {
  let p = seriesCache.get(id);
  if (!p) {
    p = fetch(`/api/segments/${encodeURIComponent(id)}/series`).then((r) => {
      if (!r.ok) throw new Error(`series ${r.status}`);
      return r.json() as Promise<SegmentSeriesResponse>;
    });
    p.catch(() => seriesCache.delete(id));
    seriesCache.set(id, p);
  }
  return p;
}

async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`${r.status}`);
  return (await r.json()) as T;
}

export function fetchExplain(id: string, at: string, signal: AbortSignal) {
  return getJson<ExplainResponse>(
    `/api/segments/${encodeURIComponent(id)}/explain?at=${encodeURIComponent(at)}`,
    signal,
  );
}

export function fetchSources(from: string, to: string, signal: AbortSignal) {
  return getJson<SourcesResponse>(
    `/api/sources?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    signal,
  );
}
