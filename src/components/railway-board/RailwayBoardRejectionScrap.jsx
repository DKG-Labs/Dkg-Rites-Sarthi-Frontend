import { useState, useEffect, useRef, useMemo } from 'react';
import { getBoardSummary, getLedger, getRejectionBreakup } from '../../services/scrapEntryService';
import ScrapLedgerTable from '../rejection-scrapping/ScrapLedgerTable';
import RejectionBreakupModal from './RejectionBreakupModal';
import { getRailpadBoardSummary, getScrapLedger } from '../../services/railpadScrapService';
import { getSleeperBoardSummary, getSleeperLedger } from '../../services/sleeperScrapService';
import { exportSleeperLedger } from './sleeperLedgerExport';
import SleeperScrapLedgerTable from './sleeper/SleeperScrapLedgerTable';
import { RowsSelect } from '../Pagination';
import './RailwayBoardRejectionScrap.css';

function SearchableSelect({ label, value, onChange, options, placeholder = 'All', disabled = false, searchable = true }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef(null);
  const inputRef = useRef(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter(o => o.toLowerCase().includes(q)) : options;
  }, [options, query]);

  useEffect(() => {
    if (open && inputRef.current) inputRef.current.focus();
  }, [open]);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const displayValue = value || placeholder;
  const isActive = !!value;

  const handleSelect = (val) => {
    onChange(val);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="ss-wrap" ref={ref}>
      {label && <span className="ss-label">{label}</span>}
      <button
        type="button"
        className={`ss-trigger ${open ? 'open' : ''} ${isActive ? 'active' : ''} ${disabled ? 'ss-disabled' : ''}`}
        onClick={() => { if (!disabled) setOpen(o => !o); }}
        disabled={disabled}
      >
        <span className="ss-trigger-text">{displayValue}</span>
        <svg className={`ss-chevron ${open ? 'up' : ''}`} viewBox="0 0 12 8" fill="none">
          <path d="M1 1l5 5 5-5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
        </svg>
      </button>
      {open && (
        <div className="ss-dropdown">
          {searchable && (
          <div className="ss-search-wrap">
            <svg className="ss-search-icon" viewBox="0 0 16 16" fill="none">
              <circle cx="6.5" cy="6.5" r="4.5" stroke="currentColor" strokeWidth="1.4"/>
              <path d="M10 10l3.5 3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
            </svg>
            <input
              ref={inputRef}
              className="ss-search-input"
              placeholder="Search…"
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
            {query && (
              <button className="ss-search-clear" onClick={() => setQuery('')}>✕</button>
            )}
          </div>
          )}
          <div className="ss-options">
            <button
              className={`ss-option ${!value ? 'selected' : ''}`}
              onClick={() => handleSelect('')}
            >
              <span>{placeholder}</span>
              {!value && <svg className="ss-check" viewBox="0 0 12 10" fill="none"><path d="M1 5l3.5 3.5L11 1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>}
            </button>
            {filtered.length === 0 ? (
              <div className="ss-no-results">No matches</div>
            ) : (
              filtered.map(opt => (
                <button
                  key={opt}
                  className={`ss-option ${value === opt ? 'selected' : ''}`}
                  onClick={() => handleSelect(opt)}
                >
                  <span>{opt}</span>
                  {value === opt && <svg className="ss-check" viewBox="0 0 12 10" fill="none"><path d="M1 5l3.5 3.5L11 1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function SortTh({ col, label, sortCol, sortDir, onSort }) {
  const active = sortCol === col;
  return (
    <th
      onClick={() => onSort(col)}
      style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        {label}
        <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 1, opacity: active ? 1 : 0.3 }}>
          <svg width="7" height="5" viewBox="0 0 7 5" fill={active && sortDir === 'asc' ? '#3b82f6' : '#94a3b8'}><path d="M3.5 0L7 5H0z"/></svg>
          <svg width="7" height="5" viewBox="0 0 7 5" fill={active && sortDir === 'desc' ? '#3b82f6' : '#94a3b8'}><path d="M3.5 5L0 0h7z"/></svg>
        </span>
      </span>
    </th>
  );
}

const UnderDevelopmentBanner = ({ product }) => (
  <div className="rbrs-under-dev">
    <div className="rbrs-under-dev-icon">🚧</div>
    <h3 className="rbrs-under-dev-title">Under Development</h3>
    <p className="rbrs-under-dev-sub">
      Rejection &amp; Disposal Monitoring for <strong>{product}</strong> is coming soon.
    </p>
  </div>
);

const SummarySkeletonRows = () => (
  <>
    {[1, 2, 3, 4, 5].map(i => (
      <tr key={i} className="rbrs-skel-row">
        {[80, 140, 100, 70, 70, 70, 90].map((w, j) => (
          <td key={j}><div className="rbrs-skeleton" style={{ width: w }} /></td>
        ))}
      </tr>
    ))}
  </>
);

export default function RailwayBoardRejectionScrap({ selectedProduct }) {
  const [view, setView] = useState('list');
  const [selectedPoi, setSelectedPoi] = useState(null);

  const [summaryRows, setSummaryRows] = useState([]);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');

  const [ledgerData, setLedgerData] = useState(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);

  const [breakupRow, setBreakupRow] = useState(null);
  const [breakupData, setBreakupData] = useState(null);
  const [breakupLoading, setBreakupLoading] = useState(false);
  const [breakupError, setBreakupError] = useState('');

  // Filters
  const [filterCompany, setFilterCompany] = useState('');
  const [filterPlant, setFilterPlant] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL'); // ALL | PENDING | COMPLETED
  // Date range (yyyy-mm-dd): Total Rejected / Total Disposed count only this period; Pending stays the current balance
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const ranged = Boolean(fromDate && toDate);
  // Reload only when the range is complete or cleared, not while just one date is picked
  const rangeKey = ranged ? `${fromDate}|${toDate}` : '';

  // Sorting
  const [sortCol, setSortCol] = useState('totalRejected');
  const [sortDir, setSortDir] = useState('desc');

  const handleSort = (col) => {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortCol(col); setSortDir('desc'); }
  };

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const PAGE_SIZES = [10, 15, 25, 50];

  useEffect(() => {
    setView('list');
    setSelectedPoi(null);
    setLedgerData(null);
    setFilterCompany('');
    setFilterPlant('');
    setFilterStatus('ALL');
  }, [selectedProduct]);

  useEffect(() => {
    const [from, to] = rangeKey ? rangeKey.split('|') : [undefined, undefined];
    if (selectedProduct === 'ERC') {
      setSummaryLoading(true);
      setSummaryError('');
      getBoardSummary('ERC', from, to)
        .then(data => setSummaryRows(data || []))
        .catch(e => setSummaryError(e.message || 'Failed to load summary'))
        .finally(() => setSummaryLoading(false));
    } else if (selectedProduct === 'Rail Pad') {
      setSummaryLoading(true);
      setSummaryError('');
      getRailpadBoardSummary(rangeKey ? { fromDate: from, toDate: to } : {})
        .then(data => {
          const mapped = (data || []).map((r, idx) => ({
            rowKey: `${r.plantId}|${r.productType || ''}|${idx}`,
            poiCode: r.plantId,
            companyName: r.manufacturer || r.vendorCode || r.plantId,
            unitName: r.placeOfInspection || r.plantId,
            productType: r.productType || '',
            totalRejected: Number(r.totalRejected || 0),
            totalScrapped: Number(r.totalScrapped || 0),
            pendingBalance: Number(r.pendingScrapQty || 0),
            lastScrappingDate: r.lastScrapDate || '—',
            raw: r,
          }));
          setSummaryRows(mapped);
        })
        .catch(e => setSummaryError(e.message || 'Failed to load summary'))
        .finally(() => setSummaryLoading(false));
    } else if (selectedProduct === 'Sleeper') {
      setSummaryLoading(true);
      setSummaryError('');
      getSleeperBoardSummary(from, to)
        .then(data => {
          const mapped = (data || []).map((r, idx) => ({
            rowKey: `${r.plantId}|${idx}`,
            poiCode: r.plantId,
            companyName: r.manufacturer || r.vendorCode || r.plantId,
            unitName: r.placeOfInspection || r.plantId,
            totalRejected: Number(r.totalRejected || 0),
            totalScrapped: Number(r.totalScrapped || 0),
            pendingBalance: Number(r.pendingScrapQty || 0),
            productionLast30Days: Number(r.productionLast30Days || 0),
            rejectedLast30Days: Number(r.rejectedLast30Days || 0),
            lastScrappingDate: r.lastScrapDate || '—',
            raw: r,
          }));
          setSummaryRows(mapped);
        })
        .catch(e => setSummaryError(e.message || 'Failed to load summary'))
        .finally(() => setSummaryLoading(false));
    } else {
      setSummaryRows([]);
    }
  }, [selectedProduct, rangeKey]);

  useEffect(() => {
    if (view !== 'detail' || !selectedPoi) return;
    setLedgerLoading(true);
    if (selectedProduct === 'Rail Pad') {
      getScrapLedger({ plantId: selectedPoi.poiCode, productType: selectedPoi.productType })
        .then(data => {
          const mappedRows = (data?.rows || []).map((r, i) => ({
            rowType: r.rowType,
            entryId: r.verificationId || r.sourceId || i,
            entryDate: r.date || '—',
            shift: r.callOrShift || '—',
            unitLineShedNo: r.reference || '—',
            stageOfInspection: r.stage || (r.transactionType && r.transactionType.includes('Process') ? 'Process' : r.transactionType && r.transactionType.includes('Final') ? 'Final' : '—'),
            rejectedQty: r.rejectedQty,
            scrappedQty: r.scrappedQty,
            pendingBalance: r.pendingBalance,
            ieName: r.engineer || '—',
            scrapVerificationId: r.verificationId || '—',
            remarks: r.defectReason || '',
            imageUrls: r.imageUrls || [],
          }));
          setLedgerData({
            poiCode: data?.plantId || selectedPoi.poiCode,
            totalRejected: data?.totalRejected ?? selectedPoi.totalRejected,
            totalScrapped: data?.totalScrapped ?? selectedPoi.totalScrapped,
            pendingBalance: data?.pendingBalance ?? selectedPoi.pendingBalance,
            rows: mappedRows,
          });
        })
        .catch(() => setLedgerData(null))
        .finally(() => setLedgerLoading(false));
    } else if (selectedProduct === 'Sleeper') {
      // Sleeper ledger rows already use the ERC ledger row shape
      getSleeperLedger(selectedPoi.poiCode)
        .then(data => setLedgerData({
          poiCode: data?.plantId || selectedPoi.poiCode,
          totalRejected: data?.totalRejected ?? selectedPoi.totalRejected,
          totalScrapped: data?.totalScrapped ?? selectedPoi.totalScrapped,
          pendingBalance: data?.pendingBalance ?? selectedPoi.pendingBalance,
          rows: data?.rows || [],
          pendingSleepers: data?.pendingSleepers || [],
        }))
        .catch(() => setLedgerData(null))
        .finally(() => setLedgerLoading(false));
    } else {
      getLedger(selectedPoi.poiCode)
        .then(data => setLedgerData(data))
        .catch(() => setLedgerData(null))
        .finally(() => setLedgerLoading(false));
    }
  }, [view, selectedPoi, selectedProduct]);

  const companies = useMemo(() => [...new Set(summaryRows.map(r => r.companyName).filter(Boolean))].sort(), [summaryRows]);
  const plants = useMemo(() => {
    const source = filterCompany
      ? summaryRows.filter(r => r.companyName === filterCompany)
      : summaryRows;
    return [...new Set(source.map(r => r.unitName).filter(Boolean))].sort();
  }, [summaryRows, filterCompany]);

  const filteredRows = useMemo(() => {
    return summaryRows.filter(r => {
      if (filterCompany && r.companyName !== filterCompany) return false;
      if (filterPlant && r.unitName !== filterPlant) return false;
      if (filterStatus === 'PENDING' && r.pendingBalance <= 0) return false;
      if (filterStatus === 'COMPLETED' && r.pendingBalance > 0) return false;
      return true;
    });
  }, [summaryRows, filterCompany, filterPlant, filterStatus]);

  // Reset to page 1 when filters, sort or page size change
  useEffect(() => { setPage(1); }, [filterCompany, filterPlant, filterStatus, pageSize, sortCol, sortDir]);

  const sortedRows = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filteredRows].sort((a, b) => {
      const av = a[sortCol] ?? '';
      const bv = b[sortCol] ?? '';
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
      return String(av).localeCompare(String(bv)) * dir;
    });
  }, [filteredRows, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const pageRows = sortedRows.slice((page - 1) * pageSize, page * pageSize);

  const handleRowClick = (row) => {
    setSelectedPoi(row);
    setView('detail');
    setLedgerData(null);
  };

  const handleBack = () => {
    setView('list');
    setSelectedPoi(null);
    setLedgerData(null);
  };

  const handleRejectionClick = async (row) => {
    setBreakupRow(row);
    setBreakupData(null);
    setBreakupError('');
    setBreakupLoading(true);
    try {
      const data = await getRejectionBreakup(
        selectedPoi.poiCode,
        row.entryDate,
        row.stageOfInspection,
        row.shift,
        row.unitLineShedNo
      );
      setBreakupData(data);
    } catch (e) {
      setBreakupError(e.message || 'Failed to load breakdown');
    } finally {
      setBreakupLoading(false);
    }
  };

  // Sleeper only: 30-day production / rejection columns and a ledger export for audits
  const isSleeper = selectedProduct === 'Sleeper';

  const handleExportExcel = async () => {
    const ExcelJS = (await import('exceljs')).default;
    const cols = [
      { header: 'S.No', key: 'sno', width: 7, num: true },
      { header: 'Manufacturer', key: 'company', width: 42 },
      { header: 'Plant', key: 'plant', width: 30 },
    ];
    if (sortedRows.some(r => r.productType)) cols.push({ header: 'Product Type', key: 'productType', width: 16 });
    if (isSleeper) {
      cols.push({ header: 'Production (30 Days)', key: 'prod30', width: 18, num: true, fill: 'FFDBEAFE' });
      cols.push({ header: 'Rejected (30 Days)', key: 'rej30', width: 17, num: true, fill: 'FFFFEDD5' });
    }
    cols.push(
      { header: ranged ? 'Rejected (Period)' : 'Total Rejected', key: 'rej', width: 17, num: true, fill: 'FFFFEDD5' },
      { header: ranged ? 'Disposed (Period)' : 'Total Disposed', key: 'disp', width: 17, num: true, fill: 'FFDCFCE7' },
      { header: 'Balance Pending', key: 'bal', width: 17, num: true, fill: 'FFFFEDD5' },
      { header: 'Last Disposal', key: 'last', width: 15 },
      { header: 'Status', key: 'status', width: 16 },
    );

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Rejection & Disposal', { views: [{ state: 'frozen', ySplit: 3 }] });
    ws.columns = cols.map(c => ({ key: c.key, width: c.width }));
    const lastCol = cols.length;
    const border = { top: { style: 'thin', color: { argb: 'FFD1D5DB' } }, left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } }, right: { style: 'thin', color: { argb: 'FFD1D5DB' } } };

    ws.mergeCells(1, 1, 1, lastCol);
    const title = ws.getCell(1, 1);
    title.value = `${selectedProduct} - Rejection & Disposal`;
    title.font = { bold: true, size: 14, color: { argb: 'FF065F46' } };
    title.alignment = { vertical: 'middle' };
    ws.getRow(1).height = 24;
    ws.mergeCells(2, 1, 2, lastCol);
    const fmt = d => (d ? d.split('-').reverse().join('/') : '');
    ws.getCell(2, 1).value = (ranged ? `Period: ${fmt(fromDate)} to ${fmt(toDate)}` : 'Period: All dates')
      + `   |   Generated: ${new Date().toLocaleDateString('en-GB')}`;
    ws.getCell(2, 1).font = { italic: true, size: 10, color: { argb: 'FF6B7280' } };

    const head = ws.getRow(3);
    cols.forEach((c, k) => {
      const cell = head.getCell(k + 1);
      cell.value = c.header;
      cell.font = { bold: true, size: 11, color: { argb: 'FF1F2937' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c.fill || 'FFE5E7EB' } };
      cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
      cell.border = border;
    });
    head.height = 30;

    sortedRows.forEach((r, i) => {
      const row = ws.addRow({
        sno: i + 1, company: r.companyName || '', plant: r.unitName || r.poiCode || '', productType: r.productType || '',
        prod30: r.productionLast30Days || 0, rej30: r.rejectedLast30Days || 0,
        rej: r.totalRejected || 0, disp: r.totalScrapped || 0, bal: r.pendingBalance || 0,
        last: r.lastScrappingDate && r.lastScrappingDate !== '—' ? fmt(String(r.lastScrappingDate).slice(0, 10)) : '',
        status: r.status || '',
      });
      cols.forEach((c, k) => {
        const cell = row.getCell(k + 1);
        cell.border = border;
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
        if (c.num && c.key !== 'sno') cell.numFmt = '#,##0';
        if (i % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAFB' } };
      });
    });

    const sum = key => sortedRows.reduce((acc, r) => acc + (r[key] || 0), 0);
    const total = ws.addRow({ company: 'Total', rej: sum('totalRejected'), disp: sum('totalScrapped'), bal: sum('pendingBalance'),
      prod30: sum('productionLast30Days'), rej30: sum('rejectedLast30Days') });
    cols.forEach((c, k) => {
      const cell = total.getCell(k + 1);
      cell.font = { bold: true };
      cell.border = border;
      cell.alignment = { horizontal: 'left' };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } };
      if (c.num && c.key !== 'sno') cell.numFmt = '#,##0';
    });
    ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: lastCol } };

    const buf = await wb.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedProduct.replace(/\s+/g, '_')}_Rejection_Disposal${ranged ? `_${fromDate}_to_${toDate}` : ''}_${new Date().toISOString().split('T')[0]}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSleeperExport = (kind) => {
    if (!selectedPoi) return;
    const label = `${selectedPoi.companyName || selectedPoi.poiCode}${selectedPoi.unitName ? ` — ${selectedPoi.unitName}` : ''}`;
    exportSleeperLedger(kind, label, selectedPoi.poiCode, ledgerData);
  };

  if (selectedProduct !== 'ERC' && selectedProduct !== 'Rail Pad' && selectedProduct !== 'Sleeper') {
    return <UnderDevelopmentBanner product={selectedProduct} />;
  }

  if (view === 'detail' && selectedPoi) {
    return (
      <>
      <div className="rbrs-detail">

        {/* ── Hero banner ── */}
        <div className="rbrs-hero">
          <div className="rbrs-hero-top">
            <button className="rbrs-back-btn" onClick={handleBack}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              Back
            </button>
            <nav className="rbrs-breadcrumb">
              <span className="rbrs-bc-root">Rejection &amp; Disposal</span>
              <span className="rbrs-bc-sep">›</span>
              <span className="rbrs-bc-current">
                {selectedPoi.companyName || selectedPoi.poiCode}
                {selectedPoi.unitName ? ` — ${selectedPoi.unitName}` : ''}
                {selectedPoi.productType ? ` (${selectedPoi.productType})` : ''}
              </span>
            </nav>
          </div>

          <div className="rbrs-hero-body">
            <div className="rbrs-hero-plant">
              <div className="rbrs-hero-plant-icon">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                  <rect x="2" y="10" width="4" height="12" rx="1" fill="currentColor" opacity=".7"/>
                  <rect x="8" y="6" width="4" height="16" rx="1" fill="currentColor"/>
                  <rect x="14" y="8" width="4" height="14" rx="1" fill="currentColor" opacity=".7"/>
                  <rect x="20" y="12" width="2" height="10" rx="1" fill="currentColor" opacity=".5"/>
                  <line x1="2" y1="22" x2="22" y2="22" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                </svg>
              </div>
              <div>
                <div className="rbrs-hero-company">{selectedPoi.companyName || selectedPoi.poiCode}</div>
                {selectedPoi.unitName && (
                  <div className="rbrs-hero-unit">
                    {selectedPoi.unitName}
                    {selectedPoi.productType ? ` · ${selectedPoi.productType}` : ''}
                  </div>
                )}
              </div>
            </div>
            <span className="rbrs-hero-poi-badge">{selectedPoi.poiCode}</span>
          </div>

          {/* ── KPI stat cards ── */}
          <div className="rbrs-stat-row">
            <div className="rbrs-stat rbrs-stat-rejected">
              <div className="rbrs-stat-icon-wrap">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.8"/>
                  <path d="M7 7l6 6M13 7l-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
                </svg>
              </div>
              <div className="rbrs-stat-body">
                <div className="rbrs-stat-label">Total Rejected</div>
                <div className="rbrs-stat-value">{(selectedPoi.totalRejected || 0).toLocaleString()}</div>
                <div className="rbrs-stat-unit">pieces</div>
              </div>
            </div>

            <div className="rbrs-stat rbrs-stat-scrapped">
              <div className="rbrs-stat-icon-wrap">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.8"/>
                  <path d="M6 10l3 3 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              <div className="rbrs-stat-body">
                <div className="rbrs-stat-label">Total Disposed</div>
                <div className="rbrs-stat-value">{(selectedPoi.totalScrapped || 0).toLocaleString()}</div>
                <div className="rbrs-stat-unit">pieces</div>
              </div>
            </div>

            <div className={`rbrs-stat ${selectedPoi.pendingBalance > 0 ? 'rbrs-stat-pending' : 'rbrs-stat-clear'}`}>
              <div className="rbrs-stat-icon-wrap">
                {selectedPoi.pendingBalance > 0 ? (
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                    <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.8"/>
                    <path d="M10 6v4l2.5 2.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                    <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.8"/>
                    <path d="M6 10l3 3 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                )}
              </div>
              <div className="rbrs-stat-body">
                <div className="rbrs-stat-label">Balance Pending</div>
                <div className="rbrs-stat-value">{(selectedPoi.pendingBalance || 0).toLocaleString()}</div>
                <div className="rbrs-stat-unit">{selectedPoi.pendingBalance > 0 ? 'awaiting disposal' : 'fully disposed'}</div>
              </div>
            </div>

            {selectedPoi.lastScrappingDate && (
              <div className="rbrs-stat rbrs-stat-date">
                <div className="rbrs-stat-icon-wrap">
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                    <rect x="3" y="4" width="14" height="13" rx="2" stroke="currentColor" strokeWidth="1.8"/>
                    <path d="M7 2v4M13 2v4M3 8h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
                  </svg>
                </div>
                <div className="rbrs-stat-body">
                  <div className="rbrs-stat-label">Last Disposal</div>
                  <div className="rbrs-stat-value rbrs-stat-date-val">{selectedPoi.lastScrappingDate}</div>
                  <div className="rbrs-stat-unit">disposal date</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Ledger section ── */}
        <div className="rbrs-ledger-section">
          <div className="rbrs-ledger-section-header">
            <div>
              <span className="rbrs-ledger-section-title">Rejection &amp; Disposal Ledger</span>
              <span className="rbrs-ledger-section-sub">Full history for this plant · Read-only</span>
            </div>
            {isSleeper ? (
              <div className="rbrs-export-group">
                <button
                  type="button"
                  className="rbrs-export-btn"
                  onClick={() => handleSleeperExport('excel')}
                  disabled={ledgerLoading || !(ledgerData?.rows || []).length}
                  title="Export ledger to Excel"
                >📊 Excel</button>
                <button
                  type="button"
                  className="rbrs-export-btn"
                  onClick={() => handleSleeperExport('pdf')}
                  disabled={ledgerLoading || !(ledgerData?.rows || []).length}
                  title="Export ledger to PDF"
                >📄 PDF</button>
              </div>
            ) : (
              <div className="rbrs-ledger-section-badge">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <circle cx="7" cy="7" r="6" stroke="#94a3b8" strokeWidth="1.4"/>
                  <path d="M7 4v3l2 2" stroke="#94a3b8" strokeWidth="1.4" strokeLinecap="round"/>
                </svg>
                Click a date to see defect breakdown
              </div>
            )}
          </div>
          {isSleeper ? (
            // Sleeper ledger: sleeper IDs per transaction, Pending Sleepers grid, drill-down with photos
            <SleeperScrapLedgerTable
              rows={ledgerData?.rows || null}
              loading={ledgerLoading}
              readOnly
              onRefresh={() => {}}
              pendingSleepers={ledgerData?.pendingSleepers || null}
              pendingLoading={ledgerLoading}
            />
          ) : (
            <ScrapLedgerTable
              rows={ledgerData?.rows || null}
              loading={ledgerLoading}
              readOnly={true}
              onRejectionClick={selectedProduct === 'ERC' ? handleRejectionClick : undefined}
            />
          )}
        </div>

      </div>

      {breakupRow && (
        <RejectionBreakupModal
          row={breakupRow}
          data={breakupData}
          loading={breakupLoading}
          error={breakupError}
          onClose={() => { setBreakupRow(null); setBreakupData(null); setBreakupError(''); }}
        />
      )}
    </>
    );
  }

  const totalRejected = filteredRows.reduce((s, r) => s + (r.totalRejected || 0), 0);
  const totalScrapped = filteredRows.reduce((s, r) => s + (r.totalScrapped || 0), 0);
  const totalPending  = filteredRows.reduce((s, r) => s + (r.pendingBalance || 0), 0);

  const getAvatar = (name) => (name ? name.trim()[0].toUpperCase() : '?');

  return (
    <div className="rbrs-wrap rbrs-modern">
      <div className="rbrs-header">
        <span className="rbrs-hero-icon" aria-hidden="true"><i className="fa-solid fa-recycle"></i></span>
        <div className="rbrs-hero-text">
          <h2 className="rbrs-title">Rejection &amp; Disposal Monitoring</h2>
          <p className="rbrs-subtitle">All plants overview · rejected, disposed &amp; pending quantities</p>
        </div>
        <span className="rbrs-hero-badge">{selectedProduct || 'ERC'}</span>
      </div>

      {/* KPI + Filters in one row */}
      <div className="rbrs-topbar">
        {!summaryLoading && filteredRows.length > 0 && (
          <div className="rbrs-kpi-strip">
            <div className="rbrs-kpi-card">
              <div className="rbrs-kpi-icon red">
                <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                  <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.8"/>
                  <path d="M7 7l6 6M13 7l-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
                </svg>
              </div>
              <div className="rbrs-kpi-body">
                <div className="rbrs-kpi-val">{totalRejected.toLocaleString()}</div>
                <div className="rbrs-kpi-lbl">Total Rejected</div>
              </div>
            </div>
            <div className="rbrs-kpi-card">
              <div className="rbrs-kpi-icon green">
                <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                  <path d="M4 10h12M16 10l-4-4M16 10l-4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              <div className="rbrs-kpi-body">
                <div className="rbrs-kpi-val">{totalScrapped.toLocaleString()}</div>
                <div className="rbrs-kpi-lbl">Total Disposed</div>
              </div>
            </div>
            <div className="rbrs-kpi-card">
              <div className="rbrs-kpi-icon orange">
                <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                  <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.8"/>
                  <path d="M10 6v4l2.5 2.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              <div className="rbrs-kpi-body">
                <div className="rbrs-kpi-val">{totalPending.toLocaleString()}</div>
                <div className="rbrs-kpi-lbl">Balance Pending</div>
              </div>
            </div>
          </div>
        )}

        <div className="rbrs-filters">
          <SearchableSelect
            label="Manufacturer"
            value={filterCompany}
            onChange={v => { setFilterCompany(v); setFilterPlant(''); }}
            options={companies}
            placeholder="All manufacturers"
          />
          <SearchableSelect
            label="Plant"
            value={filterPlant}
            onChange={setFilterPlant}
            options={plants}
            placeholder={filterCompany ? 'All plants' : 'Select manufacturer first'}
            disabled={!filterCompany}
          />
          <SearchableSelect
            label="Status"
            value={filterStatus === 'ALL' ? '' : filterStatus}
            onChange={v => setFilterStatus(v || 'ALL')}
            options={['PENDING', 'COMPLETED']}
            placeholder="All statuses"
            searchable={false}
          />
          <div className="rbrs-date-range">
            <label className="rbrs-date-label">From
              <input type="date" className="rbrs-date-input" value={fromDate} max={toDate || undefined}
                onChange={e => setFromDate(e.target.value)} />
            </label>
            <label className="rbrs-date-label">To
              <input type="date" className="rbrs-date-input" value={toDate} min={fromDate || undefined}
                onChange={e => setToDate(e.target.value)} />
            </label>
            {(fromDate || toDate) && (
              <button type="button" className="rbrs-date-clear" onClick={() => { setFromDate(''); setToDate(''); }}>Clear</button>
            )}
          </div>
          <button type="button" className="rbrs-export-btn" onClick={handleExportExcel}
            disabled={summaryLoading || sortedRows.length === 0}>
            <i className="fa-solid fa-file-excel"></i> Export Excel
          </button>
        </div>
      </div>

      {summaryError && (
        <div className="rbrs-error">{summaryError}</div>
      )}

      <div className="rbrs-table-wrap">
        <table className="rbrs-table">
          <thead>
            <tr>
              <th style={{ width: 48 }}>S.No</th>
              <SortTh col="companyName" label="Manufacturer & Plant" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
              {isSleeper && <SortTh col="productionLast30Days" label="Production (30 Days)" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />}
              {isSleeper && <SortTh col="rejectedLast30Days" label="Rejected (30 Days)" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />}
              <SortTh col="totalRejected" label={ranged ? 'Rejected (Period)' : 'Total Rejected'} sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
              <SortTh col="totalScrapped" label={ranged ? 'Disposed (Period)' : 'Total Disposed'} sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
              <SortTh col="pendingBalance" label="Balance Pending" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
              <SortTh col="lastScrappingDate" label="Last Disposal" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
              <SortTh col="status" label="Status" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
              <th style={{ width: 32 }}></th>
            </tr>
          </thead>
          <tbody>
            {summaryLoading ? (
              <SummarySkeletonRows />
            ) : filteredRows.length === 0 ? (
              <tr>
                <td colSpan={isSleeper ? 10 : 8}>
                  <div className="rbrs-empty">
                    <div className="rbrs-empty-icon"><i className="fa-solid fa-inbox"></i></div>
                    <p className="rbrs-empty-title">No data found</p>
                    <p className="rbrs-empty-sub">No rejection or disposal records match the current filters</p>
                  </div>
                </td>
              </tr>
            ) : (
              pageRows.map((row, idx) => {
                const isPending = row.pendingBalance > 0;
                return (
                  <tr
                    key={row.rowKey || `${row.poiCode}-${row.productType || ''}-${idx}`}
                    className={`rbrs-row ${isPending ? 'row-pending' : 'row-done'}`}
                    onClick={() => handleRowClick(row)}
                  >
                    <td className="rbrs-sr"><span>{(page - 1) * pageSize + idx + 1}</span></td>
                    <td>
                      <div className="rbrs-co-cell">
                        <div className="rbrs-co-avatar">{getAvatar(row.companyName)}</div>
                        <div className="rbrs-co-info">
                          <span className="rbrs-co-name">{row.companyName || '—'}</span>
                          <span className="rbrs-co-unit">
                            {row.unitName || row.poiCode}
                            {row.productType ? ` · ${row.productType}` : ''}
                          </span>
                        </div>
                      </div>
                    </td>
                    {isSleeper && (
                      <td>
                        <div className="rbrs-num-cell">
                          <span className="rbrs-num-val">{row.productionLast30Days?.toLocaleString() || 0}</span>
                          <span className="rbrs-num-label">cast</span>
                        </div>
                      </td>
                    )}
                    {isSleeper && (
                      <td className="rbrs-rejected">
                        <div className="rbrs-num-cell">
                          <span className="rbrs-num-val">{row.rejectedLast30Days?.toLocaleString() || 0}</span>
                          <span className="rbrs-num-label">
                            {row.productionLast30Days > 0
                              ? `${((row.rejectedLast30Days / row.productionLast30Days) * 100).toFixed(1)}%`
                              : 'pcs'}
                          </span>
                        </div>
                      </td>
                    )}
                    <td className="rbrs-rejected">
                      <div className="rbrs-num-cell">
                        <span className="rbrs-num-val">{row.totalRejected?.toLocaleString() || 0}</span>
                        <span className="rbrs-num-label">pcs</span>
                      </div>
                    </td>
                    <td className="rbrs-scrapped">
                      <div className="rbrs-num-cell">
                        <span className="rbrs-num-val">{row.totalScrapped?.toLocaleString() || 0}</span>
                        <span className="rbrs-num-label">pcs</span>
                      </div>
                    </td>
                    <td className={isPending ? 'rbrs-bal-high' : 'rbrs-bal-ok'}>
                      <div className="rbrs-num-cell">
                        <span className="rbrs-num-val">{row.pendingBalance?.toLocaleString() || 0}</span>
                        <span className="rbrs-num-label">{isPending ? 'pending' : 'cleared'}</span>
                      </div>
                    </td>
                    <td className="rbrs-date"><span>{row.lastScrappingDate || '—'}</span></td>
                    <td>
                      <span>
                        <span className={`rbrs-status-badge ${isPending ? 'pending' : 'completed'}`}>
                          {isPending ? 'Pending' : 'Completed'}
                        </span>
                      </span>
                    </td>
                    <td><span className="rbrs-row-arrow">›</span></td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {!summaryLoading && sortedRows.length > 0 && (
        <div className="rbrs-pagination">
          <div className="rbrs-pg-info">
            Showing {Math.min((page - 1) * pageSize + 1, sortedRows.length)}–{Math.min(page * pageSize, sortedRows.length)} of {sortedRows.length} plants
          </div>
          <div className="rbrs-pg-controls">
            <span className="rbrs-pg-label">Rows per page:</span>
            <RowsSelect
              value={Number(pageSize)}
              options={PAGE_SIZES}
              onChange={v => setPageSize(Number(v))}
            />
            <button className="rbrs-pg-btn" onClick={() => setPage(1)} disabled={page === 1}>«</button>
            <button className="rbrs-pg-btn" onClick={() => setPage(p => p - 1)} disabled={page === 1}>‹</button>
            <span className="rbrs-pg-current">Page {page} / {totalPages}</span>
            <button className="rbrs-pg-btn" onClick={() => setPage(p => p + 1)} disabled={page === totalPages}>›</button>
            <button className="rbrs-pg-btn" onClick={() => setPage(totalPages)} disabled={page === totalPages}>»</button>
          </div>
        </div>
      )}
    </div>
  );
}
