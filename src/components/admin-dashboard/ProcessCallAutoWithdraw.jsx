import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchAutoWithdrawLogs, fetchAutoWithdrawPreview } from '../../services/processCallAutoWithdrawService';
import { ExportButton, ExportPdfButton, downloadExcel, downloadPdf } from '../railway-board/SharedComponents';
import './ProcessCallAutoWithdraw.css';

const PRODUCT_LABEL = { ERC: 'ERC Process (EP)', RAIL_PAD: 'Rail Pad Process (RPP)' };
const today = () => new Date().toISOString().split('T')[0];
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().split('T')[0]; };
const fmtDate = (v) => (v ? String(v).replace('T', ' ').slice(0, 16) : '-');

const COLUMNS = {
  preview: [
    { key: 'product', label: 'Product', render: (r) => PRODUCT_LABEL[r.product] || r.product },
    { key: 'callNo', label: 'Call No.' },
    { key: 'po', label: 'PO / Sr.', render: (r) => `${r.poNo || '-'} / ${r.poSr || '-'}` },
    { key: 'vendorCode', label: 'Vendor' },
    { key: 'unitOrPlant', label: 'Unit / Plant' },
    { key: 'callDate', label: 'Call Date', render: (r) => fmtDate(r.callDate) },
    { key: 'ageDays', label: 'Age (days)', align: 'right' },
    { key: 'status', label: 'Current Status' },
  ],
  log: [
    { key: 'runDate', label: 'Run Date' },
    { key: 'product', label: 'Product', render: (r) => PRODUCT_LABEL[r.product] || r.product },
    { key: 'callNo', label: 'Call No.' },
    { key: 'po', label: 'PO / Sr.', render: (r) => `${r.poNo || '-'} / ${r.poSr || '-'}` },
    { key: 'vendorCode', label: 'Vendor' },
    { key: 'callDate', label: 'Call Date', render: (r) => fmtDate(r.callDate) },
    { key: 'ageDays', label: 'Age (days)', align: 'right' },
    { key: 'statusAtCheck', label: 'Status at Check' },
    { key: 'result', label: 'Result', render: (r) => <span className={`pcaw-badge ${r.result === 'WITHDRAWN' ? 'ok' : 'fail'}`}>{r.result}</span> },
    { key: 'message', label: 'Message' },
  ],
};

const exportHeaders = (cols) => cols.map((c) => ({ label: c.label, key: c.key === 'po' ? 'poLabel' : c.key }));

/**
 * Admin → Process Call Auto-Withdraw: preview of the next 00:30 IST run and the log of past runs.
 * Rule: ERC EP / Rail Pad RPP calls not under inspection within 3 days are withdrawn and inventory reinstated.
 */
const ProcessCallAutoWithdraw = () => {
  const [tab, setTab] = useState('preview');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [from, setFrom] = useState(daysAgo(30));
  const [to, setTo] = useState(today());
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState({ key: 'callDate', dir: 'asc' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = tab === 'preview' ? await fetchAutoWithdrawPreview() : await fetchAutoWithdrawLogs({ from, to });
      setRows(Array.isArray(data) ? data : (data?.content || []));
    } catch (e) {
      setRows([]);
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [tab, from, to]);

  useEffect(() => { load(); }, [load]);

  const cols = COLUMNS[tab];
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows
      .map((r) => ({ ...r, poLabel: `${r.poNo || '-'} / ${r.poSr || '-'}` }))
      .filter((r) => !q || [r.callNo, r.poNo, r.vendorCode, r.unitOrPlant, r.status, r.statusAtCheck]
        .some((v) => String(v || '').toLowerCase().includes(q)));
    const dir = sort.dir === 'asc' ? 1 : -1;
    return list.sort((a, b) => {
      const x = a[sort.key]; const y = b[sort.key];
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir;
      return String(x ?? '').localeCompare(String(y ?? '')) * dir;
    });
  }, [rows, search, sort]);

  const kpis = tab === 'preview'
    ? [
      { label: 'To be withdrawn next run', value: rows.length },
      { label: 'ERC Process (EP)', value: rows.filter((r) => r.product === 'ERC').length },
      { label: 'Rail Pad Process (RPP)', value: rows.filter((r) => r.product === 'RAIL_PAD').length },
    ]
    : [
      { label: 'Withdrawn', value: rows.filter((r) => r.result === 'WITHDRAWN').length },
      { label: 'Failed', value: rows.filter((r) => r.result !== 'WITHDRAWN').length },
      { label: 'Total', value: rows.length },
    ];

  const title = tab === 'preview' ? 'Process calls due for auto-withdraw' : `Auto-withdraw log ${from} to ${to}`;
  const file = tab === 'preview' ? 'Process_Call_Auto_Withdraw_Preview' : 'Process_Call_Auto_Withdraw_Log';

  return (
    <div className="pcaw">
      <div className="pcaw-head">
        <div>
          <h2>Process Call Auto-Withdraw</h2>
          <p>ERC EP and Rail Pad RPP calls not under inspection within 3 days of the call date are withdrawn daily at 00:30 IST and their inventory is reinstated. Max 5 pending process calls per unit/plant + PO Sr.</p>
        </div>
        <div className="pcaw-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'preview'} className={tab === 'preview' ? 'active' : ''} onClick={() => setTab('preview')}>Next Run Preview</button>
          <button type="button" role="tab" aria-selected={tab === 'log'} className={tab === 'log' ? 'active' : ''} onClick={() => setTab('log')}>Withdraw Log</button>
        </div>
      </div>

      <div className="pcaw-kpis">
        {kpis.map((k) => (
          <div key={k.label} className="pcaw-kpi"><span>{k.label}</span><strong>{k.value}</strong></div>
        ))}
      </div>

      <div className="pcaw-toolbar">
        {tab === 'log' && (
          <>
            <label>From <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
            <label>To <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
          </>
        )}
        <input className="pcaw-search" type="search" placeholder="Search call, PO, vendor, status…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="pcaw-exports">
          <ExportButton disabled={loading || visible.length === 0} onClick={() => downloadExcel(visible, exportHeaders(cols), file, title)} />
          <ExportPdfButton disabled={loading || visible.length === 0} onClick={() => downloadPdf(visible, exportHeaders(cols), file, title)} />
        </div>
      </div>

      {error && <div className="pcaw-error">{error}</div>}

      <div className="pcaw-table-wrap">
        <table className="pcaw-table">
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c.key} className={c.align === 'right' ? 'r' : ''}
                  onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key && s.dir === 'asc' ? 'desc' : 'asc' }))}>
                  {c.label}{sort.key === c.key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? Array.from({ length: 5 }).map((_, i) => (
              <tr key={i}>{cols.map((c) => <td key={c.key}><span className="pcaw-skel" /></td>)}</tr>
            )) : visible.length === 0 ? (
              <tr><td colSpan={cols.length} className="pcaw-empty">
                {tab === 'preview' ? 'No process call is due for auto-withdraw.' : 'No auto-withdrawn calls in this period.'}
              </td></tr>
            ) : visible.map((r) => (
              <tr key={r.id || `${r.product}-${r.callNo}`}>
                {cols.map((c) => <td key={c.key} className={c.align === 'right' ? 'r' : ''}>{c.render ? c.render(r) : (r[c.key] ?? '-')}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ProcessCallAutoWithdraw;
