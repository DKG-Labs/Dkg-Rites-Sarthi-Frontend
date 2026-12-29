import React, { useCallback, useEffect, useState } from 'react';
import { listPoCases, getPoCaseDetails, updatePoCaseNo } from '../../services/adminPoCaseService';
import './PoCaseNumberManager.css';

const PAGE_SIZE = 20;

const isBlankCase = (val) => {
  if (!val) return true;
  const s = String(val).trim().toUpperCase();
  return s === '' || s === 'N/A' || s === 'NULL';
};

const fmtDate = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const fmtDateTime = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
};

export default function PoCaseNumberManager({ onNotify }) {
  const notify = (msg, severity = 'info') => onNotify && onNotify(msg, severity);

  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState({ totalPos: 0, assignedCount: 0, missingCount: 0 });
  const [refreshKey, setRefreshKey] = useState(0);

  // Modal state
  const [selectedPo, setSelectedPo] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const [caseNoInput, setCaseNoInput] = useState('');
  const [remarksInput, setRemarksInput] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      setPage(0);
      setQuery(searchInput.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchList = useCallback(async (signal) => {
    setLoading(true);
    try {
      const data = await listPoCases({ q: query, filter, page, size: PAGE_SIZE, signal });
      setItems(data?.items || []);
      setTotal(Number(data?.total || 0));
      setSummary({
        totalPos: Number(data?.summary?.totalPos || 0),
        assignedCount: Number(data?.summary?.assignedCount || 0),
        missingCount: Number(data?.summary?.missingCount || 0),
      });
    } catch (err) {
      if (err.name !== 'AbortError') {
        notify(err.message || 'Failed to load PO list.', 'error');
      }
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filter, page, refreshKey]);

  useEffect(() => {
    const ac = new AbortController();
    fetchList(ac.signal);
    return () => ac.abort();
  }, [fetchList]);

  const openEditModal = async (po) => {
    setSelectedPo(po);
    setCaseNoInput(isBlankCase(po.caseNo) ? '' : String(po.caseNo));
    setRemarksInput('');
    setFormError('');
    setHistory([]);
    setModalLoading(true);
    try {
      const details = await getPoCaseDetails(po.id);
      if (details?.po) {
        setSelectedPo(details.po);
        setCaseNoInput(isBlankCase(details.po.caseNo) ? '' : String(details.po.caseNo));
      }
      setHistory(details?.history || []);
    } catch (err) {
      notify(err.message || 'Could not load PO details.', 'error');
    } finally {
      setModalLoading(false);
    }
  };

  const closeModal = () => {
    if (saving) return;
    setSelectedPo(null);
    setFormError('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selectedPo) return;
    const cleaned = caseNoInput
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && s.toUpperCase() !== 'N/A' && s.toUpperCase() !== 'NULL');

    if (cleaned.length === 0) {
      setFormError('Please enter at least one valid Case Number.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const res = await updatePoCaseNo(selectedPo.id, cleaned.join(','), remarksInput);
      const verb = res?.action === 'ADD' ? 'added' : 'updated';
      notify(
        `Case Number ${verb} for PO ${selectedPo.poNo || selectedPo.poKey} (${res?.itemsUpdated ?? 0} item(s) synced).`,
        'success'
      );
      setSelectedPo(null);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setFormError(err.message || 'Failed to save Case Number.');
    } finally {
      setSaving(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const startIdx = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const endIdx = Math.min(total, (page + 1) * PAGE_SIZE);

  return (
    <div className="pcc-wrap">
      {/* KPI Summary Cards */}
      <div className="pcc-stats">
        <div className="pcc-stat-card accent-blue">
          <div className="pcc-stat-label">Total POs</div>
          <div className="pcc-stat-value">{summary.totalPos.toLocaleString('en-IN')}</div>
          <div className="pcc-stat-sub">All Purchase Orders in system</div>
        </div>
        <div className="pcc-stat-card accent-green">
          <div className="pcc-stat-label">With Case Number</div>
          <div className="pcc-stat-value">{summary.assignedCount.toLocaleString('en-IN')}</div>
          <div className="pcc-stat-sub">Case number assigned</div>
        </div>
        <div className="pcc-stat-card accent-amber">
          <div className="pcc-stat-label">Missing Case Number</div>
          <div className="pcc-stat-value">{summary.missingCount.toLocaleString('en-IN')}</div>
          <div className="pcc-stat-sub">Awaiting case number entry</div>
        </div>
      </div>

      {/* Main Card */}
      <div className="pcc-card">
        <div className="pcc-header">
          <div>
            <h2>PO Case Numbers</h2>
            <p>Search any Purchase Order to add or edit its Case Number(s). Changes sync to PO items and IBS integration.</p>
          </div>
          <button
            type="button"
            className="pcc-btn pcc-btn-secondary"
            onClick={() => setRefreshKey((k) => k + 1)}
            disabled={loading}
          >
            <i className="fa-solid fa-rotate" aria-hidden="true" /> Refresh
          </button>
        </div>

        <div className="pcc-toolbar">
          <input
            type="text"
            className="pcc-search-input"
            placeholder="Search by PO No., L5 PO No., Case No., Vendor Code/Name, or Railway..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <select
            className="pcc-filter-select"
            value={filter}
            onChange={(e) => {
              setPage(0);
              setFilter(e.target.value);
            }}
          >
            <option value="all">All POs</option>
            <option value="missing">Missing Case Number</option>
            <option value="assigned">Has Case Number</option>
          </select>
        </div>

        <div className="pcc-table-wrap">
          <table className="pcc-table">
            <thead>
              <tr>
                <th>PO No.</th>
                <th>Vendor</th>
                <th>Railway / Region</th>
                <th>Item Category</th>
                <th>PO Date</th>
                <th>Items</th>
                <th>Case Number</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="pcc-empty">Loading Purchase Orders...</td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="pcc-empty">No matching Purchase Orders found.</td>
                </tr>
              ) : (
                items.map((po) => {
                  const missing = isBlankCase(po.caseNo);
                  return (
                    <tr key={po.id}>
                      <td>
                        <div className="pcc-po-no">{po.poNo || '—'}</div>
                        {po.l5PoNo && po.l5PoNo !== po.poNo && (
                          <div className="pcc-sub">L5: {po.l5PoNo}</div>
                        )}
                      </td>
                      <td>
                        <div className="pcc-vendor" title={po.vendorDetails || po.firmDetails || ''}>
                          {po.firmDetails || po.vendorDetails || '—'}
                        </div>
                        {po.vendorCode && <div className="pcc-sub">{po.vendorCode}</div>}
                      </td>
                      <td>
                        <div>{po.rlyShortName || po.rlyCd || '—'}</div>
                        {po.regionCode && <div className="pcc-sub">{po.regionCode}</div>}
                      </td>
                      <td>{po.itemCatDescr || '—'}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(po.poDate)}</td>
                      <td>{po.itemCount ?? 0}</td>
                      <td>
                        {missing ? (
                          <span className="pcc-badge missing">Not Assigned</span>
                        ) : (
                          <span className="pcc-badge assigned">{po.caseNo}</span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`pcc-btn ${missing ? 'pcc-btn-add' : 'pcc-btn-edit'}`}
                          onClick={() => openEditModal(po)}
                        >
                          <i className={`fa-solid ${missing ? 'fa-plus' : 'fa-pen-to-square'}`} aria-hidden="true" />
                          {missing ? 'Add Case No.' : 'Edit'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="pcc-pagination">
          <div>
            Showing <strong>{startIdx}</strong>–<strong>{endIdx}</strong> of <strong>{total.toLocaleString('en-IN')}</strong> PO(s)
          </div>
          <div className="pcc-page-btns">
            <button
              type="button"
              className="pcc-btn pcc-btn-secondary"
              disabled={page === 0 || loading}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              Previous
            </button>
            <span>Page {page + 1} of {totalPages}</span>
            <button
              type="button"
              className="pcc-btn pcc-btn-secondary"
              disabled={page + 1 >= totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Case Number Modal */}
      {selectedPo && (
        <div className="pcc-modal-overlay" onClick={closeModal}>
          <div className="pcc-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pcc-modal-head">
              <h3>
                {isBlankCase(selectedPo.caseNo) ? 'Add Case Number' : 'Edit Case Number'}
              </h3>
              <button type="button" className="pcc-modal-close" onClick={closeModal} aria-label="Close">
                ×
              </button>
            </div>

            <form onSubmit={handleSave}>
              <div className="pcc-modal-body">
                <div className="pcc-po-summary">
                  <div className="pcc-po-summary-item">
                    <span>PO Number</span>
                    <strong>{selectedPo.poNo || '—'}</strong>
                  </div>
                  <div className="pcc-po-summary-item">
                    <span>PO Key</span>
                    <strong>{selectedPo.poKey || '—'}</strong>
                  </div>
                  <div className="pcc-po-summary-item">
                    <span>Railway / Region</span>
                    <strong>{selectedPo.rlyShortName || selectedPo.rlyCd || '—'}{selectedPo.regionCode ? ` (${selectedPo.regionCode})` : ''}</strong>
                  </div>
                  <div className="pcc-po-summary-item">
                    <span>Vendor</span>
                    <strong>{selectedPo.firmDetails || selectedPo.vendorDetails || selectedPo.vendorCode || '—'}</strong>
                  </div>
                  <div className="pcc-po-summary-item">
                    <span>Current Case No.</span>
                    <strong>{isBlankCase(selectedPo.caseNo) ? 'Not Assigned' : selectedPo.caseNo}</strong>
                  </div>
                  <div className="pcc-po-summary-item">
                    <span>PO Items Affected</span>
                    <strong>{selectedPo.itemCount ?? 0}</strong>
                  </div>
                </div>

                {formError && <div className="pcc-error">{formError}</div>}

                <div className="pcc-field">
                  <label htmlFor="pcc-case-no-input">Case Number(s) *</label>
                  <input
                    id="pcc-case-no-input"
                    type="text"
                    placeholder="e.g. W26090142 or W26090142, W26090143"
                    value={caseNoInput}
                    onChange={(e) => setCaseNoInput(e.target.value)}
                    disabled={saving}
                    autoFocus
                  />
                  <div className="pcc-hint">
                    For multiple case numbers, separate them with commas. Spaces and duplicate entries are cleaned automatically.
                  </div>
                </div>

                <div className="pcc-field">
                  <label htmlFor="pcc-remarks-input">Remarks (optional)</label>
                  <textarea
                    id="pcc-remarks-input"
                    rows={2}
                    placeholder="Reason for adding or updating the case number..."
                    value={remarksInput}
                    onChange={(e) => setRemarksInput(e.target.value)}
                    disabled={saving}
                    maxLength={1000}
                  />
                </div>

                <div className="pcc-history">
                  <h4>Change History</h4>
                  {modalLoading ? (
                    <div className="pcc-hint">Loading history...</div>
                  ) : history.length === 0 ? (
                    <div className="pcc-hint">No manual changes recorded for this PO yet.</div>
                  ) : (
                    <div className="pcc-history-list">
                      {history.map((h) => (
                        <div key={h.id} className="pcc-history-item">
                          <div className="pcc-history-top">
                            <span className={`pcc-badge ${h.action === 'ADD' ? 'action-add' : 'action-edit'}`}>
                              {h.action}
                            </span>
                            <span className="pcc-history-meta">{fmtDateTime(h.changedAt)}</span>
                          </div>
                          <div>
                            <strong>{h.oldCaseNo || '(none)'}</strong> → <strong>{h.newCaseNo}</strong>
                          </div>
                          {h.remarks && <div className="pcc-sub">Remark: {h.remarks}</div>}
                          <div className="pcc-history-meta">
                            By {h.changedByName || 'Admin'}{h.changedByEmpCode ? ` (${h.changedByEmpCode})` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="pcc-modal-foot">
                <button type="button" className="pcc-btn pcc-btn-secondary" onClick={closeModal} disabled={saving}>
                  Cancel
                </button>
                <button type="submit" className="pcc-btn pcc-btn-primary" disabled={saving || modalLoading}>
                  {saving ? 'Saving...' : isBlankCase(selectedPo.caseNo) ? 'Add Case Number' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
