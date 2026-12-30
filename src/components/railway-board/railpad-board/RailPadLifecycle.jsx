import React, { useState, useEffect } from 'react';
import reportService from '../../../services/reportService';
import Pagination from '../../Pagination';
import { extractVendorName, downloadCrisPoDocument } from '../../../utils/helpers';
import './RailPadLifecycle.css';
import { useTableControls, TableFilterBar, SortTh, WithSort } from '../common/TableControls';

let cachedRailpadLifecycle_PO = null;
let lastRefreshTick_RailpadLifecycle = -1;

const STATUS_LABEL = { SEND_CALL_TO_IBS: 'IC Issued', PENDING: 'Pending', WITHDRAW: 'Withdrawn', CANCELLED: 'Cancelled' };
const STATUS_STYLE = {
    SEND_CALL_TO_IBS: { background: '#dcfce7', color: '#166534' },
    PENDING: { background: '#fef9c3', color: '#854d0e' },
};
const fmtQty = (v) => (v ? Number(v).toLocaleString() : '0');

// Sets on top (GRSP / NCGRSP), Nos below (pieces; the only unit for CGRSP); zero lines are left out
const SetNosCell = ({ sets, nos, strong = false, color }) => {
    const s = Number(sets) || 0;
    const n = Number(nos) || 0;
    if (!s && !n) return <span className="rplc-muted">-</span>;
    return (
        <span className="rplc-setnos" style={color ? { color } : undefined}>
            {s > 0 && <span className={strong ? 'is-strong' : ''}>{s.toLocaleString()} <small>Sets</small></span>}
            {n > 0 && <span className={strong && !s ? 'is-strong' : 'is-sub'}>{n.toLocaleString()} <small>Nos.</small></span>}
        </span>
    );
};

// Flat numeric sort keys for the Sets/Nos quantity cells (Nos. when present, else Sets)
const qtyOf = (sets, nos) => (Number(nos) || 0) || (Number(sets) || 0);
const withQtySort = (r) => ({
    ...r,
    _pi: r.setNos ? qtyOf(r.setNos.processInspectedSets, r.setNos.processInspectedNos) : 0,
    _pa: r.setNos ? qtyOf(r.setNos.processAcceptedSets, r.setNos.processAcceptedNos) : 0,
    _fa: r.setNos ? qtyOf(r.setNos.finalAcceptedSets, r.setNos.finalAcceptedNos) : (Number(r.acceptedQty) || 0),
});

// One call table of the lifecycle drill-down (Level 3 = process calls, Level 4 = final calls)
const CallLevelTable = ({ label, calls, showIcNo = false }) => (
    <div className="nested-table-wrapper level-3 animate-up">
        <div className="level-label" style={{ background: '#ecfdf5', color: '#065f46', padding: '8px 15px', fontWeight: 'bold', fontSize: '11px' }}>
            {label}
        </div>
        <div style={{ overflowX: 'auto' }}>
            <WithSort rows={calls}>{(ct) => (
<table className="prof-table nested-table">
                <thead>
                    <tr style={{ background: '#f8fafc' }}>
                        <th>S.No.</th>
                        <SortTh controls={ct} sortKey="callNo">Inspection Call No.</SortTh>
                        <SortTh controls={ct} sortKey="status">Status</SortTh>
                        {showIcNo && <SortTh controls={ct} sortKey="icNo">IC No.</SortTh>}
                        <SortTh controls={ct} sortKey="offeredQty" className="text-right">Offered Qty</SortTh>
                        <SortTh controls={ct} sortKey="acceptedQty" className="text-right">Accepted Qty</SortTh>
                        <SortTh controls={ct} sortKey="rejectedQty" className="text-right">Rejected Qty</SortTh>
                        <SortTh controls={ct} sortKey="rejectionPercentage" className="text-right">Rejection %</SortTh>
                    </tr>
                </thead>
                <tbody>
                    {calls.length === 0 ? (
                        <tr>
                            <td colSpan={showIcNo ? 8 : 7} className="text-center" style={{ padding: '10px', color: '#64748b' }}>
                                No calls found
                            </td>
                        </tr>
                    ) : ct.rows.map((call, i) => (
                        <tr key={call.callNo} className={i % 2 === 0 ? 'row-odd' : 'row-even'}>
                            <td>{i + 1}</td>
                            <td className="font-bold text-blue-700">{call.callNo}</td>
                            <td>
                                <span className="prof-badge" style={STATUS_STYLE[call.status] || { background: '#f1f5f9', color: '#475569' }}>
                                    {STATUS_LABEL[call.status] || call.status || '-'}
                                </span>
                            </td>
                            {showIcNo && <td>{call.icNo || '-'}</td>}
                            <td className="text-right">{fmtQty(call.offeredQty)}</td>
                            <td className="text-right text-emerald-600 font-bold">{fmtQty(call.acceptedQty)}</td>
                            <td className="text-right text-red-500">{fmtQty(call.rejectedQty)}</td>
                            <td className="text-right">
                                <span className="prof-badge" style={{ background: '#fee2e2', color: '#991b1b' }}>{call.rejectionPercentage ?? 0}%</span>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
)}</WithSort>
        </div>
    </div>
);

const RailPadLifecycle = ({ refreshTick }) => {
    // State for expansions
    const [expandedPo, setExpandedPo] = useState(null);
    const [expandedSr, setExpandedSr] = useState(null);

    // States for live data
    const [poMasterData, setPoMasterData] = useState([]);
    const [level2Data, setLevel2Data] = useState({});
    const [level3Data, setLevel3Data] = useState({});
    const [loading, setLoading] = useState(true);
    const [loadingLevel2, setLoadingLevel2] = useState({});
    const [loadingLevel3, setLoadingLevel3] = useState({});
    const [currentPage, setCurrentPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(5);
    const [downloadingPo, setDownloadingPo] = useState(null);

    // Fetch Level 1 data on mount
    useEffect(() => {
        const fetchLevel1 = async () => {
            if (cachedRailpadLifecycle_PO && lastRefreshTick_RailpadLifecycle === refreshTick) {
                setPoMasterData(cachedRailpadLifecycle_PO);
                setLoading(false);
                return;
            }

            try {
                setLoading(true);
                const res = await reportService.getRailPadLevel1Report();
                const data = res && res.responseStatus ? res.responseData : res;
                if (Array.isArray(data)) {
                    setPoMasterData(data);
                    cachedRailpadLifecycle_PO = data;
                } else if (res && res.success && res.data) {
                    setPoMasterData(res.data);
                    cachedRailpadLifecycle_PO = res.data;
                }
                lastRefreshTick_RailpadLifecycle = refreshTick;
            } catch (err) {
                console.error("Error fetching Level 1 Rail Pad PO Life Cycle data:", err);
            } finally {
                setLoading(false);
            }
        };
        fetchLevel1();
    }, [refreshTick]);

    // Fetch Level 2 data on PO expansion
    const togglePo = async (poNo, id) => {
        if (expandedPo === id) {
            setExpandedPo(null);
            setExpandedSr(null); // Close nested levels when parent closes
        } else {
            setExpandedPo(id);
            setExpandedSr(null);
            if (!level2Data[poNo]) {
                try {
                    setLoadingLevel2(prev => ({ ...prev, [poNo]: true }));
                    const res = await reportService.getRailPadLevel2Report(poNo);
                    const data = res && res.responseStatus ? res.responseData : res;
                    if (Array.isArray(data)) {
                        setLevel2Data(prev => ({ ...prev, [poNo]: data }));
                    } else if (res && res.success && res.data) {
                        setLevel2Data(prev => ({ ...prev, [poNo]: res.data }));
                    }
                } catch (err) {
                    console.error("Error fetching Level 2 Rail Pad PO data:", err);
                } finally {
                    setLoadingLevel2(prev => ({ ...prev, [poNo]: false }));
                }
            }
        }
    };

    // Fetch Level 3 data on Serial expansion
    const toggleSr = async (poNo, srNo) => {
        const srKey = `${poNo}-${srNo}`;
        if (expandedSr === srKey) {
            setExpandedSr(null);
        } else {
            setExpandedSr(srKey);
            if (!level3Data[srKey]) {
                try {
                    setLoadingLevel3(prev => ({ ...prev, [srKey]: true }));
                    const res = await reportService.getRailPadLevel3Report(poNo, srNo);
                    const data = res && res.responseStatus ? res.responseData : res;
                    if (Array.isArray(data)) {
                        setLevel3Data(prev => ({ ...prev, [srKey]: data }));
                    } else if (res && res.success && res.data) {
                        setLevel3Data(prev => ({ ...prev, [srKey]: res.data }));
                    }
                } catch (err) {
                    console.error("Error fetching Level 3 Rail Pad PO data:", err);
                } finally {
                    setLoadingLevel3(prev => ({ ...prev, [srKey]: false }));
                }
            }
        }
    };

    const formatDate = (dateStr) => {
        if (!dateStr) return '-';
        try {
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return dateStr;
            const day = String(d.getDate()).padStart(2, '0');
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const year = d.getFullYear();
            return `${day}/${month}/${year}`;
        } catch (e) {
            return dateStr;
        }
    };

    const realPoData = poMasterData.filter(po => !(po.poNo || '').toLowerCase().includes('dummy')).map(withQtySort);
    const table = useTableControls(realPoData, {
        zoneKey: 'rly',
        rioKey: 'rio',
        searchKeys: ['poNo', 'vendor', (po) => extractVendorName(po.vendor || ''), 'rly', 'railPadType', 'rio'],
    });
    const filteredPoMasterData = table.rows;

    // Reset page when the filters change
    useEffect(() => {
        setCurrentPage(0);
    }, [table.search, table.zone, table.rio]);

    const start = currentPage * rowsPerPage;
    const end = Math.min(start + rowsPerPage, filteredPoMasterData.length);
    const totalPages = Math.ceil(filteredPoMasterData.length / rowsPerPage);
    const paginatedPoList = filteredPoMasterData.slice(start, end);

    // KPI counts (PO counts — quantities mix Nos. and Sets)
    const kpi = filteredPoMasterData.reduce((a, po) => {
        a.total += 1;
        const bal = Number(po.overallPoBalance) || 0;
        const tot = Number(po.totalQty) || 0;
        if (tot > 0 && bal <= 0) a.completed += 1;
        if ((Number(po.acceptedQty) || 0) === 0) a.notStarted += 1;
        if (po.vendor) a.vendors.add(extractVendorName(po.vendor));
        return a;
    }, { total: 0, completed: 0, notStarted: 0, vendors: new Set() });

    const kpis = [
        { label: 'Total POs', value: kpi.total, icon: 'fa-file-contract', tone: '#1d4ed8' },
        { label: 'Vendors', value: kpi.vendors.size, icon: 'fa-industry', tone: '#7c3aed' },
        { label: 'Fully Accepted', value: kpi.completed, icon: 'fa-circle-check', tone: '#15803d' },
        { label: 'Not Started', value: kpi.notStarted, icon: 'fa-hourglass-start', tone: '#b45309' },
    ];

    return (
        <div className="railpad-lifecycle-container fade-in rplc">
            <div className="rplc-shell">
                <div className="rplc-head">
                    <div className="rplc-title-wrap">
                        <span className="rplc-title-icon"><i className="fa-solid fa-route"></i></span>
                        <div>
                            <h2 className="rplc-title">Rail Pad PO Lifecycle Tracking</h2>
                            <span className="rplc-sub">Expand a PO for its items, then an item for its inspection calls</span>
                        </div>
                    </div>
                </div>

                <TableFilterBar exportName="RailPad_PO_Lifecycle" controls={table} placeholder="Search PO, Vendor, Rly, Type..." />

                <div className="rplc-kpis">
                    {kpis.map(k => (
                        <div key={k.label} className="rplc-kpi">
                            <span className="rplc-kpi-icon" style={{ color: k.tone, background: `${k.tone}14` }}>
                                <i className={`fa-solid ${k.icon}`}></i>
                            </span>
                            <span className="rplc-kpi-text">
                                <span className="rplc-kpi-label">{k.label}</span>
                                {loading
                                    ? <span className="rplc-skel" style={{ width: '50px', height: '16px' }}></span>
                                    : <strong className="rplc-kpi-value">{k.value.toLocaleString()}</strong>}
                            </span>
                        </div>
                    ))}
                </div>

                <div className="table-responsive rplc-table-wrap">
                    {loading ? (
                        <table className="prof-table rplc-table">
                            <tbody>
                                {Array.from({ length: 6 }).map((_, r) => (
                                    <tr key={`sk-${r}`}>
                                        {[24, 40, 110, 70, 90, 180, 40, 70, 70, 70].map((w, c) => (
                                            <td key={c}><span className="rplc-skel" style={{ width: `${Math.max(20, w - ((r * 11 + c * 7) % 20))}px` }}></span></td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <>
                            <table className="prof-table rplc-table">
                            <thead>
                                <tr>
                                    <th style={{ width: '40px' }}></th>
                                    <SortTh controls={table} sortKey="rly">Rly Short Name</SortTh>
                                    <SortTh controls={table} sortKey="poNo">PO Number</SortTh>
                                    <SortTh controls={table} sortKey="poDate">PO Date</SortTh>
                                    <SortTh controls={table} sortKey="railPadType">Rail Pad Type</SortTh>
                                    <SortTh controls={table} sortKey="vendor">Vendor</SortTh>
                                    <SortTh controls={table} sortKey="rio">RITES RIO</SortTh>
                                    <SortTh controls={table} sortKey="totalQty" className="text-right">Total PO Qty</SortTh>
                                    <SortTh controls={table} sortKey="_pi" className="text-right">Process Inspected</SortTh>
                                    <SortTh controls={table} sortKey="_pa" className="text-right">Process Accepted</SortTh>
                                    <SortTh controls={table} sortKey="_fa" className="text-right">Final Accepted (IC)</SortTh>
                                    <SortTh controls={table} sortKey="overallPoBalance" className="text-right">Overall PO Balance</SortTh>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredPoMasterData.length === 0 ? (
                                    <tr>
                                        <td colSpan="12" className="text-center">
                                            <div className="rplc-empty">
                                                <span className="rplc-empty-icon"><i className="fa-solid fa-inbox"></i></span>
                                                <strong>No PO records found</strong>
                                                <span>Try a different search.</span>
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedPoList.map((po, index) => {
                                        const isExpanded = expandedPo === po.poNo;
                                        const globalIdx = (currentPage * rowsPerPage) + index;
                                        const rowClass = (globalIdx % 2 === 0) ? 'row-odd' : 'row-even';
                                        return (
                                            <React.Fragment key={po.poNo}>
                                                <tr className={`${rowClass} ${isExpanded ? 'expanded-row-parent' : ''}`}>
                                                    <td className="text-center">
                                                        <button className="expand-icon" onClick={() => togglePo(po.poNo, po.poNo)}>
                                                            {isExpanded ? '−' : '+'}
                                                        </button>
                                                    </td>
                                                    <td><span className="rplc-rly">{po.rly || '-'}</span></td>
                                                    <td className="rplc-po">
                                                        <button
                                                            type="button"
                                                            className="po-download-link"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                downloadCrisPoDocument(po.poNo, po.pdfPath, setDownloadingPo);
                                                            }}
                                                            disabled={downloadingPo === po.poNo}
                                                            title="Click to download CRIS PO document"
                                                        >
                                                            {downloadingPo === po.poNo ? (
                                                                <>
                                                                    <i className="fa-solid fa-spinner fa-spin"></i>
                                                                    <span>{po.poNo}</span>
                                                                </>
                                                            ) : (
                                                                <span>{po.poNo}</span>
                                                            )}
                                                        </button>
                                                    </td>
                                                    <td className="rplc-muted">{formatDate(po.poDate)}</td>
                                                    <td><span className="rplc-type">{po.railPadType || '-'}</span></td>
                                                    <td className="rplc-vendor" title={po.vendor}>{extractVendorName(po.vendor)}</td>
                                                    <td>{po.rio ? <span className="rplc-rio">{po.rio}</span> : <span className="rplc-muted">-</span>}</td>
                                                    {po.setNos ? (
                                                        <>
                                                            <td className="text-right"><SetNosCell sets={po.setNos.poQtySets} nos={po.setNos.poQtyNos} strong /></td>
                                                            <td className="text-right"><SetNosCell sets={po.setNos.processInspectedSets} nos={po.setNos.processInspectedNos} /></td>
                                                            <td className="text-right"><SetNosCell sets={po.setNos.processAcceptedSets} nos={po.setNos.processAcceptedNos} /></td>
                                                            <td className="text-right"><SetNosCell sets={po.setNos.finalAcceptedSets} nos={po.setNos.finalAcceptedNos} strong color="#15803d" /></td>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <td className="text-right" style={{ fontWeight: 600 }}>{po.totalQty ? po.totalQty.toLocaleString() : '0'}</td>
                                                            <td className="text-right rplc-muted">-</td>
                                                            <td className="text-right rplc-muted">-</td>
                                                            <td className="text-right" style={{ color: '#15803d', fontWeight: 700 }}>{po.acceptedQty ? po.acceptedQty.toLocaleString() : '0'}</td>
                                                        </>
                                                    )}
                                                    <td className="text-right">
                                                        {(() => {
                                                            const tot = Number(po.totalQty) || 0;
                                                            const bal = Number(po.overallPoBalance) || 0;
                                                            const pct = tot > 0 ? Math.min(100, Math.max(0, ((tot - bal) * 100) / tot)) : 0;
                                                            const done = tot > 0 && bal <= 0;
                                                            return (
                                                                <div className="rplc-bal">
                                                                    {done
                                                                        ? <span className="rplc-done"><i className="fa-solid fa-check"></i> Done</span>
                                                                        : <span style={{ color: '#c2410c', fontWeight: 700 }}>{bal.toLocaleString()} {po.uom === 'Set' ? <small>Sets</small> : null}</span>}
                                                                    <span className="rplc-bar" title={`${pct.toFixed(0)}% accepted`}>
                                                                        <span className={done ? 'is-done' : ''} style={{ width: `${pct}%` }}></span>
                                                                    </span>
                                                                </div>
                                                            );
                                                        })()}
                                                    </td>
                                                </tr>

                                            {/* Level 2 Expansion */}
                                            {expandedPo === po.poNo && (
                                                <tr className="detail-row">
                                                    <td colSpan="12">
                                                        <div className="nested-table-wrapper Level-2-wrapper animate-up">
                                                            <div className="level-label" style={{ background: '#f0f9ff', color: '#0369a1', padding: '8px 15px', fontWeight: 'bold', fontSize: '12px' }}>
                                                                Level 2: Specific PO Drill-Down
                                                            </div>
                                                            {loadingLevel2[po.poNo] ? (
                                                                <div style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>
                                                                    Loading PO items...
                                                                </div>
                                                            ) : (
                                                                <WithSort rows={(level2Data[po.poNo] || []).map(withQtySort)}>{(t2) => (
<table className="prof-table nested-table">
                                                                    <thead>
                                                                        <tr style={{ background: '#f8fafc' }}>
                                                                            <th style={{ width: '40px' }}></th>
                                                                            <SortTh controls={t2} sortKey="srNo">PO Sr.No.</SortTh>
                                                                            <SortTh controls={t2} sortKey="railPadType">Rail Pad Type</SortTh>
                                                                            <SortTh controls={t2} sortKey="consignee">Consignee</SortTh>
                                                                            <SortTh controls={t2} sortKey="originalDpDate">DP Date / Ext Date</SortTh>
                                                                            <SortTh controls={t2} sortKey="poSrNoQty" className="text-right">PO Qty (UoM)</SortTh>
                                                                            <SortTh controls={t2} sortKey="_pi" className="text-right">Process Inspected</SortTh>
                                                                            <SortTh controls={t2} sortKey="_pa" className="text-right">Process Accepted</SortTh>
                                                                            <SortTh controls={t2} sortKey="_fa" className="text-right">Final Accepted (IC)</SortTh>
                                                                            <SortTh controls={t2} sortKey="balanceQty" className="text-right">Balance</SortTh>
                                                                            <SortTh controls={t2} sortKey="noOfIcs" className="text-right">ICs Issued</SortTh>
                                                                            <SortTh controls={t2} sortKey="processRejectionPercentage" className="text-right">Proc. Rej %</SortTh>
                                                                            <SortTh controls={t2} sortKey="finalRejectionPercentage" className="text-right">Final Rej %</SortTh>
                                                                            <SortTh controls={t2} sortKey="totalRejectionPercentage" className="text-right">Total Rej %</SortTh>
                                                                        </tr>
                                                                    </thead>
                                                                    <tbody>
                                                                        {(level2Data[po.poNo] || []).length === 0 ? (
                                                                            <tr>
                                                                                <td colSpan="14" className="text-center" style={{ padding: '15px', color: '#64748b' }}>
                                                                                    No items found for this PO
                                                                                </td>
                                                                            </tr>
                                                                        ) : (
                                                                            t2.rows.map((sr, idx2) => {
                                                                                const srKey = `${po.poNo}-${sr.srNo}`;
                                                                                const isSrExpanded = expandedSr === srKey;
                                                                                const srRowClass = (idx2 % 2 === 0) ? 'row-odd' : 'row-even';
                                                                                return (
                                                                                    <React.Fragment key={sr.srNo}>
                                                                                        <tr className={`${srRowClass} ${isSrExpanded ? 'expanded-row-parent' : ''}`}>
                                                                                            <td className="text-center">
                                                                                                <button className="expand-icon" onClick={() => toggleSr(po.poNo, sr.srNo)}>
                                                                                                    {expandedSr === srKey ? '−' : '+'}
                                                                                                </button>
                                                                                            </td>
                                                                                            <td>{sr.srNo}</td>
                                                                                            <td className="font-bold">{sr.railPadType}</td>
                                                                                            <td>{sr.consignee || '-'}</td>
                                                                                            <td>
                                                                                                {formatDate(sr.originalDpDate)}
                                                                                                {sr.extendedDpDate && ` / ${formatDate(sr.extendedDpDate)}`}
                                                                                            </td>
                                                                                            <td className="text-right">{sr.poSrNoQty ? sr.poSrNoQty.toLocaleString() : '0'} {sr.uom || 'Nos.'}</td>
                                                                                            <td className="text-right"><SetNosCell sets={sr.setNos?.processInspectedSets} nos={sr.setNos?.processInspectedNos} /></td>
                                                                                            <td className="text-right"><SetNosCell sets={sr.setNos?.processAcceptedSets} nos={sr.setNos?.processAcceptedNos} /></td>
                                                                                            <td className="text-right"><SetNosCell sets={sr.setNos?.finalAcceptedSets} nos={sr.setNos?.finalAcceptedNos} strong color="#15803d" /></td>
                                                                                            <td className="text-right">{sr.balanceQty ? sr.balanceQty.toLocaleString() : '0'} {sr.uom || ''}</td>
                                                                                            <td className="text-right">{sr.noOfIcs}</td>
                                                                                            <td className="text-right">{sr.processRejectionPercentage !== null ? `${sr.processRejectionPercentage}%` : '-'}</td>
                                                                                            <td className="text-right">{sr.finalRejectionPercentage !== null ? `${sr.finalRejectionPercentage}%` : '-'}</td>
                                                                                            <td className="text-right font-bold text-red-600">{sr.totalRejectionPercentage !== null ? `${sr.totalRejectionPercentage}%` : '-'}</td>
                                                                                        </tr>

                                                                                        {/* Level 3 Expansion */}
                                                                                        {expandedSr === srKey && (
                                                                                            <tr className="detail-row">
                                                                                                <td colSpan="14">
                                                                                                    {loadingLevel3[srKey] ? (
                                                                                                        <div style={{ padding: '15px', textAlign: 'center', color: '#64748b' }}>
                                                                                                            Loading call details...
                                                                                                        </div>
                                                                                                    ) : (
                                                                                                        <>
                                                                                                            <CallLevelTable
                                                                                                                label="Level 3: Process Inspection Calls"
                                                                                                                calls={(level3Data[srKey] || []).filter(c => c.stage === 'PROCESS')}
                                                                                                                showIcNo
                                                                                                            />
                                                                                                            <CallLevelTable
                                                                                                                label="Level 4: Final Inspection Calls"
                                                                                                                calls={(level3Data[srKey] || []).filter(c => c.stage !== 'PROCESS')}
                                                                                                            />
                                                                                                        </>
                                                                                                    )}
                                                                                                </td>
                                                                                            </tr>
                                                                                        )}
                                                                                    </React.Fragment>
                                                                                );
                                                                            })
                                                                        )}
                                                                    </tbody>
                                                                </table>
)}</WithSort>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                            </React.Fragment>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                        {filteredPoMasterData.length > 0 && (
                            <Pagination
                                currentPage={currentPage}
                                totalPages={totalPages}
                                start={start}
                                end={end}
                                totalCount={filteredPoMasterData.length}
                                rows={rowsPerPage}
                                onRowsChange={(newRows) => {
                                    setRowsPerPage(newRows);
                                    setCurrentPage(0);
                                }}
                                onPageChange={(p) => setCurrentPage(p)}
                            />
                        )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

export default RailPadLifecycle;
