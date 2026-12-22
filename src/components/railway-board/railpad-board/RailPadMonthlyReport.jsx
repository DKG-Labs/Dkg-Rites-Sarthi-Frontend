import { useEffect, useMemo, useState } from 'react';
import Notification from '../../Notification';
import { ReportTable, TopChart, UploadedOnlyEmpty } from '../../ercMonthlyReport/ErcMonthlyReport';
import useMonthlyUpload from '../../ercMonthlyReport/useMonthlyUpload';
import MonthlyReportUploadModal from '../../ercMonthlyReport/MonthlyReportUploadModal';
import UploadedReportView from '../../ercMonthlyReport/UploadedReportView';
import { MonthSwitcher, currentMonthKey, monthLabelOf, monthRange } from '../sleeper-board/SleeperMonthlyReport';
import reportService from '../../../services/reportService';
import { cachedMonthly } from '../../ercMonthlyReport/monthlyReportCache';
import '../../ercMonthlyReport/ErcMonthlyReport.css';

/*
 * Rail Pad Monthly Report (Railway Dashboard → Monthly Report, Rail Pad selected) – same flow as ERC / Sleeper:
 * pick a month → the uploaded report (RITES Admin uploads, others view) or the system report, in the order of the
 * monthly PPT (like ERC):
 *   1. Plant-wise process inspection (Nos; FY + month; qty under process)
 *   2. Top 10 producers of the month
 *   3. Top 10 with low % rejection in the month
 *   4. Plant-wise defect-wise rejection of the month
 */

const PRODUCT = 'RAILPAD';
const DEFECTS = ['Short Moulding', 'Bubbles/Blisters', 'Surface Roughness', 'Nylon Cord Exposure', 'Uneven Edges',
    'Unclean Cut Sides', 'Blow Holes', 'Porosity', 'Improper Grooves', 'Other'];

const fmtNum = (v) => Number(v || 0).toLocaleString('en-IN');
const fmtPct = (r, i) => `${(i > 0 ? (r * 100) / i : 0).toFixed(2)}%`;
const pct = (r, i) => (i > 0 ? (r * 100) / i : 0);
const plantLabel = (r) => [r.companyName, r.plantName || r.plantId].filter(Boolean).join(' - ');

const DEFECT_COLUMNS = [
    { key: 'plant', label: 'Name of Rail Pad Plant', value: r => r.plant || '-' },
    { key: 'inspected', label: 'Inspected (Nos.)', tip: 'Σ manufactured qty of production verifications in the month (Nos.)', fmt: 'num', value: r => r.inspected || 0 },
    { key: 'accepted', label: 'Accepted (Nos.)', tip: 'Σ accepted qty of production verifications in the month (else Manufactured − Rejected)', fmt: 'num', value: r => r.accepted || 0 },
    { key: 'rejected', label: 'Rejected (Nos.)', tip: 'Σ rejected qty of production verifications in the month', fmt: 'num', value: r => r.rejected || 0 },
    { key: 'rejectionPct', label: '% Rejection', tip: 'Rejected ÷ Inspected × 100', fmt: 'pct', value: r => pct(r.rejected || 0, r.inspected || 0) },
    ...DEFECTS.map(d => ({ key: d, label: d, tip: `Σ batch rejected qty with reason "${d}" in the month`, fmt: 'num', defect: true, value: r => r[d] || 0 })),
];

/** Section 1 columns (screen table, same look as ERC, and the Excel / PDF export). tip = formula on hover. */
const PV = 'production verifications';
const PLANT_COLUMNS = [
    { key: 'plant', label: 'Name of Rail Pad Plant', value: r => r.plant || '-' },
    { key: 'fyInspected', label: 'FY Inspected (Nos.)', tip: `Σ manufactured qty of ${PV}, 1 April → month end (Nos., any UOM)`, fmt: 'num', value: r => r.fyInspected || 0 },
    { key: 'fyAcceptance', label: 'FY Accepted (Nos.)', tip: `Σ accepted qty of ${PV}, 1 April → month end (else Manufactured − Rejected)`, fmt: 'num', value: r => r.fyAcceptance || 0 },
    { key: 'fyRejection', label: 'FY Rejected (Nos.)', tip: `Σ rejected qty of ${PV}, 1 April → month end`, fmt: 'num', value: r => r.fyRejection || 0 },
    { key: 'fyPct', label: 'FY % Rejection', tip: 'FY Rejected ÷ FY Inspected × 100', fmt: 'pct', value: r => pct(r.fyRejection || 0, r.fyInspected || 0) },
    { key: 'monthInspected', label: 'Month Inspected (Nos.)', tip: `Σ manufactured qty of ${PV} in the month (Nos., any UOM)`, fmt: 'num', value: r => r.monthInspected || 0 },
    { key: 'monthAcceptance', label: 'Month Accepted (Nos.)', tip: `Σ accepted qty of ${PV} in the month (else Manufactured − Rejected)`, fmt: 'num', value: r => r.monthAcceptance || 0 },
    { key: 'monthRejection', label: 'Month Rejected (Nos.)', tip: `Σ rejected qty of ${PV} in the month`, fmt: 'num', value: r => r.monthRejection || 0 },
    { key: 'monthPct', label: 'Month % Rejection', tip: 'Month Rejected ÷ Month Inspected × 100', fmt: 'pct', value: r => pct(r.monthRejection || 0, r.monthInspected || 0) },
    { key: 'qtyUnderProcess', label: 'Qty under Process (Nos.)', tip: 'FY Accepted − offered qty (Nos.) of final calls with IC made in the FY, min 0', fmt: 'num', value: r => r.qtyUnderProcess || 0 },
];
const plantRows = (rows) => {
    const list = (rows || []).map(r => ({ ...r, plant: plantLabel(r) }));
    const total = { plant: 'Total' };
    ['fyInspected', 'fyAcceptance', 'fyRejection', 'monthInspected', 'monthAcceptance', 'monthRejection', 'qtyUnderProcess']
        .forEach(k => { total[k] = list.reduce((s, r) => s + (Number(r[k]) || 0), 0); });
    return { list, total };
};

/** Month rows with inspection → defect table rows + total. */
const defectRows = (rows) => {
    const list = (rows || []).filter(r => (r.monthInspected || 0) > 0).map(r => ({
        plant: plantLabel(r),
        inspected: r.monthInspected, accepted: r.monthAcceptance, rejected: r.monthRejection,
        ...Object.fromEntries(DEFECTS.map(d => [d, Number(r.monthDefects?.[d]) || 0])),
    }));
    const total = { plant: 'Total' };
    ['inspected', 'accepted', 'rejected', ...DEFECTS].forEach(k => { total[k] = list.reduce((s, r) => s + (Number(r[k]) || 0), 0); });
    return { list, total };
};

const withInspection = (rows) => (rows || []).filter(r => (r.monthInspected || 0) > 0);
const topProducers = (rows) => withInspection(rows)
    .sort((a, b) => b.monthInspected - a.monthInspected).slice(0, 10)
    .map(r => ({ name: plantLabel(r), value: Math.round((r.monthInspected / 100000) * 100) / 100 }));
const lowestRejection = (rows) => withInspection(rows)
    .map(r => ({ name: plantLabel(r), value: Math.round(pct(r.monthRejection || 0, r.monthInspected) * 100) / 100 }))
    .sort((a, b) => a.value - b.value).slice(0, 10);

/** Month / FY totals of the process inspection section, plus qty under process. */
const SummaryCards = ({ rows, asOn }) => {
    const loading = rows === null;
    const sum = (k) => (rows || []).reduce((s, r) => s + (Number(r[k]) || 0), 0);
    const t = {
        mi: sum('monthInspected'), ma: sum('monthAcceptance'), mr: sum('monthRejection'),
        fi: sum('fyInspected'), fr: sum('fyRejection'), up: sum('qtyUnderProcess'),
    };
    const cards = [
        { label: 'Inspected – month', value: fmtNum(t.mi), unit: 'Nos.', icon: 'fa-magnifying-glass' },
        { label: 'Accepted – month', value: fmtNum(t.ma), unit: 'Nos.', icon: 'fa-circle-check' },
        { label: 'Rejected – month', value: fmtNum(t.mr), unit: fmtPct(t.mr, t.mi), icon: 'fa-circle-xmark' },
        { label: 'Inspected – FY cumulative', value: fmtNum(t.fi), unit: `${fmtPct(t.fr, t.fi)} rejection`, icon: 'fa-layer-group' },
        { label: `Qty under process – as on ${asOn}`, value: fmtNum(t.up), unit: 'Nos.', icon: 'fa-gears' },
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

/** readOnly: view / download only – no upload or delete even for a RITES Admin user. */
const RailPadMonthlyReport = ({ readOnly = false }) => {
    const [month, setMonth] = useState(currentMonthKey);
    const [view, setView] = useState('uploaded');
    const [uploadOpen, setUploadOpen] = useState(false);
    const [toast, setToast] = useState(null);
    const uploads = useMonthlyUpload(PRODUCT, month);
    const notify = (message, type = 'success') => setToast({ message, type, id: Date.now() });
    // Plant-wise rows of the month (feeds KPI cards, all 4 sections and the export); only for roles with the system report
    const [processRows, setProcessRows] = useState(null);
    const canSeeSystem = uploads.data.canViewSystem === true;
    useEffect(() => {
        setProcessRows(null);
        if (!canSeeSystem) return undefined;
        let alive = true;
        const { from: f, to: t } = monthRange(month);
        cachedMonthly('RailPad', month, 'analysis', () => reportService.getRailPadProcessMonthlyAnalysis({ startDate: f, endDate: t }))
            .then(res => { if (alive) { const r = res?.responseData ?? res ?? []; setProcessRows(Array.isArray(r) ? r : []); } })
            .catch(() => { if (alive) { setProcessRows([]); notify('Could not load the monthly report. Please try again.', 'error'); } });
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [month, canSeeSystem]);
    const plants = useMemo(() => plantRows(processRows), [processRows]);

    const loading = processRows === null;
    const producers = useMemo(() => topProducers(processRows), [processRows]);
    const lowRej = useMemo(() => lowestRejection(processRows), [processRows]);
    const defects = useMemo(() => defectRows(processRows), [processRows]);

    const monthLabel = monthLabelOf(month);
    const { to } = monthRange(month);
    const asOn = to.split('-').reverse().join('-');
    const canUpload = uploads.data.canUpload && !readOnly;
    const { active } = uploads.data;
    // Railway Board / Zonal Railway: uploaded report only
    const systemAllowed = uploads.data.canViewSystem === true;
    const showUploaded = !!active && (!systemAllowed || view === 'uploaded');

    const [exporting, setExporting] = useState(false);
    const doExport = async (kind) => {
        const sections = [
            { sheet: 'Plant-wise', title: `Plant-wise Rail Pad process inspection – ${monthLabel}`, columns: PLANT_COLUMNS, rows: plants.list, total: plants.total },
            { sheet: 'Top 10 producers', title: `Top 10 Rail Pad producers – ${monthLabel}`,
                chart: { axis: 'No. of Rail Pads inspected (in lakhs)', data: producers, color: [237, 125, 49], fmt: v => v.toFixed(2),
                    nameLabel: 'Name of Rail Pad Plant', valueLabel: 'Inspected (lakh Nos.)' } },
            { sheet: 'Top 10 low rejection', title: `Top 10 Rail Pad manufacturers with low % rejection – ${monthLabel}`,
                chart: { axis: '% Rejection', data: lowRej, color: [68, 114, 196], fmt: v => `${v.toFixed(2)}%`,
                    nameLabel: 'Name of Rail Pad Plant', valueLabel: '% Rejection', valueFmt: 'pct' } },
            { sheet: 'Defect-wise', title: `Plant-wise defect-wise rejection – ${monthLabel}`, columns: DEFECT_COLUMNS, rows: defects.list, total: defects.total, fontSize: 6 },
        ];
        const fileName = `RailPad_Monthly_Report_${month}`;
        setExporting(true);
        try {
            // ExcelJS / jsPDF are loaded only when a download is asked for
            const { exportReportExcel, exportReportPdf } = await import('../../ercMonthlyReport/ercMonthlyReportExport');
            if (kind === 'excel') await exportReportExcel({ fileName, sections });
            else exportReportPdf({ heading: `Rail Pad Process Inspection Report – ${monthLabel}`, fileName, sections });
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
                        <h2>Rail Pad Monthly Report – {monthLabel}{month === currentMonthKey() && <span className="emr-live">In progress</span>}</h2>
                        <p>Process inspection (production verification) of the month, in Nos.; FY cumulative from 1 April.</p>
                    </div>
                </div>
                <div className="emr-actions">
                    <MonthSwitcher product={PRODUCT} month={month} onChange={(key) => { setView('uploaded'); setMonth(key); }} />
                    {systemAllowed && !showUploaded && <button type="button" className="emr-btn" disabled={loading || exporting} onClick={() => doExport('excel')}><i className="fa-solid fa-file-excel" /> Excel</button>}
                    {systemAllowed && !showUploaded && <button type="button" className="emr-btn emr-btn-primary" disabled={loading || exporting} onClick={() => doExport('pdf')}><i className="fa-solid fa-file-pdf" /> Download PDF</button>}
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
                    <SummaryCards rows={processRows} asOn={asOn} />
                    <section className="emr-section">
                        <h3 className="emr-section-title">1. Plant-wise Rail Pad process inspection</h3>
                        <ReportTable
                            columns={PLANT_COLUMNS}
                            rows={plants.list}
                            total={plants.total}
                            loading={loading}
                            emptyText="No process inspection in this month"
                            groupHeads={{ lead: 2, groups: [{ label: 'Cumulative for FY (up to month end)', span: 4 }, { label: `Inspection in ${monthLabel}`, span: 4 }], trail: 1 }}
                        />
                    </section>

                    <section className="emr-section emr-charts">
                        <TopChart title={`2. Top 10 Rail Pad producers – ${monthLabel} (lakh Nos.)`} data={producers} color="#f59e0b" unit="lakh" loading={loading} />
                        <TopChart title={`3. Top 10 Rail Pad manufacturers with low % rejection – ${monthLabel}`} data={lowRej} color="#3b82f6" unit="%" loading={loading} />
                    </section>

                    <section className="emr-section">
                        <h3 className="emr-section-title">4. Plant-wise defect-wise rejection (No. of Rail Pads)</h3>
                        <ReportTable columns={DEFECT_COLUMNS} rows={defects.list} total={defects.total} loading={loading} emptyText="No process rejection data in this month" />
                    </section>
                </>
            )}

            <MonthlyReportUploadModal open={uploadOpen} monthLabel={monthLabel} hasActive={!!active} onUpload={doUpload} onClose={() => setUploadOpen(false)} />

            {toast && <Notification key={toast.id} message={toast.message} type={toast.type} autoClose onClose={() => setToast(null)} />}
        </div>
    );
};

export default RailPadMonthlyReport;
