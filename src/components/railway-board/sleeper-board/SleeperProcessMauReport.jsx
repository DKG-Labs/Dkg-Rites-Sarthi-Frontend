import React, { useEffect, useMemo, useRef, useState } from 'react';
import ExcelJS from 'exceljs/dist/exceljs.min.js';
import reportService from '../../../services/reportService';
import FormulaTip from '../../common/FormulaTip';
import { useTableControls, TableFilterBar, SortTh } from '../common/TableControls';
import './SleeperSummary.css';

/**
 * Monthly Analysis of Units – Process Inspection (Sleeper, Railway Board → Reports).
 * Entirely from demoulding inspection, by inspection date: Inspected = sleepers on the benches/gangs inspected,
 * Rejection = demoulding rejections, Acceptance = Inspected - Rejection.
 * Plants are grouped by zone, each zone followed by its Zone Total row, then a Grand Total at the end.
 */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// tip = formula on header hover
const COLS = [
    { key: 'Inspected', label: 'Inspected (Nos.)', tip: 'Σ sleepers on the benches / gangs inspected at demoulding' },
    { key: 'Acceptance', label: 'Acceptance (Nos.)', tip: 'Inspected − Rejection' },
    { key: 'Rejection', label: 'Rejection (Nos.)', tip: 'Σ demoulding rejections' },
    { key: 'RejectionPercentage', label: '% Rejection', tip: 'Rejection ÷ Inspected × 100' },
];
const WINDOW_TIP = { fy: 'Demoulding inspections from 1 April up to the period end', month: 'Demoulding inspections in the selected period' };

const formatDisplayName = (name) => (name ? name.replace(/:[0-9]+\//g, '').replace(/:[0-9]+/g, '') : '');
const plantNameOf = (r) => formatDisplayName(r.plantName);
const fmtNum = (v) => (v === undefined || v === null ? '-' : Number(v).toLocaleString('en-IN'));
const fmtPct = (v) => (v === undefined || v === null ? '-' : `${Number(v).toFixed(2)}%`);

const parseDate = (s) => {
    if (!s) return null;
    const str = String(s);
    if (str.includes('/')) {
        const [d, m, y] = str.split('/').map(Number);
        return new Date(y, m - 1, d);
    }
    const [y, m, d] = str.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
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
    return t;
};

const SleeperProcessMauReport = ({ fromDate, toDate, onData }) => {
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const reqSeq = useRef(0);
    // Latest onData callback, read through a ref so a new callback from the parent never triggers a refetch
    const onDataRef = useRef(onData);
    onDataRef.current = onData;

    useEffect(() => {
        const seq = ++reqSeq.current;
        setLoading(true);
        setError(null);
        reportService.getSleeperProcessInspectionAnalysis({ startDate: fromDate, endDate: toDate })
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

    // Headers: "Cumulative for FY 26-27 upto November'2026" / "During the month of November 2026"
    const { fyLabel, periodLabel } = useMemo(() => {
        const f = parseDate(fromDate) || new Date(new Date().getFullYear(), new Date().getMonth(), 1);
        const t = parseDate(toDate) || new Date();
        const fyStartYear = t.getMonth() >= 3 ? t.getFullYear() : t.getFullYear() - 1;
        const fy = `Cumulative for FY ${String(fyStartYear).slice(2)}-${String(fyStartYear + 1).slice(2)} upto ${MONTHS[t.getMonth()]}'${t.getFullYear()}`;
        const d = (x) => `${String(x.getDate()).padStart(2, '0')}-${String(x.getMonth() + 1).padStart(2, '0')}-${x.getFullYear()}`;
        const period = f.getFullYear() === t.getFullYear() && f.getMonth() === t.getMonth()
            ? `During the month of ${MONTHS[f.getMonth()]} ${f.getFullYear()}`
            : `During ${d(f)} to ${d(t)}`;
        return { fyLabel: fy, periodLabel: period };
    }, [fromDate, toDate]);

    const table = useTableControls(data, {
        zoneKey: 'zonalRailway',
        rioKey: 'rio',
        searchKeys: [plantNameOf, 'zonalRailway', 'rio'],
    });

    const displayRows = useMemo(() => {
        // Filter / search / sort come from the shared controls; rows stay grouped by zone with a zone total
        const filtered = table.rows;
        const zoneOf = (r) => String(r.zonalRailway || '').trim() || '-';
        const zones = [...new Set(filtered.map(zoneOf))].sort((a, b) => a.localeCompare(b));
        const out = [];
        let serial = 0;
        // Sorting by a column shows one flat ranked list (zone grouping would hide the sort order)
        if (table.sort.key && table.sort.key !== 'zonalRailway') {
            filtered.forEach(r => out.push({ type: 'plant', row: r, srNo: ++serial }));
            if (filtered.length > 0) out.push({ type: 'grand', row: sumRows(filtered) });
            return out;
        }
        if (table.sort.key === 'zonalRailway' && table.sort.direction === 'desc') zones.reverse();
        zones.forEach(zone => {
            const rows = filtered
                .filter(r => zoneOf(r) === zone);
            if (!table.sort.key) rows.sort((a, b) => formatDisplayName(a.plantName).localeCompare(formatDisplayName(b.plantName)));
            rows.forEach(r => out.push({ type: 'plant', row: r, srNo: ++serial }));
            out.push({ type: 'zone', zone, row: sumRows(rows) });
        });
        if (filtered.length > 0) out.push({ type: 'grand', row: sumRows(filtered) });
        return out;
    }, [table.rows, table.sort.key, table.sort.direction]);

    const downloadExcel = async () => {
        const workbook = new ExcelJS.Workbook();
        const ws = workbook.addWorksheet('Process Inspection');
        const headers = ['S.No.', 'Zonal Rly', 'PSC Sleeper Plant',
            ...COLS.map(c => `FY - ${c.label}`), ...COLS.map(c => `Month - ${c.label}`)];
        const titleRow = ws.addRow([`Monthly Analysis of Units - Process Inspection (${fyLabel}; ${periodLabel})`]);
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
        displayRows.forEach(d => {
            const r = d.row;
            const vals = ['fy', 'month'].flatMap(p => [
                Number(r[`${p}Inspected`]) || 0, Number(r[`${p}Acceptance`]) || 0, Number(r[`${p}Rejection`]) || 0,
                fmtPct(r[`${p}RejectionPercentage`]),
            ]);
            const excelRow = ws.addRow(d.type === 'plant'
                ? [d.srNo, r.zonalRailway || '-', formatDisplayName(r.plantName), ...vals]
                : ['', d.type === 'zone' ? d.zone : '', d.type === 'zone' ? 'Total' : 'Grand Total', ...vals]);
            if (d.type !== 'plant') {
                excelRow.font = { bold: true };
                excelRow.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: d.type === 'zone' ? 'FFFCE4D6' : 'FFDBEAFE' } }; });
            }
        });
        ws.columns.forEach((col, i) => { col.width = i === 2 ? 45 : 14; });
        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `Sleeper_Monthly_Analysis_of_Units_Process_Inspection_${new Date().toISOString().split('T')[0]}.xlsx`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(link.href);
    };

    const grpTh = { textAlign: 'center', borderLeft: '2px solid rgba(255,255,255,0.5)' };
    const grpSep = { borderLeft: '2px solid #e2e8f0' };
    const disabled = loading || displayRows.length === 0;

    return (
        <div className="sleeper-report-container animate-up">
            <div className="sec-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                <span>Monthly Analysis of Units - Process Inspection</span>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <button
                        onClick={downloadExcel}
                        disabled={disabled}
                        style={{
                            background: '#ffffff', color: '#1e293b', border: '1px solid #e2e8f0', padding: '10px 20px',
                            borderRadius: '50px', fontWeight: 'bold', fontSize: '13px',
                            cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.6 : 1,
                        }}
                    >
                        ⬇ Download Summary
                    </button>
                </div>
            </div>

            <TableFilterBar controls={table} placeholder="Search plant, zone..." />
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
                                <th rowSpan={2}>ZONAL RLY</th>
                                <SortTh controls={table} sortKey={plantNameOf} rowSpan={2} className="mau-plant">PSC SLEEPER PLANT</SortTh>
                                <th colSpan={4} style={grpTh} data-tip={WINDOW_TIP.fy}>{fyLabel.toUpperCase()}</th>
                                <th colSpan={4} style={grpTh} data-tip={WINDOW_TIP.month}>{periodLabel.toUpperCase()}</th>
                            </tr>
                            <tr>
                                {['fy', 'month'].flatMap(p => COLS.map((c, i) => (
                                    <SortTh controls={table} sortKey={`${p}${c.key}`} key={`${p}${c.key}`} data-tip={`${c.tip} (${WINDOW_TIP[p].toLowerCase()})`} className="text-right" style={i === 0 ? { borderLeft: '2px solid rgba(255,255,255,0.5)' } : undefined}>
                                        {c.label.toUpperCase()}
                                    </SortTh>
                                )))}
                            </tr>
                        </thead>
                        <tbody>
                            {displayRows.length === 0 ? (
                                <tr>
                                    <td colSpan={11} style={{ padding: '30px', textAlign: 'center', color: '#94a3b8' }}>
                                        No demoulding inspections in the selected period.
                                    </td>
                                </tr>
                            ) : displayRows.map((d, i) => {
                                const r = d.row;
                                const cells = ['fy', 'month'].map(p => (
                                    <React.Fragment key={p}>
                                        <td className="text-right" style={grpSep}>{fmtNum(r[`${p}Inspected`])}</td>
                                        <td className={`text-right font-bold ${d.type === 'plant' ? 'text-emerald-600' : ''}`}>{fmtNum(r[`${p}Acceptance`])}</td>
                                        <td className="text-right" style={{ color: '#dc2626' }}>{fmtNum(r[`${p}Rejection`])}</td>
                                        <td className="text-right">
                                            <span className="prof-badge" style={{ background: '#fff7ed', color: '#9a3412' }}>{fmtPct(r[`${p}RejectionPercentage`])}</span>
                                        </td>
                                    </React.Fragment>
                                ));
                                if (d.type === 'zone') {
                                    return (
                                        <tr key={`zone-${d.zone}`} className="mau-subtotal-row">
                                            <td colSpan={2} className="text-center">{d.zone}</td>
                                            <td className="mau-plant text-center">Total</td>
                                            {cells}
                                        </tr>
                                    );
                                }
                                if (d.type === 'grand') {
                                    return (
                                        <tr key="grand-total" className="mau-grand-total-row">
                                            <td colSpan={3} className="text-center">Grand Total</td>
                                            {cells}
                                        </tr>
                                    );
                                }
                                return (
                                    <tr key={r.plantId || `p-${i}`} className={d.srNo % 2 === 1 ? 'row-odd' : 'row-even'}>
                                        <td>{d.srNo}</td>
                                        <td>{r.zonalRailway || '-'}</td>
                                        <td className="font-bold text-blue-700 mau-plant">{formatDisplayName(r.plantName)}</td>
                                        {cells}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
};

export default SleeperProcessMauReport;
