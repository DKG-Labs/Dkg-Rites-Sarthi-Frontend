import React from 'react';
import { ALL_SHIFTS, SHIFT_OPTIONS } from '../utils/shiftAnnexureUtils';
import { BuildingIcon, RefreshIcon } from './ShiftAnnexureIcons';

/** Railpad-style filter bar: plant / vendor badges on the left, From / To / Shift and Reload on the right. */
const ShiftAnnexureFilters = ({ filters, plants, plantOption, plantsLoading, loading, onChange, onReload }) => {
    const canReload = !loading && Boolean(filters.plant) && Boolean(filters.fromDate) && Boolean(filters.toDate);
    return (
        <div className="sa-filter-bar">
            <div className="sa-filter-group">
                <div className="sa-plant-badge">
                    <BuildingIcon />
                    <span>Plant:</span>
                    {plantsLoading ? (
                        <span className="sa-plant-loading">Loading...</span>
                    ) : plants.length > 0 ? (
                        <select
                            className="sa-plant-select"
                            aria-label="Plant"
                            value={filters.plant || ''}
                            onChange={(e) => onChange('plant', e.target.value)}
                        >
                            {!filters.plant && <option value="" disabled>Select plant</option>}
                            {plants.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                        </select>
                    ) : (
                        <strong>No mapped plant</strong>
                    )}
                </div>
                {plantOption && (
                    <div className="sa-vendor-badge">
                        Vendor: <strong>{plantOption.companyName || plantOption.vendorCode || '-'}</strong>
                        {plantOption.companyName && plantOption.vendorCode && <span> ({plantOption.vendorCode})</span>}
                    </div>
                )}
            </div>

            <div className="sa-filter-group">
                <label className="sa-inline-field">
                    <span>From:</span>
                    <input
                        type="date"
                        className="sa-inline-input"
                        value={filters.fromDate}
                        max={filters.toDate || undefined}
                        onChange={(e) => onChange('fromDate', e.target.value)}
                    />
                </label>
                <label className="sa-inline-field">
                    <span>To:</span>
                    <input
                        type="date"
                        className="sa-inline-input"
                        value={filters.toDate}
                        min={filters.fromDate || undefined}
                        onChange={(e) => onChange('toDate', e.target.value)}
                    />
                </label>
                <label className="sa-inline-field">
                    <span>Shift:</span>
                    <select
                        className="sa-inline-input sa-inline-input--strong"
                        value={filters.shift}
                        onChange={(e) => onChange('shift', e.target.value || ALL_SHIFTS)}
                    >
                        <option value={ALL_SHIFTS}>All Shifts</option>
                        {SHIFT_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                </label>
                <button type="button" className="sa-fetch-btn" onClick={onReload} disabled={!canReload}>
                    {loading ? <span className="sa-spinner" aria-hidden="true" /> : <RefreshIcon />}
                    <span>{loading ? 'Fetching...' : 'Reload Data'}</span>
                </button>
            </div>
        </div>
    );
};

export default ShiftAnnexureFilters;
