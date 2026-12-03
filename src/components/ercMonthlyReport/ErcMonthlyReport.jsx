import { useEffect, useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, LabelList } from 'recharts';
import Pagination from '../Pagination';
import Notification from '../Notification';
import { getPlantWise, getDefectWise, getUploadedMonths } from '../../services/ercMonthlyReportService';
import SearchSelect from '../railpad-rejection-basket/SearchSelect';
import useMonthlyUpload from './useMonthlyUpload';
import MonthlyReportUploadModal from './MonthlyReportUploadModal';
import UploadedReportView from './UploadedReportView';
import {
  PLANT_COLUMNS, DEFECT_COLUMNS, fmtCell, fmtNum, fmtPct, plantTotals, topProducers, lowestRejection,
} from './ercMonthlyReportColumns';
import { exportMonthlyExcel, exportMonthlyPdf } from './ercMonthlyReportExport';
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

const ReportTable = ({ columns, rows, total, loading, emptyText, groupHeads }) => {
  const { sorted, sort, toggle } = useSorted(rows, columns, 'manufacturer');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  useEffect(() => { setPage(0); }, [rows]);
  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const start = page * size;
  const view = sorted.slice(start, start + size);

  return (
    <div className="emr-table-card">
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
                <th key={c.key} onClick={() => toggle(c.key)} className={`${c.fmt ? 'emr-num' : ''} emr-col-${c.key}`}>
                  <span>{c.label}</span>
                  <i className={`fa-solid ${sort.key === c.key ? (sort.dir === 'asc' ? 'fa-sort-up' : 'fa-sort-down') : 'fa-sort'} emr-sort`} />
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
                  <td key={c.key} className={`${c.fmt ? 'emr-num' : 'emr-name'} emr-col-${c.key} ${c.defect && c.value(r) > 0 ? 'emr-defect-hit' : ''}`}>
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
                {columns.map(c => <td key={c.key} className={`${c.fmt ? 'emr-num' : 'emr-name'} emr-col-${c.key}`}>{fmtCell(c, total)}</td>)}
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

const TopChart = ({ title, data, color, unit, loading }) => (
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

/* ---------- month picker ---------- */
const MonthPicker = ({ onPick, year, onYear }) => {
  const today = istToday();
  const thisMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const yearOptions = Array.from({ length: today.getFullYear() - FIRST_YEAR + 1 }, (_, i) => {
    const y = String(today.getFullYear() - i);
    return { value: y, label: y };
  });
  const [uploaded, setUploaded] = useState([]);

  useEffect(() => {
    let alive = true;
    setUploaded([]);
    getUploadedMonths(PRODUCT, year).then((m) => { if (alive) setUploaded(m); }).catch(() => {});
    return () => { alive = false; };
  }, [year]);

  return (
    <div className="emr-picker">
      <div className="emr-picker-head">
        <div>
          <h3>Select a month</h3>
          <p>ERC process inspection report for the month, with financial-year cumulative figures up to its end.</p>
        </div>
        <div className="emr-fy">
          <SearchSelect label="Year" value={String(year)} options={yearOptions} onChange={(v) => v && onYear(Number(v))} />
        </div>
      </div>
      <div className="emr-month-grid">
        {MONTHS.map((m, idx) => {
          const key = monthKey(year, idx);
          const future = key > thisMonth;
          const hasUpload = uploaded.includes(idx + 1);
          return (
            <button key={key} type="button" className={`emr-month ${key === thisMonth ? 'emr-month-current' : ''}`} disabled={future} onClick={() => onPick(key)}>
              <span className="emr-month-name">{FULL[m]}</span>
              <span className="emr-month-year">{year}</span>
              {key === thisMonth && <span className="emr-month-tag">In progress</span>}
              {hasUpload && <span className="emr-month-upload"><i className="fa-solid fa-file-arrow-up" /> Uploaded</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ---------- report ---------- */
const ErcMonthlyReport = () => {
  const [month, setMonth] = useState(null);
  const [year, setYear] = useState(() => istToday().getFullYear());
  const [view, setView] = useState('uploaded');
  const [uploadOpen, setUploadOpen] = useState(false);
  const uploads = useMonthlyUpload(PRODUCT, month);
  const [plants, setPlants] = useState([]);
  const [defects, setDefects] = useState({ rows: [], total: null });
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState(null);
  const notify = (message, type = 'success') => setToast({ message, type, id: Date.now() });

  useEffect(() => {
    if (!month) return undefined;
    let alive = true;
    setLoading(true);
    Promise.all([getPlantWise(month), getDefectWise(month)])
      .then(([p, d]) => { if (alive) { setPlants(p); setDefects({ rows: d.rows || [], total: d.total }); } })
      .catch(() => { if (alive) { setPlants([]); setDefects({ rows: [], total: null }); notify('Could not load the monthly report. Please try again.', 'error'); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [month]);

  const totals = useMemo(() => plantTotals(plants), [plants]);
  const producers = useMemo(() => topProducers(plants), [plants]);
  const lowRej = useMemo(() => lowestRejection(plants), [plants]);

  if (!month) {
    return (
      <div className="emr-root">
        <div className="emr-header"><div><h2>Monthly Report</h2><p>ERC process inspection</p></div></div>
        <MonthPicker year={year} onYear={setYear} onPick={(key) => { setView('uploaded'); setMonth(key); }} />
      </div>
    );
  }

  const monthLabel = monthLabelOf(month);
  const data = { monthLabel, month, plants, defects };
  const doExport = async (kind) => {
    setExporting(true);
    try {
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
    { label: 'Qty under process – as of today', value: fmtNum(totals.qtyUnderProcess), unit: 'Nos.', icon: 'fa-gears' },
  ];
  const disabled = loading || exporting;
  const { active, canUpload } = uploads.data;
  const showUploaded = !!active && view === 'uploaded';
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
          <button type="button" className="emr-back" onClick={() => setMonth(null)}><i className="fa-solid fa-arrow-left" /> Months</button>
          <div>
            <h2>ERC Process Inspection – {monthLabel}</h2>
            <p>Process ICs issued in the month; FY cumulative from 1 April up to the month end.</p>
          </div>
        </div>
        <div className="emr-actions">
          {!showUploaded && <button type="button" className="emr-btn" disabled={disabled} onClick={() => doExport('excel')}><i className="fa-solid fa-file-excel" /> Excel</button>}
          {!showUploaded && <button type="button" className="emr-btn emr-btn-primary" disabled={disabled} onClick={() => doExport('pdf')}><i className="fa-solid fa-file-pdf" /> Download PDF</button>}
          {canUpload && <button type="button" className="emr-btn" disabled={uploads.loading} onClick={() => setUploadOpen(true)}><i className="fa-solid fa-upload" /> Upload</button>}
        </div>
      </div>

      {active && (
        <div className="emr-switch" role="tablist" aria-label="Report source">
          <button type="button" role="tab" aria-selected={view === 'uploaded'} className={view === 'uploaded' ? 'on' : ''} onClick={() => setView('uploaded')}>Uploaded report</button>
          <button type="button" role="tab" aria-selected={view === 'system'} className={view === 'system' ? 'on' : ''} onClick={() => setView('system')}>System report</button>
        </div>
      )}

      {uploads.loading && !active && <div className="emr-skeleton emr-switch-skel" />}

      {showUploaded ? (
        <UploadedReportView product={PRODUCT} data={uploads.data} notify={notify} onDelete={uploads.remove} />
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
