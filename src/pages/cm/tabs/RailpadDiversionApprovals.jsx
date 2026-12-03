import React, { useCallback, useEffect, useMemo, useState } from 'react';
import railpadDiversionService from '../../../services/railpadDiversionService';

const formatDate = (value) => {
  if (!value) return '—';
  const date = String(value).slice(0, 10);
  const parts = date.split('-');
  return parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : date;
};

const formatQty = (value) => (value == null ? '—' : Number(value).toLocaleString('en-IN', { maximumFractionDigits: 3 }));

const STATUS_META = {
  PENDING_CM_APPROVAL: { label: 'Pending CM', bg: '#fef3c7', color: '#92400e', dot: '#f59e0b' },
  SENT_TO_SBU_HEAD: { label: 'Sent to SBU', bg: '#ede9fe', color: '#5b21b6', dot: '#8b5cf6' },
  PENDING_SBU_APPROVAL: { label: 'Pending SBU', bg: '#ede9fe', color: '#5b21b6', dot: '#8b5cf6' },
  CM_APPROVE_DIVERSION: { label: 'Approved by CM', bg: '#d1fae5', color: '#065f46', dot: '#10b981' },
  SBU_HEAD_APPROVE_DIVERSION: { label: 'Approved by SBU Head', bg: '#d1fae5', color: '#065f46', dot: '#10b981' },
  CM_RETURN_DIVERSION: { label: 'Returned by CM', bg: '#fee2e2', color: '#991b1b', dot: '#ef4444' },
  SBU_HEAD_RETURN_DIVERSION: { label: 'Returned by SBU Head', bg: '#fee2e2', color: '#991b1b', dot: '#ef4444' },
  BASKET_CREATED: { label: 'Approved', bg: '#dbeafe', color: '#1e40af', dot: '#3b82f6' },
  COMPLETED: { label: 'Completed', bg: '#dcfce7', color: '#166534', dot: '#22c55e' },
};

const StatusPill = ({ status }) => {
  const meta = STATUS_META[status] || { label: status || '—', bg: '#f1f5f9', color: '#475569', dot: '#94a3b8' };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 9px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: meta.bg, color: meta.color, whiteSpace: 'nowrap' }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: meta.dot }} />
      {meta.label}
    </span>
  );
};

const StagePill = ({ stage }) => {
  const process = stage === 'PROCESS';
  return (
    <span style={{ padding: '2px 8px', borderRadius: 12, fontSize: 11, fontWeight: 600, background: process ? '#fef9c3' : '#dcfce7', color: process ? '#854d0e' : '#166534' }}>
      {process ? 'Process' : stage === 'FINAL' ? 'Final' : stage || '—'}
    </span>
  );
};

const InfoRow = ({ label, value }) => (
  <div style={{ display: 'grid', gap: 3, minWidth: 0 }}>
    <span style={{ fontSize: 10, color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.05em' }}>{label}</span>
    <span style={{ fontSize: 13, color: '#0f172a', fontWeight: 600, overflowWrap: 'anywhere' }}>{value || '—'}</span>
  </div>
);

const overlayStyle = {
  position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(15,23,42,.48)', display: 'flex',
  alignItems: 'center', justifyContent: 'center', padding: 16,
};
const modalStyle = {
  background: '#fff', borderRadius: 14, width: '100%', maxWidth: 850, maxHeight: '92vh',
  display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 24px 60px rgba(15,23,42,.25)',
};
const primaryButton = (color = '#2563eb', disabled = false) => ({
  border: 'none', borderRadius: 8, padding: '9px 15px', background: disabled ? '#cbd5e1' : color,
  color: '#fff', fontSize: 13, fontWeight: 700, cursor: disabled ? 'not-allowed' : 'pointer',
});
const secondaryButton = {
  border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 13px', background: '#fff',
  color: '#475569', fontSize: 13, fontWeight: 600, cursor: 'pointer',
};

const RailpadDiversionApprovals = ({ mode = 'CM' }) => {
  const isCm = mode === 'CM';
  const [view, setView] = useState('pending');
  const [pendingRows, setPendingRows] = useState([]);
  const [actionedRows, setActionedRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('ALL');
  const [ies, setIes] = useState([]);
  const [details, setDetails] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [ieId, setIeId] = useState('');
  const [remarks, setRemarks] = useState('');
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [pending, actioned] = await Promise.all(isCm
        ? [railpadDiversionService.getCmPending(), railpadDiversionService.getCmActioned()]
        : [railpadDiversionService.getSbuPending(), railpadDiversionService.getSbuActioned()]);
      setPendingRows(Array.isArray(pending) ? pending : []);
      setActionedRows(Array.isArray(actioned) ? actioned : []);
    } catch (error) {
      setLoadError(error.message || 'Could not load diversion requests.');
      setPendingRows([]);
      setActionedRows([]);
    } finally {
      setLoading(false);
    }
  }, [isCm]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    let active = true;
    railpadDiversionService.getRailIes()
      .then((list) => { if (active) setIes(list); })
      .catch(() => { if (active) setIes([]); });
    return () => { active = false; };
  }, []);

  const rows = view === 'pending' ? pendingRows : actionedRows;
  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((request) => {
      const searchable = [
        request.requestNo, request.vendorCode, request.companyName, request.plantName, request.plantId,
        request.sourceIcNo, request.sourceCallNo, request.sourcePoNo, request.sourcePoSrNo,
        request.targetPoNo, request.targetPoSrNo,
      ].some((value) => String(value || '').toLowerCase().includes(query));
      return (!query || searchable) && (stageFilter === 'ALL' || request.stage === stageFilter);
    });
  }, [rows, search, stageFilter]);

  const openAction = (type, request) => {
    setDialog({ type, request });
    setRemarks('');
    setIeId(request.sourceIeUserId ? String(request.sourceIeUserId) : '');
  };

  const openHistory = async (request) => {
    setDialog({ type: 'history', request });
    setHistory([]);
    setHistoryLoading(true);
    try {
      setHistory((await railpadDiversionService.getHistory(request.id)) || []);
    } catch (error) {
      showToast(error.message || 'Failed to load request history.', 'error');
    } finally {
      setHistoryLoading(false);
    }
  };

  const openLetter = async (request) => {
    try {
      const url = await railpadDiversionService.openLetter(request.id);
      window.open(url, '_blank');
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      showToast(error.message || 'Could not open the railway permission letter.', 'error');
    }
  };

  const confirmAction = async () => {
    if (!dialog) return;
    const { type, request } = dialog;
    if (type === 'approve' && !ieId) {
      showToast('Select the IE who will issue the diverted IC.', 'error');
      return;
    }
    if (type === 'return' && !remarks.trim()) {
      showToast('Remarks are required to return this request.', 'error');
      return;
    }
    setSaving(true);
    try {
      if (type === 'approve') {
        await (isCm ? railpadDiversionService.cmApprove : railpadDiversionService.sbuApprove)(request.id, Number(ieId), remarks);
      } else if (type === 'return') {
        await (isCm ? railpadDiversionService.cmReturn : railpadDiversionService.sbuReturn)(request.id, remarks);
      } else if (type === 'forward') {
        await railpadDiversionService.cmSendToSbu(request.id, remarks);
      }
      const actionLabel = type === 'approve' ? 'approved' : type === 'return' ? 'returned to the vendor' : 'forwarded to the SBU Head';
      showToast(`Request ${request.requestNo} ${actionLabel}.`);
      setDialog(null);
      setDetails(null);
      await load();
    } catch (error) {
      showToast(error.message || 'Could not complete the action.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const statCard = (label, value, color, icon) => (
    <div key={label} style={{ background: '#fff', borderRadius: 12, padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 14, flex: 1, minWidth: 175 }}>
      <div style={{ width: 40, height: 40, borderRadius: 10, display: 'grid', placeItems: 'center', color, background: `${color}22`, fontSize: 20, fontWeight: 700 }}>{icon}</div>
      <div><div style={{ color, fontSize: 24, fontWeight: 800 }}>{value}</div><div style={{ color: '#64748b', fontSize: 12, fontWeight: 500 }}>{label}</div></div>
    </div>
  );

  const renderTable = () => {
    if (loading) {
      return <div style={{ padding: 55, textAlign: 'center', color: '#94a3b8' }}>Loading Rail Pad diversion requests…</div>;
    }
    if (loadError) {
      return <div style={{ padding: 40, textAlign: 'center', color: '#b91c1c' }}>{loadError}</div>;
    }
    if (!filteredRows.length) {
      return <div style={{ padding: '58px 20px', textAlign: 'center', color: '#94a3b8' }}>
        <div style={{ fontSize: 30, marginBottom: 8 }}>▤</div>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#64748b' }}>No requests found</div>
        <div style={{ fontSize: 12, marginTop: 5 }}>{view === 'pending' ? 'Rail Pad requests awaiting your action will appear here.' : 'Approved and forwarded requests will appear here.'}</div>
      </div>;
    }
    return (
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', minWidth: 900, borderCollapse: 'collapse', fontSize: 13 }}>
          <thead><tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
            {['Request No.', 'Vendor / Plant', 'Stage', 'Source IC', 'Source PO', 'Target PO', 'Qty', 'Status', 'Date', 'Details'].map((heading) => (
              <th key={heading} style={{ padding: '10px 12px', textAlign: heading === 'Qty' ? 'right' : 'left', color: '#475569', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', whiteSpace: 'nowrap' }}>{heading}</th>
            ))}
          </tr></thead>
          <tbody>{filteredRows.map((request) => (
            <tr key={request.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
              <td style={{ padding: 12, whiteSpace: 'nowrap' }}>
                <button type="button" onClick={() => setDetails(request)} style={{ border: 0, background: 'none', padding: 0, color: '#2563eb', cursor: 'pointer', fontWeight: 700 }}>{request.requestNo}</button>
              </td>
              <td style={{ padding: 12, color: '#0f172a' }}>{request.companyName || request.vendorCode || '—'}<div style={{ color: '#64748b', fontSize: 11 }}>{request.plantName || request.plantId || '—'}</div></td>
              <td style={{ padding: 12 }}><StagePill stage={request.stage} /></td>
              <td style={{ padding: 12, fontFamily: 'Consolas, monospace', color: '#475569', fontSize: 12 }}>{request.sourceIcNo || '—'}</td>
              <td style={{ padding: 12, color: '#475569', whiteSpace: 'nowrap' }}>{request.sourcePoNo || '—'} / {request.sourcePoSrNo || '—'}</td>
              <td style={{ padding: 12, color: '#047857', fontWeight: 600, whiteSpace: 'nowrap' }}>{request.targetPoNo || '—'} / {request.targetPoSrNo || '—'}</td>
              <td style={{ padding: 12, textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap' }}>{formatQty(request.totalDiversionQty)} {request.unitOfMeasurement || ''}</td>
              <td style={{ padding: 12 }}><StatusPill status={request.status} /></td>
              <td style={{ padding: 12, color: '#64748b', whiteSpace: 'nowrap' }}>{formatDate(request.createdDate)}</td>
              <td style={{ padding: 12 }}>
                <button type="button" onClick={() => setDetails(request)} style={{ border: '1px solid #bfdbfe', background: '#eff6ff', borderRadius: 7, padding: '6px 10px', color: '#2563eb', cursor: 'pointer', fontWeight: 600, whiteSpace: 'nowrap' }}>View details</button>
              </td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    );
  };

  const closeDialog = () => { if (!saving) setDialog(null); };
  const actionable = (request) => view === 'pending' && request.status === (isCm ? 'PENDING_CM_APPROVAL' : 'SENT_TO_SBU_HEAD');

  return (
    <div style={{ padding: 20, background: '#f8fafc', borderRadius: 12, color: '#0f172a' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 18 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 21, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 36, height: 36, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10, background: 'linear-gradient(135deg,#3b82f6,#1d4ed8)' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5"><path d="M17 1l4 4-4 4" /><path d="M3 11V9a4 4 0 014-4h14M7 23l-4-4 4-4" /><path d="M21 13v2a4 4 0 01-4 4H3" /></svg>
            </span>
            Material Diversion Approvals
          </h2>
          <p style={{ margin: '5px 0 0 45px', fontSize: 13, color: '#64748b' }}>Review, approve, forward, or return diversion requests.</p>
        </div>
        <button type="button" onClick={load} disabled={loading} style={{ ...secondaryButton, display: 'flex', alignItems: 'center', gap: 7, opacity: loading ? 0.6 : 1 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 11-2.12-9.36L23 10" /></svg>
          Refresh
        </button>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
        {statCard('Approval Pending', pendingRows.length, '#f59e0b', '⏳')}
        {statCard('Approved / Forwarded', actionedRows.length, '#10b981', '✓')}
        {statCard('Total Requests', pendingRows.length + actionedRows.length, '#3b82f6', '📋')}
      </div>

      <div style={{ display: 'flex', background: '#fff', border: '1px solid #e2e8f0', borderBottom: 0, borderRadius: '11px 11px 0 0', overflow: 'hidden' }}>
        {[['pending', 'Approval Pending', pendingRows.length, '#f59e0b'], ['actioned', 'Approved', actionedRows.length, '#10b981']].map(([key, label, count, color]) => (
          <button key={key} type="button" onClick={() => setView(key)} style={{ flex: 1, padding: '12px 16px', border: 0, borderBottom: `3px solid ${view === key ? color : 'transparent'}`, background: view === key ? '#fff' : '#f8fafc', color: view === key ? color : '#94a3b8', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>
            {label} <span style={{ marginLeft: 5, padding: '2px 7px', borderRadius: 12, background: view === key ? `${color}20` : '#e2e8f0', fontSize: 11 }}>{count}</span>
          </button>
        ))}
      </div>

      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '0 0 11px 11px', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '12px 14px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 210 }}>
            <svg style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by Request No, Vendor, IC, PO…" aria-label="Search diversion requests" style={{ width: '100%', boxSizing: 'border-box', padding: '8px 11px 8px 32px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 13 }} />
          </div>
          <select value={stageFilter} onChange={(event) => setStageFilter(event.target.value)} aria-label="Filter by stage" style={{ padding: '8px 11px', border: '1px solid #e2e8f0', borderRadius: 8, background: '#fff', color: '#475569', fontSize: 13 }}>
            <option value="ALL">All Stages</option><option value="PROCESS">Process</option><option value="FINAL">Final</option>
          </select>
          {(search || stageFilter !== 'ALL') && <button type="button" onClick={() => { setSearch(''); setStageFilter('ALL'); }} style={{ ...secondaryButton, padding: '7px 10px', color: '#b91c1c' }}>Clear</button>}
          <span style={{ marginLeft: 'auto', color: '#94a3b8', fontSize: 12, whiteSpace: 'nowrap' }}>Showing {filteredRows.length} of {rows.length}</span>
        </div>
        {renderTable()}
      </div>

      {details && (
        <div style={overlayStyle} role="dialog" aria-modal="true" aria-label={`Diversion request ${details.requestNo}`} onMouseDown={(event) => { if (event.target === event.currentTarget) setDetails(null); }}>
          <section style={modalStyle}>
            <header style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div><h3 style={{ margin: 0, fontSize: 17 }}>Diversion Request · {details.requestNo}</h3><div style={{ marginTop: 5, display: 'flex', gap: 8, alignItems: 'center' }}><StagePill stage={details.stage} /><StatusPill status={details.status} /></div></div>
              <button type="button" aria-label="Close details" onClick={() => setDetails(null)} style={{ ...secondaryButton, padding: '5px 9px' }}>✕</button>
            </header>
            <div style={{ padding: 20, overflowY: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 15, padding: 15, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, marginBottom: 18 }}>
                <InfoRow label="Vendor" value={`${details.companyName || '—'} (${details.vendorCode || '—'})`} />
                <InfoRow label="Plant / RIO" value={`${details.plantName || details.plantId || '—'} / ${details.rioId || '—'}`} />
                <InfoRow label="Diversion Type" value={details.diversionType} />
                <InfoRow label="Source IC" value={details.sourceIcNo} />
                <InfoRow label="Source PO" value={`${details.sourcePoNo || '—'} / ${details.sourcePoSrNo || '—'}`} />
                <InfoRow label="Target PO" value={`${details.targetPoNo || '—'} / ${details.targetPoSrNo || '—'}`} />
                <InfoRow label="Total Diversion Qty" value={`${formatQty(details.totalDiversionQty)} ${details.unitOfMeasurement || ''}`} />
                <InfoRow label="Call Date" value={formatDate(details.callDate)} />
                <InfoRow label="Railway Permission" value={`${details.railwayPermissionNo || '—'} · ${formatDate(details.railwayPermissionDate)}`} />
                <InfoRow label="Created" value={formatDate(details.createdDate)} />
                {details.divertedCallNo && <InfoRow label="Diverted Call" value={details.divertedCallNo} />}
              </div>

              <div style={{ marginBottom: 18, border: '1px solid #e2e8f0', borderRadius: 9, overflow: 'hidden' }}>
                <div style={{ padding: '10px 12px', background: '#f1f5f9', color: '#475569', fontWeight: 700, fontSize: 12, textTransform: 'uppercase' }}>Lot / Batch Allocation</div>
                {(details.items || []).length === 0 ? <div style={{ padding: 14, color: '#94a3b8', fontSize: 13 }}>No allocation details available.</div> : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', minWidth: 650, borderCollapse: 'collapse', fontSize: 12 }}>
                      <thead><tr>{['Lot No.', 'Batch No.', 'Accepted Qty', 'Consumed Qty', 'Available', 'Diversion Qty', 'Remaining'].map((heading, index) => <th key={heading} style={{ padding: '8px 10px', textAlign: index > 1 ? 'right' : 'left', color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{heading}</th>)}</tr></thead>
                      <tbody>{details.items.map((item, index) => (
                        <tr key={item.id || `${item.lotNo}-${item.batchNo}-${index}`} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '8px 10px' }}>{item.lotNo || '—'}</td><td style={{ padding: '8px 10px' }}>{item.batchNo || '—'}</td>
                          {[item.acceptedQty, item.downstreamConsumedQty, item.availableBalanceQty, item.diversionQty, item.remainingBalanceQty].map((qty, qtyIndex) => <td key={qtyIndex} style={{ padding: '8px 10px', textAlign: 'right', fontWeight: qtyIndex === 3 ? 700 : 400, color: qtyIndex === 3 ? '#2563eb' : '#475569' }}>{formatQty(qty)}</td>)}
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
              </div>

              {details.reasonRemarks && <div style={{ padding: 12, marginBottom: 14, borderRadius: 8, background: '#fef9c3', color: '#78350f', fontSize: 13 }}><strong>Reason remarks: </strong>{details.reasonRemarks}</div>}
              {details.vendorRemarks && <div style={{ padding: 12, marginBottom: 14, borderRadius: 8, background: '#f8fafc', color: '#475569', fontSize: 13 }}><strong>Vendor remarks: </strong>{details.vendorRemarks}</div>}
              {details.railwayPermissionDocUrl && <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 12, border: '1px solid #bfdbfe', borderRadius: 8, background: '#eff6ff' }}>
                <span style={{ color: '#1e40af', fontSize: 13, fontWeight: 600 }}>Railway permission letter · {details.railwayPermissionNo || 'Document'}</span>
                <button type="button" onClick={() => openLetter(details)} style={{ ...primaryButton('#2563eb'), whiteSpace: 'nowrap' }}>View document</button>
              </div>}
            </div>
            <footer style={{ padding: '12px 18px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, background: '#f8fafc', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => openHistory(details)} style={secondaryButton}>View history</button>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setDetails(null)} style={secondaryButton}>Close</button>
                {actionable(details) && <>
                  {isCm && <button type="button" onClick={() => openAction('forward', details)} style={primaryButton('#8b5cf6')}>Send to SBU Head</button>}
                  <button type="button" onClick={() => openAction('return', details)} style={primaryButton('#ef4444')}>Return</button>
                  <button type="button" onClick={() => openAction('approve', details)} style={primaryButton('#10b981')}>Approve</button>
                </>}
              </div>
            </footer>
          </section>
        </div>
      )}

      {dialog && (
        <div style={overlayStyle} role="dialog" aria-modal="true" aria-label={dialog.type === 'history' ? 'Request history' : 'Confirm diversion action'} onMouseDown={(event) => { if (event.target === event.currentTarget) closeDialog(); }}>
          <section style={{ ...modalStyle, maxWidth: dialog.type === 'history' ? 620 : 500 }}>
            <header style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>{dialog.type === 'history' ? 'Workflow History' : dialog.type === 'approve' ? 'Approve diversion' : dialog.type === 'return' ? 'Return to vendor' : 'Forward to SBU Head'} · {dialog.request.requestNo}</h3>
            </header>
            <div style={{ padding: 20, overflowY: 'auto' }}>
              {dialog.type === 'history' ? (
                historyLoading ? <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8' }}>Loading history…</div>
                  : history.length === 0 ? <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8' }}>No history records found.</div>
                    : <div style={{ display: 'grid', gap: 12 }}>{history.map((entry) => (
                      <div key={entry.id} style={{ borderLeft: '3px solid #bfdbfe', padding: '3px 0 8px 12px', borderBottom: '1px solid #f1f5f9' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}><strong style={{ fontSize: 13 }}>{entry.action || 'Action'}</strong><span style={{ color: '#94a3b8', fontSize: 12 }}>{formatDate(entry.createdDate)}</span></div>
                        <div style={{ marginTop: 4, color: '#475569', fontSize: 12 }}>{entry.actionUserName || entry.actionUserId || '—'}{entry.actionRole ? ` · ${entry.actionRole}` : ''}</div>
                        <div style={{ marginTop: 3, color: '#64748b', fontSize: 12 }}>{entry.fromStatus || '—'} → {entry.toStatus || '—'}</div>
                        {entry.remarks && <div style={{ marginTop: 6, color: '#475569', fontSize: 12 }}>{entry.remarks}</div>}
                      </div>
                    ))}</div>
              ) : (
                <>
                  {dialog.type === 'approve' && <label style={{ display: 'grid', gap: 6, marginBottom: 14, color: '#475569', fontSize: 13, fontWeight: 600 }}>
                    IE to issue the diverted IC *
                    <select value={ieId} onChange={(event) => setIeId(event.target.value)} style={{ padding: 10, border: '1px solid #cbd5e1', borderRadius: 8, background: '#fff' }}>
                      <option value="">Select Rail Pad IE</option>
                      {ies.map((user) => {
                        const id = user.userId || user.id;
                        return <option key={id} value={String(id)}>{user.fullName || user.userName || user.username}{String(id) === String(dialog.request.sourceIeUserId) ? ' · source IC IE' : ''}{user.roleName ? ` · ${user.roleName}` : ''}</option>;
                      })}
                    </select>
                  </label>}
                  <p style={{ margin: '0 0 12px', color: '#475569', fontSize: 13 }}>
                    {dialog.type === 'approve' ? `Approval creates a diverted ${dialog.request.stage === 'PROCESS' ? 'Process (RPP)' : 'Final (RPF)'} call for ${formatQty(dialog.request.totalDiversionQty)} on PO ${dialog.request.targetPoNo} / ${dialog.request.targetPoSrNo}.`
                      : dialog.type === 'return' ? 'Enter a reason for returning this request to the vendor.'
                        : 'This request will be sent to the SBU Head for review.'}
                  </p>
                  <label style={{ display: 'grid', gap: 6, color: '#475569', fontSize: 13, fontWeight: 600 }}>Remarks {dialog.type === 'return' ? '*' : '(optional)'}
                    <textarea value={remarks} onChange={(event) => setRemarks(event.target.value)} maxLength={1000} rows={3} style={{ padding: 10, border: '1px solid #cbd5e1', borderRadius: 8, resize: 'vertical', font: 'inherit' }} />
                  </label>
                </>
              )}
            </div>
            <footer style={{ padding: '12px 18px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: 8, background: '#f8fafc' }}>
              <button type="button" onClick={closeDialog} disabled={saving} style={secondaryButton}>{dialog.type === 'history' ? 'Close' : 'Cancel'}</button>
              {dialog.type !== 'history' && <button type="button" onClick={confirmAction} disabled={saving} style={primaryButton(dialog.type === 'approve' ? '#10b981' : dialog.type === 'return' ? '#ef4444' : '#8b5cf6', saving)}>{saving ? 'Saving…' : dialog.type === 'approve' ? 'Approve' : dialog.type === 'return' ? 'Return' : 'Forward'}</button>}
            </footer>
          </section>
        </div>
      )}

      {toast && <div role="status" style={{ position: 'fixed', right: 22, top: 22, zIndex: 5000, maxWidth: 'calc(100vw - 44px)', padding: '12px 17px', borderRadius: 9, color: '#fff', background: toast.type === 'error' ? '#dc2626' : '#059669', boxShadow: '0 8px 22px rgba(15,23,42,.2)', fontSize: 13, fontWeight: 600 }}>{toast.message}</div>}
    </div>
  );
};

export default RailpadDiversionApprovals;
