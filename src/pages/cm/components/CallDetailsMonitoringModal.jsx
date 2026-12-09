import React, { useState, useMemo, useEffect, useRef } from 'react';
import { formatDate, downloadCrisPoDocument } from '../../../utils/helpers';
import { isCallEligibleForCmAssign } from '../../../services/cmAssignmentService';

const parseDateMs = (val) => {
  if (!val || val === '-' || val === 'N/A') return null;
  const str = String(val).trim();
  const dmy = str.match(/^(\d{2})[-/](\d{2})[-/](\d{4})/);
  if (dmy) {
    return Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
  }
  const ms = Date.parse(str);
  return Number.isNaN(ms) ? null : ms;
};

const docSortValue = (call) => {
  const parts = [];
  if (call?.docs?.po) parts.push('PO');
  if (call?.docs?.ic) parts.push('IC');
  const annexCount = Number(call?.annexureCount || (call?.docs?.annexure ? 1 : 0));
  if (annexCount > 0) parts.push(`ANNEXURE-${annexCount}`);
  const count = (call?.docs?.po ? 1 : 0) + (call?.docs?.ic ? 1 : 0) + annexCount;
  return { count, names: parts.join(',') };
};

const getStatusBadgeColors = (displayStatus) => {
  const s = String(displayStatus || '').toLowerCase();
  if (s.includes('closure')) {
    return { color: '#6d28d9', bg: '#f5f3ff' };
  }
  if (s.includes('ic') && s.includes('pending')) {
    return { color: '#b91c1c', bg: '#fee2e2' };
  }
  if (s.includes('pending') || s.includes('returned')) {
    return { color: '#d97706', bg: '#fef3c7' };
  }
  if (s.includes('under inspection')) {
    return { color: '#ea580c', bg: '#ffedd5' };
  }
  if (s.includes('cancel') || s.includes('withdraw') || s.includes('reject')) {
    return { color: '#64748b', bg: '#f1f5f9' };
  }
  if (s.includes('completed')) {
    return { color: '#15803d', bg: '#dcfce7' };
  }
  return { color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.1)' };
};

/**
 * Drill-down modal opened when clicking any count in IE wise Call Status.
 * Renders the same interactive Call Monitoring table view (search, sort, pagination,
 * PO download, Documents modal, Call Letter PDF download, and IE assignment).
 */
const CallDetailsMonitoringModal = ({
  popupData,
  onClose,
  isCallOverdue,
  isPendingForClosure,
  downloadingPo,
  setDownloadingPo,
  downloadingCallLetter,
  triggerNotification,
  onOpenDocsModal,
  onDownloadCallLetter,
  onOpenSingleAssign,
  onOpenBulkAssign,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState('callNumber');
  const [sortDirection, setSortDirection] = useState('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedCallNumbers, setSelectedCallNumbers] = useState([]);
  const headerCheckboxRef = useRef(null);

  const calls = useMemo(() => (Array.isArray(popupData?.calls) ? popupData.calls : []), [popupData]);

  // Reset modal table state whenever a new cell/popup is opened
  useEffect(() => {
    setSearchQuery('');
    setSortField('callNumber');
    setSortDirection('asc');
    setCurrentPage(1);
    setSelectedCallNumbers([]);
  }, [popupData?.ieName, popupData?.type, popupData?.calls]);

  const getDisplayStatus = (call) => {
    if (typeof isPendingForClosure === 'function' && isPendingForClosure(call)) {
      return 'Pending for Closure';
    }
    return call?.subStatus ? `${call.status}-${call.subStatus}` : (call?.status || 'Pending');
  };

  const filteredCalls = useMemo(() => {
    if (!searchQuery.trim()) return calls;
    const query = searchQuery.trim().toLowerCase();
    return calls.filter((call) => {
      const displayStatus = getDisplayStatus(call);
      return (
        (call.callNumber || '').toLowerCase().includes(query) ||
        (call.poNumber || '').toLowerCase().includes(query) ||
        (call.vendorName || '').toLowerCase().includes(query) ||
        (call.ieName || '').toLowerCase().includes(query) ||
        (call.cmName || '').toLowerCase().includes(query) ||
        (call.ritesRio || '').toLowerCase().includes(query) ||
        displayStatus.toLowerCase().includes(query)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calls, searchQuery]);

  const sortedCalls = useMemo(() => {
    const compareDates = (d1, d2) => {
      const msA = parseDateMs(d1);
      const msB = parseDateMs(d2);
      if (msA === null && msB === null) return 0;
      if (msA === null) return 1;
      if (msB === null) return -1;
      return sortDirection === 'asc' ? msA - msB : msB - msA;
    };

    const compareStrings = (s1, s2) => {
      const strA = String(s1 ?? '').trim();
      const strB = String(s2 ?? '').trim();
      if (!strA && !strB) return 0;
      if (!strA) return 1;
      if (!strB) return -1;
      return sortDirection === 'asc'
        ? strA.localeCompare(strB, undefined, { numeric: true, sensitivity: 'base' })
        : strB.localeCompare(strA, undefined, { numeric: true, sensitivity: 'base' });
    };

    const sorted = [...filteredCalls];
    sorted.sort((a, b) => {
      if (sortField === 'dpDate') {
        const primary = compareDates(a.dpDate, b.dpDate);
        return primary !== 0 ? primary : compareDates(a.extDpDate, b.extDpDate);
      }
      if (sortField === 'desiredInspectionDate') {
        const primary = compareDates(a.desiredInspectionDate, b.desiredInspectionDate);
        return primary !== 0 ? primary : compareDates(a.callDate, b.callDate);
      }
      if (sortField === 'callDate') {
        return compareDates(a.callDate, b.callDate);
      }
      if (sortField === 'status') {
        return compareStrings(getDisplayStatus(a), getDisplayStatus(b));
      }
      if (sortField === 'documents') {
        const docA = docSortValue(a);
        const docB = docSortValue(b);
        if (docA.count !== docB.count) {
          return sortDirection === 'asc' ? docA.count - docB.count : docB.count - docA.count;
        }
        const byNames = compareStrings(docA.names, docB.names);
        return byNames !== 0 ? byNames : compareStrings(a.callNumber, b.callNumber);
      }
      return compareStrings(a[sortField], b[sortField]);
    });
    return sorted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredCalls, sortField, sortDirection]);

  const totalPages = Math.ceil(sortedCalls.length / pageSize) || 1;
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const paginatedCalls = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedCalls.slice(start, start + pageSize);
  }, [sortedCalls, currentPage, pageSize]);

  const callsByNumberMap = useMemo(() => {
    const map = new Map();
    calls.forEach((c) => {
      if (c?.callNumber) map.set(c.callNumber, c);
    });
    return map;
  }, [calls]);

  // Keep selectedCallNumbers scoped to calls currently in this modal
  const selectedCallObjects = useMemo(
    () => selectedCallNumbers.map((no) => callsByNumberMap.get(no)).filter(Boolean),
    [selectedCallNumbers, callsByNumberMap]
  );

  const eligibleFilteredCalls = useMemo(() => {
    const seen = new Set();
    const out = [];
    sortedCalls.forEach((c) => {
      if (c?.callNumber && !seen.has(c.callNumber) && isCallEligibleForCmAssign(c)) {
        seen.add(c.callNumber);
        out.push(c);
      }
    });
    return out;
  }, [sortedCalls]);

  const eligiblePageCalls = useMemo(() => {
    const seen = new Set();
    const out = [];
    paginatedCalls.forEach((c) => {
      if (c?.callNumber && !seen.has(c.callNumber) && isCallEligibleForCmAssign(c)) {
        seen.add(c.callNumber);
        out.push(c);
      }
    });
    return out;
  }, [paginatedCalls]);

  const areAllPageEligibleSelected =
    eligiblePageCalls.length > 0 && eligiblePageCalls.every((c) => selectedCallNumbers.includes(c.callNumber));
  const areSomePageEligibleSelected =
    eligiblePageCalls.some((c) => selectedCallNumbers.includes(c.callNumber)) && !areAllPageEligibleSelected;

  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = areSomePageEligibleSelected;
    }
  }, [areSomePageEligibleSelected]);

  if (!popupData) return null;

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  const renderSortIcon = (field) => {
    if (sortField !== field) {
      return <span style={{ opacity: 0.45, marginLeft: '5px', fontSize: '11px' }}>↕</span>;
    }
    return (
      <span style={{ marginLeft: '5px', color: '#86efac', fontSize: '11px' }}>
        {sortDirection === 'asc' ? '▲' : '▼'}
      </span>
    );
  };

  const toggleCallSelection = (callNumber) => {
    if (!callNumber) return;
    setSelectedCallNumbers((prev) =>
      prev.includes(callNumber) ? prev.filter((n) => n !== callNumber) : [...prev, callNumber]
    );
  };

  const toggleSelectAllPageCalls = () => {
    const pageNos = eligiblePageCalls.map((c) => c.callNumber);
    if (pageNos.length === 0) return;
    setSelectedCallNumbers((prev) =>
      areAllPageEligibleSelected
        ? prev.filter((n) => !pageNos.includes(n))
        : Array.from(new Set([...prev, ...pageNos]))
    );
  };

  const selectAllFilteredEligibleCalls = () => {
    const allNos = eligibleFilteredCalls.map((c) => c.callNumber);
    setSelectedCallNumbers((prev) => Array.from(new Set([...prev, ...allNos])));
  };

  return (
    <div className="cm-modal-overlay" style={{ zIndex: 1100 }} onClick={onClose}>
      <div
        className="cm-modal cm-modal-call-monitoring"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid #d1fae5',
            paddingBottom: '12px',
            flexShrink: 0,
          }}
        >
          <div className="cm-modal-title" style={{ fontSize: '15px', fontWeight: 'bold', color: '#14532d', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-phone" style={{ color: '#166534' }} />
            <span>
              {popupData.type} Calls — {popupData.ieName} ({calls.length})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              background: 'transparent',
              border: 'none',
              fontSize: '24px',
              color: '#64748b',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 4px',
              lineHeight: 1,
            }}
          >
            &times;
          </button>
        </div>

        {/* Call Monitoring View Body */}
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
          <section className="cm-list-card" style={{ margin: 0, boxShadow: 'none', border: '1px solid #d1fae5' }}>
            <div className="cm-list-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div className="cm-list-info">
                <h3 style={{ fontSize: '14px', fontWeight: 'bold', color: '#166534', margin: 0 }}>
                  Inspection Calls Details List
                  <span style={{ fontSize: '12px', fontWeight: 'normal', color: '#4b6b4b', marginLeft: '8px' }}>
                    ({popupData.type})
                  </span>
                </h3>
                <span className="cm-list-count-badge">
                  {sortedCalls.length} of {calls.length} entries
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {selectedCallObjects.length === 0 && eligibleFilteredCalls.length > 0 && typeof onOpenBulkAssign === 'function' && (
                  <button
                    type="button"
                    className="cm-bulk-toolbar-link"
                    onClick={toggleSelectAllPageCalls}
                    title="Select all eligible calls on this page for assignment / reassignment"
                  >
                    <i className="fa-regular fa-square-check" style={{ marginRight: '5px', color: '#166534' }} />
                    Select Page ({eligiblePageCalls.length})
                  </button>
                )}
                <div style={{ position: 'relative', width: '300px' }}>
                  <i
                    className="fa-solid fa-magnifying-glass"
                    style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#166534', fontSize: '13px', opacity: 0.7 }}
                  />
                  <input
                    type="text"
                    placeholder="Search in table..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    style={{
                      width: '100%',
                      padding: '8px 28px 8px 32px',
                      borderRadius: '6px',
                      border: '1px solid #bbf7d0',
                      background: '#fff',
                      fontSize: '13px',
                      color: '#1a2e1a',
                      outline: 'none',
                      fontFamily: 'inherit',
                    }}
                  />
                  {searchQuery && (
                    <i
                      className="fa-solid fa-xmark"
                      onClick={() => {
                        setSearchQuery('');
                        setCurrentPage(1);
                      }}
                      style={{ position: 'absolute', right: '11px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: '13px', cursor: 'pointer' }}
                    />
                  )}
                </div>
              </div>
            </div>

            {selectedCallObjects.length > 0 && typeof onOpenBulkAssign === 'function' && (
              <div className="cm-bulk-toolbar">
                <div className="cm-bulk-toolbar-left">
                  <span className="cm-bulk-selected-badge">
                    <i className="fa-solid fa-check-double" />
                    {selectedCallObjects.length} call{selectedCallObjects.length === 1 ? '' : 's'} selected
                  </span>
                  {eligibleFilteredCalls.length > eligiblePageCalls.length && selectedCallObjects.length < eligibleFilteredCalls.length && (
                    <button
                      type="button"
                      className="cm-bulk-toolbar-link"
                      onClick={selectAllFilteredEligibleCalls}
                    >
                      Select all {eligibleFilteredCalls.length} filtered eligible calls
                    </button>
                  )}
                  <button
                    type="button"
                    className="cm-bulk-toolbar-link"
                    onClick={() => setSelectedCallNumbers([])}
                  >
                    Clear selection
                  </button>
                </div>
                <div className="cm-bulk-toolbar-right">
                  <button
                    type="button"
                    className="cm-bulk-assign-cta"
                    onClick={() => onOpenBulkAssign(selectedCallObjects)}
                  >
                    <i className="fa-solid fa-user-pen" />
                    <span>Assign / Reassign IE ({selectedCallObjects.length})</span>
                  </button>
                </div>
              </div>
            )}

            <div className="cm-table-wrapper" style={{ maxHeight: '55vh', overflowY: 'auto' }}>
              <table className="cm-table">
                <thead>
                  <tr>
                    <th className="cm-checkbox-col" title="Select eligible calls on this page">
                      <input
                        ref={headerCheckboxRef}
                        type="checkbox"
                        className="cm-row-checkbox"
                        checked={areAllPageEligibleSelected}
                        disabled={eligiblePageCalls.length === 0}
                        onChange={toggleSelectAllPageCalls}
                        aria-label="Select all eligible calls on page"
                      />
                    </th>
                    <th className="sortable" style={{ whiteSpace: 'nowrap' }} onClick={() => handleSort('callNumber')}>
                      Call Number {renderSortIcon('callNumber')}
                    </th>
                    <th className="sortable" onClick={() => handleSort('poNumber')}>
                      PO Number {renderSortIcon('poNumber')}
                    </th>
                    <th className="sortable" style={{ minWidth: '130px' }} onClick={() => handleSort('dpDate')}>
                      DP Date &amp; Ext. DP Date {renderSortIcon('dpDate')}
                    </th>
                    <th className="sortable" onClick={() => handleSort('vendorName')}>
                      Vendor Name {renderSortIcon('vendorName')}
                    </th>
                    <th className="sortable" style={{ minWidth: '140px' }} onClick={() => handleSort('desiredInspectionDate')}>
                      Desired Inspection Date &amp; Call Date {renderSortIcon('desiredInspectionDate')}
                    </th>
                    <th className="sortable" onClick={() => handleSort('ieName')}>
                      IE Name {renderSortIcon('ieName')}
                    </th>
                    <th className="sortable" onClick={() => handleSort('cmName')}>
                      CM Name {renderSortIcon('cmName')}
                    </th>
                    <th className="sortable" onClick={() => handleSort('status')}>
                      Status {renderSortIcon('status')}
                    </th>
                    <th className="sortable" onClick={() => handleSort('documents')}>
                      Documents {renderSortIcon('documents')}
                    </th>
                    <th style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                      Call Letter
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedCalls.length > 0 ? (
                    paginatedCalls.flatMap((call) => {
                      const ies = call.ieName ? call.ieName.split(',').map((ie) => ie.trim()).filter(Boolean) : ['Unassigned'];
                      const isEligibleForAssign = isCallEligibleForCmAssign(call);
                      const isRowSelected = isEligibleForAssign && selectedCallNumbers.includes(call.callNumber);
                      const displayStatus = getDisplayStatus(call);
                      const { color: statusColor, bg: statusBg } = getStatusBadgeColors(displayStatus);
                      const overdueFlag = typeof isCallOverdue === 'function' ? isCallOverdue(call) : false;

                      return ies.map((singleIeName, ieIndex) => (
                        <tr
                          key={`${call.id || call.callNumber}-${ieIndex}`}
                          className={isRowSelected ? 'cm-row-selected' : ''}
                          style={{ background: overdueFlag ? '#fef2f2' : '' }}
                        >
                          <td className="cm-checkbox-col">
                            <input
                              type="checkbox"
                              className="cm-row-checkbox"
                              checked={isRowSelected}
                              disabled={!isEligibleForAssign}
                              title={
                                !isEligibleForAssign
                                  ? `Cannot assign/reassign calls in "${displayStatus}" status`
                                  : isRowSelected
                                    ? `Deselect ${call.callNumber}`
                                    : `Select ${call.callNumber} for assignment / reassignment`
                              }
                              onChange={() => toggleCallSelection(call.callNumber)}
                              aria-label={`Select call ${call.callNumber}`}
                            />
                          </td>

                          <td style={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                            {call.callNumber}
                            {overdueFlag && (
                              <span style={{ color: '#ef4444', marginLeft: '4px' }} title="Overdue Warning">
                                ⚠️
                              </span>
                            )}
                          </td>

                          <td className="wrap-cell">
                            <button
                              type="button"
                              className="cm-table-link"
                              style={{
                                background: 'none',
                                border: 'none',
                                color: '#2563eb',
                                textDecoration: 'underline',
                                cursor: 'pointer',
                                padding: 0,
                                font: 'inherit',
                                textAlign: 'left',
                                fontWeight: '600',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                              }}
                              disabled={downloadingPo === call.poNumber}
                              title="Click to download PO document"
                              onClick={(e) => {
                                e.preventDefault();
                                downloadCrisPoDocument(
                                  call.poNumber,
                                  call.pdfPath,
                                  setDownloadingPo,
                                  triggerNotification
                                );
                              }}
                            >
                              {call.poNumber}
                              {downloadingPo === call.poNumber && (
                                <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '11px', color: '#2563eb' }} />
                              )}
                            </button>
                          </td>

                          <td className="wrap-cell cm-stacked-date-cell">
                            <div>{formatDate(call.dpDate)}</div>
                            {call.extDpDate && <div style={{ fontSize: '11px', color: '#4b6b4b' }}>({formatDate(call.extDpDate)})</div>}
                          </td>

                          <td className="vendor-cell">{call.vendorName}</td>

                          <td className="wrap-cell cm-stacked-date-cell">
                            <div>{formatDate(call.desiredInspectionDate)}</div>
                            {call.callDate && <div style={{ fontSize: '11px', color: '#4b6b4b' }}>({formatDate(call.callDate)})</div>}
                          </td>

                          <td className="wrap-cell">
                            <span>{singleIeName}</span>
                            {isEligibleForAssign && ieIndex === 0 && typeof onOpenSingleAssign === 'function' && (
                              <button
                                type="button"
                                className="cm-inline-reassign-btn"
                                title={`Assign / Reassign IE for ${call.callNumber}`}
                                onClick={() => onOpenSingleAssign(call)}
                              >
                                <i className="fa-solid fa-user-pen" />
                              </button>
                            )}
                          </td>

                          <td className="wrap-cell">{call.cmName}</td>

                          <td>
                            <span
                              className="cm-status-badge"
                              style={{ color: statusColor, background: statusBg, border: `1px solid ${statusColor}` }}
                            >
                              {displayStatus}
                            </span>
                          </td>

                          <td>
                            {(() => {
                              const hasPo = Boolean(call.docs?.po);
                              const hasIc = Boolean(call.docs?.ic);
                              const annexCount = Number(call.annexureCount || 0);
                              const totalDocs = (hasPo ? 1 : 0) + (hasIc ? 1 : 0) + annexCount;
                              return (
                                <div
                                  className="cm-doc-download-bar"
                                  style={{ flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                                >
                                  <button
                                    type="button"
                                    className="cm-doc-link"
                                    title={totalDocs > 0 ? `View / Download ${totalDocs} document(s)` : 'View Call Documents'}
                                    onClick={() => onOpenDocsModal(call)}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      gap: '4px',
                                      height: '24px',
                                      padding: '0 8px',
                                      fontSize: '11px',
                                      fontWeight: 'bold',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    <i className="fa-solid fa-download" />
                                    <span>{totalDocs > 0 ? `(${totalDocs})` : 'Docs'}</span>
                                  </button>
                                  {totalDocs > 0 && (
                                    <div style={{ display: 'flex', gap: '3px', flexWrap: 'wrap', justifyContent: 'center' }}>
                                      {hasPo && (
                                        <span style={{ fontSize: '9px', padding: '1px 4px', borderRadius: '4px', background: '#dbeafe', color: '#1e40af', fontWeight: 600 }}>PO</span>
                                      )}
                                      {hasIc && (
                                        <span style={{ fontSize: '9px', padding: '1px 4px', borderRadius: '4px', background: '#dcfce7', color: '#166534', fontWeight: 600 }}>IC</span>
                                      )}
                                      {annexCount > 0 && (
                                        <span style={{ fontSize: '9px', padding: '1px 4px', borderRadius: '4px', background: '#fef3c7', color: '#92400e', fontWeight: 600 }}>Anx {annexCount}</span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </td>

                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              className="cm-doc-link"
                              disabled={!call.callNumber || downloadingCallLetter === call.callNumber}
                              title={call.callNumber ? `Download Call Letter PDF for ${call.callNumber}` : 'Call number unavailable'}
                              onClick={() => onDownloadCallLetter(call)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '4px',
                                height: '24px',
                                padding: '0 8px',
                                fontSize: '11px',
                                fontWeight: 'bold',
                                cursor: (!call.callNumber || downloadingCallLetter === call.callNumber) ? 'not-allowed' : 'pointer',
                                opacity: downloadingCallLetter === call.callNumber ? 0.7 : 1,
                              }}
                            >
                              <i className={`fa-solid ${downloadingCallLetter === call.callNumber ? 'fa-spinner fa-spin' : 'fa-file-arrow-down'}`} />
                              <span>{downloadingCallLetter === call.callNumber ? 'Generating...' : 'Download'}</span>
                            </button>
                          </td>
                        </tr>
                      ));
                    })
                  ) : (
                    <tr>
                      <td colSpan="11">
                        <div className="cm-empty-state">
                          <i className="cm-empty-icon fa-solid fa-folder-open" />
                          <h4>No matching inspection calls found</h4>
                          <p>Try clearing search or checking a different category.</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="cm-pagination">
              <div className="cm-pagination-info">
                Showing <b>{paginatedCalls.length > 0 ? (currentPage - 1) * pageSize + 1 : 0}</b> to <b>{Math.min(currentPage * pageSize, sortedCalls.length)}</b> of <b>{sortedCalls.length}</b> inspection calls
              </div>
              <div className="cm-pagination-controls">
                <span style={{ marginRight: '12px' }}>Rows per page:</span>
                <select
                  value={pageSize}
                  className="cm-filter-select"
                  style={{ width: '76px', padding: '4px 8px', border: '1px solid #d1fae5', background: '#f0fdf4', borderRadius: '6px' }}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                >
                  <option value="5">5</option>
                  <option value="10">10</option>
                  <option value="25">25</option>
                  <option value="50">50</option>
                  <option value="100">100</option>
                </select>
                <button
                  type="button"
                  className="cm-pagination-btn"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                >
                  ◀ Prev
                </button>
                <span className="cm-pagination-page">Page {currentPage} of {totalPages}</span>
                <button
                  type="button"
                  className="cm-pagination-btn"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                >
                  Next ▶
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div
          className="cm-modal-actions"
          style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '12px', borderTop: '1px solid #f0fdf4', paddingTop: '12px', flexShrink: 0 }}
        >
          <button
            type="button"
            className="btn btn--primary"
            style={{ padding: '8px 20px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer', borderRadius: '8px' }}
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default CallDetailsMonitoringModal;
