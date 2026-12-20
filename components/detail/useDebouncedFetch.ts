"use client";

import { useEffect, useState } from "react";

export interface FetchState<T> {
  /** Last successful result, kept on screen while the next one loads. */
  data: T | null;
  error: boolean;
}

/** Debounced, abortable fetch keyed by `key`; keeps the previous result while loading. */
export function useDebouncedFetch<T>(
  key: string,
  run: (signal: AbortSignal) => Promise<T>,
  delayMs = 200,
  reloadToken = 0,
): FetchState<T> {
  const [state, setState] = useState<FetchState<T>>({ data: null, error: false });
  useEffect(() => {
    const ac = new AbortController();
    const id = window.setTimeout(() => {
      run(ac.signal).then(
        (data) => {
          if (!ac.signal.aborted) setState({ data, error: false });
        },
        () => {
          if (!ac.signal.aborted) setState((s) => ({ ...s, error: true }));
        },
      );
    }, delayMs);
    return () => {
      window.clearTimeout(id);
      ac.abort();
    };
    // run is recreated each render; `key` captures its inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, delayMs, reloadToken]);
  return state;
}
