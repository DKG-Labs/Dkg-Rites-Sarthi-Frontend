import { useEffect, useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, LabelList } from 'recharts';
import Pagination from '../Pagination';
import Notification from '../Notification';
import FormulaTip from '../common/FormulaTip';
import { cachedMonthly } from './monthlyReportCache';
import { getPlantWise, getDefectWise, getUploadedMonths } from '../../services/ercMonthlyReportService';
import SearchSelect from '../railpad-rejection-basket/SearchSelect';
import useMonthlyUpload from './useMonthlyUpload';
import MonthlyReportUploadModal from './MonthlyReportUploadModal';
import UploadedReportView from './UploadedReportView';
import {
  PLANT_COLUMNS, DEFECT_COLUMNS, fmtCell, fmtNum, fmtPct, plantTotals, topProducers, lowestRejection,
} from './ercMonthlyReportColumns';
import './ErcMonthlyReport.css';

/*
 * ERC Monthly Report (Railway Dashboard → Monthly Report → Year → Month).
 * Pick a calendar year and month → uploaded report (if any, RITES Admin uploads) or the system report: plant-wise inspection (with Qty under process), top 10 producers,
 * top 10 lowest % rejection and firm-wise defect-wise rejection, with Excel / PDF export.
 */

const PRODUCT = 'ERC';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL = { Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June', Jul: 'July', Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December' };
const FIRST_YEAR = 2025; // SARTHI data starts in 2025

const istToday = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
const monthKey = (year, idx) => `${year}-${String(idx + 1).padStart(2, '0')}`;
const monthLabelOf = (key) => {
  const [y, m] = key.split('-').map(Number);
  return `${FULL[MONTHS[m - 1]]} ${y}`;
};

/* ---------- sortable, paginated table ---------- */
const useSorted = (rows, columns, initialKey) => {
  const [sort, setSort] = useState({ key: initialKey, dir: 'asc' });
  const sorted = useMemo(() => {
    const col = columns.find(c => c.key === sort.key);
    if (!col) return rows;
    return [...rows].sort((a, b) => {
      const x = col.value(a);
      const y = col.value(b);
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return sort.dir === 'asc' ? r : -r;
    });
  }, [rows, columns, sort]);
  const toggle = (key) => setSort(s => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }));
  return { sorted, sort, toggle };
};

export const ReportTable = ({ columns, rows, total, loading, emptyText, groupHeads }) => {
  const { sorted, sort, toggle } = useSorted(rows, columns, 'manufacturer');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  useEffect(() => { setPage(0); }, [rows]);
  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const start = page * size;
  const view = sorted.slice(start, start + size);

  return (
    <div className="emr-table-card">
      <FormulaTip />
      <div className="emr-table-scroll">
        <table className="emr-table">
          <thead>
            {groupHeads && (
              <tr>
                <th rowSpan={1} colSpan={groupHeads.lead} />
                {groupHeads.groups.map(g => <th key={g.label} colSpan={g.span} className="emr-group-head">{g.label}</th>)}
                {groupHeads.trail > 0 && <th colSpan={groupHeads.trail} />}
              </tr>
            )}
            <tr>
              <th className="emr-sno">S.No.</th>
              {columns.map(c => (
                <th key={c.key} onClick={() => toggle(c.key)} data-tip={c.tip || (c.defect ? `Σ rejected qty with reason "${c.label}" in the month` : undefined)} className={`${c.fmt ? 'emr-num' : ''} ${c.defect ? 'emr-defect-col' : ''} emr-col-${c.key}`}>
                  <div className="emr-th">
                    <span>{c.label}</span>
                    <i className={`fa-solid ${sort.key === c.key ? (sort.dir === 'asc' ? 'fa-sort-up' : 'fa-sort-down') : 'fa-sort'} emr-sort`} />
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && Array.from({ length: 5 }).map((_, i) => (
              <tr key={`sk${i}`}>
                {Array.from({ length: columns.length + 1 }).map((__, j) => <td key={j}><div className="emr-skeleton" /></td>)}
              </tr>
            ))}
            {!loading && view.map((r, i) => (
              <tr key={`${r.poiCode || r.vendorCode || r.manufacturer}-${i}`}>
                <td className="emr-sno">{start + i + 1}</td>
                {columns.map(c => (
                  <td key={c.key} className={`${c.fmt ? 'emr-num' : 'emr-name'} emr-col-${c.key} ${c.defect ? 'emr-defect-col' : ''} ${c.defect && c.value(r) > 0 ? 'emr-defect-hit' : ''}`}>
                    {fmtCell(c, r)}
                  </td>
                ))}
              </tr>
            ))}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={columns.length + 1} className="emr-empty"><i className="fa-regular fa-folder-open" /> {emptyText}</td></tr>
            )}
          </tbody>
          {!loading && rows.length > 0 && total && (
            <tfoot>
              <tr>
                <td />
                {columns.map(c => <td key={c.key} className={`${c.fmt ? 'emr-num' : 'emr-name'} emr-col-${c.key} ${c.defect ? 'emr-defect-col' : ''}`}>{fmtCell(c, total)}</td>)}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {!loading && rows.length > size && (
        <Pagination
          currentPage={page}
          totalPages={pages}
          start={start}
          end={Math.min(start + size, sorted.length)}
          totalCount={sorted.length}
          onPageChange={setPage}
          rows={size}
          onRowsChange={(v) => { setSize(v); setPage(0); }}
          theme="teal"
        />
      )}
    </div>
  );
};

/* ---------- charts ---------- */
const clip = (s = '', n = 26) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Y-axis label in two lines: company, then unit (names are "<company> - <unit>"), so units of one firm stay apart. */
const UnitTick = ({ x, y, payload }) => {
  const full = String(payload?.value || '');
  const cut = full.lastIndexOf(' - ');
  const company = cut > 0 ? full.slice(0, cut) : full;
  const unit = cut > 0 ? full.slice(cut + 3) : '';
  return (
    <g transform={`translate(${x},${y})`}>
      <title>{full}</title>
      <text x={-6} y={unit ? -3 : 4} textAnchor="end" fontSize={11} fill="#334155">{clip(company)}</text>
      {unit && <text x={-6} y={10} textAnchor="end" fontSize={10} fill="#64748b">{clip(unit, 30)}</text>}
    </g>
  );
};

export const TopChart = ({ title, data, color, unit, loading }) => (
  <div className="emr-chart-card">
    <h4 className="emr-chart-title">{title}</h4>
    {loading ? <div className="emr-skeleton emr-chart-skel" /> : data.length === 0 ? (
      <div className="emr-empty"><i className="fa-regular fa-chart-bar" /> No inspection in this month</div>
    ) : (
      <div className="emr-chart-body">
        <ResponsiveContainer width="100%" height={Math.max(280, data.length * 42)}>
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 48, left: 8, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
            <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
            <YAxis type="category" dataKey="name" width={190} interval={0} tick={<UnitTick />} />
            <Tooltip formatter={(v) => [unit === '%' ? fmtPct(v) : `${v} lakh`, unit === '%' ? '% Rejection' : 'Inspected']} />
            <Bar dataKey="value" fill={color} radius={[0, 4, 4, 0]} barSize={18}>
              <LabelList dataKey="value" position="right" formatter={(v) => (unit === '%' ? fmtPct(v) : v)} style={{ fontSize: 11, fill: '#0f172a' }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    )}
  </div>
);

/** dd/mm/yyyy of the month end, or today while the month is running (Qty under process date). */
const asOnLabel = (key) => {
  const [y, m] = key.split('-').map(Number);
  const end = new Date(y, m, 0);
  const t = istToday();
  const d = end > t ? t : end;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

/* ---------- month switcher (in the report header) ---------- */
const currentMonthKey = () => { const t = istToday(); return monthKey(t.getFullYear(), t.getMonth()); };
const shiftMonth = (key, delta) => {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return monthKey(d.getFullYear(), d.getMonth());
};

const MonthSwitcher = ({ month, onChange }) => {
  const thisMonth = currentMonthKey();
  const [year, mon] = month.split('-').map(Number);
  const [uploaded, setUploaded] = useState([]);

  useEffect(() => {
    let alive = true;
    setUploaded([]);
    getUploadedMonths(PRODUCT, year).then((m) => { if (alive) setUploaded(m); }).catch(() => {});
    return () => { alive = false; };
  }, [year]);

  const lastYear = Number(thisMonth.slice(0, 4));
  const yearOptions = Array.from({ length: lastYear - FIRST_YEAR + 1 }, (_, i) => {
    const y = String(lastYear - i);
    return { value: y, label: y };
  });
  const monthOptions = MONTHS.map((m, idx) => ({ key: monthKey(year, idx), idx }))
    .filter((o) => o.key <= thisMonth)
    .map(({ key, idx }) => ({
      value: String(idx + 1),
      label: `${FULL[MONTHS[idx]]}${uploaded.includes(idx + 1) ? ' · Uploaded' : ''}`,
    }));
  const prev = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  const pickYear = (y) => {
    const key = monthKey(Number(y), mon - 1);
    onChange(key > thisMonth ? thisMonth : key);
  };

  return (
    <div className="emr-switcher" role="group" aria-label="Report month">
      <button type="button" className="emr-switch-arrow" aria-label="Previous month"
        disabled={Number(prev.slice(0, 4)) < FIRST_YEAR} onClick={() => onChange(prev)}><i className="fa-solid fa-chevron-left" /></button>
      <div className="emr-switch-month">
        <SearchSelect value={String(mon)} options={monthOptions} onChange={(v) => v && onChange(monthKey(year, Number(v) - 1))} />
      </div>
      <div className="emr-switch-year">
        <SearchSelect value={String(year)} options={yearOptions} onChange={(v) => v && pickYear(v)} />
      </div>
      <button type="button" className="emr-switch-arrow" aria-label="Next month"
        disabled={next > thisMonth} onClick={() => onChange(next)}><i className="fa-solid fa-chevron-right" /></button>
    </div>
  );
};

/* ---------- report ---------- */
/** readOnly: view / download only (Admin, Super Admin, CM screens) – no upload or delete even for a RITES Admin user. */
/** Railway Board / Zonal Railway when the month has no uploaded report (shared by ERC / Sleeper / Rail Pad). */
export const UploadedOnlyEmpty = ({ loading, monthLabel }) => (
  loading
    ? <div className="emr-skeleton emr-switch-skel" />
    : <div className="emr-empty"><i className="fa-regular fa-folder-open" /> No report uploaded for {monthLabel}</div>
);

const ErcMonthlyReport = ({ readOnly = false }) => {
  const [month, setMonth] = useState(currentMonthKey);
  const [view, setView] = useState('uploaded');
  const [uploadOpen, setUploadOpen] = useState(false);
  const uploads = useMonthlyUpload(PRODUCT, month);
  const [plants, setPlants] = useState([]);
  const [defects, setDefects] = useState({ rows: [], total: null });
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState(null);
  const notify = (message, type = 'success') => setToast({ message, type, id: Date.now() });

  // Railway Board / Zonal Railway see only the uploaded report: the system report is never loaded for them
  const systemAllowed = uploads.data.canViewSystem === true;
  useEffect(() => {
    if (!month || !systemAllowed) return undefined;
    let alive = true;
    setLoading(true);
    Promise.all([
      cachedMonthly('ERC', month, 'plants', () => getPlantWise(month)),
      cachedMonthly('ERC', month, 'defects', () => getDefectWise(month)),
    ])
      .then(([p, d]) => { if (alive) { setPlants(p); setDefects({ rows: d.rows || [], total: d.total }); } })
      .catch(() => { if (alive) { setPlants([]); setDefects({ rows: [], total: null }); notify('Could not load the monthly report. Please try again.', 'error'); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [month, systemAllowed]);

  const totals = useMemo(() => plantTotals(plants), [plants]);
  const producers = useMemo(() => topProducers(plants), [plants]);
  const lowRej = useMemo(() => lowestRejection(plants), [plants]);

  const monthLabel = monthLabelOf(month);
  const data = { monthLabel, month, plants, defects };
  const doExport = async (kind) => {
    setExporting(true);
    try {
      // ExcelJS / jsPDF are loaded only when a download is asked for (smaller first load)
      const { exportMonthlyExcel, exportMonthlyPdf } = await import('./ercMonthlyReportExport');
      if (kind === 'excel') await exportMonthlyExcel(data);
      else exportMonthlyPdf(data);
      notify(`${kind === 'excel' ? 'Excel' : 'PDF'} downloaded`);
    } catch {
      notify('Export failed. Please try again.', 'error');
    } finally {
      setExporting(false);
    }
  };
  const pctOf = (r, i) => (i > 0 ? (r * 100) / i : 0);
  const kpis = [
    { label: 'Inspected – month', value: fmtNum(totals.processInspected), unit: 'Nos.', icon: 'fa-magnifying-glass' },
    { label: 'Accepted – month', value: fmtNum(totals.processAccepted), unit: 'Nos.', icon: 'fa-circle-check' },
    { label: 'Rejected – month', value: fmtNum(totals.processRejectedQty), unit: fmtPct(pctOf(totals.processRejectedQty, totals.processInspected)), icon: 'fa-circle-xmark' },
    { label: 'Inspected – FY cumulative', value: fmtNum(totals.fyInspected), unit: `${fmtPct(pctOf(totals.fyRejected, totals.fyInspected))} rejection`, icon: 'fa-layer-group' },
    { label: `Qty under process – as on ${asOnLabel(month)}`, value: fmtNum(totals.qtyUnderProcess), unit: 'Nos.', icon: 'fa-gears' },
  ];
  const disabled = loading || exporting;
  const canUpload = uploads.data.canUpload && !readOnly;
  const { active } = uploads.data;
  const uploadedOnly = uploads.data.canViewSystem === false;
  const showUploaded = !!active && (uploadedOnly || view === 'uploaded');
  const doUpload = async (file, remarks) => {
    await uploads.upload(file, remarks);
    setUploadOpen(false);
    setView('uploaded');
    notify('Report uploaded');
  };

  return (
    <div className="emr-root">
      <div className="emr-header">
        <div className="emr-header-left">
          <div>
            <h2>ERC Process Inspection – {monthLabel}{month === currentMonthKey() && <span className="emr-live">In progress</span>}</h2>
            <p>Process ICs issued in the month; FY cumulative from 1 April up to the month end.</p>
          </div>
        </div>
        <div className="emr-actions">
          <MonthSwitcher month={month} onChange={(key) => { setView('uploaded'); setMonth(key); }} />
          {systemAllowed && !showUploaded && <button type="button" className="emr-btn" disabled={disabled} onClick={() => doExport('excel')}><i className="fa-solid fa-file-excel" /> Excel</button>}
          {systemAllowed && !showUploaded && <button type="button" className="emr-btn emr-btn-primary" disabled={disabled} onClick={() => doExport('pdf')}><i className="fa-solid fa-file-pdf" /> Download PDF</button>}
          {canUpload && <button type="button" className="emr-btn" disabled={uploads.loading} onClick={() => setUploadOpen(true)}><i className="fa-solid fa-upload" /> Upload</button>}
        </div>
      </div>

      {active && systemAllowed && (
        <div className="emr-switch" role="tablist" aria-label="Report source">
          <button type="button" role="tab" aria-selected={view === 'uploaded'} className={view === 'uploaded' ? 'on' : ''} onClick={() => setView('uploaded')}>Uploaded report</button>
          <button type="button" role="tab" aria-selected={view === 'system'} className={view === 'system' ? 'on' : ''} onClick={() => setView('system')}>System report</button>
        </div>
      )}

      {uploads.loading && !active && <div className="emr-skeleton emr-switch-skel" />}

      {showUploaded ? (
        <UploadedReportView product={PRODUCT} data={{ ...uploads.data, canUpload }} notify={notify} onDelete={uploads.remove} />
      ) : !systemAllowed ? (
        <UploadedOnlyEmpty loading={uploads.loading || uploads.data.canViewSystem === null} monthLabel={monthLabel} />
      ) : (
      <>

      <div className="emr-kpis">
        {kpis.map(k => (
          <div key={k.label} className="emr-kpi">
            <div className="emr-kpi-icon"><i className={`fa-solid ${k.icon}`} /></div>
            <div>
              <div className="emr-kpi-label">{k.label}</div>
              {loading ? <div className="emr-skeleton emr-kpi-skel" /> : <div className="emr-kpi-value">{k.value}</div>}
              <div className="emr-kpi-unit">{k.unit}</div>
            </div>
          </div>
        ))}
      </div>

      <section className="emr-section">
        <h3 className="emr-section-title">1. Plant-wise ERC process inspection</h3>
        <ReportTable
          columns={PLANT_COLUMNS}
          rows={plants}
          total={totals}
          loading={loading}
          emptyText="No process inspection in this month"
          groupHeads={{ lead: 3, groups: [{ label: 'Cumulative for FY (up to month end)', span: 4 }, { label: `Inspection in ${monthLabel}`, span: 4 }], trail: 1 }}
        />
      </section>

      <section className="emr-section emr-charts">
        <TopChart title={`2. Top 10 producers of ERC – ${monthLabel} (lakh Nos.)`} data={producers} color="#f59e0b" unit="lakh" loading={loading} />
        <TopChart title={`3. Top 10 ERC manufacturers with low % rejection – ${monthLabel}`} data={lowRej} color="#3b82f6" unit="%" loading={loading} />
      </section>

      <section className="emr-section">
        <h3 className="emr-section-title">4. Firm-wise defect-wise rejection (No. of ERC)</h3>
        <ReportTable columns={DEFECT_COLUMNS} rows={defects.rows} total={defects.total} loading={loading} emptyText="No process rejection data in this month" />
      </section>
      </>
      )}

      <MonthlyReportUploadModal open={uploadOpen} monthLabel={monthLabel} hasActive={!!active} onUpload={doUpload} onClose={() => setUploadOpen(false)} />

      {toast && <Notification key={toast.id} message={toast.message} type={toast.type} autoClose onClose={() => setToast(null)} />}
    </div>
  );
};

export default ErcMonthlyReport;
