import React from 'react';
import { VIEW_SINGLE, VIEW_STACKED } from '../utils/shiftAnnexureUtils';
import { DownloadIcon, EyeIcon } from './ShiftAnnexureIcons';

const ViewButton = ({ active, onClick, children }) => (
    <button type="button" className={`sa-view-btn ${active ? 'is-active' : ''}`} aria-pressed={active} onClick={onClick}>
        {children}
    </button>
);

/** Railpad-style action bar: View toggle on the left; Preview, Export and Close on the right. */
const ShiftAnnexureToolbar = ({ viewMode, sheetCount, busyAction, disabled, onViewChange, onPreview, onExport, onClose }) => {
    const busy = busyAction !== '';
    const exportLabel = viewMode === VIEW_STACKED ? `Export All Sheets (PDF - ${sheetCount})` : 'Export to PDF';
    return (
        <div className="sa-action-bar">
            <div className="sa-view-group" role="group" aria-label="View">
                <span className="sa-view-label">View:</span>
                <ViewButton active={viewMode === VIEW_SINGLE} onClick={() => onViewChange(VIEW_SINGLE)}>
                    Single Sheet
                </ViewButton>
                <ViewButton active={viewMode === VIEW_STACKED} onClick={() => onViewChange(VIEW_STACKED)}>
                    All Sheets Stacked ({sheetCount})
                </ViewButton>
            </div>
            <div className="sa-action-group">
                <button type="button" className="sa-outline-btn" onClick={onPreview} disabled={disabled || busy}>
                    {busyAction === 'preview' ? <span className="sa-spinner sa-spinner--dark" aria-hidden="true" /> : <EyeIcon />}
                    <span>{busyAction === 'preview' ? 'Opening...' : 'Preview'}</span>
                </button>
                <button
                    type="button"
                    className="sa-export-btn"
                    onClick={onExport}
                    disabled={disabled || busy}
                    title="Download the Annexure Daily Report in PDF format"
                >
                    {busyAction === 'export' ? <span className="sa-spinner" aria-hidden="true" /> : <DownloadIcon />}
                    <span>{busyAction === 'export' ? 'Generating PDF...' : exportLabel}</span>
                </button>
                <button type="button" className="sa-outline-btn" onClick={onClose}>
                    Close &times;
                </button>
            </div>
        </div>
    );
};

export default ShiftAnnexureToolbar;
