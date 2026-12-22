import { useEffect, useState } from 'react';
import Notification from '../../Notification';
import SearchSelect from '../../railpad-rejection-basket/SearchSelect';
import { getUploadedMonths } from '../../../services/ercMonthlyReportService';
import useMonthlyUpload from '../../ercMonthlyReport/useMonthlyUpload';
import MonthlyReportUploadModal from '../../ercMonthlyReport/MonthlyReportUploadModal';
import UploadedReportView from '../../ercMonthlyReport/UploadedReportView';
import { DEFECT_COLS } from './SleeperDefectBreakupReport';
import reportService from '../../../services/reportService';
import { ReportTable, UploadedOnlyEmpty } from '../../ercMonthlyReport/ErcMonthlyReport';
import { cachedMonthly } from '../../ercMonthlyReport/monthlyReportCache';
import '../../ercMonthlyReport/ErcMonthlyReport.css';

/*
 * Sleeper Monthly Report (Railway Dashboard → Monthly Report, Sleeper selected) – same flow as the ERC one:
 * pick a month → the uploaded report (RITES Admin uploads, others view) or the system report, which is
 *   1. Monthly Analysis of Units – Process Inspection (demoulding)
 *   2. Monthly Analysis of Units – Final Inspection
 *   3. Vendor wise Monthly Defect Breakup (IC based)
 * each for that calendar month.
 */

const PRODUCT = 'Sleeper';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const FIRST_YEAR = 2025; // SARTHI data starts in 2025

const istToday = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
const monthKey = (year, idx) => `${year}-${String(idx + 1).padStart(2, '0')}`;
export const currentMonthKey = () => { const t = istToday(); return monthKey(t.getFullYear(), t.getMonth()); };
const shiftMonth = (key, delta) => {
    const [y, m] = key.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return monthKey(d.getFullYear(), d.getMonth());
};
export const monthLabelOf = (key) => {
    const [y, m] = key.split('-').map(Number);
    return `${MONTHS[m - 1]} ${y}`;
};
const pad = (n) => String(n).padStart(2, '0');
/** yyyy-mm-dd range of the month; the current month runs up to today. */
export const monthRange = (key) => {
    const [y, m] = key.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    const today = istToday();
    const isCurrent = key === currentMonthKey();
    return {
        from: `${y}-${pad(m)}-01`,
        to: isCurrent ? `${y}-${pad(m)}-${pad(today.getDate())}` : `${y}-${pad(m)}-${pad(last)}`,
    };
};

/** Month + year picker ("· Uploaded" marks months with an uploaded report). Shared with the Rail Pad monthly report. */
export const MonthSwitcher = ({ month, onChange, product = PRODUCT }) => {
    const thisMonth = currentMonthKey();
    const [year, mon] = month.split('-').map(Number);
    const [uploaded, setUploaded] = useState([]);

    useEffect(() => {
        let alive = true;
        setUploaded([]);
        getUploadedMonths(product, year).then((m) => { if (alive) setUploaded(m); }).catch(() => {});
        return () => { alive = false; };
    }, [year, product]);

    const lastYear = Number(thisMonth.slice(0, 4));
    const yearOptions = Array.from({ length: lastYear - FIRST_YEAR + 1 }, (_, i) => {
        const y = String(lastYear - i);
        return { value: y, label: y };
    });
    const monthOptions = MONTHS.map((_, idx) => ({ key: monthKey(year, idx), idx }))
        .filter((o) => o.key <= thisMonth)
        .map(({ idx }) => ({
            value: String(idx + 1),
            label: `${MONTHS[idx]}${uploaded.includes(idx + 1) ? ' · Uploaded' : ''}`,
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

const fmtNum = (v) => Number(v || 0).toLocaleString('en-IN');
const fmtPct = (r, i) => `${(i > 0 ? (r * 100) / i : 0).toFixed(2)}%`;

/* ---------- The three sections: column definitions for the screen tables (same look as ERC) and the export ---------- */
const plantName = (r) => (r.plantName ? r.plantName.replace(/:[0-9]+\//g, '').replace(/:[0-9]+/g, '') : '-');
const pctOf = (r, i) => (i > 0 ? (r * 100) / i : 0);
const nameCols = [
    { key: 'zone', label: 'Zonal Rly', value: r => r.zonalRailway || '' },
    { key: 'plant', label: 'PSC Sleeper Plant', value: r => (r.isTotal ? 'Total' : plantName(r)) },
];
// tip = formula shown on header hover
const num = (key, label, tip) => ({ key, label, tip, fmt: 'num', value: r => Number(r[key]) || 0 });
const W = { fy: ['FY', '1 April → month end'], month: ['Month', 'in the month'] };
const PROCESS_COLUMNS = [
    ...nameCols,
    ...['fy', 'month'].flatMap(p => {
        const [w, when] = W[p];
        return [
            num(`${p}Inspected`, `${w} Inspected (Nos.)`, `Σ sleepers on the benches / gangs inspected at demoulding, ${when}`),
            num(`${p}Acceptance`, `${w} Acceptance (Nos.)`, 'Inspected − Rejection'),
            num(`${p}Rejection`, `${w} Rejection (Nos.)`, `Σ demoulding rejections, ${when}`),
            { key: `${p}Pct`, label: `${w} % Rejection`, tip: 'Rejection ÷ Inspected × 100', fmt: 'pct', value: r => pctOf(r[`${p}Rejection`] || 0, r[`${p}Inspected`] || 0) },
        ];
    }),
];
const FINAL_COLUMNS = [
    ...nameCols,
    ...['fy', 'month'].flatMap(p => {
        const [w, when] = W[p];
        return [
            num(`${p}Inspected`, `${w} Inspected`, `Σ inspected qty of final ICs issued ${when}`),
            num(`${p}Acceptance`, `${w} Acceptance`, `Σ accepted qty of final ICs issued ${when}`),
            num(`${p}ProcessRejection`, `${w} Rejection (Process)`, `Σ process (demoulding) rejections ${when}`),
            num(`${p}FinalRejection`, `${w} Rejection (Final)`, `Σ rejected qty of final ICs issued ${when}`),
            { key: `${p}Pct`, label: `${w} Rejection %`, tip: '(Rejection (Process) + Rejection (Final)) ÷ Inspected × 100', fmt: 'pct',
                value: r => pctOf((r[`${p}ProcessRejection`] || 0) + (r[`${p}FinalRejection`] || 0), r[`${p}Inspected`] || 0) },
        ];
    }),
];
const DEFECT_COLUMNS = [
    ...nameCols,
    num('inspected', 'Inspected (Nos.)', 'Σ inspected qty of final ICs closed in the month'),
    num('acceptance', 'Acceptance (Nos.)', 'Σ accepted qty of final ICs closed in the month'),
    num('rejection', 'Rejection (Nos.)', 'Σ rejected qty of final ICs closed in the month'),
    { key: 'pct', label: '% Rejection', tip: 'Rejection ÷ Inspected × 100', fmt: 'pct', value: r => pctOf(r.rejection || 0, r.inspected || 0) },
    ...DEFECT_COLS.map(c => ({ ...num(c.key, c.label, `Σ rejected sleepers with reason "${c.label}" in ICs closed in the month`), defect: true })),
];
/** Rows sorted by zone then plant, plus a total row over the numeric columns. */
const withTotal = (rows, columns) => {
    const list = [...(rows || [])].sort((a, b) => String(a.zonalRailway || '').localeCompare(String(b.zonalRailway || ''))
        || plantName(a).localeCompare(plantName(b)));
    const total = { isTotal: true };
    columns.filter(c => c.fmt === 'num').forEach(c => { total[c.key] = list.reduce((s, r) => s + (Number(r[c.key]) || 0), 0); });
    return { list, total };
};
const unwrap = (res) => { const r = res?.responseData ?? res ?? []; return Array.isArray(r) ? r : []; };

/** Inspected / Accepted / Rejected (month) and FY Inspected, summed over all plants (process inspection). */
const SummaryCards = ({ rows }) => {
    const loading = rows === null;
    const sum = (k) => (rows || []).reduce((s, r) => s + (Number(r[k]) || 0), 0);
    const t = {
        mi: sum('monthInspected'), ma: sum('monthAcceptance'), mr: sum('monthRejection'),
        fi: sum('fyInspected'), fr: sum('fyRejection'),
    };
    const cards = [
        { label: 'Inspected – month', value: fmtNum(t.mi), unit: 'Nos.', icon: 'fa-magnifying-glass' },
        { label: 'Accepted – month', value: fmtNum(t.ma), unit: 'Nos.', icon: 'fa-circle-check' },
        { label: 'Rejected – month', value: fmtNum(t.mr), unit: fmtPct(t.mr, t.mi), icon: 'fa-circle-xmark' },
        { label: 'Inspected – FY cumulative', value: fmtNum(t.fi), unit: `${fmtPct(t.fr, t.fi)} rejection`, icon: 'fa-layer-group' },
    ];
    return (
        <div className="emr-kpis">
            {cards.map(k => (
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
    );
};

/** readOnly: view / download only (Admin, Super Admin screens) – no upload or delete even for a RITES Admin user. */
const SleeperMonthlyReport = ({ readOnly = false }) => {
    const [month, setMonth] = useState(currentMonthKey);
    const [view, setView] = useState('uploaded');
    const [uploadOpen, setUploadOpen] = useState(false);
    const [toast, setToast] = useState(null);
    const uploads = useMonthlyUpload(PRODUCT, month);
    const notify = (message, type = 'success') => setToast({ message, type, id: Date.now() });
    // The three sections of the month, loaded once (screen tables, KPI cards and export); only for roles with the system report
    const [sections, setSections] = useState(null);
    const canSeeSystem = uploads.data.canViewSystem === true;
    useEffect(() => {
        setSections(null);
        if (!canSeeSystem) return undefined;
        let alive = true;
        const { from: f, to: t } = monthRange(month);
        const range = { startDate: f, endDate: t };
        Promise.all([
            cachedMonthly('Sleeper', month, 'process', () => reportService.getSleeperProcessInspectionAnalysis(range)),
            cachedMonthly('Sleeper', month, 'final', () => reportService.getSleeperMonthlyAnalysis(range)),
            cachedMonthly('Sleeper', month, 'defects', () => reportService.getSleeperVendorDefectBreakup(range)),
        ])
            .then(([proc, fin, def]) => {
                if (!alive) return;
                setSections({
                    process: withTotal(unwrap(proc), PROCESS_COLUMNS),
                    final: withTotal(unwrap(fin), FINAL_COLUMNS),
                    defects: withTotal(unwrap(def), DEFECT_COLUMNS),
                });
            })
            .catch(() => {
                if (!alive) return;
                const none = { list: [], total: null };
                setSections({ process: none, final: none, defects: none });
                notify('Could not load the monthly report. Please try again.', 'error');
            });
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [month, canSeeSystem]);
    const loading = sections === null;
    const processRows = sections ? sections.process.list : null;

    const monthLabel = monthLabelOf(month);
    const canUpload = uploads.data.canUpload && !readOnly;
    const { active } = uploads.data;
    // Railway Board / Zonal Railway: uploaded report only
    const systemAllowed = uploads.data.canViewSystem === true;
    const showUploaded = !!active && (!systemAllowed || view === 'uploaded');

    const [exporting, setExporting] = useState(false);
    const doExport = async (kind) => {
        if (!sections) return;
        setExporting(true);
        try {
            const { process: p, final: f, defects: d } = sections;
            const parts = [
                { sheet: 'Process Inspection', title: `1. Monthly Analysis of Units – Process Inspection – ${monthLabel}`, columns: PROCESS_COLUMNS, rows: p.list, total: p.total },
                { sheet: 'Final Inspection', title: `2. Monthly Analysis of Units – Final Inspection – ${monthLabel}`, columns: FINAL_COLUMNS, rows: f.list, total: f.total, fontSize: 6 },
                { sheet: 'Defect Breakup', title: `3. Vendor wise Monthly Defect Breakup – ${monthLabel}`, columns: DEFECT_COLUMNS, rows: d.list, total: d.total, fontSize: 6 },
            ];
            const fileName = `Sleeper_Monthly_Report_${month}`;
            // ExcelJS / jsPDF are loaded only when a download is asked for
            const { exportReportExcel, exportReportPdf } = await import('../../ercMonthlyReport/ercMonthlyReportExport');
            if (kind === 'excel') await exportReportExcel({ fileName, sections: parts });
            else exportReportPdf({ heading: `Sleeper Monthly Report – ${monthLabel}`, fileName, sections: parts });
            notify(`${kind === 'excel' ? 'Excel' : 'PDF'} downloaded`);
        } catch {
            notify('Export failed. Please try again.', 'error');
        } finally {
            setExporting(false);
        }
    };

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
                        <h2>Sleeper Monthly Report – {monthLabel}{month === currentMonthKey() && <span className="emr-live">In progress</span>}</h2>
                        <p>Process (demoulding) and final inspection of the month; FY cumulative from 1 April.</p>
                    </div>
                </div>
                <div className="emr-actions">
                    <MonthSwitcher month={month} onChange={(key) => { setView('uploaded'); setMonth(key); }} />
                    {systemAllowed && !showUploaded && <button type="button" className="emr-btn" disabled={loading || exporting} onClick={() => doExport('excel')}><i className="fa-solid fa-file-excel" /> Excel</button>}
                    {systemAllowed && !showUploaded && <button type="button" className="emr-btn emr-btn-primary" disabled={loading || exporting} onClick={() => doExport('pdf')}>
                        <i className={`fa-solid ${exporting ? 'fa-spinner fa-spin' : 'fa-file-pdf'}`} /> Download PDF
                    </button>}
                    {canUpload && (
                        <button type="button" className="emr-btn" disabled={uploads.loading} onClick={() => setUploadOpen(true)}>
                            <i className="fa-solid fa-upload" /> Upload
                        </button>
                    )}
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
                    <SummaryCards rows={processRows} />
                    <section className="emr-section">
                        <h3 className="emr-section-title">1. Monthly Analysis of Units – Process Inspection</h3>
                        <ReportTable columns={PROCESS_COLUMNS} rows={sections?.process.list || []} total={sections?.process.total} loading={loading}
                            emptyText="No demoulding inspection in this month"
                            groupHeads={{ lead: 3, groups: [{ label: 'Cumulative for FY (up to month end)', span: 4 }, { label: `Inspection in ${monthLabel}`, span: 4 }], trail: 0 }} />
                    </section>
                    <section className="emr-section">
                        <h3 className="emr-section-title">2. Monthly Analysis of Units – Final Inspection</h3>
                        <ReportTable columns={FINAL_COLUMNS} rows={sections?.final.list || []} total={sections?.final.total} loading={loading}
                            emptyText="No final IC issued in this month"
                            groupHeads={{ lead: 3, groups: [{ label: 'Cumulative for FY (up to month end)', span: 5 }, { label: `Inspection in ${monthLabel}`, span: 5 }], trail: 0 }} />
                    </section>
                    <section className="emr-section">
                        <h3 className="emr-section-title">3. Vendor wise Monthly Defect Breakup</h3>
                        <ReportTable columns={DEFECT_COLUMNS} rows={sections?.defects.list || []} total={sections?.defects.total} loading={loading}
                            emptyText="No final IC closed in this month" />
                    </section>
                </>
            )}

            <MonthlyReportUploadModal open={uploadOpen} monthLabel={monthLabel} hasActive={!!active} onUpload={doUpload} onClose={() => setUploadOpen(false)} />

            {toast && <Notification key={toast.id} message={toast.message} type={toast.type} autoClose onClose={() => setToast(null)} />}
        </div>
    );
};

export default SleeperMonthlyReport;
