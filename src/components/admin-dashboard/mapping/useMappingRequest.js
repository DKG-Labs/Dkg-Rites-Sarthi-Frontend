import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Loads data with `fetcher(signal)` whenever `deps` change; aborts the previous request and ignores stale results.
 * Returns { data, loading, error, reload }.
 */
export default function useMappingRequest(fetcher, deps, { enabled = true } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return undefined;
    }
    const ctrl = new AbortController();
    setLoading(true);
    setError('');
    fetcherRef.current(ctrl.signal)
      .then((res) => { if (!ctrl.signal.aborted) setData(res); })
      .catch((e) => { if (!ctrl.signal.aborted && e.name !== 'AbortError') setError(e.message || 'Could not load data.'); })
      .finally(() => { if (!ctrl.signal.aborted) setLoading(false); });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, enabled]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, loading, error, reload };
}

/** Debounced copy of a value (search boxes). */
export function useDebounced(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}
