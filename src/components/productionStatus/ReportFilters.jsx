import React, { useEffect, useRef, useState } from 'react';
import SearchSelect from '../railway-board/SearchSelect';
import { HAS_DRAWING, TYPE_LABEL } from './productionStatusFormat';

const SEARCH_DELAY_MS = 350;

/**
 * Global search + Zonal Railway + product type (+ drawing no. for Rail Pad). Options come from the last
 * loaded response and are kept while the next one loads, so the dropdowns never empty out mid-request.
 */
export default function ReportFilters({ product, filters, onChange, options, placeholder = 'Plant, PO, IC, railway…' }) {
  const [text, setText] = useState(filters.q);
  const [kept, setKept] = useState(options);
  const latest = useRef(filters);
  latest.current = filters;

  useEffect(() => { if (options) setKept(options); }, [options]);
  useEffect(() => {
    const t = setTimeout(() => {
      const q = text.trim();
      if (q !== latest.current.q) onChange({ ...latest.current, q });
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(t);
  }, [text, onChange]);

  const set = (key) => (values) => onChange({ ...filters, [key]: values || [] });

  return (
    <>
      <label className="ps-field ps-field--search">
        <span>Search</span>
        <input type="search" value={text} placeholder={placeholder} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="ps-field ps-field--select">
        <SearchSelect label="Zonal Railway" value={filters.zone} onChange={set('zone')}
          options={kept?.railways || []} placeholder="All" multiple />
      </div>
      <div className="ps-field ps-field--select">
        <SearchSelect label={TYPE_LABEL[product]} value={filters.productType} onChange={set('productType')}
          options={kept?.productTypes || []} placeholder="All" multiple />
      </div>
      {HAS_DRAWING[product] && (
        <div className="ps-field ps-field--select">
          <SearchSelect label="Drawing No." value={filters.drawingNo} onChange={set('drawingNo')}
            options={kept?.drawingNos || []} placeholder="All" multiple />
        </div>
      )}
    </>
  );
}
