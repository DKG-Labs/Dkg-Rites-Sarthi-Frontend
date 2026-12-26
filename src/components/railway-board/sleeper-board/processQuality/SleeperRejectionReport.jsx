import React, { useState } from 'react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import PptxGenJS from 'pptxgenjs';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { DEFECTS, fmtMonth, fmtPct, fmtQty, plantLabel } from './sleeperProcessQualityUtils';
import { useTableControls, SortTh } from '../../common/TableControls';

const REPORT_ID = 'sppq-report-content';
const COLORS = ['#0f172a', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'];

/** Rejection % click → monthly performance & defect distribution (same layout as ERC). */
const SleeperRejectionReport = ({ row, data, loading, error, onBack }) => {
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState(null);
    const table = useTableControls(data);
    const fileName = `Sleeper_Process_Quality_${(row.plantName || row.plantId).replace(/\s+/g, '_')}`;

    const pieData = DEFECTS
        .map(d => ({ name: d.label, value: Number(row[`${d.key}Rejected`] || 0), rate: Number(row[`${d.key}Percent`] || 0) }))
        .filter(d => d.value > 0)
        .sort((a, b) => b.value - a.value);

    const capture = async (handler) => {
        const el = document.getElementById(REPORT_ID);
        if (!el) return;
        setExporting(true);
        setExportError(null);
        try {
            const canvas = await html2canvas(el, { scale: 2, useCORS: true, backgroundColor: '#ffffff' });
            handler(canvas);
        } catch (e) {
            setExportError('Export failed. Please try again.');
        } finally {
            setExporting(false);
        }
    };

    const toPng = () => capture(canvas => {
        const link = document.createElement('a');
        link.href = canvas.toDataURL('image/png');
        link.download = `${fileName}.png`;
        link.click();
    });

    const toPdf = () => capture(canvas => {
        const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
        const w = 280;
        pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 8, 10, w, Math.min((canvas.height * w) / canvas.width, 190));
        pdf.save(`${fileName}.pdf`);
    });

    const toPpt = () => capture(canvas => {
        const pptx = new PptxGenJS();
        const slide = pptx.addSlide();
        slide.addText(`Sleeper Process Quality: ${plantLabel(row)}`, { x: 0.5, y: 0.3, fontSize: 16, bold: true, color: '1e293b' });
        slide.addImage({ data: canvas.toDataURL('image/png'), x: 0.5, y: 0.8, w: 9.0, h: 4.6, sizing: { type: 'contain', w: 9.0, h: 4.6 } });
        pptx.writeFile({ fileName: `${fileName}.pptx` });
    });

    return (
        <div className="piq-drilldown-container">
            <div className="piq-drilldown-topbar no-print">
                <button onClick={onBack} className="piq-drilldown-back-btn">
                    <i className="fa-solid fa-arrow-left"></i>
                    <span>Back to Quality Table</span>
                </button>
                <div className="piq-drilldown-actions">
                    <button onClick={toPdf} disabled={exporting || loading} className="piq-action-btn btn-pdf">
                        <i className="fa-solid fa-file-pdf"></i><span>{exporting ? 'Exporting...' : 'Download PDF'}</span>
                    </button>
                    <button onClick={toPpt} disabled={exporting || loading} className="piq-action-btn btn-ppt">
                        <i className="fa-solid fa-file-powerpoint"></i><span>Download PPT</span>
                    </button>
                    <button onClick={toPng} disabled={exporting || loading} className="piq-action-btn btn-image">
                        <i className="fa-solid fa-camera"></i><span>Download Image</span>
                    </button>
                    <button onClick={() => window.print()} className="piq-action-btn btn-print">
                        <i className="fa-solid fa-print"></i><span>Print</span>
                    </button>
                </div>
            </div>

            {(error || exportError) && (
                <div className="piq-alert-error"><i className="fa-solid fa-triangle-exclamation mr-2"></i>{error || exportError}</div>
            )}

            {loading ? (
                <div className="piq-loading-state bg-white rounded-2xl p-16 shadow-sm border border-slate-100">
                    <div className="piq-spinner"></div>
                    <p className="font-semibold text-slate-600">Fetching monthly defect analysis for {plantLabel(row)}...</p>
                </div>
            ) : (
                <div id={REPORT_ID} className="piq-report-card">
                    <div className="piq-report-header">
                        <h2 className="piq-report-mfg-title">{plantLabel(row)}</h2>
                        <p className="piq-report-subtitle">{row.companyName ? `${row.companyName} · ` : ''}Sleeper Inspection Performance Analysis (Monthly)</p>
                        <div className="piq-report-divider"></div>
                    </div>

                    <div className="piq-report-grid">
                        <div className="piq-chart-panel">
                            <h3 className="piq-panel-title">
                                <i className="fa-solid fa-chart-pie mr-2 text-blue-600"></i>Process Defect Distribution
                            </h3>
                            {pieData.length > 0 ? (
                                <div className="rppq-pie">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie data={pieData} dataKey="value" innerRadius={55} outerRadius={80}
                                                paddingAngle={4} minAngle={12} isAnimationActive={false}>
                                                {pieData.map((d, i) => <Cell key={d.name} fill={COLORS[i % COLORS.length]} />)}
                                            </Pie>
                                        </PieChart>
                                    </ResponsiveContainer>
                                </div>
                            ) : (
                                <div className="piq-no-defects">
                                    <i className="fa-regular fa-circle-check text-3xl text-emerald-500 mb-2"></i>
                                    <p>No process defects recorded in the selected period.</p>
                                </div>
                            )}
                            <div className="piq-legend-grid">
                                {pieData.map((d, i) => (
                                    <div key={d.name} className="piq-legend-item">
                                        <span className="piq-legend-dot" style={{ background: COLORS[i % COLORS.length] }}></span>
                                        <span className="piq-legend-text">
                                            {d.name}: <strong>{fmtQty(d.value)}</strong> <span className="text-slate-500 font-medium">({fmtPct(d.rate)})</span>
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="piq-table-panel">
                            <h3 className="piq-panel-title">
                                <i className="fa-solid fa-calendar-days mr-2 text-emerald-600"></i>Monthly Performance Breakdown
                            </h3>
                            <div className="piq-monthly-table-wrapper">
                                <table className="piq-monthly-table">
                                    <thead>
                                        <tr>
                                            <SortTh controls={table} sortKey="month" className="text-left">Month</SortTh>
                                            <SortTh controls={table} sortKey="inspected" className="text-right">Inspected (Nos.)</SortTh>
                                            <SortTh controls={table} sortKey="rejected" className="text-right">Rejected (Nos.)</SortTh>
                                            <SortTh controls={table} sortKey="rejectionPercent" className="text-right">% Rej</SortTh>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {table.rows.map(m => (
                                            <tr key={m.month}>
                                                <td className="piq-month-cell">{fmtMonth(m.month)}</td>
                                                <td className="text-right font-medium text-slate-700">{fmtQty(m.inspected)}</td>
                                                <td className="text-right font-bold text-rose-600">{fmtQty(m.rejected)}</td>
                                                <td className="text-right"><span className="piq-rej-pill">{fmtPct(m.rejectionPercent)}</span></td>
                                            </tr>
                                        ))}
                                        {data.length === 0 && (
                                            <tr><td colSpan="4" className="text-center py-6 text-slate-400 italic">No monthly performance records found.</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            <div className="piq-kpi-summary-grid">
                                <div className="piq-kpi-box box-inspected">
                                    <span className="piq-kpi-label">Total Inspected (Nos.)</span>
                                    <span className="piq-kpi-val text-slate-800">{fmtQty(row.totalInspected)}</span>
                                </div>
                                <div className="piq-kpi-box box-rejected">
                                    <span className="piq-kpi-label">Total Rejected (Nos.)</span>
                                    <span className="piq-kpi-val text-rose-600">{fmtQty(row.totalRejected)}</span>
                                </div>
                                <div className="piq-kpi-box box-rate">
                                    <span className="piq-kpi-label">Avg Rej %</span>
                                    <span className="piq-kpi-val text-amber-600">{fmtPct(row.rejectionPercent)}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default SleeperRejectionReport;
