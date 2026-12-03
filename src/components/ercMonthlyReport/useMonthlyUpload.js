import { useCallback, useEffect, useState } from 'react';
import { getMonthlyUpload, uploadMonthlyReport, deleteMonthlyUpload } from '../../services/ercMonthlyReportService';

const EMPTY = { active: null, history: [], canUpload: false };

/** Uploaded report of one month: { data, loading, upload, remove, reload }. month = 'yyyy-MM'. */
const useMonthlyUpload = (product, month) => {
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [year, mon] = month ? month.split('-').map(Number) : [null, null];

  const reload = useCallback(async () => {
    if (!year) return;
    setLoading(true);
    try {
      setData(await getMonthlyUpload(product, year, mon));
    } catch {
      setData(EMPTY);
    } finally {
      setLoading(false);
    }
  }, [product, year, mon]);

  useEffect(() => { setData(EMPTY); reload(); }, [reload]);

  const upload = async (file, remarks) => {
    await uploadMonthlyReport({ product, year, month: mon, file, remarks });
    await reload();
  };
  const remove = async (id) => {
    await deleteMonthlyUpload(product, id);
    await reload();
  };

  return { data, loading, upload, remove, reload };
};

export default useMonthlyUpload;
