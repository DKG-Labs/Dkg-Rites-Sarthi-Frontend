import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Select, Spin } from 'antd';
import ConfirmDialog from '../common/ConfirmDialog';
import { listTxnCalls } from '../../services/superAdminTxnService';
import { getCaseLetterAdmin, replaceCaseLetter, openCaseLetterVersion } from '../../services/superAdminCaseLetterService';
import './UpdateCaseLetter.css';

/*
 * Super Admin – Update Case Letter (ERC / Sleeper / Rail Pad)
 * 1. Pick call (searchable, loads more on scroll)  2. See current case letter + all earlier versions
 * 3. Upload the new case letter PDF(s) directly with a reason. Old versions are kept (SUPERSEDED) and viewable.
 */

const MAX_MB = 20;
const fmtDateTime = (v) => (v ? new Date(v).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const fmtSize = (b) => (b ? (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`) : '—');

export default function UpdateCaseLetter({ onNotify }) {
  const notify = (m, s) => onNotify && onNotify(m, s);

  // ── call dropdown (reuses the Cancel Last Transaction call list) ──
  const [callQ, setCallQ] = useState('');
  const [calls, setCalls] = useState({ items: [], total: 0, page: 0 });
  const [callsLoading, setCallsLoading] = useState(false);
  const moreRef = useRef(false);
  const [callNo, setCallNo] = useState(null);

  const loadCalls = useCallback(async (q, page, append, signal) => {
    setCallsLoading(true);
    try {
      // only calls whose latest status is Send Call to IBS
      const d = await listTxnCalls({ q, page, size: 30, ibsOnly: true, signal });
      setCalls(prev => ({ items: append ? [...prev.items, ...d.items] : d.items, total: d.total, page }));
    } catch (e) {
      if (e.name !== 'AbortError') notify(e.message, 'error');
    } finally {
      setCallsLoading(false);
      moreRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    const t = setTimeout(() => loadCalls(callQ, 0, false, ac.signal), 300);
    return () => { clearTimeout(t); ac.abort(); };
  }, [callQ, loadCalls]);

  const onCallsScroll = (e) => {
    const el = e.target;
    if (moreRef.current || calls.items.length >= calls.total) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) {
      moreRef.current = true;
      loadCalls(callQ, calls.page + 1, true);
    }
  };

  // ── selected call ──
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [files, setFiles] = useState([]);
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const fileRef = useRef(null);

  const reset = () => { setFiles([]); setRemarks(''); };

  useEffect(() => {
    if (!callNo) { setData(null); return; }
    let alive = true;
    setLoading(true);
    reset();
    getCaseLetterAdmin(callNo)
      .then(d => { if (alive) setData(d); })
      .catch(e => { if (alive) { notify(e.message, 'error'); setData(null); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callNo]);

  const pickFiles = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    const ok = [];
    for (const f of picked) {
      if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) { notify(`${f.name}: only PDF files are allowed.`, 'error'); continue; }
      if (f.size > MAX_MB * 1048576) { notify(`${f.name} is larger than ${MAX_MB} MB.`, 'error'); continue; }
      ok.push(f);
    }
    setFiles(prev => [...prev, ...ok].slice(0, 10));
  };

  const move = (i, d) => setFiles(prev => {
    const n = [...prev];
    const j = i + d;
    if (j < 0 || j >= n.length) return prev;
    [n[i], n[j]] = [n[j], n[i]];
    return n;
  });

  const save = async () => {
    setSaving(true);
    try {
      setData(await replaceCaseLetter(callNo, files, remarks));
      notify(`Case letter of ${callNo} updated.`, 'success');
      setConfirm(false);
      reset();
    } catch (e) {
      notify(e.message, 'error');
    } finally { setSaving(false); }
  };

  const view = async (docId) => {
    try { await openCaseLetterVersion(callNo, docId); } catch (e) { notify(e.message, 'error'); }
  };

  const remarksOk = remarks.trim().length >= 5;
  const active = data?.active;

  return (
    <div className="ucl">
      <div className="ucl-head">
        <h2>Update Case Letter</h2>
        <p>Upload a new case letter for a call. The current one is kept as an earlier version.</p>
      </div>

      <div className="ucl-card">
        <div className="ucl-field">
          <label htmlFor="ucl-call">Call No.</label>
          <Select
            id="ucl-call" showSearch allowClear filterOption={false} value={callNo}
            placeholder="Search calls sent to IBS (ER / EP / EF / SF / RPP / RPF)"
            onSearch={setCallQ} onChange={(v) => setCallNo(v || null)} onPopupScroll={onCallsScroll}
            listHeight={300} style={{ width: '100%' }}
            notFoundContent={callsLoading ? <Spin size="small" /> : 'No call found'}
            options={calls.items.map(c => ({ value: c.callNo, label: c.callNo }))}
            dropdownRender={(menu) => (
              <>
                {menu}
                {calls.total > 0 && (
                  <div className="ucl-more">{callsLoading && <Spin size="small" />} Showing {calls.items.length} of {calls.total}</div>
                )}
              </>
            )}
          />
        </div>
      </div>

      {loading && <div className="ucl-card ucl-skel" aria-busy="true"><span /><span /><span /></div>}
      {!loading && !data && <div className="ucl-card ucl-empty">Select a call to see its case letter.</div>}

      {!loading && data && (
        <>
          <div className="ucl-card">
            <h3>Current case letter</h3>
            {active ? (
              <div className="ucl-current">
                <div>
                  <strong>{active.fileName}</strong>
                  <span className="ucl-muted">{fmtSize(active.sizeBytes)} · {active.stage || '—'} · uploaded by {active.uploadedBy || '—'} on {fmtDateTime(active.uploadedAt)}</span>
                </div>
                <button type="button" className="ucl-btn ghost" onClick={() => view(active.id)}>View</button>
              </div>
            ) : <div className="ucl-empty">This call has no case letter yet. Uploading one will create it.</div>}
          </div>

          <div className="ucl-card">
            <h3>Upload new case letter</h3>
            <div className="ucl-upload">
              <button type="button" className="ucl-btn" onClick={() => fileRef.current?.click()} disabled={saving || files.length >= 10}>
                {files.length ? 'Add more PDFs' : 'Choose PDF'}
              </button>
              <input ref={fileRef} type="file" accept="application/pdf,.pdf" multiple hidden onChange={pickFiles} />
              <span className="ucl-muted">PDF only, max {MAX_MB} MB each, up to 10. Several PDFs are merged in this order.</span>
            </div>
            {files.length > 0 && (
              <ol className="ucl-files">
                {files.map((f, i) => (
                  <li key={`${f.name}-${i}`}>
                    <span className="ucl-fname" title={f.name}>{f.name}</span>
                    <span className="ucl-muted">{fmtSize(f.size)}</span>
                    <span className="ucl-fact">
                      <button type="button" aria-label={`Move ${f.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                      <button type="button" aria-label={`Move ${f.name} down`} disabled={i === files.length - 1} onClick={() => move(i, 1)}>↓</button>
                      <button type="button" aria-label={`Remove ${f.name}`} className="danger" onClick={() => setFiles(p => p.filter((_, k) => k !== i))}>×</button>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            <div className="ucl-field">
              <label htmlFor="ucl-remarks">Reason for change (required)</label>
              <textarea id="ucl-remarks" rows={2} maxLength={1000} value={remarks} onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Wrong PO copy attached; corrected case letter received from …" />
            </div>
            <div className="ucl-actions">
              <button type="button" className="ucl-btn ghost" disabled={saving || (!files.length && !remarks)} onClick={reset}>Clear</button>
              <button type="button" className="ucl-btn primary" disabled={saving || !files.length || !remarksOk}
                title={!files.length ? 'Choose the PDF first' : !remarksOk ? 'Enter the reason (at least 5 characters)' : ''}
                onClick={() => setConfirm(true)}>
                {saving ? 'Uploading…' : active ? 'Replace case letter' : 'Upload case letter'}
              </button>
            </div>
          </div>

          <div className="ucl-card">
            <h3>Versions <small>{data.versions.length}</small></h3>
            {data.versions.length === 0 ? <div className="ucl-empty">No case letter has been saved for this call.</div> : (
              <div className="ucl-table-wrap">
                <table className="ucl-table">
                  <thead><tr><th>Status</th><th>File</th><th>Size</th><th>Uploaded by</th><th>Uploaded at</th><th aria-label="View" /></tr></thead>
                  <tbody>
                    {data.versions.map(v => (
                      <tr key={v.id}>
                        <td><span className={`ucl-chip ${String(v.status).toLowerCase()}`}>{v.status === 'ACTIVE' ? 'Current' : v.status === 'SUPERSEDED' ? 'Replaced' : v.status}</span></td>
                        <td className="clip" title={v.fileName}>{v.fileName}</td>
                        <td>{fmtSize(v.sizeBytes)}</td>
                        <td>{v.uploadedBy || '—'}</td>
                        <td>{fmtDateTime(v.uploadedAt)}</td>
                        <td><button type="button" className="ucl-link" onClick={() => view(v.id)}>View</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {data.history.length > 0 && (
            <div className="ucl-card">
              <h3>Super Admin changes <small>{data.history.length}</small></h3>
              <div className="ucl-table-wrap">
                <table className="ucl-table">
                  <thead><tr><th>When</th><th>By</th><th>Files</th><th>Reason</th></tr></thead>
                  <tbody>
                    {data.history.map(h => (
                      <tr key={h.id}>
                        <td>{fmtDateTime(h.changedAt)}</td>
                        <td>{h.changedByName}{h.changedByEmpCode ? ` (${h.changedByEmpCode})` : ''}</td>
                        <td>{h.fileCount}</td>
                        <td className="clip" title={h.remarks}>{h.remarks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirm} busy={saving} title={active ? `Replace case letter of ${callNo}?` : `Upload case letter for ${callNo}?`}
        message={`${files.length} PDF${files.length === 1 ? '' : 's'} will become the case letter${files.length > 1 ? ' (merged in the listed order)' : ''}.${active ? ' The current one is kept as an earlier version.' : ''}`}
        details={`Reason: ${remarks.trim()}`}
        confirmText={active ? 'Replace' : 'Upload'} onConfirm={save} onCancel={() => setConfirm(false)}
      />
    </div>
  );
}
