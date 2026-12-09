import React, { useMemo, useState } from 'react';
import ModernSearchableSelect from '../../components/common/ModernSearchableSelect';
import useMappedPlants from '../shift-annexure/hooks/useMappedPlants';
import useScadaFeed from './hooks/useScadaFeed';
import { SCADA_STAGES, PAGE_SIZE, isOutOfTolerance } from './utils/scadaConfig';
import { buildScadaCompanies, buildColumns, cellValue, columnLabel, lineOptions } from './utils/scadaUtils';
import { exportScadaExcel, exportScadaPdf } from './utils/scadaExport';
import './ScadaMonitor.css';

/** One mapped option → read-only field; several → searchable dropdown. */
const PickField = ({ label, options, value, onChange, placeholder, disabled }) => (
    <div className="scada-field">
        <label className="scada-field__label">{label}</label>
        {options.length === 1 && !disabled ? (
            <div className="scada-field__readonly" title={options[0].label}>{options[0].label}</div>
        ) : (
            <ModernSearchableSelect value={value} onChange={onChange} options={options} placeholder={placeholder} disabled={disabled} />
        )}
    </div>
);

const StateCard = ({ icon, title, text, tone = 'neutral' }) => (
    <div className={`scada-card scada-state scada-state--${tone}`}>
        <div className="scada-state__icon">{icon}</div>
        <div className="scada-state__title">{title}</div>
        {text && <p className="scada-state__text">{text}</p>}
    </div>
);

const Skeleton = () => (
    <div className="scada-card scada-skeleton">
        {Array.from({ length: 8 }, (_, i) => <div key={i} className="scada-skeleton__row" />)}
    </div>
);

const ScadaMonitor = () => {
    const { plants, loading: plantsLoading, error: plantsError, reload } = useMappedPlants();
    const companies = useMemo(() => buildScadaCompanies(plants), [plants]);

    const [companyPick, setCompanyPick] = useState('');
    const [plantPick, setPlantPick] = useState('');
    const [line, setLine] = useState('');
    const [stage, setStage] = useState('');
    const [page, setPage] = useState(0);

    // A single mapped option is always selected (shown read-only)
    const company = companies.length === 1 ? companies[0] : companies.find((c) => c.value === companyPick);
    const companyPlants = company ? company.plants : [];
    const plant = companyPlants.length === 1 ? companyPlants[0] : companyPlants.find((p) => p.value === plantPick);
    const scada = plant?.scada || null;
    const lines = scada ? lineOptions(scada.lines) : [];
    const activeLine = lines.length === 1 ? lines[0].value : line;

    const feed = useScadaFeed({ manufacturer: scada?.manufacturer, plantCode: scada?.code, line: activeLine, stage, page });
    const columns = useMemo(() => buildColumns(stage, feed.rows), [stage, feed.rows]);

    const reset = (level) => {
        if (level < 1) setPlantPick('');
        if (level < 2) setLine('');
        if (level < 3) setStage('');
        setPage(0);
    };

    const exportArgs = () => {
        const stageLabel = SCADA_STAGES.find((s) => s.value === stage)?.label || stage;
        return {
            title: `SCADA ${stageLabel} — ${company.label} / ${plant.label} / ${activeLine} (Page ${page + 1})`,
            stage, columns, rows: feed.rows,
            fileName: `SCADA_${scada.manufacturer}_${scada.code}_${activeLine}_${stage}_Page_${page + 1}`,
        };
    };

    const renderBody = () => {
        if (plantsLoading) return <Skeleton />;
        if (plantsError) {
            return (
                <div className="scada-card scada-state scada-state--error">
                    <div className="scada-state__title">{plantsError}</div>
                    <button type="button" className="scada-btn" onClick={reload}>Retry</button>
                </div>
            );
        }
        if (!companies.length) return <StateCard icon="🏭" title="No plants mapped" text="No sleeper plant is mapped to your login yet." />;
        if (!plant) return <StateCard icon="📡" title="Select a plant" text="Choose the company and plant to view its SCADA feed." />;
        if (!scada) {
            return (
                <StateCard
                    icon="🛠️" tone="dev" title="Under development"
                    text={`SCADA integration for ${plant.label} (${company.label}) is under development.`}
                />
            );
        }
        if (!activeLine || !stage) return <StateCard icon="📡" title="Select line and stage" text="Choose a line and acquisition stage to load the live feed." />;
        if (feed.loading) return <Skeleton />;
        if (feed.error) return <StateCard icon="⚠️" tone="error" title={feed.error} text="Please check the network and try again." />;
        if (!feed.rows.length) return <StateCard icon="📭" title="No data" text="No SCADA records found for this selection." />;

        const start = page * PAGE_SIZE;
        return (
            <div className="scada-card scada-table-card">
                <div className="scada-table-wrap">
                    <table className="scada-table">
                        <thead>
                            <tr>{columns.map((c) => <th key={c}>{columnLabel(stage, c)}</th>)}</tr>
                        </thead>
                        <tbody>
                            {feed.rows.map((row, i) => (
                                <tr key={start + i}>
                                    {columns.map((c) => (
                                        <td key={c} className={isOutOfTolerance(stage, c, row[c], row) ? 'scada-cell--bad' : ''}>
                                            {cellValue(c, row[c])}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <div className="scada-pager">
                    <span>Showing {start + 1}–{start + feed.rows.length}</span>
                    <div className="scada-pager__btns">
                        <button type="button" className="scada-btn scada-btn--ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>Prev</button>
                        <span className="scada-pager__page">{page + 1}</span>
                        <button type="button" className="scada-btn scada-btn--ghost" disabled={!feed.hasMore} onClick={() => setPage(page + 1)}>Next</button>
                    </div>
                </div>
            </div>
        );
    };

    const live = feed.rows.length > 0;

    return (
        <div className="scada-monitor fade-in">
            <div className="scada-card">
                <div className="scada-header">
                    <h2 className="scada-title">SCADA Live Monitor</h2>
                    <span className={`scada-status${live ? ' scada-status--live' : ''}`}>
                        <span className="scada-status__dot" />{live ? 'Live' : 'No Data'}
                    </span>
                </div>

                <div className="scada-filters">
                    <PickField
                        label="Company" options={companies} value={company?.value || ''} placeholder="Select company"
                        disabled={plantsLoading || !companies.length}
                        onChange={(v) => { setCompanyPick(v); reset(0); }}
                    />
                    <PickField
                        label="Plant" options={companyPlants} value={plant?.value || ''} placeholder="Select plant"
                        disabled={!company}
                        onChange={(v) => { setPlantPick(v); reset(1); }}
                    />
                    <PickField
                        label="Line" options={lines} value={activeLine} placeholder="Select line"
                        disabled={!scada}
                        onChange={(v) => { setLine(v); reset(2); }}
                    />
                    <div className="scada-field">
                        <label className="scada-field__label">Acquisition Stage</label>
                        <ModernSearchableSelect
                            value={stage} options={SCADA_STAGES} placeholder="Select stage" disabled={!scada || !activeLine}
                            onChange={(v) => { setStage(v); setPage(0); }}
                        />
                    </div>
                </div>

                {live && (
                    <div className="scada-toolbar">
                        <span className="scada-toolbar__time">Last feed: {feed.fetchedAt} (IST)</span>
                        <div className="scada-toolbar__btns">
                            <button type="button" className="scada-btn scada-btn--excel" onClick={() => exportScadaExcel(exportArgs())}>Excel</button>
                            <button type="button" className="scada-btn scada-btn--pdf" onClick={() => exportScadaPdf(exportArgs())}>PDF</button>
                        </div>
                    </div>
                )}
            </div>

            {renderBody()}
        </div>
    );
};

export default ScadaMonitor;
