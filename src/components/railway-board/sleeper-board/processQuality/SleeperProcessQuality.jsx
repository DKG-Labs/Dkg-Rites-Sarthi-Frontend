import React, { useCallback, useEffect, useState } from 'react';
import reportService from '../../../../services/reportService';
import SleeperQuality from '../SleeperQuality';
import SleeperProcessQualityTable from './SleeperProcessQualityTable';
import SleeperSupplierCharts from './SleeperSupplierCharts';
import SleeperRejectionTrend from './SleeperRejectionTrend';
import { defaultFromDate, todayDate, unwrapList } from './sleeperProcessQualityUtils';
import '../../erc-board/ProcessInspectionQualityTable.css';
import '../../railpad-board/processQuality/RailPadProcessQuality.css';
import './SleeperProcessQuality.css';

const VIEWS = [
    { key: 'list', label: 'List View', icon: 'fa-table-cells' },
    { key: 'chart', label: 'Chart View', icon: 'fa-chart-pie' },
];

/** Railway Board → Sleeper → Quality: Process Inspection Quality (List / Chart), same as ERC. */
const SleeperProcessQuality = ({ refreshTick = 0 }) => {
    const [view, setView] = useState('list');
    const [fromDate, setFromDate] = useState(defaultFromDate);
    const [toDate, setToDate] = useState(todayDate);
    const [applied, setApplied] = useState(() => ({ fromDate: defaultFromDate(), toDate: todayDate() }));
    const [rows, setRows] = useState([]);
    const [trend, setTrend] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        const params = { startDate: applied.fromDate, endDate: applied.toDate };
        try {
            const [res, trendRes] = await Promise.all([
                reportService.getSleeperProcessQuality(params),
                reportService.getSleeperProcessQualityMonthlyTrend(params),
            ]);
            setRows(unwrapList(res));
            setTrend(unwrapList(trendRes));
        } catch (err) {
            setRows([]);
            setTrend([]);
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
                <SleeperProcessQualityTable rows={rows} loading={loading} fromDate={applied.fromDate} toDate={applied.toDate} />
            ) : (
                <>
                    <SleeperQuality refreshTick={refreshTick} startDate={applied.fromDate} endDate={applied.toDate} />
                    <SleeperSupplierCharts rows={loading ? [] : rows} />
                    <SleeperRejectionTrend data={loading ? [] : trend} />
                </>
            )}
        </div>
    );
};

export default SleeperProcessQuality;
