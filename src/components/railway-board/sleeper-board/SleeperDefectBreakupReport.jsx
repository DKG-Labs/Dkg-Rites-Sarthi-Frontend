import React, { useEffect, useMemo, useRef, useState } from 'react';
import ExcelJS from 'exceljs/dist/exceljs.min.js';
import reportService from '../../../services/reportService';
import FormulaTip from '../../common/FormulaTip';
import { useTableControls, TableFilterBar, SortTh } from '../common/TableControls';
import './SleeperSummary.css';

/**
 * Vendor wise Monthly Defect Breakup (Sleeper, Railway Board → Reports).
 * Based on the ICs closed in the selected period: Inspected / Acceptance / Rejection are the IC figures, and the
 * rejected sleepers are broken up by reason. Plants are grouped by zone with a zone total, then a grand total.
 */

export const DEFECT_COLS = [
    { key: 'dimensionToeGauge', label: 'Dimension/ Toe Gauge' },
    { key: 'endDamageCrack', label: 'End damage/ crack' },
    { key: 'honeycombSurface', label: 'Honey combing/ Surface defect' },
    { key: 'missingDowel', label: 'Missing dowel/ Dowel Broken' },
    { key: 'insertSinkTilt', label: 'Insert sink/ Insert Tilt' },
    { key: 'sbt', label: 'SBT' },
    { key: 'nftc', label: 'NFTC' },
    { key: 'mr', label: 'MR' },
    { key: 'mf', label: 'MF' },
    { key: 'anyOther', label: 'Any other defects' },
];
const COUNT_KEYS = ['inspected', 'acceptance', 'rejection', ...DEFECT_COLS.map(c => c.key)];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const formatDisplayName = (name) => (name ? name.replace(/:[0-9]+\//g, '').replace(/:[0-9]+/g, '') : '');
const plantNameOf = (r) => formatDisplayName(r.plantName);
const fmtNum = (v) => (v === undefined || v === null ? '-' : Number(v).toLocaleString('en-IN'));
const fmtPct = (v) => (v === undefined || v === null ? '-' : `${Number(v).toFixed(2)}%`);

/** yyyy-mm-dd or dd/mm/yyyy → Date (local) */
const toDate = (s) => {
    if (!s) return null;
    const str = String(s);
    if (str.includes('/')) {
        const [d, m, y] = str.split('/').map(Number);
        return new Date(y, m - 1, d);
    }
    const [y, m, d] = str.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
};

const periodLabel = (fromDate, toDateStr) => {
    const f = toDate(fromDate) || new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const t = toDate(toDateStr) || new Date();
    if (f.getFullYear() === t.getFullYear() && f.getMonth() === t.getMonth()) {
        return `During the month of ${MONTHS[f.getMonth()]} ${f.getFullYear()}`;
    }
    const d = (x) => `${String(x.getDate()).padStart(2, '0')}-${String(x.getMonth() + 1).padStart(2, '0')}-${x.getFullYear()}`;
    return `During ${d(f)} to ${d(t)}`;
};

const sumRows = (rows) => {
    const t = {};
    COUNT_KEYS.forEach(k => { t[k] = rows.reduce((s, r) => s + (Number(r[k]) || 0), 0); });
    t.rejectionPercentage = t.inspected > 0 ? (t.rejection / t.inspected) * 100 : 0;
    return t;
};

const SleeperDefectBreakupReport = ({ fromDate, toDate: toDateProp }) => {
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const reqSeq = useRef(0);

    useEffect(() => {
        const seq = ++reqSeq.current;
        setLoading(true);
        setError(null);
        reportService.getSleeperVendorDefectBreakup({ startDate: fromDate, endDate: toDateProp })
            .then(res => {
                if (seq !== reqSeq.current) return;
                const rows = res?.responseData ?? res ?? [];
                setData(Array.isArray(rows) ? rows : []);
            })
            .catch(err => {
                if (seq !== reqSeq.current) return;
                setData([]);
                setError(err?.message || 'Could not load the report.');
            })
            .finally(() => { if (seq === reqSeq.current) setLoading(false); });
    }, [fromDate, toDateProp]);

    const title = periodLabel(fromDate, toDateProp);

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
            out.push({ type: 'subtotal', zone, row: sumRows(rows), count: rows.length });
        });
        if (filtered.length > 0) out.push({ type: 'grand', row: sumRows(filtered) });
        return out;
    }, [table.rows, table.sort.key, table.sort.direction]);

    const downloadExcel = async () => {
        const workbook = new ExcelJS.Workbook();
        const ws = workbook.addWorksheet('Defect Breakup');
        const headers = ['S. No.', 'Zonal Rly', 'PSC Sleeper Plant', 'Inspected (Nos.)', 'Acceptance (Nos.)',
            'Rejection (Nos.)', '% Rejection', ...DEFECT_COLS.map(c => c.label)];
        const titleRow = ws.addRow([`Vendor wise Monthly Defect Breakup - ${title}`]);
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
            const excelRow = ws.addRow([
                d.type === 'plant' ? d.srNo : '',
                d.type === 'plant' ? (r.zonalRailway || '-') : (d.type === 'subtotal' ? d.zone : ''),
                d.type === 'plant' ? formatDisplayName(r.plantName) : (d.type === 'subtotal' ? 'Total' : 'Grand Total'),
                Number(r.inspected) || 0, Number(r.acceptance) || 0, Number(r.rejection) || 0,
                fmtPct(r.rejectionPercentage),
                ...DEFECT_COLS.map(c => Number(r[c.key]) || 0),
            ]);
            if (d.type !== 'plant') {
                excelRow.font = { bold: true };
                excelRow.eachCell(c => {
                    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: d.type === 'subtotal' ? 'FFFCE4D6' : 'FFDBEAFE' } };
                });
            }
        });
        ws.columns.forEach((col, i) => { col.width = i === 2 ? 45 : 14; });
        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `Sleeper_Vendor_wise_Monthly_Defect_Breakup_${new Date().toISOString().split('T')[0]}.xlsx`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(link.href);
    };

    const grpTh = { textAlign: 'center', borderLeft: '2px solid rgba(255,255,255,0.5)' };
    const grpSep = { borderLeft: '2px solid #e2e8f0' };

    return (
        <div className="sleeper-report-container animate-up">
            <div className="sec-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                <span>Vendor wise Monthly Defect Breakup</span>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <button
                        onClick={downloadExcel}
                        disabled={loading || displayRows.length === 0}
                        style={{
                            background: '#ffffff', color: '#1e293b', border: '1px solid #e2e8f0', padding: '10px 20px',
                            borderRadius: '50px', fontWeight: 'bold', fontSize: '13px',
                            cursor: loading || displayRows.length === 0 ? 'not-allowed' : 'pointer',
                            opacity: loading || displayRows.length === 0 ? 0.6 : 1,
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
                    <div style={{ padding: '40px', textAlign: 'center', color: '#64748b', fontWeight: '600' }}>Fetching defect breakup...</div>
                ) : error ? (
                    <div style={{ padding: '40px', textAlign: 'center', color: '#dc2626', fontWeight: '600' }}>{error}</div>
                ) : (
                    <table className="prof-table sleeper-mau-table">
                        <thead>
                            <tr>
                                <th rowSpan={2}>S. NO.</th>
                                <th rowSpan={2}>ZONAL RLY</th>
                                <SortTh controls={table} sortKey={plantNameOf} rowSpan={2} className="mau-plant">PSC SLEEPER PLANT</SortTh>
                                <th colSpan={4} style={grpTh}>{title.toUpperCase()}</th>
                                <th colSpan={DEFECT_COLS.length} style={grpTh}>REASON OF REJECTION</th>
                            </tr>
                            <tr>
                                <SortTh controls={table} sortKey="inspected" className="text-right" data-tip="Σ inspected qty of final ICs closed in the period" style={{ borderLeft: '2px solid rgba(255,255,255,0.5)' }}>INSPECTED (NOS.)</SortTh>
                                <SortTh controls={table} sortKey="acceptance" className="text-right" data-tip="Σ accepted qty of final ICs closed in the period">ACCEPTANCE (NOS.)</SortTh>
                                <SortTh controls={table} sortKey="rejection" className="text-right" data-tip="Σ rejected qty of final ICs closed in the period">REJECTION (NOS.)</SortTh>
                                <SortTh controls={table} sortKey="rejectionPercentage" className="text-right" data-tip="Rejection ÷ Inspected × 100">% REJECTION</SortTh>
                                {DEFECT_COLS.map((c, i) => (
                                    <SortTh controls={table} sortKey={c.key} key={c.key} data-tip={`Σ rejected sleepers with reason "${c.label}" in ICs closed in the period`} className="text-center" style={{ whiteSpace: 'normal', minWidth: '78px', ...(i === 0 ? { borderLeft: '2px solid rgba(255,255,255,0.5)' } : {}) }}>
                                        {c.label.toUpperCase()}
                                    </SortTh>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {displayRows.length === 0 ? (
                                <tr>
                                    <td colSpan={7 + DEFECT_COLS.length} style={{ padding: '30px', textAlign: 'center', color: '#94a3b8' }}>
                                        No ICs closed in the selected period.
                                    </td>
                                </tr>
                            ) : displayRows.map((d, i) => {
                                const r = d.row;
                                const cells = (
                                    <>
                                        <td className="text-right" style={grpSep}>{fmtNum(r.inspected)}</td>
                                        <td className={`text-right font-bold ${d.type === 'plant' ? 'text-emerald-600' : ''}`}>{fmtNum(r.acceptance)}</td>
                                        <td className="text-right" style={{ color: '#dc2626' }}>{fmtNum(r.rejection)}</td>
                                        <td className="text-right">
                                            <span className="prof-badge" style={{ background: '#fff7ed', color: '#9a3412' }}>{fmtPct(r.rejectionPercentage)}</span>
                                        </td>
                                        {DEFECT_COLS.map((c, ci) => (
                                            <td key={c.key} className="text-center" style={ci === 0 ? grpSep : undefined}>{fmtNum(r[c.key] ?? 0)}</td>
                                        ))}
                                    </>
                                );
                                if (d.type === 'subtotal') {
                                    return (
                                        <tr key={`sub-${d.zone}`} className="mau-subtotal-row">
                                            <td colSpan={2} className="text-center">{d.zone}</td>
                                            <td className="mau-plant text-center">Total</td>
                                            {cells}
                                        </tr>
                                    );
                                }
                                if (d.type === 'grand') {
                                    return (
                                        <tr key="grand" className="mau-grand-total-row">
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

export default SleeperDefectBreakupReport;
