import React from 'react';
import { cellText } from './productionStatusFormat';

const SKELETON_ROWS = 6;

/**
 * Sortable table with skeleton, empty and error states. Rows are clickable when onRowClick is given.
 * sort = { key, dir }; onSort(key) toggles the direction.
 */
export default function StatusTable({ columns, rows, rowKey, loading, error, onRetry, emptyText,
  sort, onSort, onRowClick, totalRow, startIndex = 0 }) {
  if (error) {
    return (
      <div className="ps-state ps-state--error" role="alert">
        <p>{error}</p>
        <button type="button" className="ps-btn" onClick={onRetry}>Retry</button>
      </div>
    );
  }
  if (!loading && rows.length === 0) {
    return <div className="ps-state"><p>{emptyText}</p></div>;
  }

  const arrow = (key) => {
    if (sort?.key !== key) return '↕';
    return sort.dir === 'asc' ? '↑' : '↓';
  };

  return (
    <div className="ps-table-wrap">
      <table className="ps-table">
        <thead>
          <tr>
            <th className="ps-sno">S.No.</th>
            {columns.map((c) => (
              <th key={c.key} className={c.text ? '' : 'ps-num'}>
                <button type="button" className="ps-sort" onClick={() => onSort(c.key)} aria-label={`Sort by ${c.label}`}>
                  {c.label} <span aria-hidden="true">{arrow(c.key)}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading && Array.from({ length: SKELETON_ROWS }).map((_, i) => (
            <tr key={`sk-${i}`} className="ps-skeleton-row">
              <td colSpan={columns.length + 1}><span className="ps-skeleton" /></td>
            </tr>
          ))}
          {!loading && rows.map((r, i) => (
            <tr
              key={rowKey(r, i)}
              className={`${onRowClick ? 'ps-clickable' : ''} ${r.entryType === 'Acceptance' ? 'ps-row-acceptance' : ''}`}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter') onRowClick(r); } : undefined}
              tabIndex={onRowClick ? 0 : undefined}
            >
              <td className="ps-sno">{startIndex + i + 1}</td>
              {columns.map((c) => (
                <td key={c.key} className={c.wrap ? 'ps-wrap' : (c.text ? '' : 'ps-num')}>{cellText(c, r)}</td>
              ))}
            </tr>
          ))}
          {!loading && totalRow && (
            <tr className="ps-total">
              <td className="ps-sno" />
              {columns.map((c) => (
                <td key={c.key} className={c.text ? '' : 'ps-num'}>{cellText(c, totalRow)}</td>
              ))}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
