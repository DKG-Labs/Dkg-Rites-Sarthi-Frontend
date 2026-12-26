import React, { useMemo } from 'react';
import './SleeperSummary.css';
import { useTableControls, TableFilterBar, SortTh } from '../common/TableControls';

const SleeperMprReport = ({ mprData = [], loading = false }) => {
    // Helper to format manufacturer name (take the first part before ~)
    const formatManufacturer = (name) => {
        if (!name) return 'N/A';
        return name.split('~')[0];
    };

    const data = useMemo(() => Array.isArray(mprData) ? mprData : [], [mprData]);

    const table = useTableControls(data, {
        zoneKey: 'rly',
        searchKeys: ['rly', 'poNo', (r) => formatManufacturer(r.manufacturer), 'uom'],
    });

    if (loading) {
        return (
            <div className="sleeper-report-container animate-up" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '300px' }}>
                <div className="text-center">
                    <div className="spinner-border text-emerald-600 mb-3" style={{ width: '3rem', height: '3rem' }}></div>
                    <p className="text-slate-500 font-medium">Fetching Monthly Progress Report...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="sleeper-report-container animate-up">
            <div className="sec-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                <span>PO Wise Monthly Progress Report (Sleeper)</span>
                <div style={{ display: 'flex', gap: '12px' }}>
                    <button className="btn-export" style={{ padding: '8px 16px', background: '#1e293b', color: 'white', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '13px', fontWeight: '500' }}>
                        📥 Export Excel
                    </button>
                </div>
            </div>

            <TableFilterBar controls={table} placeholder="Search PO, Rly, manufacturer..." />

            {/* The long list scrolls inside its own box so the sticky header stays at the top of the table */}
            <div className="table-responsive prof-card" style={{ maxHeight: '70vh', overflowY: 'auto', padding: 0 }}>
                <table className="prof-table">
                    <thead>
                        <tr>
                            <th>S.NO.</th>
                            <SortTh controls={table} sortKey="rly">RLY</SortTh>
                            <SortTh controls={table} sortKey="poNo">PO NUMBER</SortTh>
                            <SortTh controls={table} sortKey="manufacturer">MANUFACTURER</SortTh>
                            <SortTh controls={table} sortKey="uom">UOM</SortTh>
                            <SortTh controls={table} sortKey="poQty" className="text-right">PO QTY</SortTh>
                            <SortTh controls={table} sortKey="dispatchedInPeriod" className="text-right">ACCEPTED QTY</SortTh>
                            <SortTh controls={table} sortKey="totalDispatched" className="text-right">TOTAL ACCEPTED</SortTh>
                            <SortTh controls={table} sortKey="balance" className="text-right">BALANCE</SortTh>
                        </tr>
                    </thead>
                    <tbody>
                        {table.rows.length > 0 ? (
                            table.rows.map((row, idx) => (
                                <tr key={row.id || idx} className={idx % 2 === 0 ? 'row-odd' : 'row-even'}>
                                    <td>{idx + 1}</td>
                                    <td><span className="prof-badge" style={{ background: '#f1f5f9', color: '#475569' }}>{row.rly}</span></td>
                                    <td className="font-bold text-blue-700">{row.poNo}</td>
                                    <td>{formatManufacturer(row.manufacturer)}</td>
                                    <td>{row.uom || '-'}</td>
                                    <td className="text-right">{row.poQty?.toLocaleString()}</td>
                                    <td className="text-right text-emerald-600 font-medium">{row.dispatchedInPeriod?.toLocaleString() || 0}</td>
                                    <td className="text-right font-bold">{row.totalDispatched?.toLocaleString() || 0}</td>
                                    <td className="text-right">
                                        <span
                                            className="font-bold"
                                            style={{ color: row.balance === 0 ? '#10b981' : '#64748b' }}
                                        >
                                            {row.balance?.toLocaleString() || 0}
                                        </span>
                                    </td>
                                </tr>
                            ))
                        ) : (
                            <tr>
                                <td colSpan="9" className="text-center p-8 text-slate-400">No report data found for the selected period.</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            <div className="mt-4 p-4 prof-card" style={{ background: '#f8fafc', border: '1px dashed #cbd5e1' }}>
                <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'center' }}>
                    <div className="text-center">
                        <div style={{ color: '#64748b', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total PO Qty</div>
                        <div style={{ fontSize: '20px', fontWeight: '700', color: '#1e293b' }}>
                            {table.rows.reduce((acc, curr) => acc + (curr.poQty || 0), 0).toLocaleString()}
                        </div>
                    </div>
                    <div style={{ width: '1px', height: '30px', background: '#cbd5e1' }}></div>
                    <div className="text-center">
                        <div style={{ color: '#64748b', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Accepted</div>
                        <div style={{ fontSize: '20px', fontWeight: '700', color: '#10b981' }}>
                            {table.rows.reduce((acc, curr) => acc + (curr.totalDispatched || 0), 0).toLocaleString()}
                        </div>
                    </div>
                    <div style={{ width: '1px', height: '30px', background: '#cbd5e1' }}></div>
                    <div className="text-center">
                        <div style={{ color: '#64748b', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Overall Balance</div>
                        <div style={{ fontSize: '20px', fontWeight: '700', color: '#3b82f6' }}>
                            {table.rows.reduce((acc, curr) => acc + (curr.balance || 0), 0).toLocaleString()}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SleeperMprReport;
