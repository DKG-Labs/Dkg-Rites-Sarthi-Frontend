import React, { useState, useMemo, useEffect, useRef } from 'react';
import { downloadExcel } from '../SharedComponents';
import './SleeperQualityReport.css';
import reportService from '../../../services/reportService';
import { useTableControls, TableFilterBar, SortTh } from '../common/TableControls';

const SleeperQualityReport = ({ fromDate, toDate, selectedZone = 'all', onZonesUpdate }) => {
    const [selectedTypeFilter, setSelectedTypeFilter] = useState('All');
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const topScrollRef = useRef(null);
    // Zone comes from the page's own Zone dropdown (selectedZone), so this bar adds RIO, search and sort
    const rowsWithPct = useMemo(() => (Array.isArray(data) ? data : []).map(r => ({
        ...r, rejPct: r.produced > 0 ? (r.totalNosRej / r.produced) * 100 : 0,
    })), [data]);
    const table = useTableControls(rowsWithPct, { rioKey: 'rio', searchKeys: ['railway', 'csp', 'type', 'rio'] });
    const tableWrapRef = useRef(null);
    const [tableWidth, setTableWidth] = useState(0);

    // Fetch Quality of PSC Sleepers Report Data from API
    useEffect(() => {
        const fetchQualityReportData = async () => {
            try {
                setLoading(true);
                setError(null);
                // All zones are loaded and the page's Zone dropdown filters them below, so the dropdown can list every
                // zone that has data (a zone filtered on the server would leave it with only the chosen zone)
                const response = await reportService.getSleeperQualityReport({
                    startDate: fromDate,
                    endDate: toDate
                });

                const rawList = response.responseData || response || [];
                const mappedData = rawList.map((row, idx) => {
                    // The server sends the plant name; the number after the slash is only a fallback
                    const cleanCspName = row.cspName || (row.plantId ? row.plantId.replace(/^:\d+\//, '') : 'Unknown CSP');
                    return {
                        sNo: idx + 1,
                        railway: row.railwayZone || '-',
                        rio: row.rio || row.rioName || '',
                        csp: cleanCspName,
                        type: row.sleeperType || 'Mainline',
                        produced: row.totalProducedSleepers ?? 0,
                        inspected: row.noOfSleeperInspectedInProcess ?? 0,
                        rejectedInProcess: row.noOfSleeperRejectedInProcess ?? 0,
                        icIssuedQty: row.icIssuedQty ?? 0,
                        icIssuedCount: row.icIssuedCount ?? 0,
                        lastIcDate: row.lastIcDate || '-',
                        totalNosRej: row.totalRejectedDefects ?? 0,
                        rejDimension: row.forDimensionToeGauge ?? 0,
                        rejEndDamage: row.forEndDamage ?? 0,
                        rejHoneyCombing: row.honeyCombingSurfaceDefectCrack ?? 0,
                        rejMissingDowel: row.missingDowel ?? 0,
                        rejOther: row.otherDefectsInsertSinkTilt ?? 0,
                        rejSbt: row.sbt ?? 0,
                        rejNftc: row.nftc ?? 0,
                        rejAnyOther: row.anyOtherDefect ?? 0,
                        remarks: ''
                    };
                });
                setData(mappedData);
            } catch (err) {
                console.error("Failed to fetch sleeper quality report data:", err);
                setError(err.message || "Failed to retrieve Quality of PSC Sleepers Report data.");
            } finally {
                setLoading(false);
            }
        };

        if (fromDate && toDate) {
            fetchQualityReportData();
        }
    }, [fromDate, toDate]);

    // Tell the page which zones this report has, for its Zone dropdown
    useEffect(() => {
        if (!onZonesUpdate) return;
        const zones = new Set();
        data.forEach(item => {
            if (item.railway && item.railway !== '-') zones.add(item.railway.trim());
        });
        onZonesUpdate(Array.from(zones).sort());
    }, [data, onZonesUpdate]);

    // Keep the scroll bar above the table in step with the one below it
    useEffect(() => {
        if (tableWrapRef.current) setTableWidth(tableWrapRef.current.scrollWidth);
    }, [data, loading, table.rows, selectedTypeFilter]);

    // The header has three rows that wrap onto different numbers of lines, so measure them to give each row its
    // sticky offset (row 2 sticks below row 1, row 3 below rows 1 + 2)
    useEffect(() => {
        const wrap = tableWrapRef.current;
        if (!wrap) return undefined;
        const measure = () => {
            const rows = wrap.querySelectorAll('thead tr');
            const h1 = rows[0] ? rows[0].offsetHeight : 0;
            const h2 = rows[1] ? rows[1].offsetHeight : 0;
            wrap.style.setProperty('--sqr-head-1', `${h1}px`);
            wrap.style.setProperty('--sqr-head-12', `${h1 + h2}px`);
        };
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [data, loading, error]);

    const syncScroll = (from, to) => {
        if (from.current && to.current && to.current.scrollLeft !== from.current.scrollLeft) {
            to.current.scrollLeft = from.current.scrollLeft;
        }
    };

    // Unit of the quantities: turnouts are counted in sets, everything else in numbers
    const uomOf = (type) => ((type || '').toLowerCase().includes('turnout') ? 'Set' : 'Nos.');

    // Filter and group data dynamically (zone / RIO / search / sort from the shared controls)
    const filteredAndGroupedData = useMemo(() => {
        let list = [...table.rows];

        if (selectedZone && selectedZone !== 'all') {
            list = list.filter(item => (item.railway || '').trim().toLowerCase() === selectedZone.trim().toLowerCase());
        }


        if (selectedTypeFilter !== 'All') {
            list = list.filter(item => {
                if (selectedTypeFilter === 'Mainline') return (item.type || '').includes('Mainline');
                if (selectedTypeFilter === 'Turnout') return (item.type || '').includes('Turnout');
                if (selectedTypeFilter === 'Special') return (item.type || '').includes('Special');
                if (selectedTypeFilter === 'Trial') return (item.type || '').includes('Trial');
                return true;
            });
        }

        const railwayGroups = {};
        let rlyIndex = 1;
        // Sorting by a data column: one ranked list (no railway grouping / subtotals)
        const flat = table.sort.key && table.sort.key !== 'railway';

        list.forEach((item, idx) => {
            const rly = item.railway || '-';
            const gKey = flat ? `${rly}#${idx}` : rly;
            if (!railwayGroups[gKey]) {
                railwayGroups[gKey] = {
                    flat,
                    railway: rly,
                    csps: {},
                    sNo: rlyIndex++,
                    subTotal: { produced: 0, inspected: 0, rejectedInProcess: 0, icIssuedQty: 0, icIssuedCount: 0, totalNosRej: 0, rejDimension: 0, rejEndDamage: 0, rejHoneyCombing: 0, rejMissingDowel: 0, rejOther: 0, rejSbt: 0, rejNftc: 0, rejAnyOther: 0 }
                };
            }

            const cspName = item.csp;
            if (!railwayGroups[gKey].csps[cspName]) {
                railwayGroups[gKey].csps[cspName] = [];
            }
            railwayGroups[gKey].csps[cspName].push(item);

            const sub = railwayGroups[gKey].subTotal;
            sub.produced += item.produced;
            sub.inspected += item.inspected;
            sub.rejectedInProcess += item.rejectedInProcess;
            sub.icIssuedQty += item.icIssuedQty;
            sub.icIssuedCount += item.icIssuedCount;
            sub.totalNosRej += item.totalNosRej;
            sub.rejDimension += item.rejDimension;
            sub.rejEndDamage += item.rejEndDamage;
            sub.rejHoneyCombing += item.rejHoneyCombing;
            sub.rejMissingDowel += item.rejMissingDowel;
            sub.rejOther += item.rejOther;
            sub.rejSbt += item.rejSbt;
            sub.rejNftc += item.rejNftc;
            sub.rejAnyOther += item.rejAnyOther;
        });

        const groupList = Object.values(railwayGroups);
        if (!flat) groupList.sort((x, y) => (table.sort.key === 'railway' && table.sort.direction === 'desc' ? -1 : 1) * x.railway.localeCompare(y.railway));
        return groupList.map((group, gi) => {
            group.sNo = gi + 1;
            const sub = group.subTotal;
            sub.percentage = sub.produced > 0 ? ((sub.totalNosRej / sub.produced) * 100).toFixed(2) : '0.00';
            const cspsList = Object.entries(group.csps).map(([cspName, items]) => ({ cspName, items }));
            return { ...group, cspsList };
        });
    }, [table.rows, table.sort.key, table.sort.direction, selectedTypeFilter, selectedZone]);

    const grandTotal = useMemo(() => {
        const total = { produced: 0, inspected: 0, rejectedInProcess: 0, icIssuedQty: 0, icIssuedCount: 0, totalNosRej: 0, rejDimension: 0, rejEndDamage: 0, rejHoneyCombing: 0, rejMissingDowel: 0, rejOther: 0, rejSbt: 0, rejNftc: 0, rejAnyOther: 0 };
        filteredAndGroupedData.forEach(rly => {
            const sub = rly.subTotal;
            total.produced += sub.produced;
            total.inspected += sub.inspected;
            total.rejectedInProcess += sub.rejectedInProcess;
            total.icIssuedQty += sub.icIssuedQty;
            total.icIssuedCount += sub.icIssuedCount;
            total.totalNosRej += sub.totalNosRej;
            total.rejDimension += sub.rejDimension;
            total.rejEndDamage += sub.rejEndDamage;
            total.rejHoneyCombing += sub.rejHoneyCombing;
            total.rejMissingDowel += sub.rejMissingDowel;
            total.rejOther += sub.rejOther;
            total.rejSbt += sub.rejSbt;
            total.rejNftc += sub.rejNftc;
            total.rejAnyOther += sub.rejAnyOther;
        });
        total.percentage = total.produced > 0 ? ((total.totalNosRej / total.produced) * 100).toFixed(2) : '0.00';
        return total;
    }, [filteredAndGroupedData]);

    const getSubtitle = () => {
        if (!fromDate && !toDate) return 'Quality of PSC sleepers during 2026-27';
        const formatMonth = (dateStr) => {
            if (!dateStr) return '';
            const d = new Date(dateStr);
            const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
            return `${months[d.getMonth()]}'${String(d.getFullYear()).slice(2)}`;
        };
        return `Quality of PSC sleepers from ${formatMonth(fromDate) || "April'26"} to ${formatMonth(toDate) || "March'27"}`;
    };

    const handleExportExcel = () => {
        const flattened = [];
        filteredAndGroupedData.forEach(rly => {
            rly.cspsList.forEach(csp => {
                csp.items.forEach(item => {
                    flattened.push({
                        'Railway': rly.railway, 'CSP Name': csp.cspName, 'Sleeper Type': item.type,
                        'Sleepers Produced': item.produced, 'Sleepers Inspected': item.inspected,
                        'Rejected In Process': item.rejectedInProcess, 'IC Issued Qty': item.icIssuedQty,
                        'IC Issued Count': item.icIssuedCount, 'Last IC Date': item.lastIcDate,
                        'Total IC Rejections': item.totalNosRej, 'Rejection Dimension': item.rejDimension,
                        'Rejection End Damage': item.rejEndDamage, 'Rejection Honey Combing': item.rejHoneyCombing,
                        'Rejection Missing Dowel': item.rejMissingDowel, 'Rejection Other': item.rejOther,
                        'Rejection SBT': item.rejSbt, 'Rejection NFTC': item.rejNftc, 'Rejection Any Other Defect': item.rejAnyOther,
                        'Remarks': item.remarks || '', 'Rejection Percentage': item.produced > 0 ? ((item.totalNosRej / item.produced) * 100).toFixed(2) + '%' : '0.00%'
                    });
                });
            });
        });
        if (flattened.length === 0) return;
        const headers = [{ label: 'Railway', key: 'Railway' }, { label: 'CSP Name', key: 'CSP Name' }, { label: 'Sleeper Type', key: 'Sleeper Type' }, { label: 'Produced', key: 'Sleepers Produced' }, { label: 'Inspected', key: 'Sleepers Inspected' }, { label: 'Rejected', key: 'Rejected In Process' }, { label: 'IC Issued Qty', key: 'IC Issued Qty' }, { label: 'IC Issued Count', key: 'IC Issued Count' }, { label: 'Last IC Date', key: 'Last IC Date' }, { label: 'Total IC Rejections', key: 'Total IC Rejections' }, { label: 'Rejection Dimension', key: 'Rejection Dimension' }, { label: 'Rejection End Damage', key: 'Rejection End Damage' }, { label: 'Rejection Honey Combing', key: 'Rejection Honey Combing' }, { label: 'Rejection Missing Dowel', key: 'Rejection Missing Dowel' }, { label: 'Rejection Other', key: 'Rejection Other' }, { label: 'Rejection SBT', key: 'Rejection SBT' }, { label: 'Rejection NFTC', key: 'Rejection NFTC' }, { label: 'Rejection Any Other Defect', key: 'Rejection Any Other Defect' }, { label: 'Remarks', key: 'Remarks' }, { label: 'Rejection %', key: 'Rejection Percentage' }];
        downloadExcel(flattened, headers, 'Quality_of_PSC_Sleepers_Report');
    };

    const fmtDefect = (val) => (val === null || val === undefined || val === 0 ? '0' : val.toLocaleString());

    if (loading) {
        return (
            <div className="sqr-container animate-up" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '350px' }}>
                <div className="text-center">
                    <div className="spinner-border text-emerald-600 mb-3" style={{ width: '3rem', height: '3rem' }}></div>
                    <p className="text-slate-500 font-medium">Fetching Quality of PSC Sleepers Report...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="sqr-container animate-up" style={{ padding: '20px' }}>
                <div className="alert alert-danger" style={{ background: '#fef2f2', border: '1px solid #fee2e2', color: '#991b1b', padding: '15px', borderRadius: '8px' }}>
                    <h5 style={{ fontWeight: 'bold', marginBottom: '8px' }}>⚠️ Data Fetch Error</h5>
                    <p style={{ margin: 0, fontSize: '14px' }}>{error}</p>
                </div>
            </div>
        );
    }

    return (
        <div className="sqr-container animate-up">
            <div className="sqr-header-section">
                <div className="sqr-title-group">
                    <h2>Quality of PSC Sleepers Report</h2>
                    <p className="sqr-subtitle">{getSubtitle()}</p>
                </div>
                <div className="sqr-actions-group">
                    <button className="sqr-export-btn" onClick={handleExportExcel}>
                        <i className="fa-solid fa-file-excel"></i> Export Excel
                    </button>
                </div>
            </div>

            <TableFilterBar controls={table} placeholder="Search CSP, Zonal Railway, type...">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <label style={{ fontSize: '12px', fontWeight: 600, color: '#166534' }}>TYPE:</label>
                    <select
                        value={selectedTypeFilter}
                        onChange={(e) => setSelectedTypeFilter(e.target.value)}
                        style={{ padding: '6px 10px', border: '1px solid #bbf7d0', borderRadius: '6px', background: '#ecfdf5', color: '#166534', fontSize: '13px' }}
                    >
                        <option value="All">All Types</option>
                        <option value="Mainline">Mainline</option>
                        <option value="Turnout">Turnout</option>
                        <option value="Special">Special</option>
                        <option value="Trial">On Trial</option>
                    </select>
                </div>
            </TableFilterBar>

            <div ref={topScrollRef} className="sqr-top-scroll" onScroll={() => syncScroll(topScrollRef, tableWrapRef)}>
                <div style={{ width: tableWidth, height: 1 }}></div>
            </div>
            <div ref={tableWrapRef} className="sqr-table-wrapper" onScroll={() => syncScroll(tableWrapRef, topScrollRef)}>
                <table className="sqr-table">
                    <thead>
                        <tr>
                            <th rowSpan="3" className="sticky-col col-sno">S.No.</th>
                            <SortTh controls={table} sortKey="railway" rowSpan="3" className="sticky-col col-railway">Railway</SortTh>
                            <SortTh controls={table} sortKey="csp" rowSpan="3" className="sticky-col col-csp">CSPs</SortTh>
                            <SortTh controls={table} sortKey="type" rowSpan="3" className="col-type">Type of PSC sleepers</SortTh>
                            <SortTh controls={table} sortKey="produced" rowSpan="3" className="col-prod">Produced</SortTh>
                            <SortTh controls={table} sortKey="inspected" rowSpan="3" className="col-insp">Inspected</SortTh>
                            <SortTh controls={table} sortKey="rejectedInProcess" rowSpan="3" className="col-rej-proc">Rejected</SortTh>
                            <SortTh controls={table} sortKey="icIssuedQty" rowSpan="3" className="col-ic-qty">IC Issued Qty.</SortTh>
                            <SortTh controls={table} sortKey="icIssuedCount" rowSpan="3" className="col-ic-cnt">No. of IC issued in the month</SortTh>
                            <SortTh controls={table} sortKey="lastIcDate" rowSpan="3" className="col-ic-date">Last Date of IC Issued</SortTh>
                            <th colSpan="9" className="rejection-main-header">No. of sleepers rejected during process & final & reasons for rejection<br/>Based on IC</th>
                            <SortTh controls={table} sortKey="remarks" rowSpan="3" className="col-remarks">Remarks, if any</SortTh>
                            <SortTh controls={table} sortKey="rejPct" rowSpan="3" className="col-pct-rej">%age rejection</SortTh>
                        </tr>
                        <tr>
                            <SortTh controls={table} sortKey="totalNosRej" rowSpan="2" className="col-rej-tot">Total Nos.<br/>(Process + final)</SortTh>
                            <th colSpan="8" className="defect-sub-header">Defect Category</th>
                        </tr>
                        <tr className="defect-names-header">
                            <SortTh controls={table} sortKey="rejDimension">for Dimension/<br/>Toe Gauge</SortTh>
                            <SortTh controls={table} sortKey="rejEndDamage">for End<br/>damage</SortTh>
                            <SortTh controls={table} sortKey="rejHoneyCombing">Honey combing/<br/>Surface defect/Crack</SortTh>
                            <SortTh controls={table} sortKey="rejMissingDowel">Missing<br/>dowel</SortTh>
                            <SortTh controls={table} sortKey="rejOther">other defects<br/>(Insert sink/Tilt)</SortTh>
                            <SortTh controls={table} sortKey="rejSbt">SBT</SortTh>
                            <SortTh controls={table} sortKey="rejNftc">NFTC</SortTh>
                            <SortTh controls={table} sortKey="rejAnyOther">Any other<br/>defect</SortTh>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredAndGroupedData.map((rlyGroup, rIdx) => {
                            const totalRowsInGroup = rlyGroup.cspsList.reduce((acc, csp) => acc + csp.items.length, 0);
                            let isFirstRowForRailway = true;
                            return (
                                <React.Fragment key={rIdx}>
                                    {rlyGroup.cspsList.map((cspGroup, cIdx) => {
                                        let isFirstRowForCsp = true;

                                        return cspGroup.items.map((item, iIdx) => {
                                            const renderRailwayCell = isFirstRowForRailway;
                                            const renderCspCell = isFirstRowForCsp;

                                            isFirstRowForRailway = false;
                                            isFirstRowForCsp = false;

                                            const currentRejPercentage = item.produced > 0
                                                ? ((item.totalNosRej / item.produced) * 100).toFixed(2)
                                                : '0.00';

                                            return (
                                                <tr key={`${cIdx}-${iIdx}`} className={(rIdx + cIdx) % 2 === 0 ? 'row-even' : 'row-odd'}>
                                                    {renderRailwayCell && (
                                                        <td rowSpan={totalRowsInGroup + 1} className="text-center font-bold sticky-col col-sno">
                                                            {rlyGroup.sNo}
                                                        </td>
                                                    )}
                                                    {renderRailwayCell && (
                                                        <td rowSpan={totalRowsInGroup + 1} className="text-center font-bold sticky-col col-railway">
                                                            {rlyGroup.railway}
                                                        </td>
                                                    )}
                                                    {renderCspCell && (
                                                        <td rowSpan={cspGroup.items.length} className="font-semibold sticky-col col-csp">
                                                            {cspGroup.cspName}
                                                        </td>
                                                    )}
                                                    <td className="col-type">{item.type}</td>
                                                    <td className="text-right font-medium">{item.produced.toLocaleString()}</td>
                                                    <td className="text-right text-slate-700">{item.inspected.toLocaleString()}</td>
                                                    <td className="text-right text-red-500 font-medium">{item.rejectedInProcess.toLocaleString()}</td>
                                                    <td className="text-right text-blue-600 font-bold bg-blue-50/20">{item.icIssuedQty.toLocaleString()} <span className="text-slate-500 font-normal">{uomOf(item.type)}</span></td>
                                                    <td className="text-center text-blue-800 bg-blue-50/10">{item.icIssuedCount}</td>
                                                    <td className="text-center text-emerald-800 font-medium whitespace-nowrap">{item.lastIcDate}</td>
                                                    <td className="text-right font-bold text-red-600 bg-red-50/10">{item.totalNosRej.toLocaleString()}</td>
                                                    <td className="text-right text-slate-600">{fmtDefect(item.rejDimension)}</td>
                                                    <td className="text-right text-slate-600">{fmtDefect(item.rejEndDamage)}</td>
                                                    <td className="text-right text-slate-600">{fmtDefect(item.rejHoneyCombing)}</td>
                                                    <td className="text-right text-slate-600">{fmtDefect(item.rejMissingDowel)}</td>
                                                    <td className="text-right text-slate-600">{fmtDefect(item.rejOther)}</td>
                                                    <td className="text-right text-slate-600">{fmtDefect(item.rejSbt)}</td>
                                                    <td className="text-right text-slate-600">{fmtDefect(item.rejNftc)}</td>
                                                    <td className="text-right text-slate-600">{fmtDefect(item.rejAnyOther)}</td>
                                                    <td className="col-remarks text-slate-500 text-left font-normal" style={{ minWidth: '220px', fontSize: '11px', lineHeight: '1.3' }}>
                                                        {item.remarks || '-'}
                                                    </td>
                                                    <td className="text-right font-bold text-slate-800">
                                                        {currentRejPercentage}%
                                                    </td>
                                                </tr>
                                            );
                                        });
                                    })}
                                    {/* Zonal Subtotal Row */}
                                    {!rlyGroup.flat && <tr className="subtotal-row">
                                        <td colSpan="2" className="text-right font-bold">Sub Total ({rlyGroup.railway})</td>
                                        <td className="text-right font-bold">{rlyGroup.subTotal.produced.toLocaleString()}</td>
                                        <td className="text-right font-bold">{rlyGroup.subTotal.inspected.toLocaleString()}</td>
                                        <td className="text-right font-bold text-red-500">{rlyGroup.subTotal.rejectedInProcess.toLocaleString()}</td>
                                        <td className="text-right font-bold text-blue-600">{rlyGroup.subTotal.icIssuedQty.toLocaleString()}</td>
                                        <td className="text-center font-bold text-blue-800">{rlyGroup.subTotal.icIssuedCount}</td>
                                        <td></td>
                                        <td className="text-right font-bold text-red-600">{rlyGroup.subTotal.totalNosRej.toLocaleString()}</td>
                                        <td className="text-right font-semibold">{rlyGroup.subTotal.rejDimension.toLocaleString()}</td>
                                        <td className="text-right font-semibold">{rlyGroup.subTotal.rejEndDamage.toLocaleString()}</td>
                                        <td className="text-right font-semibold">{rlyGroup.subTotal.rejHoneyCombing.toLocaleString()}</td>
                                        <td className="text-right font-semibold">{rlyGroup.subTotal.rejMissingDowel.toLocaleString()}</td>
                                        <td className="text-right font-semibold">{rlyGroup.subTotal.rejOther.toLocaleString()}</td>
                                        <td className="text-right font-semibold">{rlyGroup.subTotal.rejSbt.toLocaleString()}</td>
                                        <td className="text-right font-semibold">{rlyGroup.subTotal.rejNftc.toLocaleString()}</td>
                                        <td className="text-right font-semibold">{rlyGroup.subTotal.rejAnyOther.toLocaleString()}</td>
                                        <td></td>
                                        <td className="text-right font-bold text-slate-800">{rlyGroup.subTotal.percentage}%</td>
                                    </tr>}
                                </React.Fragment>
                            );
                        })}

                        {/* Grand Total Row */}
                        {filteredAndGroupedData.length > 0 && (
                            <tr className="grand-total-row">
                                <td colSpan="3" className="text-center font-bold sticky-col" style={{ left: 0 }}>Grand Total</td>
                                <td></td>
                                <td className="text-right font-bold">{grandTotal.produced.toLocaleString()}</td>
                                <td className="text-right font-bold">{grandTotal.inspected.toLocaleString()}</td>
                                <td className="text-right font-bold text-red-500">{grandTotal.rejectedInProcess.toLocaleString()}</td>
                                <td className="text-right font-bold text-blue-600">{grandTotal.icIssuedQty.toLocaleString()}</td>
                                <td className="text-center font-bold text-blue-800">{grandTotal.icIssuedCount}</td>
                                <td></td>
                                <td className="text-right font-bold text-red-600">{grandTotal.totalNosRej.toLocaleString()}</td>
                                <td className="text-right font-bold">{grandTotal.rejDimension.toLocaleString()}</td>
                                <td className="text-right font-bold">{grandTotal.rejEndDamage.toLocaleString()}</td>
                                <td className="text-right font-bold">{grandTotal.rejHoneyCombing.toLocaleString()}</td>
                                <td className="text-right font-bold">{grandTotal.rejMissingDowel.toLocaleString()}</td>
                                <td className="text-right font-bold">{grandTotal.rejOther.toLocaleString()}</td>
                                <td className="text-right font-bold">{grandTotal.rejSbt.toLocaleString()}</td>
                                <td className="text-right font-bold">{grandTotal.rejNftc.toLocaleString()}</td>
                                <td className="text-right font-bold">{grandTotal.rejAnyOther.toLocaleString()}</td>
                                <td></td>
                                <td className="text-right font-bold text-slate-900">{grandTotal.percentage}%</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default SleeperQualityReport;
