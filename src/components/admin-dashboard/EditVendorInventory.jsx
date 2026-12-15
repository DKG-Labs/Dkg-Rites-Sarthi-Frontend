import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Select, Spin } from 'antd';
import ConfirmDialog from '../common/ConfirmDialog';
import {
  listInventoryVendors, listVendorTcs, getVendorTc, updateVendorTc, deleteVendorTc, getVendorTcHistory, openTcDocument,
} from '../../services/superAdminInventoryService';
import './EditVendorInventory.css';

/*
 * Super Admin – Edit Vendor Inventory (ERC)
 * 1. Pick vendor  2. Pick TC (searchable, scrolls to load more)  3. Edit TC details / document (applies to every heat),
 * edit or remove heats, or delete the whole TC  4. Remarks are mandatory; every change goes to the history.
 * Heats already used in a call are locked for rename / remove (checked again in the backend).
 */

const TC_FIELDS = [
  ['tcNumber', 'TC Number'], ['tcDate', 'TC Date', 'date'], ['supplierName', 'Supplier Name'], ['unitName', 'Unit Name'],
  ['supplierAddress', 'Supplier Address'], ['rawMaterial', 'Raw Material'], ['gradeSpecification', 'Grade / Specification'],
  ['lengthOfBars', 'Length of Bars', 'number'], ['unitOfMeasurement', 'Unit of Measurement'],
];
const HEAT_FIELDS = [
  ['heatNumber', 'Heat No.'], ['tcQuantity', 'TC Qty', 'number'], ['numberOfBundles', 'Bundles', 'number'],
  ['subPoNumber', 'Sub PO No.'], ['subPoDate', 'Sub PO Date', 'date'], ['subPoQty', 'Sub PO Qty', 'number'],
  ['invoiceNumber', 'Invoice No.'], ['invoiceDate', 'Invoice Date', 'date'],
];
const ACTION_LABEL = { TC_UPDATE: 'TC updated', TC_FILE: 'TC document replaced', HEAT_UPDATE: 'Heat updated', HEAT_DELETE: 'Heat removed', TC_DELETE: 'TC deleted' };
const PAGE = 30;
const fmtDateTime = (v) => (v ? new Date(v).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

const useDebounced = (value, ms = 300) => {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
};

export default function EditVendorInventory({ onNotify }) {
  const notify = (m, s) => onNotify && onNotify(m, s);

  // ── vendor ──
  const [vendorQ, setVendorQ] = useState('');
  const vendorQd = useDebounced(vendorQ);
  const [vendors, setVendors] = useState([]);
  const [vendorsLoading, setVendorsLoading] = useState(false);
  const [vendorCode, setVendorCode] = useState(null);

  useEffect(() => {
    const ac = new AbortController();
    setVendorsLoading(true);
    listInventoryVendors(vendorQd, ac.signal)
      .then(d => setVendors(d || []))
      .catch(e => { if (e.name !== 'AbortError') notify(e.message, 'error'); })
      .finally(() => setVendorsLoading(false));
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendorQd]);

  // ── TC list (server search + load more on scroll) ──
  const [tcQ, setTcQ] = useState('');
  const tcQd = useDebounced(tcQ);
  const [tcs, setTcs] = useState({ items: [], total: 0, page: 0 });
  const [tcsLoading, setTcsLoading] = useState(false);
  const [tcNumber, setTcNumber] = useState(null);
  const loadingMore = useRef(false);

  const loadTcs = useCallback(async (page, append, signal) => {
    if (!vendorCode) return;
    setTcsLoading(true);
    try {
      const d = await listVendorTcs({ vendorCode, q: tcQd, page, size: PAGE, signal });
      setTcs(prev => ({ items: append ? [...prev.items, ...d.items] : d.items, total: d.total, page }));
    } catch (e) {
      if (e.name !== 'AbortError') notify(e.message, 'error');
    } finally {
      setTcsLoading(false);
      loadingMore.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendorCode, tcQd]);

  useEffect(() => {
    setTcs({ items: [], total: 0, page: 0 });
    const ac = new AbortController();
    loadTcs(0, false, ac.signal);
    return () => ac.abort();
  }, [loadTcs]);

  const onTcScroll = (e) => {
    const t = e.target;
    if (loadingMore.current || tcs.items.length >= tcs.total) return;
    if (t.scrollTop + t.clientHeight >= t.scrollHeight - 24) {
      loadingMore.current = true;
      loadTcs(tcs.page + 1, true);
    }
  };

  // ── selected TC ──
  const [detail, setDetail] = useState(null);
  const [tcForm, setTcForm] = useState({});
  const [heatForm, setHeatForm] = useState({});
  const [removed, setRemoved] = useState(new Set());
  const [file, setFile] = useState(null);           // { name, base64 }
  const [remarks, setRemarks] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);     // 'save' | 'delete'
  const [history, setHistory] = useState(null);
  const fileRef = useRef(null);

  const applyDetail = (d) => {
    setDetail(d);
    setTcForm({ ...d.tc });
    setHeatForm(Object.fromEntries(d.heats.map(h => [h.id, { ...h }])));
    setRemoved(new Set());
    setFile(null);
    setRemarks('');
    setHistory(null);
  };

  const loadDetail = useCallback(async (vc, tc) => {
    if (!vc || !tc) { setDetail(null); return; }
    setLoading(true);
    try { applyDetail(await getVendorTc(vc, tc)); } catch (e) { notify(e.message, 'error'); setDetail(null); } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { loadDetail(vendorCode, tcNumber); }, [vendorCode, tcNumber, loadDetail]);

  // ── changes ──
  const changes = useMemo(() => {
    if (!detail) return { tc: {}, heats: [], count: 0 };
    const tc = {};
    TC_FIELDS.forEach(([k]) => { if (String(tcForm[k] ?? '') !== String(detail.tc[k] ?? '')) tc[k] = tcForm[k] ?? ''; });
    const heats = [];
    detail.heats.forEach(h => {
      if (removed.has(h.id)) return;
      const f = heatForm[h.id] || {};
      const diff = {};
      HEAT_FIELDS.forEach(([k]) => { if (String(f[k] ?? '') !== String(h[k] ?? '')) diff[k] = f[k] ?? ''; });
      if (Object.keys(diff).length) heats.push({ id: h.id, ...diff });
    });
    const count = Object.keys(tc).length + heats.reduce((n, h) => n + Object.keys(h).length - 1, 0) + removed.size + (file ? 1 : 0);
    return { tc, heats, count };
  }, [detail, tcForm, heatForm, removed, file]);

  const remarksOk = remarks.trim().length >= 5;

  const pickFile = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) { notify('Only PDF files are allowed for the TC Document.', 'error'); return; }
    if (f.size > 5 * 1024 * 1024) { notify('TC Document is larger than 5 MB.', 'error'); return; }
    const r = new FileReader();
    r.onload = () => setFile({ name: f.name, base64: r.result });
    r.onerror = () => notify('Could not read the file.', 'error');
    r.readAsDataURL(f);
  };

  const save = async () => {
    setSaving(true);
    try {
      const d = await updateVendorTc({
        vendorCode, tcNumber, tc: changes.tc, heats: changes.heats, removeHeatIds: [...removed],
        tcFileBase64: file?.base64 || undefined, remarks: remarks.trim(),
      });
      notify('Inventory updated for all heats of this TC.', 'success');
      setConfirm(null);
      if (changes.tc.tcNumber && changes.tc.tcNumber !== tcNumber) {
        setTcs(p => ({ ...p, items: p.items.map(i => (i.tcNumber === tcNumber ? { ...i, tcNumber: d.tc.tcNumber } : i)) }));
        setTcNumber(d.tc.tcNumber);
      } else applyDetail(d);
    } catch (e) {
      notify(e.message, 'error');
    } finally { setSaving(false); }
  };

  const removeTc = async () => {
    setSaving(true);
    try {
      const d = await deleteVendorTc(vendorCode, tcNumber, remarks);
      notify(`TC ${tcNumber} deleted (${d.deletedHeats} heat${d.deletedHeats === 1 ? '' : 's'}).`, 'success');
      setConfirm(null);
      setTcNumber(null);
      setDetail(null);
      loadTcs(0, false);
    } catch (e) {
      notify(e.message, 'error');
    } finally { setSaving(false); }
  };

  const showHistory = async () => {
    try { setHistory(await getVendorTcHistory(vendorCode, tcNumber)); } catch (e) { notify(e.message, 'error'); }
  };

  const viewDoc = async () => {
    try { await openTcDocument(vendorCode, tcNumber); } catch (e) { notify(e.message, 'error'); }
  };

  const tcLocked = detail && !detail.canChangeTcNumber;

  return (
    <div className="evi">
      <div className="evi-head">
        <div>
          <h2>Edit Vendor Inventory</h2>
          <p>ERC raw-material inventory. TC details and the TC document apply to every heat of the TC.</p>
        </div>
      </div>

      <div className="evi-card evi-picker">
        <div className="evi-field evi-grow">
          <label htmlFor="evi-vendor">Vendor</label>
          <Select
            id="evi-vendor" showSearch allowClear filterOption={false} placeholder="Search vendor by name or code"
            value={vendorCode} onSearch={setVendorQ} loading={vendorsLoading}
            onChange={(v) => { setVendorCode(v || null); setTcNumber(null); setTcQ(''); }}
            notFoundContent={vendorsLoading ? <Spin size="small" /> : 'No vendor found'}
            listHeight={280} style={{ width: '100%' }}
            options={vendors.map(v => ({
              value: v.vendorCode,
              label: `${v.vendorName || '—'} (${v.vendorCode})`,
              title: `${v.tcCount} TC${v.tcCount === 1 ? '' : 's'}`,
            }))}
          />
        </div>
        <div className="evi-field evi-grow">
          <label htmlFor="evi-tc">TC Number</label>
          <Select
            id="evi-tc" showSearch allowClear filterOption={false} disabled={!vendorCode}
            placeholder={vendorCode ? 'Search TC or heat number' : 'Select a vendor first'}
            value={tcNumber} onSearch={setTcQ} onChange={(v) => setTcNumber(v || null)} onPopupScroll={onTcScroll}
            notFoundContent={tcsLoading ? <Spin size="small" /> : 'No TC found'} listHeight={280} style={{ width: '100%' }}
            options={tcs.items.map(t => ({ value: t.tcNumber, label: `${t.tcNumber} · ${t.heatCount} heat${t.heatCount === 1 ? '' : 's'}${t.tcDate ? ` · ${String(t.tcDate).slice(0, 10)}` : ''}` }))}
            dropdownRender={(menu) => (
              <>
                {menu}
                {tcs.total > 0 && (
                  <div className="evi-more">{tcsLoading && <Spin size="small" />} Showing {tcs.items.length} of {tcs.total}</div>
                )}
              </>
            )}
          />
        </div>
      </div>

      {loading && <div className="evi-card evi-skel" aria-busy="true"><span /><span /><span /></div>}

      {!loading && !detail && (
        <div className="evi-card evi-empty">Select a vendor and a TC to see its details and heats.</div>
      )}

      {!loading && detail && (
        <>
          <div className="evi-card">
            <div className="evi-sec-head">
              <h3>TC details <small>applies to all {detail.heats.length} heat{detail.heats.length === 1 ? '' : 's'}</small></h3>
              <div className="evi-actions">
                <button type="button" className="evi-btn ghost" onClick={showHistory}>History</button>
                <button type="button" className="evi-btn danger" disabled={!detail.canDeleteTc || saving || !remarksOk}
                  title={!detail.canDeleteTc ? 'A heat of this TC is already used in a call'
                    : !remarksOk ? 'Enter the reason for change below first' : ''}
                  onClick={() => setConfirm('delete')}>Delete TC</button>
              </div>
            </div>
            <div className="evi-grid">
              {TC_FIELDS.map(([k, label, type]) => {
                const locked = k === 'tcNumber' && tcLocked;
                return (
                  <div className="evi-field" key={k}>
                    <label htmlFor={`evi-tc-${k}`}>{label}{locked && <span className="evi-lock"> · locked (used in a call)</span>}</label>
                    <input id={`evi-tc-${k}`} type={type || 'text'} value={tcForm[k] ?? ''} disabled={locked}
                      className={String(tcForm[k] ?? '') !== String(detail.tc[k] ?? '') ? 'changed' : ''}
                      onChange={(e) => setTcForm(f => ({ ...f, [k]: e.target.value }))} />
                  </div>
                );
              })}
            </div>
            <div className="evi-doc">
              <span className="evi-doc-label">TC Document</span>
              {detail.tc.tcFilePath
                ? <button type="button" className="evi-btn ghost" onClick={viewDoc}>View current PDF</button>
                : <span className="evi-muted">No document uploaded</span>}
              <button type="button" className="evi-btn" onClick={() => fileRef.current?.click()}>{file ? 'Change PDF' : 'Replace PDF'}</button>
              <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={pickFile} />
              {file && (
                <span className="evi-file">{file.name}
                  <button type="button" aria-label="Remove selected file" onClick={() => setFile(null)}>×</button>
                </span>
              )}
              <span className="evi-muted">PDF only, max 5 MB</span>
            </div>
          </div>

          <div className="evi-card">
            <div className="evi-sec-head">
              <h3>Heats <small>{detail.heats.length - removed.size} of {detail.heats.length}</small></h3>
            </div>
            <div className="evi-table-wrap">
              <table className="evi-table">
                <thead>
                  <tr>
                    {HEAT_FIELDS.map(([k, label]) => <th key={k}>{label}</th>)}
                    <th>Offered</th><th>Left</th><th>Status</th><th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {detail.heats.map(h => {
                    const f = heatForm[h.id] || {};
                    const gone = removed.has(h.id);
                    return (
                      <tr key={h.id} className={gone ? 'gone' : ''}>
                        {HEAT_FIELDS.map(([k, label, type]) => {
                          const locked = gone || (k === 'heatNumber' && h.used);
                          return (
                            <td key={k}>
                              <input aria-label={`${label} of heat ${h.heatNumber}`} type={type || 'text'} value={f[k] ?? ''} disabled={locked}
                                className={String(f[k] ?? '') !== String(h[k] ?? '') ? 'changed' : ''}
                                onChange={(e) => setHeatForm(p => ({ ...p, [h.id]: { ...p[h.id], [k]: e.target.value } }))} />
                            </td>
                          );
                        })}
                        <td className="num">{h.offeredQuantity || '0'}</td>
                        <td className="num">{h.qtyLeftForInspection || '0'}</td>
                        <td><span className={`evi-chip ${h.used ? 'used' : 'fresh'}`}>{h.used ? 'Used in call' : 'Fresh'}</span></td>
                        <td>
                          {gone ? (
                            <button type="button" className="evi-link" onClick={() => setRemoved(s => { const n = new Set(s); n.delete(h.id); return n; })}>Undo</button>
                          ) : (
                            <button type="button" className="evi-link danger" disabled={h.used}
                              title={h.used ? 'Already used in a call' : 'Remove this heat'}
                              onClick={() => setRemoved(s => new Set(s).add(h.id))}>Remove</button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="evi-muted">Heats already used in a call cannot be renamed or removed, and their TC Qty cannot go below the offered qty.</p>
          </div>

          <div className="evi-card evi-submit">
            <div className="evi-field evi-grow">
              <label htmlFor="evi-remarks">Reason for change (required)</label>
              <textarea id="evi-remarks" rows={2} maxLength={1000} value={remarks} onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Vendor request letter no. … dated …" />
            </div>
            <div className="evi-submit-row">
              <span className="evi-muted">{changes.count ? `${changes.count} change${changes.count === 1 ? '' : 's'}` : 'No changes yet'}</span>
              <button type="button" className="evi-btn ghost" disabled={saving || !changes.count} onClick={() => applyDetail(detail)}>Reset</button>
              <button type="button" className="evi-btn primary" disabled={saving || !changes.count || !remarksOk}
                title={!remarksOk ? 'Enter the reason (at least 5 characters)' : ''} onClick={() => setConfirm('save')}>
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </div>

          {history && (
            <div className="evi-card">
              <div className="evi-sec-head">
                <h3>History <small>{history.length} entr{history.length === 1 ? 'y' : 'ies'}</small></h3>
                <button type="button" className="evi-btn ghost" onClick={() => setHistory(null)}>Close</button>
              </div>
              {history.length === 0 ? <div className="evi-empty">No Super Admin changes for this TC yet.</div> : (
                <div className="evi-table-wrap">
                  <table className="evi-table evi-hist">
                    <thead><tr><th>When</th><th>By</th><th>Action</th><th>Heat</th><th>Field</th><th>Old</th><th>New</th><th>Reason</th></tr></thead>
                    <tbody>
                      {history.map(h => (
                        <tr key={h.id}>
                          <td>{fmtDateTime(h.changedAt)}</td>
                          <td>{h.changedByName}{h.changedByEmpCode ? ` (${h.changedByEmpCode})` : ''}</td>
                          <td>{ACTION_LABEL[h.action] || h.action}</td>
                          <td>{h.heatNumber || '—'}</td>
                          <td>{h.fieldName || '—'}</td>
                          <td className="clip" title={h.oldValue || ''}>{h.oldValue || '—'}</td>
                          <td className="clip" title={h.newValue || ''}>{h.newValue || '—'}</td>
                          <td className="clip" title={h.remarks}>{h.remarks}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirm === 'save'} title="Save inventory changes?" busy={saving}
        message={`${changes.count} change${changes.count === 1 ? '' : 's'} to TC ${tcNumber}. TC details and document apply to all heats of this TC.`}
        details={removed.size ? `${removed.size} heat${removed.size === 1 ? '' : 's'} will be removed.` : undefined}
        confirmText="Save" onConfirm={save} onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'delete'} title={`Delete TC ${tcNumber}?`} tone="danger" busy={saving}
        message={`All ${detail?.heats.length || 0} heats of this TC will be deleted. This cannot be undone from the screen.`}
        details={`Reason: ${remarks.trim()}`}
        confirmText="Delete TC" onConfirm={removeTc} onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
