import { useCallback, useEffect, useState } from 'react';
import { getProductionSummary } from '../../services/productionStatusService';

/** Plant-wise summary for a product, date range and filters: { data, loading, error, reload }. */
export default function useProductionSummary(product, from, to, filters) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const filterKey = JSON.stringify(filters);

  const load = useCallback(async () => {
    if (!product || !from || !to) return;
    setLoading(true);
    setError('');
    try {
      setData(await getProductionSummary({ product, from, to, ...JSON.parse(filterKey) }));
    } catch (e) {
      setData(null);
      setError(e?.message || 'Could not load the production status.');
    } finally {
      setLoading(false);
    }
  }, [product, from, to, filterKey]);

  useEffect(() => { load(); }, [load]);

  return { data, loading, error, reload: load };
}
