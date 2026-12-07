import React from 'react';

export const PAGE_SIZES = [10, 25, 50, 100];

/** Rows-per-page selector with Previous / Next; shown only when rows exceed the smallest page size. */
export default function Pager({ page, size, total, unit = 'rows', disabled = false, onPage, onSize }) {
  if (total <= PAGE_SIZES[0]) return null; // fits on one page at any size
  const pages = Math.max(1, Math.ceil(total / size));
  return (
    <div className="ps-pager">
      <div className="ps-page-size" role="group" aria-label="Rows per page">
        <span>Rows per page</span>
        <div className="ps-seg">
          {PAGE_SIZES.map((n) => (
            <button key={n} type="button" aria-pressed={n === size} disabled={disabled}
              className={n === size ? 'is-active' : ''} onClick={() => onSize(n)}>{n}</button>
          ))}
        </div>
      </div>
      <button type="button" className="ps-btn" disabled={page === 0 || disabled} onClick={() => onPage(page - 1)}>Previous</button>
      <span>Page {page + 1} of {pages} · {total} {unit}</span>
      <button type="button" className="ps-btn" disabled={page + 1 >= pages || disabled} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  );
}
