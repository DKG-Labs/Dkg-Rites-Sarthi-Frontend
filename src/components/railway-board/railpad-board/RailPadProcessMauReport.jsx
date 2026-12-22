import React, { useEffect, useMemo, useRef, useState } from 'react';
import ExcelJS from 'exceljs/dist/exceljs.min.js';
import reportService from '../../../services/reportService';
import FormulaTip from '../../common/FormulaTip';
import '../sleeper-board/SleeperSummary.css';

/**
 * Monthly Analysis of Process Inspection (Rail Pad, Railway Board → Reports).
 * From production verification (process ICs), every quantity in Nos whatever the PO UOM.
 * Qty under process = production accepted in the FY − final IC offered (Nos) in the FY.
 * Same layout as the Sleeper Process MAU report.
 */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// tip = formula on header hover; {P} is replaced by the window ("from 1 April" / "in the period")
const COLS = [
    { key: 'Inspected', label: 'Inspected (Nos.)', tip: 'Σ manufactured qty of production verifications {P} (Nos., any UOM)' },
    { key: 'Acceptance', label: 'Accepted (Nos.)', tip: 'Σ accepted qty of production verifications {P} (else Manufactured − Rejected)' },
    { key: 'Rejection', label: 'Rejected (Nos.)', tip: 'Σ rejected qty of production verifications {P}' },
    { key: 'RejectionPercentage', label: '% Rejection', tip: 'Rejected ÷ Inspected × 100' },
];
const WINDOW = { fy: 'from 1 April up to the period end', month: 'in the selected period' };
const UPR_TIP = 'FY production-verification Accepted − offered qty (Nos.) of final calls with IC made in the FY, min 0';

const fmtNum = (v) => (v === undefined || v === null ? '-' : Number(v).toLocaleString('en-IN'));
const fmtPct = (v) => (v === undefined || v === null ? '-' : `${Number(v).toFixed(2)}%`);
const parseDate = (s) => {
    if (!s) return null;
    const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
    return y ? new Date(y, m - 1, d) : null;
};

const sumRows = (rows) => {
    const t = {};
    ['fy', 'month'].forEach(p => {
        ['Inspected', 'Acceptance', 'Rejection'].forEach(f => {
            t[`${p}${f}`] = rows.reduce((s, r) => s + (Number(r[`${p}${f}`]) || 0), 0);
        });
        const insp = t[`${p}Inspected`];
        t[`${p}RejectionPercentage`] = insp > 0 ? (t[`${p}Rejection`] / insp) * 100 : 0;
    });
    t.qtyUnderProcess = rows.reduce((s, r) => s + (Number(r.qtyUnderProcess) || 0), 0);
    return t;
};

const RailPadProcessMauReport = ({ fromDate, toDate, onData }) => {
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const reqSeq = useRef(0);
    // Latest onData callback (Monthly Report KPI cards), read through a ref so it never triggers a refetch
    const onDataRef = useRef(onData);
    onDataRef.current = onData;

    useEffect(() => {
        const seq = ++reqSeq.current;
        setLoading(true);
        setError(null);
        reportService.getRailPadProcessMonthlyAnalysis({ startDate: fromDate, endDate: toDate })
            .then(res => {
                if (seq !== reqSeq.current) return;
                const rows = res?.responseData ?? res ?? [];
                const list = Array.isArray(rows) ? rows : [];
                setData(list);
                if (onDataRef.current) onDataRef.current(list);
            })
            .catch(err => {
                if (seq !== reqSeq.current) return;
                setData([]);
                if (onDataRef.current) onDataRef.current([]);
                setError(err?.message || 'Could not load the report.');
            })
            .finally(() => { if (seq === reqSeq.current) setLoading(false); });
    }, [fromDate, toDate]);

    const { fyLabel, periodLabel, asOn } = useMemo(() => {
        const t = parseDate(toDate) || new Date();
        const f = parseDate(fromDate) || new Date(t.getFullYear(), t.getMonth(), 1);
        const fyStartYear = t.getMonth() >= 3 ? t.getFullYear() : t.getFullYear() - 1;
        const d = (x) => `${String(x.getDate()).padStart(2, '0')}-${String(x.getMonth() + 1).padStart(2, '0')}-${x.getFullYear()}`;
        return {
            fyLabel: `Cumulative for FY ${String(fyStartYear).slice(2)}-${String(fyStartYear + 1).slice(2)} upto ${MONTHS[t.getMonth()]}'${t.getFullYear()}`,
            periodLabel: f.getFullYear() === t.getFullYear() && f.getMonth() === t.getMonth()
                ? `During the month of ${MONTHS[f.getMonth()]} ${f.getFullYear()}`
                : `During ${d(f)} to ${d(t)}`,
            asOn: d(t),
        };
    }, [fromDate, toDate]);

    const filtered = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return data.filter(r => !q
            || String(r.plantName || '').toLowerCase().includes(q)
            || String(r.companyName || '').toLowerCase().includes(q));
    }, [data, searchTerm]);
    const total = useMemo(() => sumRows(filtered), [filtered]);
    const uprLabel = `Qty under process as on ${asOn} (Nos.)`;

    const downloadExcel = async () => {
        const workbook = new ExcelJS.Workbook();
        const ws = workbook.addWorksheet('Process Inspection');
        const headers = ['S.No.', 'Vendor', 'Rail Pad Plant',
            ...COLS.map(c => `FY - ${c.label}`), ...COLS.map(c => `Month - ${c.label}`), uprLabel];
        const titleRow = ws.addRow([`Rail Pad - Monthly Analysis of Process Inspection (${fyLabel}; ${periodLabel})`]);
        titleRow.font = { bold: true, size: 14 };
        ws.mergeCells(1, 1, 1, headers.length);
        ws.addRow([]);
        const hr = ws.addRow(headers);
        hr.font = { bold: true };
        hr.eachCell(c => {
            c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA9D08E' } };
            c.alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' };
            c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        });
        const vals = (r) => [...['fy', 'month'].flatMap(p => [
            Number(r[`${p}Inspected`]) || 0, Number(r[`${p}Acceptance`]) || 0, Number(r[`${p}Rejection`]) || 0,
            fmtPct(r[`${p}RejectionPercentage`]),
        ]), Number(r.qtyUnderProcess) || 0];
        filtered.forEach((r, i) => ws.addRow([i + 1, r.companyName || '-', r.plantName || r.plantId, ...vals(r)]));
        const tr = ws.addRow(['', '', 'Total', ...vals(total)]);
        tr.font = { bold: true };
        tr.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } }; });
        ws.columns.forEach((col, i) => { col.width = i === 1 || i === 2 ? 36 : 14; });
        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `RailPad_Monthly_Analysis_of_Process_Inspection_${new Date().toISOString().split('T')[0]}.xlsx`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(link.href);
    };

    const grpTh = { textAlign: 'center', borderLeft: '2px solid rgba(255,255,255,0.5)' };
    const grpSep = { borderLeft: '2px solid #e2e8f0' };
    const disabled = loading || filtered.length === 0;
    const cells = (r, plant) => (
        <>
            {['fy', 'month'].map(p => (
                <React.Fragment key={p}>
                    <td className="text-right" style={grpSep}>{fmtNum(r[`${p}Inspected`])}</td>
                    <td className={`text-right font-bold ${plant ? 'text-emerald-600' : ''}`}>{fmtNum(r[`${p}Acceptance`])}</td>
                    <td className="text-right" style={{ color: '#dc2626' }}>{fmtNum(r[`${p}Rejection`])}</td>
                    <td className="text-right">
                        <span className="prof-badge" style={{ background: '#fff7ed', color: '#9a3412' }}>{fmtPct(r[`${p}RejectionPercentage`])}</span>
                    </td>
                </React.Fragment>
            ))}
            <td className="text-right font-bold" style={grpSep}>{fmtNum(r.qtyUnderProcess)}</td>
        </>
    );

    return (
        <div className="sleeper-report-container animate-up">
            <div className="sec-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '15px' }}>
                <span>Monthly Analysis of Process Inspection</span>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <button
                        type="button"
                        onClick={downloadExcel}
                        disabled={disabled}
                        style={{
                            background: '#ffffff', color: '#1e293b', border: '1px solid #e2e8f0', padding: '10px 20px',
                            borderRadius: '50px', fontWeight: 'bold', fontSize: '13px',
                            cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.6 : 1,
                        }}
                    >
                        <i className="fa-solid fa-file-excel" /> Download Excel
                    </button>
                    <input
                        type="text"
                        placeholder="Search vendor / plant"
                        className="prof-search"
                        style={{ height: '36px', fontSize: '13px' }}
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>

            <FormulaTip />
            <div className="table-responsive prof-card sleeper-mau-scroll">
                {loading ? (
                    <div style={{ padding: '40px', textAlign: 'center', color: '#64748b', fontWeight: '600' }}>Fetching process inspection data...</div>
                ) : error ? (
                    <div style={{ padding: '40px', textAlign: 'center', color: '#dc2626', fontWeight: '600' }}>{error}</div>
                ) : (
                    <table className="prof-table sleeper-mau-table">
                        <thead>
                            <tr>
                                <th rowSpan={2}>S.NO.</th>
                                <th rowSpan={2}>VENDOR</th>
                                <th rowSpan={2} className="mau-plant">RAIL PAD PLANT</th>
                                <th colSpan={4} style={grpTh} data-tip="Production verification from 1 April up to the period end">{fyLabel.toUpperCase()}</th>
                                <th colSpan={4} style={grpTh} data-tip="Production verification in the selected period">{periodLabel.toUpperCase()}</th>
                                <th rowSpan={2} style={grpTh} data-tip={UPR_TIP}>{uprLabel.toUpperCase()}</th>
                            </tr>
                            <tr>
                                {['fy', 'month'].flatMap(p => COLS.map((c, i) => (
                                    <th key={`${p}${c.key}`} data-tip={c.tip.replace('{P}', WINDOW[p])} className="text-right" style={i === 0 ? { borderLeft: '2px solid rgba(255,255,255,0.5)' } : undefined}>
                                        {c.label.toUpperCase()}
                                    </th>
                                )))}
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.length === 0 ? (
                                <tr>
                                    <td colSpan={12} style={{ padding: '30px', textAlign: 'center', color: '#94a3b8' }}>
                                        No process inspections in the selected period.
                                    </td>
                                </tr>
                            ) : (
                                <>
                                    {filtered.map((r, i) => (
                                        <tr key={r.plantId || `p-${i}`} className={i % 2 === 0 ? 'row-odd' : 'row-even'}>
                                            <td>{i + 1}</td>
                                            <td>{r.companyName || '-'}</td>
                                            <td className="font-bold text-blue-700 mau-plant">{r.plantName || r.plantId}</td>
                                            {cells(r, true)}
                                        </tr>
                                    ))}
                                    <tr className="mau-grand-total-row">
                                        <td colSpan={3} className="text-center">Total</td>
                                        {cells(total, false)}
                                    </tr>
                                </>
                            )}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
};

export default RailPadProcessMauReport;
