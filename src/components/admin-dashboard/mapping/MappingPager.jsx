import React from 'react';

export default function MappingPager({ page, size, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / size));
  const from = total === 0 ? 0 : page * size + 1;
  const to = Math.min((page + 1) * size, total);
  return (
    <div className="mm-pager">
      <span>Showing {from}–{to} of {total}</span>
      <div>
        <button type="button" className="mm-btn mm-sec mm-sm" disabled={page === 0} onClick={() => onPage(page - 1)}>Previous</button>
        <span className="mm-mut">Page {page + 1} of {pages}</span>
        <button type="button" className="mm-btn mm-sec mm-sm" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>Next</button>
      </div>
    </div>
  );
}
