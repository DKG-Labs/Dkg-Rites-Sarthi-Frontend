import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ConfirmDialog from '../common/ConfirmDialog';
import SearchSelect from '../railpad-rejection-basket/SearchSelect';
import {
  addRailpadDrawing, editRailpadDrawing, fetchRailpadDrawingHistory, fetchRailpadDrawings, setRailpadDrawingActive,
} from '../../services/railpadDrawingAdminService';
import './RailpadDrawingMasters.css';

/*
 * Admin / Super Admin → Rail Pad Drawings: pad types, GRSP / CGRSP / NCRGRSP main drawings, NCRGRSP catalog parts and
 * the production declaration sub drawing list. Used by the vendor Rail Pad app and Railpad-IE (cache ~30 min there).
 * No delete: deactivate hides a row from new entries, old calls keep showing it.
 */

const TABS = [
  { id: 'PAD_TYPE', label: 'Pad Types' },
  { id: 'GRSP', label: 'GRSP' },
  { id: 'CGRSP', label: 'CGRSP' },
  { id: 'NCRGRSP', label: 'NCRGRSP' },
  { id: 'PRODUCTION', label: 'Production List' },
  { id: 'HISTORY', label: 'History' },
];

const yes = (v) => (v ? 'Yes' : 'No');
const PAGE_SIZES = [10, 25, 50, 100];

/** Page bar: "1–25 of 195", rows per page, previous / next. total = null when the size is unknown (server pages). */
function Pager({ page, size, total, count, onPage, onSize }) {
  const pages = total == null ? null : Math.max(1, Math.ceil(total / size));
  const first = total === 0 ? 0 : page * size + 1;
  const last = page * size + count;
  return (
    <div className="rdm-pager">
      <span>{total == null ? `${first}–${last}` : `${first}–${last} of ${total}`}</span>
      <label>
        Rows
        <select value={size} onChange={(e) => onSize(Number(e.target.value))}>
          {PAGE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </label>
      <button type="button" className="rdm-btn ghost small" disabled={page === 0} onClick={() => onPage(page - 1)}>‹ Prev</button>
      {pages != null && <span>Page {page + 1} / {pages}</span>}
      <button type="button" className="rdm-btn ghost small" disabled={pages != null ? page + 1 >= pages : count < size}
        onClick={() => onPage(page + 1)}>Next ›</button>
    </div>
  );
}

/** Table columns and editor fields per family. */
const CONFIG = {
  PAD_TYPE: {
    rows: (d) => d.padTypes,
    title: 'Pad Type',
    columns: [['name', 'Pad Type'], ['family', 'Family'], ['thicknessMm', 'Thickness (mm)']],
    fields: [
      { key: 'name', label: 'Pad type name', placeholder: 'e.g. 6.00mm GRSP', required: true },
      { key: 'family', label: 'Family', type: 'select', options: ['GRSP', 'CGRSP', 'NCRGRSP'], required: true },
      { key: 'thicknessMm', label: 'Thickness (mm)', type: 'number', required: true },
      { key: 'sortOrder', label: 'Display order', type: 'number' },
    ],
  },
  GRSP: {
    rows: (d) => d.grsp,
    title: 'GRSP Drawing',
    columns: [['padType', 'Pad Type'], ['drawingNo', 'Drawing No.'], ['label', 'Label'], ['maxWeightG', 'Max Weight (g)'], ['weightTest', 'Weight Test', yes]],
    fields: [
      { key: 'padTypeId', label: 'Pad type', type: 'padType', family: 'GRSP', required: true },
      { key: 'drawingNo', label: 'Drawing No.', placeholder: 'e.g. RDSO/T-3703', required: true },
      { key: 'label', label: 'Label (optional)' },
      { key: 'maxWeightG', label: 'Max weight (g) – final inspection', type: 'number' },
      { key: 'weightTest', label: 'Weight test applies', type: 'checkbox' },
      { key: 'sortOrder', label: 'Display order', type: 'number' },
    ],
  },
  NCRGRSP: {
    rows: (d) => d.ncrgrsp,
    title: 'NCRGRSP Main Drawing',
    columns: [['code', 'Drawing Code'], ['label', 'Label'], ['is6mm', '6 mm', yes], ['is10mm', '10 mm', yes], ['parts', 'Parts / Pads per Set', (p) => `${(p || []).filter((x) => x.active).length} / ${(p || []).filter((x) => x.active).reduce((s, x) => s + (x.qtyPerSet || 0), 0)}`]],
    fields: [
      { key: 'code', label: 'Drawing code', placeholder: 'e.g. RT-6154', required: true },
      { key: 'label', label: 'Label', placeholder: 'e.g. RT-6154 (1 in 12 TWB Switch for 60 Kg)' },
      { key: 'is6mm', label: 'Offered for 6 mm', type: 'checkbox' },
      { key: 'is10mm', label: 'Offered for 10 mm', type: 'checkbox' },
      { key: 'sortOrder', label: 'Display order', type: 'number' },
    ],
  },
  NCRGRSP_PART: {
    title: 'Sub Drawing',
    fields: [
      { key: 'partDrawingNo', label: 'Sub drawing No.', type: 'subDrawing', required: true },
      { key: 'qtyPerSet', label: 'Qty per set', type: 'number', required: true },
      { key: 'description', label: 'Description / portion', placeholder: 'e.g. Crossing Portion' },
      { key: 'sortOrder', label: 'Order in the set', type: 'number' },
    ],
  },
  PRODUCTION: {
    rows: (d) => d.productionList,
    family: 'NCRGRSP_PART',
    title: 'Production Sub Drawing',
    columns: [['drawingNo', 'Sub Drawing No.'], ['sortOrder', 'Order']],
    fields: [
      { key: 'partDrawingNo', label: 'Sub drawing No.', placeholder: 'e.g. T-10335', required: true },
      { key: 'sortOrder', label: 'Display order', type: 'number' },
    ],
  },
};
CONFIG.CGRSP = { ...CONFIG.GRSP, rows: (d) => d.cgrsp, title: 'CGRSP Drawing', fields: CONFIG.GRSP.fields.map((f) => (f.type === 'padType' ? { ...f, family: 'CGRSP' } : f)) };

/** Row from the API → editor form values. */
const toForm = (family, row) => {
  if (!row) return family === 'GRSP' || family === 'CGRSP' ? { weightTest: true } : family === 'NCRGRSP' ? { is6mm: true } : {};
  if (family === 'NCRGRSP_PART' || family === 'PRODUCTION') return { partDrawingNo: row.drawingNo, qtyPerSet: row.qtyPerSet, description: row.description, sortOrder: row.sortOrder };
  return { ...row };
};

export default function RailpadDrawingMasters() {
  const [tab, setTab] = useState('PAD_TYPE');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(true);
  const [expanded, setExpanded] = useState(null);
  const [editor, setEditor] = useState(null); // { family, id, form, drawingId }
  const [confirm, setConfirm] = useState(null); // { family, row }
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [history, setHistory] = useState([]);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);
  const [partPage, setPartPage] = useState(0);
  const [partSize, setPartSize] = useState(10);
  const [historyPage, setHistoryPage] = useState(0);
  const [historySize, setHistorySize] = useState(25);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await fetchRailpadDrawings());
    } catch (e) {
      setError(e.message || 'Could not load Rail Pad drawings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (tab !== 'HISTORY') return;
    fetchRailpadDrawingHistory({ page: historyPage, size: historySize })
      .then((list) => setHistory(list || []))
      .catch((e) => showToast(e.message, 'error'));
  }, [tab, historyPage, historySize]);

  const cfg = CONFIG[tab];
  const rows = useMemo(() => {
    if (!data || !cfg?.rows) return [];
    const q = search.trim().toLowerCase();
    return (cfg.rows(data) || [])
      .filter((r) => showInactive || r.active)
      .filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q));
  }, [data, cfg, search, showInactive]);

  // Back to page 1 when the list changes; keep the page in range after saves
  useEffect(() => { setPage(0); }, [tab, search, showInactive, size]);
  useEffect(() => { setPartPage(0); }, [expanded, partSize]);
  useEffect(() => { if (page > 0 && page * size >= rows.length) setPage(Math.max(0, Math.ceil(rows.length / size) - 1)); }, [rows, page, size]);
  const pageRows = rows.slice(page * size, (page + 1) * size);

  const openEditor = (family, row = null, drawingId = null) => {
    const form = toForm(family, row);
    // GRSP / CGRSP rows carry the pad type name; the editor needs its id
    if (row && (family === 'GRSP' || family === 'CGRSP')) {
      form.padTypeId = (data?.padTypes || []).find((t) => t.name === row.padType)?.id || '';
    }
    setEditor({ family, id: row?.id || null, drawingId, form });
  };

  const save = async () => {
    const family = editor.family === 'PRODUCTION' ? 'NCRGRSP_PART' : editor.family;
    const fields = (CONFIG[editor.family] || CONFIG[family]).fields;
    const missing = fields.find((f) => f.required && (editor.form[f.key] === undefined || String(editor.form[f.key]).trim() === ''));
    if (missing) { showToast(`${missing.label} is required`, 'error'); return; }
    const body = { ...editor.form, drawingId: family === 'NCRGRSP_PART' ? editor.drawingId : undefined };
    setSaving(true);
    try {
      if (editor.id) await editRailpadDrawing(family, editor.id, body);
      else await addRailpadDrawing(family, body);
      showToast(`${(CONFIG[editor.family] || CONFIG[family]).title} ${editor.id ? 'updated' : 'added'}`);
      setEditor(null);
      await load();
    } catch (e) {
      showToast(e.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async () => {
    const { family, row } = confirm;
    setSaving(true);
    try {
      await setRailpadDrawingActive(family, row.id, !row.active);
      showToast(`${row.drawingNo || row.code || row.name} ${row.active ? 'deactivated' : 'activated'}`);
      setConfirm(null);
      await load();
    } catch (e) {
      showToast(e.message || 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const familyOf = (t) => (t === 'PRODUCTION' ? 'NCRGRSP_PART' : t);

  const renderCell = (row, [key, , fmt]) => {
    const v = row[key];
    if (fmt) return fmt(v);
    return v === null || v === undefined || v === '' ? '-' : String(v);
  };

  const actions = (family, row, drawingId = null) => (
    <div className="rdm-actions">
      <button type="button" className="rdm-link" onClick={() => openEditor(family, row, drawingId)}>Edit</button>
      <button type="button" className={`rdm-link ${row.active ? 'danger' : ''}`} onClick={() => setConfirm({ family: familyOf(family), row })}>
        {row.active ? 'Deactivate' : 'Activate'}
      </button>
    </div>
  );

  const renderParts = (drawing) => {
    const parts = drawing.parts || [];
    const total = parts.filter((p) => p.active).reduce((s, p) => s + (p.qtyPerSet || 0), 0);
    const partRows = parts.slice(partPage * partSize, (partPage + 1) * partSize);
    return (
      <tr className="rdm-parts-row">
        <td colSpan={cfg.columns.length + 3}>
          <div className="rdm-parts">
            <div className="rdm-parts-head">
              <strong>Sub drawings of {drawing.code}</strong>
              <span className="rdm-pill">Total: {total} Nos./Set</span>
              <button type="button" className="rdm-btn small" onClick={() => openEditor('NCRGRSP_PART', null, drawing.id)}>+ Add sub drawing</button>
            </div>
            <div className="rdm-table-wrap">
              <table className="rdm-table">
                <thead><tr><th>#</th><th>Sub Drawing No.</th><th>Description / Portion</th><th className="num">Qty / Set</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {parts.length === 0 && <tr><td colSpan={6} className="rdm-empty">No sub drawings yet.</td></tr>}
                  {partRows.map((p, i) => (
                    <tr key={p.id} className={p.active ? '' : 'inactive'}>
                      <td>{partPage * partSize + i + 1}</td>
                      <td>{p.drawingNo}</td>
                      <td>{p.description || '-'}</td>
                      <td className="num">{p.qtyPerSet}</td>
                      <td><span className={`rdm-badge ${p.active ? 'ok' : 'off'}`}>{p.active ? 'Active' : 'Inactive'}</span></td>
                      <td>{actions('NCRGRSP_PART', p, drawing.id)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {parts.length > 0 && (
              <Pager page={partPage} size={partSize} total={parts.length} count={partRows.length}
                onPage={setPartPage} onSize={setPartSize} />
            )}
          </div>
        </td>
      </tr>
    );
  };

  const editorCfg = editor ? CONFIG[editor.family] : null;
  const padTypeOptions = (family) => (data?.padTypes || []).filter((t) => t.family === family && t.active);

  /** Known sub drawings for the dropdown: catalog parts + production list, once per drawing (catalog "RT-" spelling first). */
  const subDrawingOptions = useMemo(() => {
    const key = (d) => String(d || '').toUpperCase().replace(/RDSO|[^A-Z0-9]/g, '').replace(/^R?T(?=[0-9])/, '');
    const seen = new Map();
    (data?.ncrgrsp || []).forEach((m) => (m.parts || []).filter((p) => p.active).forEach((p) => {
      if (!seen.has(key(p.drawingNo))) seen.set(key(p.drawingNo), p.drawingNo);
    }));
    (data?.productionList || []).filter((p) => p.active).forEach((p) => {
      if (!seen.has(key(p.drawingNo))) seen.set(key(p.drawingNo), p.drawingNo);
    });
    return [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [data]);

  return (
    <div className="rdm">
      <div className="rdm-head">
        <div>
          <h2>Rail Pad Drawings</h2>
          <p>Pad types, drawing numbers and the NCRGRSP catalog used on production, calls and inspection. Changes reach the Rail Pad screens within 30 minutes (or on reload).</p>
        </div>
      </div>

      <div className="rdm-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'active' : ''}
            onClick={() => { setTab(t.id); setSearch(''); setExpanded(null); }}>
            {t.label}
          </button>
        ))}
      </div>

      {error && <div className="rdm-error">{error} <button type="button" className="rdm-link" onClick={load}>Retry</button></div>}

      {tab !== 'HISTORY' && (
        <>
          <div className="rdm-toolbar">
            <input className="rdm-search" placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} />
            <label className="rdm-check"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show inactive</label>
            <button type="button" className="rdm-btn" onClick={() => openEditor(tab)} disabled={loading}>+ Add {cfg.title}</button>
          </div>
          <div className="rdm-table-wrap">
            <table className="rdm-table">
              <thead>
                <tr>
                  {tab === 'NCRGRSP' && <th aria-label="Expand" />}
                  {cfg.columns.map(([, label]) => <th key={label}>{label}</th>)}
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && [1, 2, 3, 4].map((i) => (
                  <tr key={i}>{Array.from({ length: cfg.columns.length + 2 + (tab === 'NCRGRSP' ? 1 : 0) }).map((_, j) => <td key={j}><span className="rdm-skel" /></td>)}</tr>
                ))}
                {!loading && rows.length === 0 && (
                  <tr><td colSpan={cfg.columns.length + 3} className="rdm-empty">No records. Use “+ Add {cfg.title}”.</td></tr>
                )}
                {!loading && pageRows.map((row) => (
                  <React.Fragment key={row.id}>
                    <tr className={row.active ? '' : 'inactive'}>
                      {tab === 'NCRGRSP' && (
                        <td>
                          <button type="button" className="rdm-link" aria-expanded={expanded === row.id}
                            onClick={() => setExpanded(expanded === row.id ? null : row.id)}>
                            {expanded === row.id ? '▾' : '▸'}
                          </button>
                        </td>
                      )}
                      {cfg.columns.map((col) => <td key={col[1]}>{renderCell(row, col)}</td>)}
                      <td><span className={`rdm-badge ${row.active ? 'ok' : 'off'}`}>{row.active ? 'Active' : 'Inactive'}</span></td>
                      <td>{actions(tab, row)}</td>
                    </tr>
                    {tab === 'NCRGRSP' && expanded === row.id && renderParts(row)}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
          {!loading && rows.length > 0 && (
            <Pager page={page} size={size} total={rows.length} count={pageRows.length} onPage={setPage} onSize={setSize} />
          )}
        </>
      )}

      {tab === 'HISTORY' && (
        <div className="rdm-table-wrap">
          <table className="rdm-table">
            <thead><tr><th>When</th><th>Table</th><th>Record</th><th>Action</th><th>By</th><th>Change</th></tr></thead>
            <tbody>
              {history.length === 0 && <tr><td colSpan={6} className="rdm-empty">No changes yet.</td></tr>}
              {history.map((h) => (
                <tr key={h.id}>
                  <td>{String(h.created_at || '').replace('T', ' ').slice(0, 16)}</td>
                  <td>{h.family}</td>
                  <td>{h.record_id}</td>
                  <td><span className="rdm-badge ok">{h.action}</span></td>
                  <td>{h.user_name || h.emp_code || h.user_id}</td>
                  <td className="rdm-json">{h.new_json}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(history.length > 0 || historyPage > 0) && (
            <Pager page={historyPage} size={historySize} total={null} count={history.length}
              onPage={setHistoryPage} onSize={(s) => { setHistorySize(s); setHistoryPage(0); }} />
          )}
        </div>
      )}

      {editor && editorCfg && (
        <div className="rdm-backdrop" onMouseDown={() => !saving && setEditor(null)}>
          <div className="rdm-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <div className="rdm-modal-head">
              <h3>{editor.id ? 'Edit' : 'Add'} {editorCfg.title}</h3>
              <button type="button" className="rdm-close" aria-label="Close" onClick={() => setEditor(null)} disabled={saving}>×</button>
            </div>
            {(editor.family === 'GRSP' || editor.family === 'CGRSP' || editor.family === 'NCRGRSP') && editor.id && (
              <p className="rdm-note">The drawing number cannot be changed once a call uses it – add a new one and deactivate this one instead.</p>
            )}
            <div className="rdm-form">
              {editorCfg.fields.map((f) => {
                const value = editor.form[f.key];
                const set = (v) => setEditor((e) => ({ ...e, form: { ...e.form, [f.key]: v } }));
                if (f.type === 'subDrawing') {
                  return (
                    <div key={f.key} className="rdm-field">
                      <SearchSelect label={<>{f.label}<em> *</em></>} value={value || ''} options={subDrawingOptions}
                        placeholder="Search sub drawing…" onChange={(v) => set(v || '')} />
                      <small className="rdm-hint">Not in the list? Add it first in the Production List tab.</small>
                    </div>
                  );
                }
                if (f.type === 'checkbox') {
                  return <label key={f.key} className="rdm-check"><input type="checkbox" checked={!!value} onChange={(e) => set(e.target.checked)} /> {f.label}</label>;
                }
                return (
                  <label key={f.key} className="rdm-field">
                    <span>{f.label}{f.required && <em> *</em>}</span>
                    {f.type === 'select' && (
                      <select value={value || ''} onChange={(e) => set(e.target.value)}>
                        <option value="">Select</option>
                        {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    )}
                    {f.type === 'padType' && (
                      <select value={value || ''} onChange={(e) => set(e.target.value ? Number(e.target.value) : '')}>
                        <option value="">Select</option>
                        {padTypeOptions(f.family).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </select>
                    )}
                    {!['select', 'padType'].includes(f.type) && (
                      <input type={f.type === 'number' ? 'number' : 'text'} value={value ?? ''} placeholder={f.placeholder}
                        onChange={(e) => set(f.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)} />
                    )}
                  </label>
                );
              })}
            </div>
            <div className="rdm-modal-actions">
              <button type="button" className="rdm-btn ghost" onClick={() => setEditor(null)} disabled={saving}>Cancel</button>
              <button type="button" className="rdm-btn" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.row?.active ? 'Deactivate?' : 'Activate?'}
        message={confirm ? `${confirm.row.drawingNo || confirm.row.code || confirm.row.name} will be ${confirm.row.active ? 'hidden from new production, calls and inspection. Calls already raised keep it.' : 'offered again on the Rail Pad screens.'}` : ''}
        confirmText={confirm?.row?.active ? 'Deactivate' : 'Activate'}
        tone={confirm?.row?.active ? 'danger' : 'primary'}
        busy={saving}
        onConfirm={toggleActive}
        onCancel={() => setConfirm(null)}
      />

      {toast && <div className={`rdm-toast ${toast.type}`} role="status">{toast.msg}</div>}
    </div>
  );
}
