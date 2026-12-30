import React, { useEffect, useMemo, useState } from 'react';
import { getPlantCalibration, getCalibrationFile } from '../../services/plantCalibrationService';
import ProgressButton from '../common/ProgressButton';
import './PlantCalibrationView.css';

/**
 * IE – read-only view of a Rail Pad plant's Mandatory Documents / Instrument / Gauge calibration register,
 * as registered by the vendor (vendor Calibration module). Due-date status per item + the combined certificate.
 */
const CATEGORY_ORDER = { Document: 0, Gauge: 1, Instrument: 2 };
const PAGE_SIZE = 15;

const fmt = (d) => {
  const p = String(d || '').split('-');
  return p.length === 3 && p[0].length === 4 ? `${p[2]}-${p[1]}-${p[0]}` : (d || '—');
};
const daysLeft = (d) => {
  if (!d) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((new Date(d) - today) / 86400000);
};
const statusOf = (row) => {
  const left = daysLeft(row.calibrationDueDate);
  if (left === null || Number.isNaN(left)) return { key: 'none', label: '—' };
  if (left < 0) return { key: 'expired', label: `Expired ${-left}d ago` };
  if (left <= (row.notificationDays ?? 30)) return { key: 'due', label: `Due in ${left}d` };
  return { key: 'valid', label: 'Valid' };
};

const PlantCalibrationView = ({ plantIds = [] }) => {
  const plants = useMemo(() => [...new Set(plantIds.filter(Boolean).map(String))], [plantIds]);
  const [plantId, setPlantId] = useState(plants[0] || '');
  const [rows, setRows] = useState([]);
  const [certificate, setCertificate] = useState(null);
  // Starts in loading so the first paint is the skeleton, not a flash of the empty state
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState({ key: 'category', dir: 1 });
  const [page, setPage] = useState(1);

  useEffect(() => { if (!plants.includes(plantId)) setPlantId(plants[0] || ''); }, [plants, plantId]);

  useEffect(() => {
    if (!plantId) return undefined;
    let alive = true;
    setLoading(true); setError(''); setPage(1);
    getPlantCalibration(plantId)
      .then(register => {
        if (!alive) return;
        setRows(register?.items || []);
        setCertificate(register?.certificateFilePath ? { plantId: register.plantId, path: register.certificateFilePath } : null);
      })
      .catch(err => alive && setError(err.message || 'Could not load the calibration register.'))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [plantId, reloadKey]);

  const counts = useMemo(() => rows.reduce((c, r) => ({ ...c, [statusOf(r).key]: (c[statusOf(r).key] || 0) + 1 }), {}), [rows]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const value = (r) => (sort.key === 'category' ? `${CATEGORY_ORDER[r.category] ?? 9}${r.itemName}` : String(r[sort.key] || ''));
    return rows
      .filter(r => !q || [r.itemName, r.serialNumber, r.certifyingLabName, r.calibrationCertificateNo].some(v => String(v || '').toLowerCase().includes(q)))
      .sort((a, b) => value(a).localeCompare(value(b)) * sort.dir);
  }, [rows, search, sort]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const pageRows = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // Used by the ProgressButton (Button to Progress → tick); a failure shows the message and ends the progress
  const [fileError, setFileError] = useState('');
  const openCertificate = async () => {
    setFileError('');
    try {
      const url = URL.createObjectURL(await getCalibrationFile(certificate.plantId, certificate.path));
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      setFileError(err.message || 'Could not open the certificates.');
      throw err;
    }
  };
  const sortBy = (key) => setSort(s => ({ key, dir: s.key === key ? -s.dir : 1 }));
  // Sortable headers are buttons (keyboard + screen readers)
  const th = (key, label) => (
    <th aria-sort={sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="pcv-sort" onClick={() => sortBy(key)}>
        {label}<span aria-hidden="true">{sort.key === key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</span>
      </button>
    </th>
  );

  if (!plants.length) return <div className="pcv-empty">No plant selected for the calibration register.</div>;

  return (
    <section className="pcv" aria-label="Plant calibration register">
      <div className="pcv-head">
        <div>
          <h4>⚖️ Plant Calibration Register</h4>
          <p>Mandatory documents, instruments and gauges registered by the vendor (read-only).</p>
        </div>
        <div className="pcv-tools">
          {plants.length > 1 && (
            <select value={plantId} onChange={e => setPlantId(e.target.value)} aria-label="Plant">
              {plants.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          )}
          <input type="search" placeholder="Search item, serial, lab…" value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }} />
          {certificate && (
            <ProgressButton className="pcv-btn" onClick={openCertificate} busyLabel="Opening…" doneLabel="Opened">
              View Certificates
            </ProgressButton>
          )}
        </div>
      </div>

      <div className="pcv-kpis">
        <div className="pcv-kpi"><span>Registered</span><b>{rows.length}</b></div>
        <div className="pcv-kpi is-valid"><span>Valid</span><b>{counts.valid || 0}</b></div>
        <div className="pcv-kpi is-due"><span>Due soon</span><b>{counts.due || 0}</b></div>
        <div className="pcv-kpi is-expired"><span>Expired</span><b>{counts.expired || 0}</b></div>
      </div>

      {error && (
        <div className="pcv-error" role="alert">
          <span>{error}</span>
          <button type="button" className="pcv-retry" onClick={() => setReloadKey(k => k + 1)}>Retry</button>
        </div>
      )}
      {fileError && <div className="pcv-error" role="alert"><span>{fileError}</span></div>}

      <div className="pcv-table-wrap">
        <table className="pcv-table">
          <thead>
            <tr>
              {th('category', 'Category')}
              {th('itemName', 'Name of Document / Instrument / Gauge')}
              <th>Make Model</th>
              <th>Capacity / Range</th>
              {th('serialNumber', 'Serial / Document No.')}
              {th('certifyingLabName', 'Lab / Approving Authority')}
              <th>Certificate No.</th>
              {th('calibrationDate', 'Calibration / Issue Date')}
              {th('calibrationDueDate', 'Due / Validity Date')}
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {loading && Array.from({ length: 5 }).map((_, i) => (
              <tr key={`sk${i}`} className="pcv-skeleton">{Array.from({ length: 10 }).map((__, j) => <td key={j}><span /></td>)}</tr>
            ))}
            {!loading && pageRows.map(r => {
              const st = statusOf(r);
              return (
                <tr key={r.id || `${r.category}-${r.itemName}`} className="pcv-row">
                  <td><span className={`pcv-cat is-${String(r.category).toLowerCase()}`}>{r.category}</span></td>
                  <td className="pcv-name">{r.itemName}</td>
                  <td>{r.makeModel || '—'}</td>
                  <td>{r.capacityRange || '—'}</td>
                  <td>{r.serialNumber || '—'}</td>
                  <td>{r.certifyingLabName || '—'}</td>
                  <td>{r.calibrationCertificateNo || '—'}</td>
                  <td>{fmt(r.calibrationDate)}</td>
                  <td>{fmt(r.calibrationDueDate)}</td>
                  <td>
                    <span className={`pcv-status is-${st.key}`}
                      title={r.calibrationDueDate ? `Due / valid till ${fmt(r.calibrationDueDate)}` : undefined}>{st.label}</span>
                  </td>
                </tr>
              );
            })}
            {!loading && !shown.length && (
              <tr><td colSpan={10} className="pcv-none">
                {rows.length ? 'No items match the search.' : 'The vendor has not registered the calibration list for this plant yet.'}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <div className="pcv-pager">
          <button type="button" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</button>
          <span>Page {page} of {pages}</span>
          <button type="button" disabled={page === pages} onClick={() => setPage(p => p + 1)}>Next</button>
        </div>
      )}
    </section>
  );
};

export default PlantCalibrationView;
