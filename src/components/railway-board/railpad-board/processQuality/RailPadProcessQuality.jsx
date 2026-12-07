import React, { useCallback, useEffect, useState } from 'react';
import reportService from '../../../../services/reportService';
import RailPadQuality from '../RailPadQuality';
import RailPadProcessQualityTable from './RailPadProcessQualityTable';
import RailPadSupplierCharts from './RailPadSupplierCharts';
import { defaultFromDate, todayDate, unwrapList } from './railPadProcessQualityUtils';
import '../../erc-board/ProcessInspectionQualityTable.css';
import './RailPadProcessQuality.css';

const VIEWS = [
    { key: 'list', label: 'List View', icon: 'fa-table-cells' },
    { key: 'chart', label: 'Chart View', icon: 'fa-chart-pie' },
];

/** Railway Board → Rail Pad → Quality: Process Inspection Quality (List / Chart). */
const RailPadProcessQuality = ({ paretoData, rejectionTrendData, refreshTick = 0 }) => {
    const [view, setView] = useState('list');
    const [fromDate, setFromDate] = useState(defaultFromDate);
    const [toDate, setToDate] = useState(todayDate);
    const [applied, setApplied] = useState(() => ({ fromDate: defaultFromDate(), toDate: todayDate() }));
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await reportService.getRailPadProcessQuality({ startDate: applied.fromDate, endDate: applied.toDate });
            setRows(unwrapList(res));
        } catch (err) {
            setRows([]);
            setError(err?.message || 'Failed to load data. Please check your connection or date filters.');
        } finally {
            setLoading(false);
        }
    }, [applied]);

    useEffect(() => { load(); }, [load, refreshTick]);

    const reset = () => {
        const next = { fromDate: defaultFromDate(), toDate: todayDate() };
        setFromDate(next.fromDate);
        setToDate(next.toDate);
        setApplied(next);
    };

    return (
        <div className="quality-tab-content fade-in">
            <div className="rppq-toolbar">
                <div className="rppq-switch" role="tablist">
                    {VIEWS.map(v => (
                        <button key={v.key} role="tab" aria-selected={view === v.key}
                            className={view === v.key ? 'active' : ''} onClick={() => setView(v.key)}>
                            <i className={`fa-solid ${v.icon} mr-2`}></i>{v.label}
                        </button>
                    ))}
                </div>
                <div className="piq-filters-inline">
                    <div className="piq-date-field">
                        <label>From</label>
                        <input type="date" className="piq-input" value={fromDate} max={toDate} onChange={(e) => setFromDate(e.target.value)} />
                    </div>
                    <div className="piq-date-field">
                        <label>To</label>
                        <input type="date" className="piq-input" value={toDate} min={fromDate} onChange={(e) => setToDate(e.target.value)} />
                    </div>
                    <button className="piq-btn-apply" disabled={loading} onClick={() => setApplied({ fromDate, toDate })}>
                        <i className="fa-solid fa-magnifying-glass mr-1"></i> Apply
                    </button>
                    <button className="piq-btn-reset" disabled={loading} onClick={reset}>Reset</button>
                </div>
            </div>

            {error && (
                <div className="piq-alert-error"><i className="fa-solid fa-triangle-exclamation mr-2"></i>{error}</div>
            )}

            {view === 'list' ? (
                <RailPadProcessQualityTable rows={rows} loading={loading} fromDate={applied.fromDate} toDate={applied.toDate} />
            ) : (
                <>
                    <RailPadQuality paretoData={paretoData} rejectionTrendData={rejectionTrendData} />
                    <RailPadSupplierCharts rows={loading ? [] : rows} />
                </>
            )}
        </div>
    );
};

export default RailPadProcessQuality;
