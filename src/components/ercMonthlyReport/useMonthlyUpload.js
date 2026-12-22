import { useCallback, useEffect, useState } from 'react';
import { getMonthlyUpload, uploadMonthlyReport, deleteMonthlyUpload } from '../../services/ercMonthlyReportService';

// canViewSystem: null = not known yet, false = uploaded report only (Railway Board / Zonal Railway), true = both
const EMPTY = { active: null, history: [], canUpload: false, canViewSystem: null };

/** Logged in AS Railway Board / Zonal Railway (role chosen at login): uploaded report only, even if the user has other roles. */
const UPLOADED_ONLY_LOGIN = ['RAILWAY BOARD', 'RAILWAY_BOARD', 'RB', 'ZONAL RAILWAY'];
const loggedInUploadedOnly = () => UPLOADED_ONLY_LOGIN.includes((localStorage.getItem('roleName') || '').trim().toUpperCase());

/** Uploaded report of one month: { data, loading, upload, remove, reload }. month = 'yyyy-MM'. */
const useMonthlyUpload = (product, month) => {
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [year, mon] = month ? month.split('-').map(Number) : [null, null];

  const reload = useCallback(async () => {
    if (!year) return;
    setLoading(true);
    try {
      const d = await getMonthlyUpload(product, year, mon);
      const uploadedOnly = loggedInUploadedOnly();
      setData({
        ...EMPTY, ...d,
        canUpload: !uploadedOnly && !!d?.canUpload,
        canViewSystem: !uploadedOnly && d?.canViewSystem !== false,
      });
    } catch {
      setData({ ...EMPTY, canViewSystem: false });
    } finally {
      setLoading(false);
    }
  }, [product, year, mon]);

  // Keep the known access while switching months, so the screen does not flicker
  useEffect(() => { setData(d => ({ ...EMPTY, canViewSystem: d.canViewSystem })); reload(); }, [reload]);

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
