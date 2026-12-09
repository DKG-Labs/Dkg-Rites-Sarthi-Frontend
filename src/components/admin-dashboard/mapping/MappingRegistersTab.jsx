import React, { useMemo, useState } from 'react';
import SearchSelect from '../../railpad-rejection-basket/SearchSelect';
import { getMappingRegister } from '../../../services/mappingMgmtService';
import { CATEGORIES, PAGE_SIZE, PRODUCTS, RIOS, STATUSES, STATUS_LABEL, categoryOf, formatRoles, productLabel } from './mappingConstants';
import useMappingRequest, { useDebounced } from './useMappingRequest';
import { exportMappingExcel } from './mappingExport';
import StatusChip from './StatusChip';
import MappingPager from './MappingPager';
import MappingSkeleton from './MappingSkeleton';
import MappingError from './MappingError';

/** Who the register lists and whom they are mapped to, per category – used for the Excel headings. */
const EXPORT_NAMES = {
  cmie: { row: ['EMP code', 'Employee name', 'Employee RIO'], mapped: ['CM code', 'CM name', 'CM RIO'] },
  emprio: { row: ['EMP code', 'Employee name', 'Employee RIO'], mapped: ['RIO', 'RIO name', 'Mapped RIO'] },
  plantrio: { row: ['Plant code', 'Plant name', 'Plant RIO'], mapped: ['RIO', 'RIO name', 'Mapped RIO'] },
  main: { row: ['Plant code', 'Plant name', 'Plant RIO'], mapped: ['Main IE code', 'Main IE name', 'Main IE RIO'] },
  proc: { row: ['Plant code', 'Plant name', 'Plant RIO'], mapped: ['Process IE code', 'Process IE name', 'Process IE RIO'] },
};
const exportColumns = (category) => {
  const n = EXPORT_NAMES[category] || EXPORT_NAMES.cmie;
  return [
    { key: 'code', label: n.row[0] }, { key: 'name', label: n.row[1] }, { key: 'role', label: 'Role / details' },
    { key: 'product', label: 'Product' }, { key: 'rio', label: n.row[2] },
    { key: 'mappedCode', label: n.mapped[0] }, { key: 'mappedName', label: n.mapped[1] }, { key: 'mappedRio', label: n.mapped[2] },
    { key: 'status', label: 'Status' }, { key: 'reason', label: 'Reason' },
  ];
};
const EXPORT_PAGE = 100; // backend page-size limit
const PRODUCT_WORDS = [['ERC', 'ERC'], ['Sleeper', 'Sleeper'], ['Railpad', 'Rail Pad']];
const SORTERS = {
  name: (r) => (r.name || '').toLowerCase(),
  rio: (r) => r.rio || '',
  status: (r) => STATUSES.indexOf(r.status),
};

/** "12627 Rama krishnan" -> ['12627', 'Rama krishnan']; a label without a leading code stays whole. */
const splitLabel = (label = '') => {
  const m = String(label).trim().match(/^([A-Za-z]*\d[\w-]*)\s+(.+)$/);
  return m ? [m[1], m[2]] : ['', String(label).trim()];
};
/** Category product, else the products named by the person's roles (e.g. "ERC Process IE, Railpad IE" -> "ERC, Rail Pad"). */
const productOf = (r, roles) => productLabel(r.product)
  || PRODUCT_WORDS.filter(([word]) => roles.toLowerCase().includes(word.toLowerCase())).map(([, label]) => label).join(', ');

const toExportRow = (r) => {
  const [code, name] = splitLabel(r.name);
  const roles = formatRoles(r.sub) || '';
  const mapped = r.assigned.map((a) => splitLabel(a.label));
  return {
    code, name, role: roles, product: productOf(r, roles), rio: r.rio || 'No RIO',
    mappedCode: mapped.map(([c]) => c).filter(Boolean).join(', '),
    mappedName: mapped.map(([, n]) => n).join(', ') || 'Not mapped',
    mappedRio: r.assigned.map((a) => a.rio).filter(Boolean).join(', '),
    status: STATUS_LABEL[r.status], reason: r.reason,
  };
};

/** Every entity of a category with its status. Filters run on the server; sort applies to the current page. */
export default function MappingRegistersTab({ filters, onFilters, onEdit, notify }) {
  const { category, product, status } = filters;
  const [rio, setRio] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState({ key: 'name', dir: 1 });
  const [exporting, setExporting] = useState(false);
  const query = useDebounced(q);
  const cat = categoryOf(category);
  const params = { category, product: cat.product ? product : '', status, rio, q: query };

  const { data, loading, error, reload } = useMappingRequest(
    (signal) => getMappingRegister({ ...params, page, size: PAGE_SIZE }, signal),
    [category, product, status, rio, query, page],
  );

  const rows = useMemo(() => {
    const list = [...(data?.content || [])];
    const by = SORTERS[sort.key];
    return list.sort((a, b) => (by(a) > by(b) ? 1 : by(a) < by(b) ? -1 : 0) * sort.dir);
  }, [data, sort]);

  const setFilter = (patch) => { setPage(0); onFilters({ ...filters, ...patch }); };
  const toggleSort = (key) => setSort((s) => ({ key, dir: s.key === key ? -s.dir : 1 }));

  const runExport = async () => {
    setExporting(true);
    try {
      const first = await getMappingRegister({ ...params, page: 0, size: EXPORT_PAGE });
      const pages = Math.ceil((first?.total || 0) / EXPORT_PAGE);
      const rest = await Promise.all(Array.from({ length: Math.max(pages - 1, 0) },
        (_, i) => getMappingRegister({ ...params, page: i + 1, size: EXPORT_PAGE })));
      const out = [first, ...rest].flatMap((p) => p?.content || []).map(toExportRow);
      const name = `mapping-${category}-${new Date().toISOString().slice(0, 10)}`;
      await exportMappingExcel(name, exportColumns(category), out);
      notify(`Exported ${out.length} entries`);
    } catch (e) {
      notify(e.message || 'Export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const sortHead = (key, label) => (
    <th className="sort" onClick={() => toggleSort(key)} aria-sort={sort.key === key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
      {label}{sort.key === key ? (sort.dir > 0 ? ' ▲' : ' ▼') : ''}
    </th>
  );

  return (
    <div className="mm-card mm-table-card">
      <div className="mm-table-head">
        <h2>{cat.label} register</h2>
        {data && <span className="mm-mut">{data.total.toLocaleString('en-IN')} entries</span>}
      </div>
      <div className="mm-toolbar">
        <div className="mm-sel">
          <SearchSelect label="Category" value={category} options={CATEGORIES.map((c) => ({ value: c.code, label: c.label }))}
            onChange={(v) => setFilter({ category: v || 'main' })} />
        </div>
        {cat.product && (
          <div className="mm-sel"><SearchSelect label="Product" value={product} allowAll placeholder="All products" options={PRODUCTS} onChange={(v) => setFilter({ product: v })} /></div>
        )}
        <div className="mm-sel">
          <SearchSelect label="Status" value={status} allowAll placeholder="All statuses" options={STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
            onChange={(v) => setFilter({ status: v })} />
        </div>
        <div className="mm-sel"><SearchSelect label="RIO" value={rio} allowAll placeholder="All RIOs" options={RIOS} onChange={(v) => { setPage(0); setRio(v); }} /></div>
        <div className="mm-field mm-grow">
          <label htmlFor="mm-reg-q">Search</label>
          <input id="mm-reg-q" className="mm-input" value={q} placeholder="ID or name"
            onChange={(e) => { setPage(0); setQ(e.target.value); }} />
        </div>
        <div className="fit"><button type="button" className="mm-btn mm-sec" disabled={exporting || !data?.total} onClick={runExport}>Excel</button></div>
      </div>

      {error && <div style={{ padding: '0 16px' }}><MappingError message={error} onRetry={reload} /></div>}
      {loading && !data ? <div style={{ padding: 16 }}><MappingSkeleton /></div> : (
        <div className="mm-tw">
          <table>
            <colgroup>
              <col style={{ width: '28%' }} /><col style={{ width: '32%' }} /><col style={{ width: '10%' }} />
              <col style={{ width: '20%' }} /><col style={{ width: '10%' }} />
            </colgroup>
            <thead>
              <tr>
                {sortHead('name', 'Name')}<th>Mapped to</th>{sortHead('rio', 'RIO')}{sortHead('status', 'Status')}<th aria-label="Action" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.product || ''}|${r.id}`}>
                  <td>
                    <div className="mm-cell-main">{r.name}</div>
                    {(r.product || r.sub) && <div className="mm-cell-meta">{[productLabel(r.product), formatRoles(r.sub)].filter(Boolean).join(' · ')}</div>}
                  </td>
                  <td>
                    {r.assigned.length ? r.assigned.map((a, i) => {
                      const isOtherRio = r.rio && a.rio && a.rio !== r.rio;
                      return (
                        <span key={`${a.id}|${i}`} className={`mm-tag ${isOtherRio ? 'bad' : ''}`}
                          title={isOtherRio ? `Different RIO (${a.rio})` : undefined}>
                          {a.label}{a.rio && a.rio !== a.label && <em>{a.rio}</em>}
                        </span>
                      );
                    }) : <span className="mm-mut">Not mapped</span>}
                  </td>
                  <td>{r.rio || <span className="mm-mut">No RIO</span>}</td>
                  <td><StatusChip status={r.status} />{r.reason && <div className="mm-reason">{r.reason}</div>}</td>
                  <td><button type="button" className="mm-btn mm-sec mm-sm" onClick={() => onEdit(r)}>{r.assigned.length ? 'Edit' : 'Map'}</button></td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={5} className="mm-empty">No records match these filters. Clear a filter to see more.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {data && <MappingPager page={page} size={PAGE_SIZE} total={data.total} onPage={setPage} />}
    </div>
  );
}
