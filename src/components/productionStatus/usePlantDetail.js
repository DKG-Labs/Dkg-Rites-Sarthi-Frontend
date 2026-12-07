import { useCallback, useEffect, useRef, useState } from 'react';
import { getPlantDetail } from '../../services/productionStatusService';

/**
 * One plant's date-wise rows with filters and server-side paging: { data, loading, error, reload }.
 * A new request aborts the previous one so a slow old response never overwrites newer filters.
 */
export default function usePlantDetail(params) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const controller = useRef(null);
  const key = JSON.stringify(params);

  const load = useCallback(async () => {
    controller.current?.abort();
    const ctrl = new AbortController();
    controller.current = ctrl;
    setLoading(true);
    setError('');
    try {
      const res = await getPlantDetail(JSON.parse(key), ctrl.signal);
      if (!ctrl.signal.aborted) setData(res);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setError(e?.message || 'Could not load the plant details.');
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    load();
    return () => controller.current?.abort();
  }, [load]);

  return { data, loading, error, reload: load };
}
