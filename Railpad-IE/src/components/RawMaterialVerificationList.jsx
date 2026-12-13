import React, { useCallback, useEffect, useState } from 'react';
import ReactDOM from 'react-dom';
import { railRmService, RM_SUB_TYPES } from '../services/railRmService';

const MAIN_TABS = [
  { id: 'INCOMING', label: 'Incoming' },
  { id: 'CONSUMPTION', label: 'Consumption' },
  { id: 'LEDGER', label: 'Ledger' },
];

const pill = (active) => ({
  padding: '8px 18px', borderRadius: '10px', border: 'none', cursor: 'pointer', fontSize: '13px', fontWeight: 700,
  background: active ? '#0f766e' : '#f1f5f9', color: active ? '#fff' : '#475569'
});

const th = { textAlign: 'left', padding: '12px 14px', fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' };
const td = { padding: '12px 14px', fontSize: '13px', color: '#334155', borderBottom: '1px solid #f1f5f9' };
const fmt = (n) => Number(n || 0).toFixed(2);

const statusStyle = (s) => s === 'VERIFIED' ? { background: '#dcfce7', color: '#166534' }
  : s === 'RETURNED' ? { background: '#fee2e2', color: '#991b1b' } : { background: '#fef9c3', color: '#854d0e' };

/**
 * Process IE: Raw Material verification for one RM category (virgin / carbon / silica / nylon / chemical).
 * Incoming & Consumption entered by Vendor are verified or returned here; Ledger is read-only.
 */
const RawMaterialVerificationList = ({ materialId, loggedInUser, onChanged }) => {
  const [mainTab, setMainTab] = useState('INCOMING');
  const [statusTab, setStatusTab] = useState('PENDING');
  const [subType, setSubType] = useState('');
  const [selected, setSelected] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  // Per-tab cache so switching tabs shows data instantly and never shows another tab's rows.
  const [cache, setCache] = useState({});
  const user = loggedInUser?.userName || 'Process IE';
  const cacheKey = `${materialId}|${mainTab}|${mainTab === 'LEDGER' ? subType : ''}`;
  const cached = cache[cacheKey];
  const loading = cached === undefined;
  const rows = mainTab === 'LEDGER' ? [] : (cached || []);
  const ledger = mainTab === 'LEDGER' ? (cached || []) : [];

  const load = useCallback(async () => {
    const key = cacheKey;
    try {
      const d = mainTab === 'LEDGER'
        ? await railRmService.ledger({ category: materialId, subType })
        : await railRmService.list({ txnType: mainTab, category: materialId });
      setCache(c => ({ ...c, [key]: Array.isArray(d) ? d : [] }));
    } catch (e) {
      console.error(e);
      setCache(c => (c[key] === undefined ? { ...c, [key]: [] } : c));
    }
  }, [cacheKey, mainTab, materialId, subType]);

  useEffect(() => { Promise.resolve().then(load); }, [load]);

  // Prefetch the other tabs of this material in background so switching tabs is instant.
  useEffect(() => {
    const put = (key, d) => setCache(c => (c[key] === undefined ? { ...c, [key]: Array.isArray(d) ? d : [] } : c));
    ['INCOMING', 'CONSUMPTION'].forEach(t => {
      railRmService.list({ txnType: t, category: materialId }).then(d => put(`${materialId}|${t}|`, d)).catch(() => {});
    });
    railRmService.ledger({ category: materialId, subType: '' }).then(d => put(`${materialId}|LEDGER|`, d)).catch(() => {});
  }, [materialId]);

  const pending = rows.filter(r => r.status === 'PENDING');
  const verified = rows.filter(r => r.status === 'VERIFIED');
  const returned = rows.filter(r => r.status === 'RETURNED');
  const displayed = statusTab === 'PENDING' ? pending : statusTab === 'VERIFIED' ? verified : returned;

  const doAction = async (action) => {
    if (action === 'RETURN_TO_VENDOR' && !remarks.trim()) { alert('Remarks are required to return the entry'); return; }
    setBusy(true);
    try {
      await railRmService.action(selected.id, action, remarks, user);
      setSelected(null); setRemarks('');
      await load();
      onChanged && onChanged();
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy(false);
    }
  };

  const isIncoming = mainTab === 'INCOMING';

  const detailRows = (r) => isIncoming ? [
    ['Vendor Code', r.vendorCode], ['Plant', r.plantId], ['Date of Receipt', r.txnDate], ['Grade / Type', r.materialSubType],
    ['Spec (Particle Size / Denier / Sub-type)', r.specValue], ['Source of Supply', r.sourceOfSupply],
    ['Invoice No.', r.invoiceNumber], ['Invoice Date', r.invoiceDate], ['E-way Bill No.', r.ewayBillNumber], ['E-way Bill Date', r.ewayBillDate],
    ['TC No.', r.tcNumber], ['TC Date', r.tcDate], ['Quantity (Kg)', fmt(r.quantity)],
  ] : [
    ['Vendor Code', r.vendorCode], ['Plant', r.plantId], ['Consumption Date', r.txnDate], ['Grade / Type', r.materialSubType],
    ['Used For', r.usedFor], ['Batch / Shift Ref', r.batchRef], ['Quantity (Kg)', fmt(r.quantity)], ['Vendor Remarks', r.remarks],
  ];

  return (
    <div>
      {/* Incoming / Consumption / Ledger */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '18px' }}>
        {MAIN_TABS.map(t => (
          <button key={t.id} style={pill(mainTab === t.id)} onClick={() => { setMainTab(t.id); setStatusTab('PENDING'); }}>{t.label}</button>
        ))}
      </div>

      {mainTab === 'LEDGER' ? (
        <>
          <div style={{ marginBottom: '14px' }}>
            <select value={subType} onChange={e => setSubType(e.target.value)} style={{ width: 'auto', minWidth: '220px', height: '38px', padding: '0 12px', lineHeight: 'normal', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '13px', boxSizing: 'border-box' }}>
              <option value="">All Grades / Types</option>
              {(RM_SUB_TYPES[materialId] || []).map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr>
                {['Date', 'Vendor', 'Grade / Type', 'Type', 'Reference No.', 'Incoming (+)', 'Consumed (−)', 'Running Balance'].map(h => <th key={h} style={th}>{h}</th>)}
              </tr></thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={8} style={{ ...td, textAlign: 'center', color: '#94a3b8' }}>Loading…</td></tr>
                ) : ledger.length === 0 ? (
                  <tr><td colSpan={8} style={{ ...td, textAlign: 'center', color: '#94a3b8' }}>No verified movements yet</td></tr>
                ) : ledger.map(r => (
                  <tr key={r.id}>
                    <td style={td}>{r.date}</td><td style={td}>{r.vendorCode || '—'}</td><td style={td}>{r.subType || '—'}</td><td style={td}>{r.type}</td>
                    <td style={td}>{r.reference || '—'}</td>
                    <td style={{ ...td, color: '#059669', fontWeight: 700 }}>{Number(r.incoming) ? fmt(r.incoming) : '—'}</td>
                    <td style={{ ...td, color: '#d97706', fontWeight: 700 }}>{Number(r.consumed) ? fmt(r.consumed) : '—'}</td>
                    <td style={{ ...td, color: '#2563eb', fontWeight: 800 }}>{fmt(r.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <div style={{ display: 'inline-flex', gap: '6px', background: '#f1f5f9', padding: '4px', borderRadius: '12px', marginBottom: '16px' }}>
            {[['PENDING', 'Pending Verification', pending.length], ['VERIFIED', 'Verified', verified.length], ['RETURNED', 'Returned', returned.length]].map(([id, label, count]) => (
              <button key={id} onClick={() => setStatusTab(id)} style={{
                padding: '8px 16px', border: 'none', borderRadius: '9px', cursor: 'pointer', fontSize: '13px', fontWeight: 700,
                background: statusTab === id ? '#fff' : 'transparent', color: statusTab === id ? '#0f766e' : '#64748b'
              }}>
                {label} <span style={{ marginLeft: 6, background: statusTab === id ? '#0f766e' : '#cbd5e1', color: '#fff', borderRadius: 10, padding: '1px 8px', fontSize: 11 }}>{count}</span>
              </button>
            ))}
          </div>

          <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr>
                {(isIncoming
                  ? ['Date', 'Vendor', 'Plant', 'Grade / Type', 'Invoice No.', 'Quantity (Kg)', 'Status', 'Actions']
                  : ['Date', 'Vendor', 'Plant', 'Grade / Type', 'Used For', 'Quantity (Kg)', 'Status', 'Actions']).map(h => <th key={h} style={th}>{h}</th>)}
              </tr></thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={8} style={{ ...td, textAlign: 'center', color: '#94a3b8' }}>Loading…</td></tr>
                ) : displayed.length === 0 ? (
                  <tr><td colSpan={8} style={{ ...td, textAlign: 'center', color: '#94a3b8' }}>No entries</td></tr>
                ) : displayed.map(r => (
                  <tr key={r.id}>
                    <td style={td}>{r.txnDate}</td><td style={td}>{r.vendorCode || '—'}</td><td style={td}>{r.plantId || '—'}</td>
                    <td style={td}>{r.materialSubType || '—'}</td>
                    <td style={td}>{isIncoming ? r.invoiceNumber : r.usedFor}</td>
                    <td style={{ ...td, fontWeight: 700 }}>{fmt(r.quantity)}</td>
                    <td style={td}><span style={{ ...statusStyle(r.status), padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600 }}>{r.status}</span></td>
                    <td style={td}>
                      <button onClick={() => { setSelected(r); setRemarks(''); }} style={{ background: '#0f766e', color: '#fff', border: 'none', borderRadius: 8, padding: '6px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                        {r.status === 'PENDING' ? 'View / Verify' : 'View'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {selected && ReactDOM.createPortal(
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }}>
          <div style={{ background: '#fff', borderRadius: 16, width: '100%', maxWidth: 640, maxHeight: '90vh', overflowY: 'auto', padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#1e293b' }}>{isIncoming ? 'Incoming' : 'Consumption'} Entry #{selected.id}</h3>
              <button onClick={() => setSelected(null)} style={{ border: 'none', background: 'transparent', fontSize: 22, cursor: 'pointer', color: '#64748b' }}>×</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 18px' }}>
              {detailRows(selected).map(([k, v]) => (
                <div key={k}>
                  <div style={{ fontSize: 11, color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>{k}</div>
                  <div style={{ fontSize: 14, color: '#1e293b', fontWeight: 600 }}>{v || '—'}</div>
                </div>
              ))}
            </div>
            {isIncoming && selected.documentUrl && (
              <button onClick={() => railRmService.openDoc(selected.id).catch(e => alert(e.message))}
                style={{ marginTop: 16, background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', borderRadius: 8, padding: '8px 14px', fontWeight: 700, cursor: 'pointer' }}>
                📄 View Uploaded PDF
              </button>
            )}
            {selected.ieRemarks && (
              <div style={{ marginTop: 16, fontSize: 13, color: '#475569' }}><b>IE Remarks:</b> {selected.ieRemarks} {selected.verifiedBy ? `(${selected.verifiedBy})` : ''}</div>
            )}
            {selected.status === 'PENDING' && (
              <>
                <textarea value={remarks} onChange={e => setRemarks(e.target.value)} placeholder="Remarks (required for Return to Vendor)"
                  style={{ width: '100%', marginTop: 16, minHeight: 70, padding: 10, borderRadius: 8, border: '1px solid #e2e8f0', boxSizing: 'border-box', fontSize: 13 }} />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 14 }}>
                  <button disabled={busy} onClick={() => doAction('RETURN_TO_VENDOR')} style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 8, padding: '9px 18px', fontWeight: 700, cursor: 'pointer' }}>Return to Vendor</button>
                  <button disabled={busy} onClick={() => doAction('VERIFY')} style={{ background: '#0f766e', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 22px', fontWeight: 700, cursor: 'pointer' }}>Verify & Lock</button>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default RawMaterialVerificationList;
