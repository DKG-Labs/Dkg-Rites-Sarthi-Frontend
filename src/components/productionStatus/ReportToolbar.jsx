import React from 'react';

/** From / To dates + Excel / PDF buttons (disabled while an export runs or there is nothing to export). */
export default function ReportToolbar({ from, to, onRange, exporting, canExport, onExport, children }) {
  const setFrom = (value) => onRange({ from: value, to: value > to ? value : to });
  const setTo = (value) => onRange({ from: value < from ? value : from, to: value });

  return (
    <div className="ps-toolbar">
      <label className="ps-field">
        <span>From</span>
        <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
      </label>
      <label className="ps-field">
        <span>To</span>
        <input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
      </label>
      {children}
      <div className="ps-export">
        <button type="button" className="ps-btn" disabled={!canExport || !!exporting} onClick={() => onExport('excel')}>
          {exporting === 'excel' ? 'Please wait…' : 'Excel'}
        </button>
        <button type="button" className="ps-btn ps-btn--primary" disabled={!canExport || !!exporting} onClick={() => onExport('pdf')}>
          {exporting === 'pdf' ? 'Please wait…' : 'PDF'}
        </button>
      </div>
    </div>
  );
}
