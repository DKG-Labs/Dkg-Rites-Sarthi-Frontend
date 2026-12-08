import { useEffect, useState } from 'react';
import Notification from '../../Notification';
import SearchSelect from '../../railpad-rejection-basket/SearchSelect';
import { getUploadedMonths } from '../../../services/ercMonthlyReportService';
import useMonthlyUpload from '../../ercMonthlyReport/useMonthlyUpload';
import MonthlyReportUploadModal from '../../ercMonthlyReport/MonthlyReportUploadModal';
import UploadedReportView from '../../ercMonthlyReport/UploadedReportView';
import SleeperProcessMauReport from './SleeperProcessMauReport';
import SleeperMauReport from './SleeperMauReport';
import SleeperDefectBreakupReport from './SleeperDefectBreakupReport';
import '../../ercMonthlyReport/ErcMonthlyReport.css';

/*
 * Sleeper Monthly Report (Railway Dashboard → Monthly Report, Sleeper selected) – same flow as the ERC one:
 * pick a month → the uploaded report (RITES Admin uploads, others view) or the system report, which is
 *   1. Monthly Analysis of Units – Process Inspection (demoulding)
 *   2. Monthly Analysis of Units – Final Inspection
 *   3. Vendor wise Monthly Defect Breakup (IC based)
 * each for that calendar month.
 */

const PRODUCT = 'Sleeper';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const FIRST_YEAR = 2025; // SARTHI data starts in 2025

const istToday = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
const monthKey = (year, idx) => `${year}-${String(idx + 1).padStart(2, '0')}`;
const currentMonthKey = () => { const t = istToday(); return monthKey(t.getFullYear(), t.getMonth()); };
const shiftMonth = (key, delta) => {
    const [y, m] = key.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return monthKey(d.getFullYear(), d.getMonth());
};
const monthLabelOf = (key) => {
    const [y, m] = key.split('-').map(Number);
    return `${MONTHS[m - 1]} ${y}`;
};
const pad = (n) => String(n).padStart(2, '0');
/** yyyy-mm-dd range of the month; the current month runs up to today. */
const monthRange = (key) => {
    const [y, m] = key.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    const today = istToday();
    const isCurrent = key === currentMonthKey();
    return {
        from: `${y}-${pad(m)}-01`,
        to: isCurrent ? `${y}-${pad(m)}-${pad(today.getDate())}` : `${y}-${pad(m)}-${pad(last)}`,
    };
};

const MonthSwitcher = ({ month, onChange }) => {
    const thisMonth = currentMonthKey();
    const [year, mon] = month.split('-').map(Number);
    const [uploaded, setUploaded] = useState([]);

    useEffect(() => {
        let alive = true;
        setUploaded([]);
        getUploadedMonths(PRODUCT, year).then((m) => { if (alive) setUploaded(m); }).catch(() => {});
        return () => { alive = false; };
    }, [year]);

    const lastYear = Number(thisMonth.slice(0, 4));
    const yearOptions = Array.from({ length: lastYear - FIRST_YEAR + 1 }, (_, i) => {
        const y = String(lastYear - i);
        return { value: y, label: y };
    });
    const monthOptions = MONTHS.map((_, idx) => ({ key: monthKey(year, idx), idx }))
        .filter((o) => o.key <= thisMonth)
        .map(({ idx }) => ({
            value: String(idx + 1),
            label: `${MONTHS[idx]}${uploaded.includes(idx + 1) ? ' · Uploaded' : ''}`,
        }));
    const prev = shiftMonth(month, -1);
    const next = shiftMonth(month, 1);
    const pickYear = (y) => {
        const key = monthKey(Number(y), mon - 1);
        onChange(key > thisMonth ? thisMonth : key);
    };

    return (
        <div className="emr-switcher" role="group" aria-label="Report month">
            <button type="button" className="emr-switch-arrow" aria-label="Previous month"
                disabled={Number(prev.slice(0, 4)) < FIRST_YEAR} onClick={() => onChange(prev)}><i className="fa-solid fa-chevron-left" /></button>
            <div className="emr-switch-month">
                <SearchSelect value={String(mon)} options={monthOptions} onChange={(v) => v && onChange(monthKey(year, Number(v) - 1))} />
            </div>
            <div className="emr-switch-year">
                <SearchSelect value={String(year)} options={yearOptions} onChange={(v) => v && pickYear(v)} />
            </div>
            <button type="button" className="emr-switch-arrow" aria-label="Next month"
                disabled={next > thisMonth} onClick={() => onChange(next)}><i className="fa-solid fa-chevron-right" /></button>
        </div>
    );
};

const fmtNum = (v) => Number(v || 0).toLocaleString('en-IN');
const fmtPct = (r, i) => `${(i > 0 ? (r * 100) / i : 0).toFixed(2)}%`;

/** Inspected / Accepted / Rejected (month) and FY Inspected, summed over all plants (process inspection). */
const SummaryCards = ({ rows }) => {
    const loading = rows === null;
    const sum = (k) => (rows || []).reduce((s, r) => s + (Number(r[k]) || 0), 0);
    const t = {
        mi: sum('monthInspected'), ma: sum('monthAcceptance'), mr: sum('monthRejection'),
        fi: sum('fyInspected'), fr: sum('fyRejection'),
    };
    const cards = [
        { label: 'Inspected – month', value: fmtNum(t.mi), unit: 'Nos.', icon: 'fa-magnifying-glass' },
        { label: 'Accepted – month', value: fmtNum(t.ma), unit: 'Nos.', icon: 'fa-circle-check' },
        { label: 'Rejected – month', value: fmtNum(t.mr), unit: fmtPct(t.mr, t.mi), icon: 'fa-circle-xmark' },
        { label: 'Inspected – FY cumulative', value: fmtNum(t.fi), unit: `${fmtPct(t.fr, t.fi)} rejection`, icon: 'fa-layer-group' },
    ];
    return (
        <div className="emr-kpis">
            {cards.map(k => (
                <div key={k.label} className="emr-kpi">
                    <div className="emr-kpi-icon"><i className={`fa-solid ${k.icon}`} /></div>
                    <div>
                        <div className="emr-kpi-label">{k.label}</div>
                        {loading ? <div className="emr-skeleton emr-kpi-skel" /> : <div className="emr-kpi-value">{k.value}</div>}
                        <div className="emr-kpi-unit">{k.unit}</div>
                    </div>
                </div>
            ))}
        </div>
    );
};

/** readOnly: view / download only (Admin, Super Admin screens) – no upload or delete even for a RITES Admin user. */
const SleeperMonthlyReport = ({ readOnly = false }) => {
    const [month, setMonth] = useState(currentMonthKey);
    const [view, setView] = useState('uploaded');
    const [uploadOpen, setUploadOpen] = useState(false);
    const [toast, setToast] = useState(null);
    const uploads = useMonthlyUpload(PRODUCT, month);
    const notify = (message, type = 'success') => setToast({ message, type, id: Date.now() });
    // Summary cards: totals of the Process Inspection (demoulding) section, like the ERC report
    const [processRows, setProcessRows] = useState(null);
    useEffect(() => { setProcessRows(null); }, [month]);

    const monthLabel = monthLabelOf(month);
    const { from, to } = monthRange(month);
    const canUpload = uploads.data.canUpload && !readOnly;
    const { active } = uploads.data;
    const showUploaded = !!active && view === 'uploaded';

    const doUpload = async (file, remarks) => {
        await uploads.upload(file, remarks);
        setUploadOpen(false);
        setView('uploaded');
        notify('Report uploaded');
    };

    return (
        <div className="emr-root">
            <div className="emr-header">
                <div className="emr-header-left">
                    <div>
                        <h2>Sleeper Monthly Report – {monthLabel}{month === currentMonthKey() && <span className="emr-live">In progress</span>}</h2>
                        <p>Process (demoulding) and final inspection of the month; FY cumulative from 1 April.</p>
                    </div>
                </div>
                <div className="emr-actions">
                    <MonthSwitcher month={month} onChange={(key) => { setView('uploaded'); setMonth(key); }} />
                    {canUpload && (
                        <button type="button" className="emr-btn" disabled={uploads.loading} onClick={() => setUploadOpen(true)}>
                            <i className="fa-solid fa-upload" /> Upload
                        </button>
                    )}
                </div>
            </div>

            {active && (
                <div className="emr-switch" role="tablist" aria-label="Report source">
                    <button type="button" role="tab" aria-selected={view === 'uploaded'} className={view === 'uploaded' ? 'on' : ''} onClick={() => setView('uploaded')}>Uploaded report</button>
                    <button type="button" role="tab" aria-selected={view === 'system'} className={view === 'system' ? 'on' : ''} onClick={() => setView('system')}>System report</button>
                </div>
            )}

            {uploads.loading && !active && <div className="emr-skeleton emr-switch-skel" />}

            {showUploaded ? (
                <UploadedReportView product={PRODUCT} data={{ ...uploads.data, canUpload }} notify={notify} onDelete={uploads.remove} />
            ) : (
                <>
                    <SummaryCards rows={processRows} />
                    <section className="emr-section">
                        <h3 className="emr-section-title">1. Monthly Analysis of Units – Process Inspection</h3>
                        <SleeperProcessMauReport key={`p-${month}`} fromDate={from} toDate={to} onData={setProcessRows} />
                    </section>
                    <section className="emr-section">
                        <h3 className="emr-section-title">2. Monthly Analysis of Units – Final Inspection</h3>
                        <SleeperMauReport key={`f-${month}`} startDate={from} endDate={to} />
                    </section>
                    <section className="emr-section">
                        <h3 className="emr-section-title">3. Vendor wise Monthly Defect Breakup</h3>
                        <SleeperDefectBreakupReport key={`d-${month}`} fromDate={from} toDate={to} />
                    </section>
                </>
            )}

            <MonthlyReportUploadModal open={uploadOpen} monthLabel={monthLabel} hasActive={!!active} onUpload={doUpload} onClose={() => setUploadOpen(false)} />

            {toast && <Notification key={toast.id} message={toast.message} type={toast.type} autoClose onClose={() => setToast(null)} />}
        </div>
    );
};

export default SleeperMonthlyReport;
