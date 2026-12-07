import React, { useMemo, useState } from 'react';
import reportService from '../../../../services/reportService';
import { ExportButton, ExportPdfButton, downloadExcel, downloadPdf } from '../../SharedComponents';
import Pagination from '../../../Pagination';
import RailPadPlantPoModal from './RailPadPlantPoModal';
import RailPadRejectionReport from './RailPadRejectionReport';
import { DEFECTS, fmtPct, fmtQty, rowKey, unwrapList } from './railPadProcessQualityUtils';

const COLUMNS = [
    { key: 'companyName', label: 'Vendor / Plant Name', align: 'left' },
    { key: 'totalProduced', label: 'Total Produced (Nos.)', align: 'right', title: 'Production declared' },
    { key: 'totalInspected', label: 'Total Inspected (Nos.)', align: 'right', title: 'Qty on process ICs; Sets shown below for Set PO items' },
    { key: 'totalAccepted', label: 'Total Accepted (Nos.)', align: 'right', title: 'Qty on final ICs' },
    { key: 'totalRejected', label: 'Total Rejected (Nos.)', align: 'right', title: 'Process rejections' },
    { key: 'rejectionPercent', label: 'Rejection (%)', align: 'center' },
    ...DEFECTS.map(d => ({ key: `${d.key}Percent`, label: `${d.label} (%)`, align: 'right', title: d.title })),
];

const EXPORT_HEADERS = [
    { label: 'Vendor Name', key: 'companyName' },
    { label: 'Plant Name', key: 'plantName' },
    { label: 'Total Produced (Nos.)', key: 'totalProduced' },
    { label: 'Total Inspected (Nos.)', key: 'totalInspected' },
    { label: 'Inspected (Sets)', key: 'inspectedSets' },
    { label: 'Total Accepted (Nos.)', key: 'totalAccepted' },
    { label: 'Total Rejected (Nos.)', key: 'totalRejected' },
    { label: 'Rejection %', key: 'rejectionPercent' },
    ...DEFECTS.map(d => ({ label: `${d.label} %`, key: `${d.key}Percent` })),
];

const SkeletonRows = () => (
    <tbody>
        {Array.from({ length: 6 }).map((_, i) => (
            <tr key={i}>
                {COLUMNS.map(c => <td key={c.key}><span className="rppq-skeleton" /></td>)}
            </tr>
        ))}
    </tbody>
);

const RailPadProcessQualityTable = ({ rows, loading, fromDate, toDate }) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [sortConfig, setSortConfig] = useState({ key: 'companyName', direction: 'asc' });
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [poPlant, setPoPlant] = useState(null);

    // Rejection % drilldown
    const [drillRow, setDrillRow] = useState(null);
    const [drillData, setDrillData] = useState([]);
    const [drillLoading, setDrillLoading] = useState(false);
    const [drillError, setDrillError] = useState(null);

    const openDrilldown = async (row) => {
        setDrillRow(row);
        setDrillLoading(true);
        setDrillError(null);
        try {
            const res = await reportService.getRailPadProcessQualityMonthWise({
                plantId: row.plantId, startDate: fromDate, endDate: toDate,
            });
            setDrillData(unwrapList(res));
        } catch (err) {
            setDrillData([]);
            setDrillError(err?.message || 'Failed to load monthly data.');
        } finally {
            setDrillLoading(false);
        }
    };

    const handleSort = (key) => setSortConfig(prev => ({
        key, direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));

    const sortIcon = (key) => {
        if (sortConfig.key !== key) return <i className="fa-solid fa-sort sort-neutral"></i>;
        return <i className={`fa-solid fa-sort-${sortConfig.direction === 'asc' ? 'up' : 'down'} sort-active`}></i>;
    };

    const filtered = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        const list = rows.filter(r => !q || `${r.plantName} ${r.companyName}`.toLowerCase().includes(q));
        const { key, direction } = sortConfig;
        const dir = direction === 'asc' ? 1 : -1;
        return [...list].sort((a, b) => (typeof a[key] === 'string'
            ? (a[key] || '').localeCompare(b[key] || '')
            : Number(a[key] || 0) - Number(b[key] || 0)) * dir);
    }, [rows, searchQuery, sortConfig]);

    const paginated = useMemo(
        () => filtered.slice(page * rowsPerPage, (page + 1) * rowsPerPage),
        [filtered, page, rowsPerPage]
    );

    if (drillRow) {
        return (
            <RailPadRejectionReport
                row={drillRow}
                data={drillData}
                loading={drillLoading}
                error={drillError}
                onBack={() => setDrillRow(null)}
            />
        );
    }

    const exportTitle = `Rail Pad Process Inspection Quality (${fromDate} to ${toDate})`;

    return (
        <div className="piq-container">
            <div className="piq-topbar">
                <div className="piq-title-area">
                    <h2 className="piq-heading">
                        <i className="fa-solid fa-table-cells text-emerald-600 mr-2"></i>
                        Process Inspection Quality Table
                    </h2>
                    <span className="piq-badge">{filtered.length} Plants</span>
                </div>
                <div className="piq-actions-inline">
                    <div className="piq-search-box">
                        <i className="fa-solid fa-search piq-search-icon"></i>
                        <input
                            type="text"
                            placeholder="Search by plant / company..."
                            className="piq-search-input"
                            value={searchQuery}
                            onChange={(e) => { setSearchQuery(e.target.value); setPage(0); }}
                        />
                        {searchQuery && <button className="piq-search-clear" onClick={() => setSearchQuery('')}>×</button>}
                    </div>
                    <ExportButton
                        disabled={loading || filtered.length === 0}
                        onClick={() => downloadExcel(filtered, EXPORT_HEADERS, 'RailPad_Process_Inspection_Quality', exportTitle)}
                    />
                    <ExportPdfButton
                        disabled={loading || filtered.length === 0}
                        onClick={() => downloadPdf(filtered, EXPORT_HEADERS, 'RailPad_Process_Inspection_Quality', exportTitle)}
                    />
                </div>
            </div>

            <div className="piq-table-wrapper">
                <table className="piq-table">
                    <thead>
                        <tr>
                            {COLUMNS.map(c => (
                                <th key={c.key} onClick={() => handleSort(c.key)} className={`text-${c.align}`} title={c.title}>
                                    {c.label} {sortIcon(c.key)}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    {loading ? <SkeletonRows /> : (
                        <tbody>
                            {paginated.map(row => (
                                <tr key={rowKey(row)} className="piq-row">
                                    <td className="font-semibold text-slate-800">
                                        <button className="piq-link-btn" title="Click to view PO-wise details" onClick={() => setPoPlant(row)}>
                                            <i className="fa-solid fa-industry mr-1.5 text-slate-400"></i>
                                            {row.companyName || row.plantName}
                                        </button>
                                        {row.companyName && <div className="rppq-sub">{row.plantName}</div>}
                                    </td>
                                    <td className="text-right text-slate-700">{fmtQty(row.totalProduced)}</td>
                                    <td className="text-right text-slate-700">
                                        {fmtQty(row.totalInspected)}
                                        {row.inspectedSets > 0 && <div className="rppq-sub">{fmtQty(row.inspectedSets)} Sets</div>}
                                    </td>
                                    <td className="text-right text-slate-700">{fmtQty(row.totalAccepted)}</td>
                                    <td className="text-right font-bold text-rose-600">{fmtQty(row.totalRejected)}</td>
                                    <td className="text-center">
                                        <button className="piq-rej-badge" title="Click to view monthly performance & defect distribution" onClick={() => openDrilldown(row)}>
                                            {fmtPct(row.rejectionPercent)}
                                            <i className="fa-solid fa-arrow-up-right-from-square ml-1 text-[10px] opacity-70"></i>
                                        </button>
                                    </td>
                                    {DEFECTS.map(d => (
                                        <td key={d.key} className="text-right text-slate-600">{fmtPct(row[`${d.key}Percent`])}</td>
                                    ))}
                                </tr>
                            ))}
                            {paginated.length === 0 && (
                                <tr>
                                    <td colSpan={COLUMNS.length} className="piq-empty-cell">
                                        <i className="fa-solid fa-inbox text-3xl text-slate-300 mb-2"></i>
                                        <p>No Rail Pad process inspection records found for the selected period.</p>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    )}
                </table>
            </div>

            <div className="rppq-note">
                All quantities are in Nos. (pieces); Sets under Inspected = offered sets on Set PO items.
                Every % = rejected Nos. ÷ inspected Nos. × 100.
            </div>

            {!loading && filtered.length > 0 && (
                <div className="piq-pagination-wrapper">
                    <Pagination
                        currentPage={page}
                        totalPages={Math.ceil(filtered.length / rowsPerPage)}
                        start={page * rowsPerPage}
                        end={Math.min((page + 1) * rowsPerPage, filtered.length)}
                        totalCount={filtered.length}
                        onPageChange={setPage}
                        rows={rowsPerPage}
                        onRowsChange={(n) => { setRowsPerPage(n); setPage(0); }}
                    />
                </div>
            )}

            {poPlant && <RailPadPlantPoModal plant={poPlant} onClose={() => setPoPlant(null)} />}
        </div>
    );
};

export default RailPadProcessQualityTable;
