import React, { useState } from 'react';
import SearchSelect from '../../railpad-rejection-basket/SearchSelect';
import ConfirmDialog from '../../common/ConfirmDialog';
import { deactivateMapping, getMappingConflicts } from '../../../services/mappingMgmtService';
import { CATEGORIES, PAGE_SIZE, categoryOf, productLabel } from './mappingConstants';
import useMappingRequest from './useMappingRequest';
import MappingPager from './MappingPager';
import MappingSkeleton from './MappingSkeleton';
import MappingError from './MappingError';

/** Rows in conflict, with one-click (confirmed) removal of the link that causes it. */
export default function MappingConflictsTab({ onEdit, onChanged, notify }) {
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(0);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useMappingRequest(
    (signal) => getMappingConflicts({ category, page, size: PAGE_SIZE }, signal), [category, page],
  );

  const confirmRemove = async () => {
    setBusy(true);
    try {
      const { row, link } = pending;
      await deactivateMapping({ category: row.category, product: row.product, a: link.a, b: link.b, remarks: 'Conflict resolution' });
      notify('Mapping removed and added to the audit trail.', 'success');
      setPending(null);
      reload();
      onChanged();
    } catch (e) {
      notify(e.message || 'Could not remove the mapping.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const rows = data?.content || [];
  return (
    <div className="mm-card mm-table-card">
      <div className="mm-table-head">
        <h2>Conflicts</h2>
        {data && <span className="mm-mut">{data.total.toLocaleString('en-IN')} to resolve</span>}
      </div>
      <p className="mm-sub" style={{ padding: '8px 16px 0', margin: 0 }}>
        Mapped across different RIOs, more than one active Main IE, a plant without a RIO, or a plant missing from the plant master.
        Existing mappings stay until you fix them here. Past inspections are not changed.
      </p>
      <div className="mm-toolbar">
        <div className="mm-sel">
          <SearchSelect label="Category" value={category} allowAll placeholder="All categories"
            options={CATEGORIES.map((c) => ({ value: c.code, label: c.label }))}
            onChange={(v) => { setPage(0); setCategory(v); }} />
        </div>
      </div>
      {error && <div style={{ padding: '0 16px' }}><MappingError message={error} onRetry={reload} /></div>}
      {loading && !data ? <div style={{ padding: 16 }}><MappingSkeleton /></div> : (
        <div className="mm-tw">
          <table>
            <colgroup>
              <col style={{ width: '26%' }} /><col style={{ width: '16%' }} /><col style={{ width: '9%' }} />
              <col style={{ width: '25%' }} /><col style={{ width: '24%' }} />
            </colgroup>
            <thead><tr><th>Name</th><th>Category</th><th>RIO</th><th>Why it conflicts</th><th>Resolve</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.category}|${r.product || ''}|${r.id}`}>
                  <td>
                    <div className="mm-cell-main">{r.name}</div>
                    {(r.product || r.sub) && <div className="mm-cell-meta">{[productLabel(r.product), r.sub].filter(Boolean).join(' · ')}</div>}
                  </td>
                  <td>{categoryOf(r.category).label}</td>
                  <td>{r.rio || <span className="mm-mut">No RIO</span>}</td>
                  <td>{r.reason}</td>
                  <td>
                    <div className="mm-cell-actions">
                      {r.conflictLinks.map((l, i) => (
                        <button key={`${l.a}|${l.b}|${i}`} type="button" className="mm-btn mm-danger mm-sm"
                          onClick={() => setPending({ row: r, link: l })}>Remove {l.label}</button>
                      ))}
                      <button type="button" className="mm-btn mm-sec mm-sm" onClick={() => onEdit(r)}>Open</button>
                    </div>
                  </td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={5} className="mm-empty">No conflicts. Every mapping follows the RIO rules.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {data && <MappingPager page={page} size={PAGE_SIZE} total={data.total} onPage={setPage} />}

      <ConfirmDialog
        open={!!pending}
        tone="danger"
        busy={busy}
        title="Remove this mapping?"
        message={pending ? `${categoryOf(pending.row.category).label}: ${pending.row.id} ${pending.row.name}` : ''}
        details={pending ? `Removes ${pending.link.label}. The change is kept in the audit trail.` : ''}
        confirmText={busy ? 'Please wait…' : 'Remove mapping'}
        onConfirm={confirmRemove}
        onCancel={() => !busy && setPending(null)}
      />
    </div>
  );
}
