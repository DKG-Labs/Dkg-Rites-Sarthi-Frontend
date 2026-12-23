import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
    Chart as ChartJS, CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend,
} from 'chart.js';
import ExcelJS from 'exceljs/dist/exceljs.min.js';
import { API_BASE_URL } from '../../services/apiConfig';
import { getAuthToken } from '../../services/authService';
import { downloadCrisPoDocument } from '../../utils/helpers';
import { downloadSignedCertificateFile } from '../../services/certificateService';
import { fetchCallLetterDetails } from '../../call-desk-module/src/services/callLetterApi';
import { downloadOrNotifyCaseLetter } from '../../services/caseLetterService';
import { generateCallLetterPDF } from '../../call-desk-module/src/utils/generateCallLetterPDF';
import './AdminCallMonitor.css';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend);

/* Admin – All Calls: status + workflow transaction history (SRS: Inspection Call & Financial Monitoring). */

const BASE = `${API_BASE_URL}/api/admin/call-monitor`;
const EMPTY_FILTERS = {
    fromDate: '', toDate: '', product: '', callType: '', rio: '', vendor: '', ie: '', status: '', outcome: '', q: '',
    overdue: '', billed: '',
};
const STATUS_COLORS = {
    'Raised by Vendor': '#64748b', 'Assigned to IE': '#6366f1', 'Scheduled for Inspection': '#0ea5e9',
    'Under Inspection': '#f59e0b', 'Pending for IC Issuance': '#f97316', 'Pending for Closing': '#a855f7',
    'Pending for Billing': '#ec4899', 'Payment Pending': '#ef4444', 'Payment Done': '#10b981', Cancelled: '#94a3b8',
};
const OUTCOME_CLASS = { Accepted: 'ok', 'Partially Accepted': 'warn', Rejected: 'bad', Cancelled: 'muted' };

const COLUMNS = [
    { key: 'callId', label: 'Call ID' },
    { key: 'currentStatus', label: 'Current Status' },
    { key: 'callOutcome', label: 'Outcome' },
    { key: 'product', label: 'Product' },
    { key: 'callType', label: 'Call Type' },
    { key: 'rio', label: 'RIO' },
    { key: 'vendorName', label: 'Vendor' },
    { key: 'poSrNo', label: 'PO Sr. No.' },
    { key: 'callQty', label: 'Call Qty', num: true },
    { key: 'ieName', label: 'IE Name' },
    { key: 'desiredDate', label: 'Desired Date', date: true },
    { key: 'scheduledDate', label: 'Scheduled Date', date: true },
    { key: 'completionDate', label: 'Completion Date', date: true },
    { key: 'billingStatus', label: 'Billing Status' },
    { key: 'inspectionFee', label: 'Insp. Fee (₹)', money: true },
    { key: 'billingDone', label: 'Billing Done (₹)', money: true },
    { key: 'paymentDone', label: 'Payment Done (₹)', money: true },
    { key: 'paymentPending', label: 'Payment Pending (₹)', money: true },
];

const NA_TITLE = 'Not available: IBS does not send this amount and SARTHI does not store it yet.';

const authHeaders = () => {
    const token = getAuthToken() || '';
    return { 'Content-Type': 'application/json', Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}` };
};

const apiGet = async (path, params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
    const res = await fetch(`${BASE}${path}${qs ? `?${qs}` : ''}`, { headers: authHeaders() });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.success === false) throw new Error(body.message || `Request failed (${res.status})`);
    return body.data;
};

const fmtDate = (d) => {
    if (!d) return '–';
    const s = String(d).slice(0, 10).split('-');
    return s.length === 3 ? `${s[2]}-${s[1]}-${s[0]}` : String(d);
};
const fmtMoney = (v) => (v == null ? null : `₹ ${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);
const fmtNum = (v) => (v == null || v === '' ? '–' : Number(v).toLocaleString('en-IN'));
const fmtPoSrNo = (v) => {
    if (!v) return '';
    const s = String(v).trim();
    const sepIdx = s.indexOf(' / ');
    if (sepIdx === -1) return s;
    const po = s.slice(0, sepIdx).trim();
    const sr = s.slice(sepIdx + 3).trim();
    if (!po || !sr) return po || sr;
    if (sr.toLowerCase() === po.toLowerCase()) return po;
    if (sr.toLowerCase().startsWith(po.toLowerCase()) && /^[\s/-]/.test(sr.slice(po.length))) {
        const suffix = sr.slice(po.length).replace(/^[\s/-]+/, '').trim();
        return suffix ? `${po} / ${suffix}` : po;
    }
    return s;
};

/** IBS Billing API status (saved in ibs_call_registration.billing_status) → readable label. */
const BILLING_STATUS_LABEL = {
    COMPLETED: 'Billed & Paid', BILL_FETCHED: 'Bill Raised', PAYMENT_FETCHED: 'Payment Received',
    FAILED: 'Not Billed Yet', PENDING: 'Billing Pending',
};
const fmtBillingStatus = (v) => (v ? (BILLING_STATUS_LABEL[String(v).toUpperCase()] || String(v)) : null);
/** Case Letter is offered only for calls that are completed and sent to IBS. */
const CASE_LETTER_STATUSES = ['Pending for Billing', 'Payment Pending', 'Payment Done'];

const Money = ({ value }) => {
    const m = fmtMoney(value);
    return m ? <span>{m}</span> : <span className="acm-na" title={NA_TITLE}>N/A</span>;
};

const StatusPill = ({ status }) => (
    <span className="acm-pill" style={{ '--pill': STATUS_COLORS[status] || '#64748b' }}>{status || '–'}</span>
);

const cellClass = (c) => [c.num || c.money ? 'r' : '', c.key === 'callId' ? 'acm-sticky' : '', c.key === 'vendorName' ? 'acm-vendor' : '']
    .filter(Boolean).join(' ');

const renderCell = (c, r, openDetail, onStatus) => {
    const v = r[c.key];
    switch (c.key) {
        case 'callId': return <button className="acm-link" onClick={() => openDetail(v)}>{v}</button>;
        case 'currentStatus': return (
            <button className="acm-pill-btn" onClick={() => onStatus(v)} title={`Show all "${v}" calls`}>
                <StatusPill status={v} />
            </button>
        );
        case 'callOutcome': return v ? <span className={`acm-out ${OUTCOME_CLASS[v]}`}>{v}</span> : <span className="acm-dash">–</span>;
        case 'product': return <span className="acm-prod">{v}</span>;
        case 'vendorName': return <span title={v}>{v || '–'}</span>;
        case 'poSrNo': return fmtPoSrNo(v) || <span className="acm-dash">–</span>;
        case 'billingStatus': return fmtBillingStatus(v) || <span className="acm-dash">–</span>;
        default:
            if (c.money) return <Money value={v} />;
            if (c.date) return v ? fmtDate(v) : <span className="acm-dash">–</span>;
            if (c.num) return fmtNum(v);
            return v || <span className="acm-dash">–</span>;
    }
};

export default function AdminCallMonitor({ onNotify: onNotifyProp }) {
    // parent passes an inline callback; keep a stable reference so effects don't re-run on every render
    const notifyRef = useRef(onNotifyProp);
    notifyRef.current = onNotifyProp;
    const onNotify = useCallback((msg, sev) => notifyRef.current?.(msg, sev), []);
    const [tab, setTab] = useState('list');
    const [filters, setFilters] = useState(EMPTY_FILTERS);
    const [search, setSearch] = useState('');
    const [options, setOptions] = useState(null);
    const [list, setList] = useState({ rows: [], total: 0 });
    const [summary, setSummary] = useState(null);
    const [page, setPage] = useState(0);
    const [size, setSize] = useState(25);
    const [sort, setSort] = useState({ by: 'raisedDate', dir: 'desc' });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [detail, setDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const reqId = useRef(0);

    // Debounce free-text search into the common filters
    useEffect(() => {
        const t = setTimeout(() => setFilters((f) => (f.q === search ? f : { ...f, q: search })), 400);
        return () => clearTimeout(t);
    }, [search]);

    // KPI / chart click-through: narrows only the List, never the KPI numbers (kept apart from the common filters)
    const [drillF, setDrillF] = useState({});
    const listParams = useMemo(() => ({ ...filters, ...drillF }), [filters, drillF]);

    useEffect(() => { setPage(0); }, [filters, drillF, size]);

    useEffect(() => {
        apiGet('/filters').then(setOptions).catch((e) => onNotify?.(e.message, 'error'));
    }, [onNotify]);

    const load = useCallback(async () => {
        const id = ++reqId.current;
        setLoading(true);
        setError('');
        try {
            // summary is always loaded: it feeds the header strip and the Summary tab (server-cached, cheap)
            const [listData, sumData] = await Promise.all([
                tab === 'list' ? apiGet('/list', { ...listParams, page, size, sortBy: sort.by, sortDir: sort.dir }) : null,
                apiGet('/summary', filters),
            ]);
            if (id === reqId.current) {
                if (listData) setList(listData);
                setSummary(sumData);
            }
        } catch (e) {
            if (id === reqId.current) setError(e.message);
        } finally {
            if (id === reqId.current) setLoading(false);
        }
    }, [tab, filters, listParams, page, size, sort]);

    useEffect(() => { load(); }, [load]);

    const setFilter = (k, v) => setFilters((f) => ({ ...f, [k]: v }));
    const resetFilters = () => { setSearch(''); setFilters(EMPTY_FILTERS); setDrillF({}); };
    const activeCount = Object.entries(filters).filter(([, v]) => v).length + Object.keys(drillF).length;

    /** KPI / chart click → open List view showing those calls; KPI numbers stay unchanged */
    const drill = (patch) => {
        setDrillF(Object.fromEntries(Object.entries(patch).filter(([, v]) => v)));
        setTab('list');
    };
    const drillLabel = (k, v) => {
        if (k === 'overdue') return 'Desired date passed, inspection pending';
        if (k === 'billed') return 'Billed calls';
        if (k === 'paid') return 'Calls with payment received';
        if (k === 'vendor') return `Vendor: ${v}`;
        if (k === 'status' && v.split(',').length > 4) return 'Calls pending (not operationally completed)';
        if (k === 'status' && v.includes(',')) return 'Inspection pending calls';
        return `${{ status: 'Status', product: 'Product', rio: 'RIO', ie: 'IE' }[k] || k}: ${v}`;
    };

    const refresh = async () => {
        try {
            await fetch(`${BASE}/refresh`, { method: 'POST', headers: authHeaders() });
        } catch (e) { /* ignore: reload still runs */ }
        load();
        apiGet('/filters').then(setOptions).catch(() => {});
    };

    const openDetail = async (callNo) => {
        setDetail({ call: { callId: callNo } });
        setDetailLoading(true);
        try {
            setDetail(await apiGet('/details', { callNo }));
        } catch (e) {
            onNotify?.(e.message, 'error');
            setDetail(null);
        } finally {
            setDetailLoading(false);
        }
    };

    /** Fetch billing status of a call live from the IBS Billing API, then reload drawer + list. */
    const refreshBilling = async (callNo) => {
        try {
            const res = await fetch(`${BASE}/refresh-billing?callNo=${encodeURIComponent(callNo)}`, { method: 'POST', headers: authHeaders() });
            const body = await res.json().catch(() => ({}));
            if (!res.ok || body.success === false) throw new Error(body.message || `Request failed (${res.status})`);
            onNotify?.(`Billing status: ${fmtBillingStatus(body.data?.billingStatus) || '–'}`, 'success');
            setDetail(await apiGet('/details', { callNo }));
            load();
        } catch (e) {
            onNotify?.(e.message || 'Failed to fetch billing status', 'error');
        }
    };

    const toggleSort = (key) => setSort((s) => ({ by: key, dir: s.by === key && s.dir === 'asc' ? 'desc' : 'asc' }));

    const exportExcel = async () => {
        try {
            const data = await apiGet('/list', { ...listParams, page: 0, size: 5000, sortBy: sort.by, sortDir: sort.dir });
            const wb = new ExcelJS.Workbook();
            const ws = wb.addWorksheet('Inspection Calls');
            ws.columns = COLUMNS.map((c) => ({ header: c.label, key: c.key, width: c.key === 'vendorName' ? 36 : 18 }));
            data.rows.forEach((r) => ws.addRow(COLUMNS.reduce((o, c) => {
                o[c.key] = c.key === 'poSrNo'
                    ? fmtPoSrNo(r[c.key])
                    : c.key === 'billingStatus' ? (fmtBillingStatus(r[c.key]) || '')
                    : (c.date ? fmtDate(r[c.key]) : (r[c.key] ?? (c.money ? 'N/A' : '')));
                return o;
            }, {})));
            ws.getRow(1).font = { bold: true };
            const buf = await wb.xlsx.writeBuffer();
            const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = `Inspection_Call_Financial_Monitoring_${new Date().toISOString().slice(0, 10)}.xlsx`;
            a.click();
            URL.revokeObjectURL(url);
        } catch (e) {
            onNotify?.(e.message || 'Export failed', 'error');
        }
    };

    const totalPages = Math.max(1, Math.ceil((list.total || 0) / size));

    return (
        <div className="acm">
            <div className="acm-hero">
                <div className="acm-hero-top">
                    <div className="acm-hero-title">
                        <span className="acm-hero-ico"><i className="fa-solid fa-gauge-high" /></span>
                        <div>
                            <h2>Inspection Call &amp; Financial Monitoring</h2>
                            <p>Track every inspection call from raising to payment – ERC, Rail, Rail Pad &amp; Sleeper
                                {options?.scope && <span className="acm-scope" title="Data you can see, based on your role">
                                    <i className="fa-solid fa-shield-halved" /> {options.scope}</span>}
                            </p>
                        </div>
                    </div>
                    <div className="acm-head-actions">
                        <button className="acm-btn ghost" onClick={refresh} disabled={loading} title="Reload latest data">
                            <i className={`fa-solid fa-rotate ${loading ? 'fa-spin' : ''}`} /> Refresh
                        </button>
                        {tab === 'list' && (
                            <button className="acm-btn solid" onClick={exportExcel} disabled={loading || !list.total}>
                                <i className="fa-solid fa-file-excel" /> Download Excel
                            </button>
                        )}
                    </div>
                </div>
                <div className="acm-strip">
                    <StripStat label="Total Calls" value={summary?.kpis?.totalCalls} icon="fa-layer-group" onClick={() => drill({})} />
                    <StripStat label="Inspection Pending" value={summary?.kpis?.inspectionPending} icon="fa-hourglass-half"
                        onClick={() => drill({ status: 'Raised by Vendor,Assigned to IE,Scheduled for Inspection,Under Inspection' })} />
                    <StripStat label="Desired Date Passed" value={summary?.performance?.overdueDesiredDate} icon="fa-triangle-exclamation" warn
                        onClick={() => drill({ overdue: 'true' })} />
                    <StripStat label="Pending for Billing" value={summary?.kpis?.pendingForBilling} icon="fa-file-invoice"
                        onClick={() => drill({ status: 'Pending for Billing' })} />
                    <StripStat label="Payment Received" value={summary?.financial?.paymentDone} money icon="fa-indian-rupee-sign" />
                </div>
            </div>

            {/* ---------- Common filters ---------- */}
            <div className="acm-filters">
                <div className="acm-filter-top">
                    <div className="acm-search">
                        <i className="fa-solid fa-magnifying-glass" />
                        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by Call ID, Vendor name or PO number…" />
                        {search && <button className="acm-search-x" onClick={() => setSearch('')} aria-label="Clear search">×</button>}
                    </div>
                    <button className="acm-btn acm-reset" onClick={resetFilters} disabled={!activeCount && !search}>
                        <i className="fa-solid fa-filter-circle-xmark" /> Reset filters{activeCount ? ` (${activeCount})` : ''}
                    </button>
                </div>
                <div className="acm-filter-grid">
                    <label>From date<input type="date" value={filters.fromDate} onChange={(e) => setFilter('fromDate', e.target.value)} /></label>
                    <label>To date<input type="date" value={filters.toDate} min={filters.fromDate || undefined} onChange={(e) => setFilter('toDate', e.target.value)} /></label>
                    <Select label="Product" value={filters.product} items={options?.products} onChange={(v) => setFilter('product', v)} />
                    <Select label="Call Type" value={filters.callType} items={options?.callTypes} onChange={(v) => setFilter('callType', v)} />
                    <Select label="RIO" value={filters.rio} items={options?.rios} onChange={(v) => setFilter('rio', v)} />
                    <Select label="Vendor" value={filters.vendor} items={options?.vendors} onChange={(v) => setFilter('vendor', v)} />
                    <Select label="Inspecting Engineer" value={filters.ie} items={options?.ies} onChange={(v) => setFilter('ie', v)} />
                    <Select label="Call Status" value={filters.status} items={options?.statuses} onChange={(v) => setFilter('status', v)} />
                    <Select label="Call Outcome" value={filters.outcome} items={options?.outcomes} onChange={(v) => setFilter('outcome', v)} />
                </div>
                {Object.keys(drillF).length > 0 && (
                    <div className="acm-chips">
                        <span className="acm-chips-lbl">Showing in list:</span>
                        {Object.entries(drillF).map(([k, v]) => (
                            <span key={k} className="acm-chip">{drillLabel(k, v)}
                                <button onClick={() => setDrillF(({ [k]: _, ...rest }) => rest)} aria-label="Remove">×</button></span>
                        ))}
                    </div>
                )}
            </div>

            <div className="acm-tabs" role="tablist">
                <button role="tab" className={tab === 'list' ? 'active' : ''} onClick={() => setTab('list')}>
                    <i className="fa-solid fa-table-list" /> List View
                </button>
                <button role="tab" className={tab === 'summary' ? 'active' : ''} onClick={() => setTab('summary')}>
                    <i className="fa-solid fa-chart-pie" /> Summary View
                </button>
            </div>

            {error && <div className="acm-error">{error} <button onClick={load}>Retry</button></div>}

            {tab === 'list' ? (
                <div className="acm-card">
                    <div className="acm-table-wrap">
                        <table className="acm-table">
                            <thead>
                                <tr>
                                    {COLUMNS.map((c) => (
                                        <th key={c.key} onClick={() => toggleSort(c.key)} className={cellClass(c)}>
                                            {c.label}
                                            <span className="acm-sort">{sort.by === c.key ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}</span>
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {loading && !list.rows.length && (
                                    <tr><td colSpan={COLUMNS.length} className="acm-empty">Loading calls…</td></tr>
                                )}
                                {!loading && !list.rows.length && (
                                    <tr><td colSpan={COLUMNS.length} className="acm-empty">No calls match the selected filters.</td></tr>
                                )}
                                {list.rows.map((r) => (
                                    <tr key={`${r.product}-${r.callId}`} className={loading ? 'acm-dim' : ''}>
                                        {COLUMNS.map((c) => <td key={c.key} className={cellClass(c)}>{renderCell(c, r, openDetail, (s) => drill({ status: s }))}</td>)}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="acm-pager">
                        <span>{list.total ? `${page * size + 1}–${Math.min((page + 1) * size, list.total)} of ${list.total} calls` : '0 calls'}</span>
                        <select value={size} onChange={(e) => setSize(Number(e.target.value))}>
                            {[25, 50, 100, 200].map((n) => <option key={n} value={n}>{n} / page</option>)}
                        </select>
                        <button disabled={page === 0} onClick={() => setPage(0)}>«</button>
                        <button disabled={page === 0} onClick={() => setPage((p) => p - 1)}>‹</button>
                        <span>Page {page + 1} / {totalPages}</span>
                        <button disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)}>›</button>
                        <button disabled={page + 1 >= totalPages} onClick={() => setPage(totalPages - 1)}>»</button>
                    </div>
                </div>
            ) : (
                <SummaryView data={summary} loading={loading} drill={drill} />
            )}

            {detail && <DetailDrawer data={detail} loading={detailLoading} onClose={() => setDetail(null)}
                onRefreshBilling={refreshBilling} onNotify={onNotify} />}
        </div>
    );
}

function StripStat({ label, value, icon, onClick, money, warn }) {
    const text = value == null ? '…' : (money ? fmtMoney(value) : fmtNum(value));
    return (
        <button className={`acm-stat ${warn ? 'warn' : ''}`} onClick={onClick} disabled={!onClick}>
            <i className={`fa-solid ${icon}`} />
            <span className="acm-stat-v">{text}</span>
            <span className="acm-stat-l">{label}</span>
        </button>
    );
}

/** Dropdown whose list always opens directly below the field; long lists get a search box. Keyboard: ↑ ↓ Enter Esc. */
function Select({ label, value, items, onChange }) {
    // a multi-status drill (comma list) is shown as a chip instead of a dropdown value
    const shown = value && value.includes(',') ? '' : value;
    const [open, setOpen] = useState(false);
    const [q, setQ] = useState('');
    const [hi, setHi] = useState(0);
    const boxRef = useRef(null);
    const listRef = useRef(null);
    const all = useMemo(() => items || [], [items]);
    const searchable = all.length > 8;
    const opts = useMemo(() => {
        const t = q.trim().toLowerCase();
        return ['', ...(t ? all.filter((i) => i.toLowerCase().includes(t)) : all)];
    }, [all, q]);

    useEffect(() => {
        if (!open) return undefined;
        const close = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [open]);

    useEffect(() => {
        if (open) { setQ(''); setHi(Math.max(0, all.indexOf(shown) + 1)); }
    }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        const el = listRef.current?.children[hi];
        if (open && el) el.scrollIntoView({ block: 'nearest' });
    }, [hi, open]);

    const pick = (v) => { onChange(v); setOpen(false); };
    const onKey = (e) => {
        if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) { e.preventDefault(); setOpen(true); return; }
        if (!open) return;
        if (e.key === 'Escape') setOpen(false);
        else if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, opts.length - 1)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
        else if (e.key === 'Enter') { e.preventDefault(); if (opts[hi] !== undefined) pick(opts[hi]); }
    };

    return (
        <div className={`acm-dd ${open ? 'open' : ''}`} ref={boxRef} onKeyDown={onKey}>
            <span>{label}</span>
            <button type="button" className={`acm-dd-btn ${shown ? 'set' : ''}`} onClick={() => setOpen((o) => !o)}
                title={shown || 'All'} aria-haspopup="listbox" aria-expanded={open}>
                {shown || 'All'}
            </button>
            {open && (
                <div className="acm-dd-panel">
                    {searchable && (
                        <div className="acm-dd-search">
                            <input autoFocus value={q} placeholder={`Search ${label.toLowerCase()}…`}
                                onChange={(e) => { setQ(e.target.value); setHi(0); }} />
                        </div>
                    )}
                    <ul className="acm-dd-list" role="listbox" ref={listRef}>
                        {opts.map((o, i) => (
                            <li key={o || '__all'} role="option" aria-selected={o === (shown || '')}
                                className={`${o === (shown || '') ? 'sel' : ''} ${i === hi ? 'hi' : ''}`}
                                onMouseEnter={() => setHi(i)} onClick={() => pick(o)}>
                                {o || 'All'}
                            </li>
                        ))}
                    </ul>
                    {opts.length === 1 && q && <div className="acm-dd-empty">No match for “{q}”</div>}
                </div>
            )}
        </div>
    );
}

function Kpi({ label, value, hint, color, onClick, money }) {
    const display = money ? (value == null ? 'N/A' : fmtMoney(value)) : fmtNum(value);
    return (
        <button className={`acm-kpi ${onClick ? 'click' : ''}`} style={{ '--kpi': color }} onClick={onClick} disabled={!onClick}
            title={money && value == null ? NA_TITLE : hint}>
            <span className="acm-kpi-label">{label}</span>
            <span className={`acm-kpi-value ${money && value == null ? 'na' : ''}`}>{display}</span>
            {hint && <span className="acm-kpi-hint">{hint}</span>}
        </button>
    );
}

function SummaryView({ data, loading, drill }) {
    const chartOpts = useMemo(() => ({
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } } },
    }), []);

    if (!data) return <div className="acm-card acm-empty">{loading ? 'Loading summary…' : 'No data'}</div>;
    const { kpis: k, financial: f, performance: p, byStatus, productWise, rioWise } = data;
    const statuses = Object.keys(byStatus);

    const statusChart = {
        labels: statuses,
        datasets: [{ label: 'Calls', data: statuses.map((s) => byStatus[s]), backgroundColor: statuses.map((s) => STATUS_COLORS[s]), borderRadius: 6 }],
    };
    const productChart = {
        labels: productWise.map((x) => x.product),
        datasets: [
            { label: 'Total calls', data: productWise.map((x) => x.calls), backgroundColor: '#0d9488', borderRadius: 4 },
            { label: 'Pending', data: productWise.map((x) => x.pending), backgroundColor: '#f59e0b', borderRadius: 4 },
            { label: 'Billed calls', data: productWise.map((x) => x.billedCalls), backgroundColor: '#6366f1', borderRadius: 4 },
        ],
    };
    const rioTop = rioWise.slice(0, 15);
    const rioChart = {
        labels: rioTop.map((x) => x.name),
        datasets: [
            { label: 'Pending', data: rioTop.map((x) => x.pending), backgroundColor: '#f97316', borderRadius: 4 },
            { label: 'Completed', data: rioTop.map((x) => x.completed), backgroundColor: '#10b981', borderRadius: 4 },
            { label: 'Billed calls', data: rioTop.map((x) => x.billedCalls), backgroundColor: '#6366f1', borderRadius: 4 },
        ],
    };
    const finLabels = ['Billing Done', 'Payment Done', 'Billing Pending', 'Payment Pending'];
    const finValues = [f.billingDone, f.paymentDone, f.billingPending, f.paymentPending];
    const finAvailable = finLabels.filter((_, i) => finValues[i] != null);
    const finChart = {
        labels: finAvailable,
        datasets: [{ data: finAvailable.map((l) => Number(finValues[finLabels.indexOf(l)])), backgroundColor: ['#0ea5e9', '#10b981', '#f59e0b', '#ef4444'] }],
    };
    const onBar = (labels, key) => (evt, els) => { if (els.length) drill({ [key]: labels[els[0].index] }); };

    return (
        <div className={loading ? 'acm-dim' : ''}>
            <h3 className="acm-sec">Inspection Monitoring</h3>
            <div className="acm-kpis">
                <Kpi label="Total Calls" value={k.totalCalls} color="#0d9488" onClick={() => drill({})} hint={`${fmtNum(k.cancelled)} cancelled · ${fmtNum(k.rejected)} rejected`} />
                <Kpi label="Calls Pending" value={k.callsPending} color="#f59e0b" hint="Not operationally completed" onClick={() => drill({ status: 'Raised by Vendor,Assigned to IE,Scheduled for Inspection,Under Inspection,Pending for IC Issuance,Pending for Closing' })} />
                <Kpi label="Inspection Pending" value={k.inspectionPending} color="#f97316" hint="Awaiting inspection" onClick={() => drill({ status: 'Raised by Vendor,Assigned to IE,Scheduled for Inspection,Under Inspection' })} />
                <Kpi label="Pending for IC" value={k.pendingForIc} color="#fb923c" onClick={() => drill({ status: 'Pending for IC Issuance' })} />
                <Kpi label="Pending for Closing" value={k.pendingForClosing} color="#a855f7" onClick={() => drill({ status: 'Pending for Closing' })} />
                <Kpi label="Pending for Billing" value={k.pendingForBilling} color="#ec4899" onClick={() => drill({ status: 'Pending for Billing' })} />
                <Kpi label="Billing Completed" value={k.billingCompleted} color="#6366f1" hint="Calls with invoice" onClick={() => drill({ billed: 'true' })} />
                <Kpi label="Payment Pending" value={k.paymentPending} color="#ef4444" onClick={() => drill({ status: 'Payment Pending' })} />
                <Kpi label="Payment Completed" value={k.paymentCompleted} color="#10b981" onClick={() => drill({ status: 'Payment Done' })} />
            </div>

            <h3 className="acm-sec">Financial Monitoring (₹)</h3>
            <div className="acm-kpis">
                <Kpi label="Total Inspection Fee" value={f.totalInspectionFee} color="#0d9488" money />
                <Kpi label="Billing Done" value={f.billingDone} color="#0ea5e9" money />
                <Kpi label="Billing Pending" value={f.billingPending} color="#f59e0b" money />
                <Kpi label="Payment Done" value={f.paymentDone} color="#10b981" money onClick={() => drill({ paid: 'true' })} hint={`${fmtNum(f.paymentCount)} payment(s) · ${fmtNum(f.invoiceCount)} invoice(s)`} />
                <Kpi label="Payment Pending" value={f.paymentPending} color="#ef4444" money />
            </div>

            <h3 className="acm-sec">Inspection Performance</h3>
            <div className="acm-kpis">
                <Kpi label="Desired Date Passed, Pending" value={p.overdueDesiredDate} color="#dc2626" onClick={() => drill({ overdue: 'true' })} />
                <Kpi label="Completed On / Before Desired Date" value={p.completedOnTime} color="#10b981" />
                <Kpi label="Completed After Desired Date" value={p.completedLate} color="#f59e0b" />
                <Kpi label="Avg. Completion Time" value={p.avgCompletionDays} color="#6366f1" hint="Days from call raised to completion" />
            </div>

            <div className="acm-grid">
                <div className="acm-card acm-chart">
                    <h4>Lifecycle Status <small>click a bar to view calls</small></h4>
                    <div className="acm-chart-box"><Bar data={statusChart} options={{ ...chartOpts, plugins: { legend: { display: false } }, onClick: onBar(statuses, 'status') }} /></div>
                </div>
                <div className="acm-card acm-chart">
                    <h4>Product-wise Analysis <small>Payment Done: {productWise.map((x) => `${x.product} ${fmtMoney(x.paymentDone)}`).join(' · ')}</small></h4>
                    <div className="acm-chart-box"><Bar data={productChart} options={{ ...chartOpts, onClick: onBar(productWise.map((x) => x.product), 'product') }} /></div>
                </div>
                <div className="acm-card acm-chart">
                    <h4>RIO-wise Analysis <small>click a bar to view calls</small></h4>
                    <div className="acm-chart-box"><Bar data={rioChart} options={{ ...chartOpts, onClick: (e, els) => { if (els.length && rioTop[els[0].index].name !== 'Not assigned') drill({ rio: rioTop[els[0].index].name }); } }} /></div>
                </div>
                <div className="acm-card acm-chart">
                    <h4>Financial Comparison</h4>
                    <div className="acm-chart-box">
                        {finAvailable.length > 1
                            ? <Doughnut data={finChart} options={chartOpts} />
                            : (
                                <div className="acm-fin-note">
                                    <strong>Payment Done: {fmtMoney(f.paymentDone) || 'N/A'}</strong>
                                    <p>Billing Done, Billing Pending and Payment Pending need the invoice amount, which IBS does not send yet. They will appear here once that data is recorded.</p>
                                </div>
                            )}
                    </div>
                </div>
            </div>

            <div className="acm-card">
                <h4 className="acm-h4">IE-wise Pending &amp; Completed Calls</h4>
                <div className="acm-table-wrap acm-ie">
                    <table className="acm-table">
                        <thead><tr><th>Inspecting Engineer</th><th className="r">Pending</th><th className="r">Completed</th><th className="r">Total</th></tr></thead>
                        <tbody>
                            {p.ieWise.length === 0 && <tr><td colSpan={4} className="acm-empty">No data</td></tr>}
                            {p.ieWise.map((r) => (
                                <tr key={r.name}>
                                    <td>{r.name !== 'Not assigned'
                                        ? <button className="acm-link" onClick={() => drill({ ie: r.name })}>{r.name}</button> : r.name}</td>
                                    <td className="r">{fmtNum(r.pending)}</td>
                                    <td className="r">{fmtNum(r.completed)}</td>
                                    <td className="r">{fmtNum(r.pending + r.completed)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="acm-grid">
                <WorkloadTable title="RIO-wise Analysis" sub="Pending, completed, billing and payment per RIO" rows={rioWise}
                    nameLabel="RIO" onPick={(n) => drill({ rio: n })} />
                <WorkloadTable title="Vendor-wise Pending Workload" sub="Top 10 vendors by pending calls" rows={data.vendorWise || []}
                    nameLabel="Vendor" onPick={(n) => drill({ vendor: n })} />
            </div>
        </div>
    );
}

function WorkloadTable({ title, sub, rows, nameLabel, onPick }) {
    return (
        <div className="acm-card">
            <h4 className="acm-h4">{title} <small className="acm-sub">{sub}</small></h4>
            <div className="acm-table-wrap acm-ie">
                <table className="acm-table">
                    <thead><tr><th>{nameLabel}</th><th className="r">Pending</th><th className="r">Completed</th>
                        <th className="r">Billed Calls</th><th className="r">Payment Done (₹)</th></tr></thead>
                    <tbody>
                        {rows.length === 0 && <tr><td colSpan={5} className="acm-empty">No data</td></tr>}
                        {rows.map((r) => (
                            <tr key={r.name}>
                                <td className="acm-vendor" title={r.name}>{r.name !== 'Not assigned'
                                    ? <button className="acm-link" onClick={() => onPick(r.name)}>{r.name}</button> : r.name}</td>
                                <td className="r">{fmtNum(r.pending)}</td>
                                <td className="r">{fmtNum(r.completed)}</td>
                                <td className="r">{fmtNum(r.billedCalls)}</td>
                                <td className="r">{fmtMoney(r.paymentDone) || '₹ 0'}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

function DetailDrawer({ data, loading, onClose, onRefreshBilling, onNotify }) {
    const c = data.call || {};
    const [busy, setBusy] = useState(null);
    const run = async (key, fn) => {
        setBusy(key);
        try { await fn(); } catch (e) { onNotify?.(e.message || 'Download failed', 'error'); } finally { setBusy(null); }
    };
    const poNo = String(c.poSrNo || '').split(' / ')[0].trim();
    const icNos = [...new Set((data.ics || []).map((ic) => ic.icNumber).filter(Boolean))];
    const caseLetterAllowed = CASE_LETTER_STATUSES.includes(c.currentStatus);

    const dlCallLetter = () => run('cl', async () => {
        let details = {};
        try { details = (await fetchCallLetterDetails(c.callId)) || {}; } catch { /* fall back to row data */ }
        generateCallLetterPDF({ callNumber: c.callId, vendorName: c.vendorName, rio: c.rio, ...details,
            ...(details.callNumber ? {} : { callNumber: c.callId }) }, true);
    });
    const dlPo = () => run('po', () => downloadCrisPoDocument(poNo, '', () => {}, onNotify));
    const dlIc = (icNo, openInTab) => run(`ic:${icNo}:${openInTab ? 'v' : 'd'}`, () => downloadSignedCertificateFile(icNo, { openInTab }));
    const dlCase = () => new Promise((resolve) => {
        setBusy('case');
        downloadOrNotifyCaseLetter(c.callId, {
            onSuccess: () => { setBusy(null); resolve(); },
            onNotFound: (msg) => { setBusy(null); onNotify?.(msg, 'error'); resolve(); },
            onError: () => { setBusy(null); onNotify?.('Failed to download case letter', 'error'); resolve(); },
        });
    });
    const dlAll = async () => {
        await dlCallLetter();
        if (poNo) await dlPo();
        for (const ic of icNos) await dlIc(ic, false);
        if (caseLetterAllowed) await dlCase();
    };
    useEffect(() => {
        const esc = (e) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', esc);
        return () => window.removeEventListener('keydown', esc);
    }, [onClose]);

    const info = [
        ['Product', c.product], ['Call Type', c.callType], ['RIO', c.rio], ['Vendor', c.vendorName],
        ['PO Sr. No.', fmtPoSrNo(c.poSrNo)], ['Call Quantity', fmtNum(c.callQty)], ['IE', c.ieName],
        ['Raised On', fmtDate(c.raisedDate)], ['Desired Date', fmtDate(c.desiredDate)],
        ['Scheduled Date', fmtDate(c.scheduledDate)], ['Completion Date', fmtDate(c.completionDate)],
        ['Outcome', c.callOutcome], ['IBS Billing Status', fmtBillingStatus(c.billingStatus)],
    ];
    const btn = { padding: '4px 10px', fontSize: '11.5px', marginLeft: 6 };
    return (
        <div className="acm-overlay" onClick={onClose}>
            <aside className="acm-drawer" onClick={(e) => e.stopPropagation()}>
                <div className="acm-drawer-head">
                    <div>
                        <h3>{c.callId}</h3>
                        {c.currentStatus && <StatusPill status={c.currentStatus} />}
                    </div>
                    <button className="acm-close" onClick={onClose} aria-label="Close">×</button>
                </div>
                {loading ? <div className="acm-empty">Loading call details…</div> : (
                    <div className="acm-drawer-body">
                        <section>
                            <h4 style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                Call Information
                                <button type="button" className="btn btn--outline" style={btn} disabled={busy === 'bill'}
                                    onClick={() => run('bill', () => onRefreshBilling(c.callId))}>
                                    {busy === 'bill' ? 'Fetching…' : 'Fetch Billing Status'}
                                </button>
                            </h4>
                            <dl className="acm-dl">
                                {info.map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{v || '–'}</dd></React.Fragment>)}
                            </dl>
                        </section>

                        <section>
                            <h4>Inspection Certificate (IC) Details</h4>
                            {data.ics?.length ? (
                                <table className="acm-table small">
                                    <thead><tr><th>IC No.</th><th>BK / Set</th><th>IC Date</th><th className="r">Offered</th>
                                        <th className="r">Passed</th><th className="r">Rejected</th><th /></tr></thead>
                                    <tbody>{data.ics.map((ic, i) => (
                                        <tr key={i}>
                                            <td>{ic.icNumber || '–'}</td>
                                            <td>{[ic.bkNo, ic.setNo].filter(Boolean).join(' / ') || '–'}</td>
                                            <td>{fmtDate(ic.icDate)}</td>
                                            <td className="r">{fmtNum(ic.qtyOffered)}</td>
                                            <td className="r acm-out ok">{fmtNum(ic.qtyPassed)}</td>
                                            <td className="r acm-out bad">{fmtNum(ic.qtyRejected)}</td>
                                            <td>{ic.icFile && /^https?:/i.test(ic.icFile)
                                                ? <a href={ic.icFile} target="_blank" rel="noreferrer">View IC</a> : ''}</td>
                                        </tr>
                                    ))}</tbody>
                                </table>
                            ) : <p className="acm-muted">IC not yet issued / sent to IBS for this call.</p>}
                        </section>

                        <section>
                            <h4 style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                Call Documents
                                <button type="button" className="btn btn--primary" style={btn} disabled={!!busy} onClick={dlAll}>
                                    Download All Available
                                </button>
                            </h4>
                            <table className="acm-table small">
                                <tbody>
                                    <tr><td>Inspection Call Letter</td><td>Call No: {c.callId}</td>
                                        <td className="r"><button type="button" className="btn btn--primary" style={btn} disabled={!!busy} onClick={dlCallLetter}>
                                            {busy === 'cl' ? 'Generating…' : 'Download'}</button></td></tr>
                                    <tr><td>Purchase Order (PO)</td><td>PO No: {poNo || '–'}</td>
                                        <td className="r">{poNo
                                            ? <button type="button" className="btn btn--primary" style={btn} disabled={!!busy} onClick={dlPo}>
                                                {busy === 'po' ? 'Downloading…' : 'Download'}</button>
                                            : <span className="acm-muted">Unavailable</span>}</td></tr>
                                    {icNos.length ? icNos.map((icNo) => (
                                        <tr key={icNo}><td>Signed Inspection Certificate (IC)</td><td>IC No: {icNo}</td>
                                            <td className="r">
                                                <button type="button" className="btn btn--outline" style={btn} disabled={!!busy} onClick={() => dlIc(icNo, true)}>View</button>
                                                <button type="button" className="btn btn--primary" style={btn} disabled={!!busy} onClick={() => dlIc(icNo, false)}>
                                                    {busy === `ic:${icNo}:d` ? 'Downloading…' : 'Download'}</button>
                                            </td></tr>
                                    )) : (
                                        <tr><td>Signed Inspection Certificate (IC)</td><td>Not issued yet</td>
                                            <td className="r"><span className="acm-muted">Unavailable</span></td></tr>
                                    )}
                                    <tr><td>Case Letter</td><td>Call No: {c.callId}</td>
                                        <td className="r">{caseLetterAllowed
                                            ? <button type="button" className="btn btn--primary" style={btn} disabled={!!busy} onClick={dlCase}>
                                                {busy === 'case' ? 'Downloading…' : 'Download'}</button>
                                            : <span className="acm-muted">Unavailable</span>}</td></tr>
                                </tbody>
                            </table>
                        </section>

                        <section>
                            <h4>Financial</h4>
                            <div className="acm-mini-kpis">
                                <div><span>Inspection Fee</span><Money value={c.inspectionFee} /></div>
                                <div><span>Billing Done</span><Money value={c.billingDone} /></div>
                                <div><span>Payment Done</span><Money value={c.paymentDone} /></div>
                                <div><span>Payment Pending</span><Money value={c.paymentPending} /></div>
                            </div>
                            <h5>Invoices ({data.bills?.length || 0})</h5>
                            {data.bills?.length ? (
                                <table className="acm-table small">
                                    <thead><tr><th>Bill No</th><th>Invoice No</th><th>Invoice Date</th><th>BK / Set</th><th /></tr></thead>
                                    <tbody>{data.bills.map((b, i) => (
                                        <tr key={i}><td>{b.billNo || '–'}</td><td>{b.invoiceNo || '–'}</td><td>{b.invoiceDate || '–'}</td>
                                            <td>{[b.bkNo, b.setNo].filter(Boolean).join(' / ') || '–'}</td>
                                            <td>{b.invoicePdf && /^https?:/i.test(b.invoicePdf)
                                                ? <a href={b.invoicePdf} target="_blank" rel="noreferrer">PDF</a> : ''}</td></tr>
                                    ))}</tbody>
                                </table>
                            ) : <p className="acm-muted">No invoice recorded.</p>}
                            <h5>Payments ({data.payments?.length || 0})</h5>
                            {data.payments?.length ? (
                                <table className="acm-table small">
                                    <thead><tr><th>Txn ID</th><th>Date</th><th>Description</th><th className="r">Amount</th></tr></thead>
                                    <tbody>{data.payments.map((p, i) => (
                                        <tr key={i}><td>{p.txnId || '–'}</td><td>{p.txnDate || '–'}</td><td>{p.description || '–'}</td>
                                            <td className="r">{fmtMoney(p.amount) || '–'}</td></tr>
                                    ))}</tbody>
                                </table>
                            ) : <p className="acm-muted">No payment recorded.</p>}
                        </section>

                        <section>
                            <h4>Inspection Records ({data.inspectionRecords?.length || 0})</h4>
                            {data.inspectionRecords?.length ? (
                                <table className="acm-table small">
                                    <thead><tr><th>Date</th><th>Event</th><th>Stage</th><th>IE</th><th>Remarks</th></tr></thead>
                                    <tbody>{data.inspectionRecords.map((e, i) => (
                                        <tr key={e.id || i}>
                                            <td>{fmtDate(e.eventDate || e.capturedAt)}</td>
                                            <td>{[e.eventType, e.eventAction].filter(Boolean).join(' · ') || '–'}</td>
                                            <td>{e.stage || '–'}</td>
                                            <td>{e.ieDisplayName || e.ieName || '–'}</td>
                                            <td style={{ whiteSpace: 'normal' }}>{e.remarks || '–'}</td>
                                        </tr>
                                    ))}</tbody>
                                </table>
                            ) : <p className="acm-muted">No inspection activity recorded yet.</p>}
                        </section>

                        {data.schedules?.length > 0 && (
                            <section>
                                <h4>Schedule History</h4>
                                <ul className="acm-sched">
                                    {data.schedules.map((s, i) => (
                                        <li key={i}><strong>{fmtDate(s.date)}</strong>{s.status ? ` · ${s.status}` : ''}{s.reason ? ` – ${s.reason}` : ''}</li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        <section>
                            <h4>Workflow Transaction History ({data.history?.length || 0})</h4>
                            {data.history?.length ? (
                                <ol className="acm-timeline">
                                    {data.history.map((h) => (
                                        <li key={h.id}>
                                            <div className="acm-tl-top">
                                                <strong>{h.action || h.status || '–'}</strong>
                                                <span>{h.at ? new Date(h.at).toLocaleString('en-IN') : ''}</span>
                                            </div>
                                            <div className="acm-tl-meta">
                                                {h.status && h.status !== h.action && <span>Status: {h.status}</span>}
                                                {(h.fromRole || h.toRole) && <span>{h.fromRole || '–'} → {h.toRole || '–'}</span>}
                                                {h.userName && <span>Assigned: {h.userName}</span>}
                                                {h.createdByName && <span>By: {h.createdByName}</span>}
                                                {h.rio && <span>RIO: {h.rio}</span>}
                                            </div>
                                            {h.remarks && <div className="acm-tl-rem">{h.remarks}</div>}
                                        </li>
                                    ))}
                                </ol>
                            ) : <p className="acm-muted">No workflow transactions found.</p>}
                        </section>
                    </div>
                )}
            </aside>
        </div>
    );
}
