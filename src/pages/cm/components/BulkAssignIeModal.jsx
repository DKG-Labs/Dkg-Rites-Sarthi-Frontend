import React, { useEffect, useMemo, useState } from 'react';
import './BulkAssignIeModal.css';
import {
  bulkAssignCmCalls,
  fetchCmAvailableIes,
  getCallCategoryInfo,
  getCallRioInfo,
} from '../../../services/cmAssignmentService';
import { toDisplayRioName } from '../../../call-desk-module/src/utils/helpers';
import useCallValueConfirm, { isCallValueConfirmMessage } from '../../../call-desk-module/src/hooks/useCallValueConfirm';

const CM_IE_ROLE_LABELS = {
  IE: 'ERC Main IE',
  'ERC IE': 'ERC Main IE',
  'Process IE': 'ERC Process IE',
  'Main IE': 'Sleeper Main IE',
  'Rail Main IE': 'Rail Pad Main IE',
  'Railpad Main IE': 'Rail Pad Main IE',
  'Rail Process IE': 'Rail Pad Process IE',
  'Railpad Process IE': 'Rail Pad Process IE',
};

export const formatIeRolesForModal = (roleName) => {
  if (!roleName) return '';
  return String(roleName)
    .split(',')
    .map((r) => {
      const t = r.trim();
      return CM_IE_ROLE_LABELS[t] || t;
    })
    .filter(Boolean)
    .join(', ');
};

const BulkAssignIeModal = ({
  isOpen,
  selectedCalls = [],
  onClose,
  onRemoveCall,
  onKeepCategory,
  onKeepRio,
  onCompleted,
  eyebrowLabel = 'Controlling Manager • Call Assignment',
}) => {
  const [ies, setIes] = useState([]);
  const [loadingIes, setLoadingIes] = useState(false);
  const [ieLoadError, setIeLoadError] = useState('');
  const { ask: askValueConfirm, dialog: valueConfirmDialog } = useCallValueConfirm();
  const [scopeMode, setScopeMode] = useState('team'); // 'team' | 'all'
  const [ieSearch, setIeSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [resultReport, setResultReport] = useState(null);
  const [showCallsList, setShowCallsList] = useState(true);

  // Deduplicate selected calls by callNumber
  const uniqueCalls = useMemo(() => {
    const map = new Map();
    selectedCalls.forEach((c) => {
      if (c?.callNumber && !map.has(c.callNumber)) {
        map.set(c.callNumber, c);
      }
    });
    return Array.from(map.values());
  }, [selectedCalls]);

  // Group by product + IE role compatibility
  const categoryGroups = useMemo(() => {
    const groups = new Map();
    uniqueCalls.forEach((call) => {
      const cat = getCallCategoryInfo(call);
      if (!groups.has(cat.key)) {
        groups.set(cat.key, { ...cat, calls: [] });
      }
      groups.get(cat.key).calls.push(call);
    });
    return Array.from(groups.values());
  }, [uniqueCalls]);

  const singleCategory = categoryGroups.length === 1 ? categoryGroups[0] : null;
  const singleCategoryKey = singleCategory?.key || '';
  const singleCategoryProduct = singleCategory?.product || '';
  const singleCategoryStage = singleCategory?.stageParam || '';
  const hasMixedCategories = categoryGroups.length > 1;

  // Group by normalized RIO (an IE can only inspect calls in their own RIO)
  const rioGroups = useMemo(() => {
    const groups = new Map();
    uniqueCalls.forEach((call) => {
      const info = getCallRioInfo(call);
      if (!info.code) return;
      if (!groups.has(info.code)) {
        groups.set(info.code, { code: info.code, display: info.display, calls: [] });
      }
      groups.get(info.code).calls.push(call);
    });
    return Array.from(groups.values());
  }, [uniqueCalls]);

  const singleRio = rioGroups.length === 1 ? rioGroups[0] : null;
  const singleRioDisplay = singleRio?.display || '';
  const hasMixedRios = rioGroups.length > 1;
  const hasUnknownRioCalls = useMemo(
    () => uniqueCalls.some((c) => !getCallRioInfo(c).code),
    [uniqueCalls]
  );
  const callNumbersKey = useMemo(
    () => uniqueCalls.map((c) => c.callNumber).filter(Boolean).slice(0, 10).join(','),
    [uniqueCalls]
  );
  const effectiveFetchScopeKey = hasUnknownRioCalls ? `${singleRioDisplay}|${callNumbersKey}` : (singleRioDisplay || callNumbersKey);

  const underInspectionCount = useMemo(
    () =>
      uniqueCalls.filter((c) => {
        const s = `${c.status || ''} ${c.statusLabel || ''}`.toLowerCase();
        return s.includes('under inspection') || s.includes('under_inspection');
      }).length,
    [uniqueCalls]
  );

  // Reset modal internal state on open
  useEffect(() => {
    if (!isOpen) return;
    setSelectedUserId(null);
    setIeSearch('');
    setRemarks('');
    setSubmitError('');
    setResultReport(null);
    setShowCallsList(uniqueCalls.length <= 8);
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch eligible IEs whenever modal opens for a single compatible category and RIO
  useEffect(() => {
    if (!isOpen || !singleCategoryKey || hasMixedRios) {
      setIes([]);
      return;
    }

    let cancelled = false;
    const loadIes = async () => {
      setLoadingIes(true);
      setIeLoadError('');
      try {
        const callSample = (!singleRioDisplay || hasUnknownRioCalls) && callNumbersKey
          ? callNumbersKey.split(',')
          : [];
        const list = await fetchCmAvailableIes({
          product: singleCategoryProduct,
          stage: singleCategoryStage,
          rio: singleRioDisplay || undefined,
          callNumbers: callSample,
          teamOnly: false,
        });
        if (!cancelled) {
          setIes(list);
          const hasTeam = list.some((ie) => ie.underMyTeam);
          setScopeMode(hasTeam ? 'team' : 'all');
          setSelectedUserId(null);
        }
      } catch (err) {
        if (!cancelled) {
          setIes([]);
          setIeLoadError(err.message || 'Failed to load eligible Inspection Engineers.');
        }
      } finally {
        if (!cancelled) setLoadingIes(false);
      }
    };

    loadIes();
    return () => {
      cancelled = true;
    };
  }, [isOpen, singleCategoryKey, singleCategoryProduct, singleCategoryStage, hasMixedRios, singleRioDisplay, hasUnknownRioCalls, callNumbersKey, effectiveFetchScopeKey]);

  const effectiveDisplayRio = useMemo(() => {
    if (singleRioDisplay) return singleRioDisplay;
    const distinct = Array.from(new Set(ies.map((ie) => toDisplayRioName(ie?.rio)).filter(Boolean)));
    return distinct.length === 1 ? distinct[0] : '';
  }, [singleRioDisplay, ies]);

  const teamIes = useMemo(() => ies.filter((ie) => ie.underMyTeam), [ies]);

  const visibleIes = useMemo(() => {
    const base = scopeMode === 'team' && teamIes.length > 0 ? teamIes : ies;
    const q = ieSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter((ie) => {
      const name = String(ie.fullName || '').toLowerCase();
      const code = String(ie.employeeCode || '').toLowerCase();
      const rio = String(ie.rio || '').toLowerCase();
      const role = String(ie.roleName || '').toLowerCase();
      const displayRole = formatIeRolesForModal(ie.roleName).toLowerCase();
      return name.includes(q) || code.includes(q) || rio.includes(q) || role.includes(q) || displayRole.includes(q);
    });
  }, [ies, teamIes, scopeMode, ieSearch]);

  const selectedIe = useMemo(
    () => ies.find((ie) => String(ie.userId) === String(selectedUserId)) || null,
    [ies, selectedUserId]
  );

  if (!isOpen) return null;

  // confirm === true only from the call value dialog (onClick passes the event); onlyCalls = re-send subset
  const handleConfirm = async (confirm, onlyCalls) => {
    if (!singleCategory || hasMixedRios || !selectedIe || uniqueCalls.length === 0) return;
    const overrideConfirmed = confirm === true;
    const calls = Array.isArray(onlyCalls) ? onlyCalls : uniqueCalls;
    setSubmitting(true);
    setSubmitError('');
    try {
      const response = await bulkAssignCmCalls({
        callNumbers: calls.map((c) => c.callNumber),
        callItems: calls,
        targetUserId: selectedIe.userId,
        targetIe: selectedIe,
        remarks: remarks.trim(),
        overrideConfirmed,
      });

      // Call value rule: high-value calls for a non-regular IE need confirmation, then only those are re-sent
      const needConfirm = overrideConfirmed ? [] : (response?.results || [])
        .filter((item) => !item.success && isCallValueConfirmMessage(item.message));
      if (needConfirm.length > 0) {
        const numbers = new Set(needConfirm.map((item) => item.callNumber));
        askValueConfirm(
          needConfirm.map((item) => `${item.callNumber}: ${item.message}`).join('\n'),
          () => handleConfirm(true, calls.filter((c) => numbers.has(c.callNumber)))
        );
      }

      if (response?.failureCount === 0) {
        onCompleted({ response, targetIe: selectedIe, keepOpen: false });
      } else {
        setResultReport(response);
        onCompleted({ response, targetIe: selectedIe, keepOpen: true });
      }
    } catch (err) {
      setSubmitError(err.message || 'Failed to assign selected calls.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="cm-modal-overlay"
      style={{ zIndex: 1300 }}
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      {valueConfirmDialog}
      <div
        className="cm-modal cm-modal-wide cm-bulk-assign-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="cm-bulk-modal-header">
          <div>
            <div className="cm-bulk-modal-eyebrow">{eyebrowLabel}</div>
            <h3 className="cm-modal-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-user-check" style={{ color: '#059669' }} />
              <span>Assign / Reassign Inspection Engineer</span>
              <span className="cm-bulk-count-pill">{uniqueCalls.length} call{uniqueCalls.length === 1 ? '' : 's'}</span>
            </h3>
          </div>
          <button
            type="button"
            className="cm-bulk-close-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Result Summary View (shown on partial failures) */}
        {resultReport ? (
          <div className="cm-bulk-modal-body">
            <div className={`cm-bulk-banner ${resultReport.successCount > 0 ? 'warn' : 'error'}`}>
              <i className={`fa-solid ${resultReport.successCount > 0 ? 'fa-circle-exclamation' : 'fa-triangle-exclamation'}`} />
              <div>
                <strong>
                  {resultReport.successCount} of {resultReport.totalRequested} call(s) assigned to{' '}
                  {resultReport.targetEmployeeCode ? `${resultReport.targetEmployeeCode} - ` : ''}
                  {resultReport.targetIeName}
                </strong>
                <div style={{ fontSize: '12px', marginTop: '2px' }}>
                  {resultReport.failureCount} call(s) could not be updated. Review details below.
                </div>
              </div>
            </div>

            <div className="cm-bulk-results-list">
              {(resultReport.results || []).map((item) => (
                <div
                  key={item.callNumber}
                  className={`cm-bulk-result-row ${item.success ? 'ok' : 'fail'}`}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                    <i className={`fa-solid ${item.success ? 'fa-circle-check' : 'fa-circle-xmark'}`} />
                    <span>{item.callNumber}</span>
                    <span className="cm-bulk-mini-tag">{item.product}</span>
                  </div>
                  <div style={{ fontSize: '12px' }}>
                    {item.success
                      ? `${item.previousIe || 'Unassigned'} → ${item.newIe}`
                      : item.message}
                  </div>
                </div>
              ))}
            </div>

            <div className="cm-modal-actions" style={{ justifyContent: 'flex-end', marginTop: '8px' }}>
              <button
                type="button"
                className="btn btn--primary"
                style={{ padding: '8px 20px', fontSize: '12.5px', fontWeight: 700 }}
                onClick={onClose}
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="cm-bulk-modal-body">
            {uniqueCalls.length === 0 ? (
              <div className="cm-bulk-banner warn">
                <i className="fa-solid fa-info-circle" />
                <span>No eligible calls selected. Select at least one call to assign.</span>
              </div>
            ) : hasMixedCategories ? (
              <div className="cm-bulk-banner warn">
                <i className="fa-solid fa-layer-group" />
                <div style={{ flex: 1 }}>
                  <strong>Mixed Product / Stage Categories Selected</strong>
                  <div style={{ fontSize: '12px', marginTop: '3px', lineHeight: 1.45 }}>
                    Selected calls require different IE roles (for example, ERC Main IE vs Process IE, or Sleeper vs Rail Pad).
                    Keep one category below to assign at one go:
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                    {categoryGroups.map((grp) => (
                      <button
                        key={grp.key}
                        type="button"
                        className="cm-bulk-keep-btn"
                        onClick={() => onKeepCategory && onKeepCategory(grp.key)}
                      >
                        Keep only {grp.label} ({grp.calls.length})
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : hasMixedRios ? (
              <div className="cm-bulk-banner warn">
                <i className="fa-solid fa-location-dot" />
                <div style={{ flex: 1 }}>
                  <strong>Mixed RIOs Selected ({rioGroups.map((g) => g.display).join(', ')})</strong>
                  <div style={{ fontSize: '12px', marginTop: '3px', lineHeight: 1.45 }}>
                    An Inspection Engineer can only be assigned to calls belonging to their mapped RIO.
                    Keep one RIO below to assign at one go:
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                    {rioGroups.map((grp) => (
                      <button
                        key={grp.code}
                        type="button"
                        className="cm-bulk-keep-btn"
                        onClick={() => onKeepRio && onKeepRio(grp.code)}
                      >
                        Keep only {grp.display} ({grp.calls.length})
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* Compatibility Pill + RIO Pill + Under Inspection Notice */}
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span className="cm-bulk-category-badge">
                      <i className="fa-solid fa-cubes" /> {singleCategory.label}
                    </span>
                    {effectiveDisplayRio && (
                      <span className="cm-bulk-category-badge" title="Eligible IEs are filtered strictly to this RIO">
                        <i className="fa-solid fa-location-dot" /> RIO: {effectiveDisplayRio}
                      </span>
                    )}
                    {underInspectionCount > 0 && (
                      <span className="cm-bulk-warn-badge">
                        <i className="fa-solid fa-triangle-exclamation" /> {underInspectionCount} Under Inspection
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="cm-bulk-toggle-list-btn"
                    onClick={() => setShowCallsList((prev) => !prev)}
                  >
                    <i className={`fa-solid ${showCallsList ? 'fa-chevron-up' : 'fa-chevron-down'}`} />
                    <span>{showCallsList ? 'Hide' : 'Review'} Selected Calls ({uniqueCalls.length})</span>
                  </button>
                </div>

                {underInspectionCount > 0 && (
                  <div className="cm-bulk-banner info">
                    <i className="fa-solid fa-circle-info" />
                    <span>
                      {underInspectionCount} selected call(s) are currently <strong>Under Inspection</strong>. Reassigning transfers active inspection responsibility to the newly selected IE.
                    </span>
                  </div>
                )}

                {/* Selected Calls Preview */}
                {showCallsList && (
                  <div className="cm-bulk-selected-table-wrap">
                    <table className="cm-bulk-selected-table">
                      <thead>
                        <tr>
                          <th>Call No</th>
                          <th>Stage</th>
                          <th>Vendor</th>
                          <th>Current IE</th>
                          <th>Status</th>
                          <th style={{ width: '36px', textAlign: 'center' }} />
                        </tr>
                      </thead>
                      <tbody>
                        {uniqueCalls.map((call) => {
                          const stageDisplay = call.stage || call.productStage || '-';
                          const vendorDisplay = call.vendorName || call.vendor?.name || '';
                          const ieDisplay =
                            (call.ieName && call.ieName !== '-' ? call.ieName : '') ||
                            (call.assignedIE && call.assignedIE !== '-' ? call.assignedIE : '');
                          const statusDisplay = call.statusLabel || call.status || call.originalStatus || '-';
                          return (
                            <tr key={call.callNumber}>
                              <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{call.callNumber}</td>
                              <td>{stageDisplay}</td>
                              <td title={vendorDisplay}>{vendorDisplay || '-'}</td>
                              <td>{ieDisplay || <span style={{ color: '#d97706', fontWeight: 600 }}>Unassigned</span>}</td>
                              <td>
                                <span className="cm-bulk-mini-tag">{statusDisplay}</span>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <button
                                  type="button"
                                  className="cm-bulk-remove-row-btn"
                                  title={`Remove ${call.callNumber} from selection`}
                                  onClick={() => onRemoveCall && onRemoveCall(call.callNumber)}
                                >
                                  ✕
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Target IE Picker */}
                <div className="cm-bulk-ie-section">
                  <div className="cm-bulk-ie-header">
                    <label className="cm-filter-label" style={{ margin: 0, fontSize: '12px', color: '#14532d' }}>
                      Select Target {singleCategory.label}{effectiveDisplayRio ? ` (${effectiveDisplayRio} only)` : ''} *
                    </label>
                    <div className="cm-bulk-scope-pills">
                      {teamIes.length > 0 && (
                        <button
                          type="button"
                          className={`cm-bulk-scope-btn ${scopeMode === 'team' ? 'active' : ''}`}
                          onClick={() => setScopeMode('team')}
                        >
                          My Team IEs ({teamIes.length})
                        </button>
                      )}
                      <button
                        type="button"
                        className={`cm-bulk-scope-btn ${scopeMode === 'all' ? 'active' : ''}`}
                        onClick={() => setScopeMode('all')}
                      >
                        All {effectiveDisplayRio || 'Eligible'} IEs ({ies.length})
                      </button>
                    </div>
                  </div>

                  {/* Search IEs */}
                  <div style={{ position: 'relative', marginBottom: '8px' }}>
                    <i
                      className="fa-solid fa-magnifying-glass"
                      style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748b', fontSize: '12px' }}
                    />
                    <input
                      type="text"
                      className="cm-bulk-search-input"
                      placeholder="Search IE by name, employee code, RIO, or role..."
                      value={ieSearch}
                      onChange={(e) => setIeSearch(e.target.value)}
                      disabled={loadingIes || submitting}
                    />
                    {ieSearch && (
                      <i
                        className="fa-solid fa-xmark"
                        onClick={() => setIeSearch('')}
                        style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', cursor: 'pointer', fontSize: '12px' }}
                      />
                    )}
                  </div>

                  {ieLoadError && (
                    <div className="cm-bulk-banner error" style={{ marginBottom: '8px' }}>
                      <i className="fa-solid fa-triangle-exclamation" />
                      <span>{ieLoadError}</span>
                    </div>
                  )}

                  <div className="cm-bulk-ie-list">
                    {loadingIes ? (
                      <div className="cm-bulk-ie-empty">
                        <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '8px' }} />
                        Loading eligible Inspection Engineers...
                      </div>
                    ) : visibleIes.length === 0 ? (
                      <div className="cm-bulk-ie-empty">
                        No matching Inspection Engineers found.
                        {scopeMode === 'team' && ies.length > teamIes.length && (
                          <button
                            type="button"
                            className="cm-bulk-keep-btn"
                            style={{ marginLeft: '10px' }}
                            onClick={() => setScopeMode('all')}
                          >
                            Search All Eligible IEs ({ies.length})
                          </button>
                        )}
                      </div>
                    ) : (
                      visibleIes.map((ie) => {
                        const isPicked = String(ie.userId) === String(selectedUserId);
                        return (
                          <button
                            key={ie.userId}
                            type="button"
                            className={`cm-bulk-ie-option ${isPicked ? 'selected' : ''}`}
                            onClick={() => setSelectedUserId(ie.userId)}
                            disabled={submitting}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                              <span className={`cm-bulk-radio ${isPicked ? 'checked' : ''}`}>
                                {isPicked && <i className="fa-solid fa-check" />}
                              </span>
                              <div style={{ textAlign: 'left', minWidth: 0 }}>
                                <div className="cm-bulk-ie-name">
                                  {ie.employeeCode ? `${ie.employeeCode} - ` : ''}{ie.fullName}
                                </div>
                                <div className="cm-bulk-ie-meta">
                                  <span>{formatIeRolesForModal(ie.roleName) || singleCategory.label}</span>
                                  {ie.rio && <span> • RIO: {ie.rio}</span>}
                                </div>
                              </div>
                            </div>
                            {ie.underMyTeam && (
                              <span className="cm-bulk-team-tag">My Team</span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Remarks */}
                <div className="cm-filter-group">
                  <label className="cm-filter-label" style={{ color: '#14532d' }}>
                    Remarks / Assignment Note (Optional)
                  </label>
                  <textarea
                    className="cm-modal-textarea"
                    style={{ minHeight: '58px' }}
                    placeholder="e.g. Workload balancing / IE on leave / Priority dispatch..."
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    disabled={submitting}
                  />
                </div>

                {submitError && (
                  <div className="cm-bulk-banner error">
                    <i className="fa-solid fa-triangle-exclamation" />
                    <span>{submitError}</span>
                  </div>
                )}
              </>
            )}

            {/* Footer */}
            <div className="cm-modal-actions" style={{ justifyContent: 'flex-end', borderTop: '1px solid #e2e8f0', paddingTop: '12px', marginTop: '4px' }}>
              <button
                type="button"
                className="btn btn--outline"
                style={{ padding: '8px 16px', fontSize: '12px' }}
                onClick={onClose}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn--primary"
                style={{
                  padding: '8px 20px',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  background: '#166534',
                  borderColor: '#166534',
                  color: '#fff',
                  opacity: (!singleCategory || hasMixedRios || !selectedIe || submitting) ? 0.55 : 1,
                  cursor: (!singleCategory || hasMixedRios || !selectedIe || submitting) ? 'not-allowed' : 'pointer',
                }}
                disabled={!singleCategory || hasMixedRios || !selectedIe || submitting}
                onClick={handleConfirm}
              >
                {submitting ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '6px' }} />
                    Assigning {uniqueCalls.length} Call{uniqueCalls.length === 1 ? '' : 's'}...
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-check" style={{ marginRight: '6px' }} />
                    Assign / Reassign ({uniqueCalls.length})
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default BulkAssignIeModal;
