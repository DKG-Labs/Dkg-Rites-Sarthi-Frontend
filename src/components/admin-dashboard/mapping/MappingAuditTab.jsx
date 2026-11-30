import React, { useState } from 'react';
import SearchSelect from '../../railpad-rejection-basket/SearchSelect';
import { getMappingAudit } from '../../../services/mappingMgmtService';
import { CATEGORIES, PAGE_SIZE, productLabel } from './mappingConstants';
import useMappingRequest, { useDebounced } from './useMappingRequest';
import { exportMappingExcel, exportMappingPdf } from './mappingExport';
import MappingPager from './MappingPager';
import MappingSkeleton from './MappingSkeleton';
import MappingError from './MappingError';

const ACTION_LABEL = { CREATE: 'Created', REPLACE: 'Replaced', DEACTIVATE: 'Removed' };
const SOURCE_LABEL = { MAPPING_MGMT: 'Mapping Management', ADMIN_MAPPING: 'Admin IE Mapping', USER_FORM: 'User form' };
const COLUMNS = [
  { key: 'changedAt', label: 'When (IST)' }, { key: 'category', label: 'Category' }, { key: 'link', label: 'Link' },
  { key: 'action', label: 'Action' }, { key: 'prevValue', label: 'Previous' }, { key: 'newValue', label: 'New' },
  { key: 'changedBy', label: 'By' }, { key: 'source', label: 'Screen' }, { key: 'remarks', label: 'Remarks' },
];

const toRow = (a) => ({
  ...a,
  category: `${a.categoryLabel}${a.product ? ` (${productLabel(a.product)})` : ''}`,
  link: `${a.a} / ${a.b}`,
  action: ACTION_LABEL[a.action] || a.action,
  source: SOURCE_LABEL[a.source] || a.source || '',
});

/** History is kept: removed mappings stay here with who / when / why. Filter by an id (e.g. a user id) for one person's history. */
export default function MappingAuditTab({ notify }) {
  const [category, setCategory] = useState('');
  const [entity, setEntity] = useState('');
  const [page, setPage] = useState(0);
  const [exporting, setExporting] = useState(false);
  const entityQuery = useDebounced(entity);
  const { data, loading, error, reload } = useMappingRequest(
    (signal) => getMappingAudit({ category, entity: entityQuery, page, size: PAGE_SIZE }, signal), [category, entityQuery, page],
  );

  const runExport = async (kind) => {
    setExporting(true);
    try {
      const all = await getMappingAudit({ category, entity: entityQuery, page: 0, size: 100 });
      const out = (all?.content || []).map(toRow);
      const name = `mapping-audit-${new Date().toISOString().slice(0, 10)}`;
      if (kind === 'xlsx') await exportMappingExcel(name, COLUMNS, out);
      else await exportMappingPdf(name, 'Mapping audit trail', COLUMNS, out);
    } catch (e) {
      notify(e.message || 'Export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const rows = (data?.content || []).map(toRow);
  return (
    <div className="mm-card">
      <h2>Audit trail</h2>
      <p className="mm-sub">Every mapping change from every screen. Enter a user id (e.g. 123) to see that person's full history, including CM changes.</p>
      <div className="mm-row">
        <SearchSelect label="Category" value={category} allowAll placeholder="All categories" options={CATEGORIES.map((c) => ({ value: c.code, label: c.label }))}
          onChange={(v) => { setPage(0); setCategory(v); }} />
        <div className="mm-field">
          <label htmlFor="mm-aud-e">User id / plant / RIO</label>
          <input id="mm-aud-e" className="mm-input" value={entity} placeholder="Exact id"
            onChange={(e) => { setPage(0); setEntity(e.target.value.trim()); }} />
        </div>
        <div className="fit"><button type="button" className="mm-btn mm-sec" disabled={exporting || !data?.total} onClick={() => runExport('xlsx')}>Excel</button></div>
        <div className="fit"><button type="button" className="mm-btn mm-sec" disabled={exporting || !data?.total} onClick={() => runExport('pdf')}>PDF</button></div>
      </div>
      {error && <MappingError message={error} onRetry={reload} />}
      {loading && !data ? <MappingSkeleton /> : (
        <div className="mm-tw">
          <table>
            <thead><tr>{COLUMNS.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>{COLUMNS.map((c) => <td key={c.key}>{r[c.key] || <span className="mm-mut">—</span>}</td>)}</tr>
              ))}
              {!rows.length && <tr><td colSpan={COLUMNS.length} className="mm-empty">No changes yet. Saved mappings appear here.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {data && <MappingPager page={page} size={PAGE_SIZE} total={data.total} onPage={setPage} />}
    </div>
  );
}
