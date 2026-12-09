import React, { useMemo } from 'react';
import ShiftAnnexureSheet from './ShiftAnnexureSheet';
import { CalendarIcon, ClipboardIcon } from './ShiftAnnexureIcons';
import { sheetRecordCount } from '../utils/shiftAnnexureConfig';
import { apiToIso, isoToApi, sheetKey, VIEW_STACKED } from '../utils/shiftAnnexureUtils';

const SKELETON_ROWS = 6;
const STATE_ICON_SIZE = 32;

const Skeleton = () => (
    <div className="sa-skeleton" aria-busy="true" aria-label="Loading annexure">
        <div className="sa-skeleton-bar sa-skeleton-bar--title" />
        {Array.from({ length: SKELETON_ROWS }, (_, i) => <div key={i} className="sa-skeleton-bar" />)}
    </div>
);

const Message = ({ tone = 'info', icon = <ClipboardIcon size={STATE_ICON_SIZE} />, title, text, actionLabel, onAction }) => (
    <div className={`sa-empty sa-empty--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
        <div className="sa-empty-icon">{icon}</div>
        <div className="sa-empty-title">{title}</div>
        {text && <p className="sa-empty-text">{text}</p>}
        {onAction && <button type="button" className="sa-outline-btn" onClick={onAction}>{actionLabel}</button>}
    </div>
);

const SheetTabs = ({ sheets, activeKey, activeDuty, onSelect }) => (
    <div className="sa-sheet-tabs" role="tablist" aria-label="Sheets">
        {sheets.map((sheet) => {
            const key = sheetKey(sheet);
            const selected = key === activeKey;
            const count = sheetRecordCount(sheet);
            const isActiveDuty = Boolean(activeDuty)
                && apiToIso(sheet.shiftDate) === activeDuty.date
                && String(sheet.shift).toUpperCase() === activeDuty.shift;
            return (
                <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    className={`sa-sheet-tab ${selected ? 'is-active' : ''}`}
                    onClick={() => onSelect(key)}
                >
                    <CalendarIcon size={13} />
                    <span>{sheet.shiftDate}</span>
                    <span className="sa-sheet-tab-shift">Shift {sheet.shift}</span>
                    {sheet.location && <span className="sa-sheet-tab-shift">{sheet.location}</span>}
                    {isActiveDuty && <span className="sa-sheet-tab-active">Active</span>}
                    {count > 0
                        ? <span className="sa-sheet-tab-count">({count})</span>
                        : <span className="sa-sheet-tab-count sa-sheet-tab-count--empty">(Empty)</span>}
                </button>
            );
        })}
    </div>
);

/** Body: plant/annexure loading, empty and error states, or the sheets (one per date + shift + location). */
const ShiftAnnexureContent = ({ plantsState, annexure, viewMode, activeSheet, activeDuty, onSelectSheet }) => {
    const { sheets, loading, error, requested, context, reload } = annexure;
    const meta = context?.plant;
    const stacked = useMemo(
        () => sheets.map((s) => <ShiftAnnexureSheet key={sheetKey(s)} sheet={s} meta={meta} />),
        [sheets, meta]
    );

    if (plantsState.loading || loading) return <Skeleton />;
    if (plantsState.error) {
        return <Message tone="error" title="Could not load your plants" text={plantsState.error} actionLabel="Retry" onAction={plantsState.reload} />;
    }
    if (plantsState.plants.length === 0) {
        return <Message title="No plants are mapped to you" text="Ask the administrator to map your plants, then open this report again." />;
    }
    if (error) return <Message tone="error" title="Could not load the annexure" text={error} actionLabel="Retry" onAction={reload} />;
    if (!requested) {
        return (
            <Message
                icon={<CalendarIcon size={STATE_ICON_SIZE} />}
                title="Select Date Range"
                text="Select the plant, From and To dates, then press Reload Data to view the Annexure Daily Report."
            />
        );
    }
    if (sheets.length === 0) {
        return (
            <Message
                title="No Inspection Activities Found"
                text={`No process records were found for plant ${context.plant.value} between ${isoToApi(context.fromDate)} and ${isoToApi(context.toDate)}.`}
            />
        );
    }
    if (viewMode === VIEW_STACKED) return <div className="sa-stacked">{stacked}</div>;
    return (
        <>
            {sheets.length > 1 && (
                <SheetTabs sheets={sheets} activeKey={sheetKey(activeSheet)} activeDuty={activeDuty} onSelect={onSelectSheet} />
            )}
            <ShiftAnnexureSheet sheet={activeSheet} meta={meta} />
        </>
    );
};

export default ShiftAnnexureContent;
