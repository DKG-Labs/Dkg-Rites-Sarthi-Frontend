import React, { useState, useEffect, useMemo, useRef } from 'react';
import DataTable from './DataTable';
import StatusBadge from './StatusBadge';
import Notification from './Notification';
import HeatLotDetailsSection from './HeatLotDetailsSection';
import { getProductTypeDisplayName, formatDate } from '../utils/helpers';
import CallsFilterSection from './common/CallsFilterSection';
import { getDetailedStatus } from '../utils/statusMapper';
import { viewSignedCertificate } from '../services/certificateService';
import { fetchClosedCallsForIC, getCurrentUserId } from '../services/workflowApiService';
import AnnexureLoader from './annexures/AnnexureLoader';
import AnnexureUploadModal from './AnnexureUploadModal';
import CorrectionSlipModal from './CorrectionSlipModal';
import CorrectionSlipListModal from './CorrectionSlipListModal';
import Modal from './Modal';
import {
  fetchCorrectionSlipDocuments,
  downloadAllCorrectionSlips,
  downloadMergedIcAndCorrectionSlip
} from '../services/correctionSlipService';
import { downloadOrNotifyCaseLetter } from '../services/caseLetterService';
import axios from 'axios';
import { getAuthHeaders, getStoredUser } from '../services/authService';
import { API_BASE_URL } from '../services/apiConfig';
import { generateCallLetterPDF } from '../call-desk-module/src/utils/generateCallLetterPDF';
import { fetchCallLetterDetails } from '../call-desk-module/src/services/callLetterApi';
import FileDownloadRoundedIcon from '@mui/icons-material/FileDownloadRounded';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import AttachmentRoundedIcon from '@mui/icons-material/AttachmentRounded';
import EditNoteRoundedIcon from '@mui/icons-material/EditNoteRounded';
import PictureAsPdfRoundedIcon from '@mui/icons-material/PictureAsPdfRounded';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import { getCaseRioMismatch, CaseRioLockedAction } from '../utils/caseRioCheck';

const ClosedCallsTab = ({ setSelectedCall, setCurrentPage }) => {
  const [showFilters, setShowFilters] = useState(false);
  const [filterSearch, setFilterSearch] = useState('');
  const [globalSearchTerm, setGlobalSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Call Number');
  const [notificationMessage, setNotificationMessage] = useState('');
  const [notificationType, setNotificationType] = useState('error');
  const [uploadAnnexureModal, setUploadAnnexureModal] = useState({ isOpen: false, call: null });
  const [filters, setFilters] = useState({
    productTypes: [],
    vendors: [],
    dateFrom: '',
    dateTo: '',
    poNumbers: [],
    stage: '',
    callNumbers: []
  });

  const [closedCalls, setClosedCalls] = useState([]);
  const [isLoadingCalls, setIsLoadingCalls] = useState(true);
  const [selectedIbsDetail, setSelectedIbsDetail] = useState(null);
  const [selectedActionCall, setSelectedActionCall] = useState(null);
  const [correctionSlipModalCall, setCorrectionSlipModalCall] = useState(null);
  const [slipListModalCall, setSlipListModalCall] = useState(null);
  const [isCorrectionSlipViewOnly, setIsCorrectionSlipViewOnly] = useState(false);
  const [slipDocsMap, setSlipDocsMap] = useState({});
  const [slipDownloadState, setSlipDownloadState] = useState({});
  const [mergedDownloadState, setMergedDownloadState] = useState({});
  const [pdfLoading, setPdfLoading] = useState(false);
  const [tcPdfLoading, setTcPdfLoading] = useState(false);
  const [downloadingCaseLetterCall, setDownloadingCaseLetterCall] = useState(null);

  const hasFetchedRef = useRef(false);

  useEffect(() => {
    const loadCalls = async () => {
      if (hasFetchedRef.current) return;
      try {
        setIsLoadingCalls(true);
        const userId = getCurrentUserId();
        if (!userId) {
          setClosedCalls([]);
          return;
        }
        const fetched = await fetchClosedCallsForIC(userId);
        setClosedCalls(fetched);
      } catch (err) {
        console.error('Error fetching closed calls:', err);
        setNotificationType('error');
        setNotificationMessage('Failed to load closed calls from server.');
      } finally {
        setIsLoadingCalls(false);
        hasFetchedRef.current = true;
      }
    };
    loadCalls();
  }, []);

  // Check correction slip existence on-demand only when a specific call's action modal is opened
  useEffect(() => {
    if (!selectedActionCall) return;
    const callNo = selectedActionCall.call_no || selectedActionCall.callNumber || selectedActionCall.requestId || '';
    if (!callNo || slipDocsMap[callNo] !== undefined) return;

    fetchCorrectionSlipDocuments(callNo).then(docs => {
      const list = Array.isArray(docs) ? docs : [];
      setSlipDocsMap(prev => ({ ...prev, [callNo]: list }));
    }).catch(() => { });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedActionCall]);

  // Apply filters to data
  const filteredCalls = useMemo(() => {
    let result = [...closedCalls];

    if (filters.productTypes.length > 0) {
      result = result.filter(call => filters.productTypes.includes(call.product_type));
    }
    if (filters.vendors.length > 0) {
      result = result.filter(call => filters.vendors.includes(call.vendor_name));
    }
    if (filters.dateFrom) {
      result = result.filter(call => new Date(call.requested_date) >= new Date(filters.dateFrom));
    }
    if (filters.dateTo) {
      result = result.filter(call => new Date(call.requested_date) <= new Date(filters.dateTo));
    }
    if (filters.poNumbers.length > 0) {
      result = result.filter(call => filters.poNumbers.includes(call.po_no));
    }
    if (filters.stage) {
      result = result.filter(call => call.stage === filters.stage);
    }
    if (filters.callNumbers.length > 0) {
      result = result.filter(call => filters.callNumbers.includes(call.call_no));
    }

    if (globalSearchTerm) {
      const lowerSearch = globalSearchTerm.toLowerCase();
      result = result.filter(call =>
        (call.call_no && call.call_no.toLowerCase().includes(lowerSearch)) ||
        (call.po_no && call.po_no.toLowerCase().includes(lowerSearch)) ||
        (call.vendor_name && call.vendor_name.toLowerCase().includes(lowerSearch))
      );
    }

    return result;
  }, [closedCalls, filters, globalSearchTerm]);

  const handleDownloadCorrectionSlips = async (currentCall, docs) => {
    if (!currentCall) return;
    const totalCount = (Array.isArray(docs) && docs.length > 0) ? docs.length : 1;
    setSlipDownloadState(prev => ({
      ...prev,
      [currentCall]: { status: 'downloading', current: 1, total: totalCount }
    }));

    try {
      await downloadAllCorrectionSlips(currentCall, docs, ({ current, total }) => {
        setSlipDownloadState(prev => ({
          ...prev,
          [currentCall]: { status: 'downloading', current, total }
        }));
      });

      setSlipDownloadState(prev => ({
        ...prev,
        [currentCall]: { status: 'completed', current: totalCount, total: totalCount }
      }));

      setTimeout(() => {
        setSlipDownloadState(prev => {
          const next = { ...prev };
          delete next[currentCall];
          return next;
        });
      }, 3500);
    } catch (err) {
      console.error('Error downloading correction slips:', err);
      setSlipDownloadState(prev => ({
        ...prev,
        [currentCall]: { status: 'error', error: err.message || 'Download failed' }
      }));
      setTimeout(() => {
        setSlipDownloadState(prev => {
          const next = { ...prev };
          delete next[currentCall];
          return next;
        });
      }, 4000);
    }
  };

  const handleDownloadMerged = async (call) => {
    const callNo = call?.call_no || call?.callNumber || call?.requestId || '';
    if (!callNo) {
      setNotificationMessage('Call number not found.');
      setNotificationType('error');
      return;
    }

    const docs = slipDocsMap[callNo];
    if (docs !== undefined && (!docs || docs.length === 0)) {
      setNotificationMessage('No correction slip has been found this call');
      setNotificationType('info');
      return;
    }

    setMergedDownloadState(prev => ({ ...prev, [callNo]: true }));
    try {
      const res = await downloadMergedIcAndCorrectionSlip(callNo, {
        onNotFound: (msg) => {
          setNotificationMessage(msg || 'No correction slip has been found this call');
          setNotificationType('info');
        }
      });
      if (res) {
        setNotificationMessage('Merged IC & Correction Slip downloaded successfully!');
        setNotificationType('success');
      }
    } catch (err) {
      const msg = err.message || '';
      if (msg.toLowerCase().includes('no correction slip')) {
        setNotificationMessage('No correction slip has been found this call');
        setNotificationType('info');
      } else {
        setNotificationMessage('Failed to download merged IC & Correction Slip: ' + msg);
        setNotificationType('error');
      }
    } finally {
      setMergedDownloadState(prev => ({ ...prev, [callNo]: false }));
    }
  };

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  const handleMultiSelectToggle = (key, value) => {
    setFilters(prev => ({
      ...prev,
      [key]: prev[key].includes(value)
        ? prev[key].filter(v => v !== value)
        : [...prev[key], value]
    }));
  };

  const clearAllFilters = () => {
    setFilters({
      productTypes: [],
      vendors: [],
      dateFrom: '',
      dateTo: '',
      poNumbers: [],
      stage: '',
      callNumbers: []
    });
  };

  const renderIbsStatusBadge = (row) => {
    const rawStatus = (row.ibsStatus || '').toUpperCase().trim();
    let bg = '#fef3c7';
    let color = '#b45309';
    let label = 'PENDING';

    if (rawStatus.includes('SUCCESS') || rawStatus === 'OK') {
      bg = '#dcfce7';
      color = '#15803d';
      label = 'SUCCESS';
    } else if (rawStatus.includes('FAIL') || rawStatus.includes('ERROR') || rawStatus === 'NOK') {
      bg = '#fee2e2';
      color = '#b91c1c';
      label = 'FAIL';
    } else {
      bg = '#fef3c7';
      color = '#b45309';
      label = 'PENDING';
    }

    return (
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
        <span
          style={{
            backgroundColor: bg,
            color: color,
            padding: '3px 8px',
            borderRadius: '12px',
            fontSize: '12px',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.5px'
          }}
        >
          {label}
        </span>
        {row.ibsReason && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setSelectedIbsDetail(row);
            }}
            title="View IBS Details"
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              fontSize: '13px',
              padding: 0,
              lineHeight: 1
            }}
          >
            ℹ️
          </button>
        )}
      </div>
    );
  };

  const columns = [
    { key: 'call_no', label: 'Call No.' },
    { key: 'po_no', label: 'PO No.' },
    { key: 'ibsCaseNo', label: 'IBS Case Number' },
    { key: 'vendor_name', label: 'Vendor Name' },
    { key: 'product_type', label: 'Product Type', render: (val) => getProductTypeDisplayName(val) },
    { key: 'requested_date', label: 'Date', render: (val) => formatDate(val) },
    {
      key: 'status',
      label: 'Status',
      render: (_val, row) => {
        const { mainStatus, combinedText } = getDetailedStatus(row.status);
        return <StatusBadge status={mainStatus} text={combinedText} />;
      }
    },
    {
      key: 'ibsStatus',
      label: 'IBS Status',
      render: (_val, row) => renderIbsStatusBadge(row)
    }
  ];

  const handleViewAnnexures = (row) => {
    if (setSelectedCall) setSelectedCall(row);
    if (setCurrentPage) setCurrentPage('annexure');
  };

  const handleViewIC = async (row) => {
    try {
      const icNumber = row.ic_number || row.icNo || row.call_no;
      if (!icNumber) {
        setNotificationType('error');
        setNotificationMessage('The Inspection Certificate (IC) number was not found for this call.');
        return;
      }

      setNotificationType('info');
      setNotificationMessage('Retrieving signed Inspection Certificate...');

      const { signedData } = await viewSignedCertificate(icNumber);

      const byteCharacters = atob(signedData);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");

      setNotificationMessage(''); // Clear notification on success
    } catch (err) {
      console.error(err);
      setNotificationType('error');
      const errMsg = err.message || '';
      if (errMsg.includes('download') || errMsg.includes('Azure') || errMsg.includes('fetch')) {
        setNotificationMessage('The signed Inspection Certificate is temporarily unavailable. Please try again in a few moments.');
      } else if (errMsg.includes('No signed certificate found')) {
        setNotificationMessage('The signed Inspection Certificate is not yet available for this call.');
      } else {
        setNotificationMessage(errMsg || 'Unable to retrieve the signed Inspection Certificate. Please try again.');
      }
    }
  };

  const handleDownloadLetter = async (call) => {
    if (!call?.call_no && !call?.callNumber) {
      setNotificationType('error');
      setNotificationMessage('Call ID not found. Cannot generate PDF.');
      return;
    }
    const callNumber = call.call_no || call.callNumber;
    setPdfLoading(true);
    try {
      const pdfCallData = {
        ...call,
        callNumber: callNumber,
        poNumber: call.po_no || call.poNumber,
        vendorName: call.vendor_name || call.vendorName
      };

      const details = await fetchCallLetterDetails(callNumber);
      const user = getStoredUser();
      const enrichedCall = {
        ...pdfCallData,
        ...details,
        rio: details.rio || pdfCallData.rio || user?.rio
      };

      generateCallLetterPDF(enrichedCall);
    } catch (err) {
      console.error('Failed to generate Call Letter PDF:', err);
      setNotificationType('error');
      setNotificationMessage('Failed to generate Call Letter PDF.');
    } finally {
      setPdfLoading(false);
    }
  };

  const downloadPoDoc = async (call) => {
    const rawPoNo = call.po_no || call.poNumber || call.rawPoNo;
    if (!rawPoNo) {
      setNotificationType('error');
      setNotificationMessage('No PO number available for this call.');
      return;
    }
    try {
      const response = await axios.get(`${API_BASE_URL}/api/vendor/po-pdf-path`, {
        params: { rawPoNo },
        headers: getAuthHeaders()
      });
      const pdfPath = response.data?.responseData;
      if (!pdfPath) {
        setNotificationType('error');
        setNotificationMessage('No PO document found for this PO.');
        return;
      }
      if (pdfPath.startsWith('http') || pdfPath.includes('ireps.gov.in')) {
        const proxyUrl = `${API_BASE_URL}/api/vendor/proxy-pdf?url=${encodeURIComponent(pdfPath)}`;
        const a = document.createElement('a');
        a.href = proxyUrl;
        a.download = `PO_${rawPoNo}.pdf`;
        a.target = '_blank';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } else {
        window.open(pdfPath, '_blank');
      }
    } catch (err) {
      console.error('Error downloading PO document:', err);
      setNotificationType('error');
      setNotificationMessage('Failed to download PO document.');
    }
  };

  const downloadTCDoc = async (call) => {
    const callNumber = call.call_no || call.callNumber || call.icNumber;
    if (!callNumber) {
      setNotificationType('error');
      setNotificationMessage('Call ID not found. Cannot download TC Document.');
      return;
    }

    setTcPdfLoading(true);
    try {
      const response = await axios.get(`${API_BASE_URL}/api/vendor/inspection-calls/tc-docs/${callNumber}`, {
        headers: getAuthHeaders(),
        responseType: 'blob'
      });

      if (response.status === 200) {
        const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `TC_Documents_${callNumber}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('Failed to download TC document:', err);
      let errorMessage = 'Failed to download TC document. It may not be available yet.';
      if (err.response && err.response.status === 404) {
        errorMessage = 'No TC Documents found for this call number.';
      }
      setNotificationType('info');
      setNotificationMessage(errorMessage);
    } finally {
      setTcPdfLoading(false);
    }
  };

  // Case number of another RIO: actions locked for this IE (same rule on every tab)
  const actions = (row) => {
    const mismatch = getCaseRioMismatch(row);
    return mismatch ? <CaseRioLockedAction mismatch={mismatch} /> : actionsUnlocked(row);
  };
  const actionsUnlocked = (row) => {
    return (
      <button
        className="btn btn-sm btn-primary"
        onClick={(e) => {
          e.stopPropagation();
          setSelectedActionCall(row);
        }}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '6px 14px',
          fontWeight: 600,
          borderRadius: '6px',
          boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
          whiteSpace: 'nowrap'
        }}
        title="View Call Actions"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
          <circle cx="12" cy="12" r="3"></circle>
        </svg>
        View Actions
      </button>
    );
  };

  return (
    <div>
      <CallsFilterSection
        allCalls={closedCalls}
        filteredCalls={filteredCalls}
        filters={filters}
        setFilters={setFilters}
        showFilters={showFilters}
        setShowFilters={setShowFilters}
        filterSearch={filterSearch}
        setFilterSearch={setFilterSearch}
        selectedCategory={selectedCategory}
        setSelectedCategory={setSelectedCategory}
        clearAllFilters={clearAllFilters}
        handleFilterChange={handleFilterChange}
        handleMultiSelectToggle={handleMultiSelectToggle}
        summaryLabel="closed calls"
        globalSearchTerm={globalSearchTerm}
        setGlobalSearchTerm={setGlobalSearchTerm}
      />

      {/* Loading State */}
      {isLoadingCalls && (
        <AnnexureLoader
          title="Fetching Closed Calls"
          subtitle="Gathering calls submitted to IBS..."
        />
      )}

      {/* No Data State */}
      {!isLoadingCalls && closedCalls.length === 0 && (
        <div className="card" style={{ textAlign: 'center', padding: 'var(--space-32)' }}>
          <p>No closed calls found.</p>
        </div>
      )}

      {/* Notification Message */}
      <Notification
        message={notificationMessage}
        type={notificationType}
        autoClose={notificationType !== 'info'}
        autoCloseDelay={5000}
        onClose={() => setNotificationMessage('')}
      />

      {!isLoadingCalls && closedCalls.length > 0 && (
        <DataTable
          columns={columns}
          data={filteredCalls}
          actions={actions}
          initialPageSize={10}
          hidePageSize={true}
          hideSearch={true}
        />
      )}

      {/* Inspection Call Details Modal */}
      {selectedActionCall && (
        <div
          className="modal-overlay"
          onClick={() => setSelectedActionCall(null)}
          style={{ zIndex: 9999, backgroundColor: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)' }}
        >
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '960px',
              width: '95%',
              borderRadius: '16px',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
              overflow: 'hidden',
              backgroundColor: '#ffffff'
            }}
          >
            <div className="modal-header" style={{
              padding: '20px 24px',
              background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <h2 className="modal-title" style={{ margin: 0, fontSize: '1.25rem', fontWeight: '700', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: '#0ea5e9' }}>📋</span> Inspection Call Details - <span style={{ color: '#334155' }}>{selectedActionCall.call_no || selectedActionCall.callNumber}</span>
              </h2>
              <button
                className="modal-close"
                onClick={() => setSelectedActionCall(null)}
                style={{
                  background: 'white', border: '1px solid #e2e8f0', borderRadius: '50%',
                  width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  cursor: 'pointer', transition: 'all 0.2s ease', color: '#64748b', fontSize: '1.2rem', boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#fee2e2'; e.currentTarget.style.color = '#ef4444'; e.currentTarget.style.borderColor = '#fecaca'; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'white'; e.currentTarget.style.color = '#64748b'; e.currentTarget.style.borderColor = '#e2e8f0'; }}
              >×</button>
            </div>

            <div className="modal-body" style={{ maxHeight: '80vh', overflowY: 'auto', padding: '32px 24px' }}>
              {/* Top Summary Section */}
              <div style={{
                background: 'linear-gradient(to right, #ffffff, #f8fafc)',
                padding: '20px',
                borderRadius: '12px',
                border: '1px solid #e2e8f0',
                borderLeft: '4px solid #0ea5e9',
                marginBottom: '32px',
                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)'
              }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '24px' }}>
                  <div>
                    <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '4px', display: 'block' }}>Call Number</label>
                    <div style={{ fontWeight: '600', fontSize: '16px', color: '#0f172a' }}>{selectedActionCall.call_no || selectedActionCall.callNumber || '-'}</div>
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '4px', display: 'block' }}>Vendor Name</label>
                    <div style={{ fontWeight: '600', fontSize: '16px', color: '#0f172a' }}>{selectedActionCall.vendor_name || selectedActionCall.vendorName || '-'}</div>
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '4px', display: 'block' }}>PO Number</label>
                    <div style={{ fontWeight: '600', fontSize: '16px', color: '#0f172a' }}>{selectedActionCall.po_no || selectedActionCall.poNumber || '-'}</div>
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '4px', display: 'block' }}>Product Type</label>
                    <div style={{ display: 'inline-block', background: '#e0f2fe', color: '#0284c7', padding: '4px 10px', borderRadius: '20px', fontSize: '14px', fontWeight: '600' }}>
                      {getProductTypeDisplayName(selectedActionCall.product_type) || selectedActionCall.product_type || 'Final'}
                    </div>
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '4px', display: 'block' }}>Status</label>
                    <div style={{ display: 'inline-block', background: '#f1f5f9', color: '#475569', padding: '4px 10px', borderRadius: '20px', fontSize: '14px', fontWeight: '600' }}>
                      Closed - Sent to IBS
                    </div>
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '4px', display: 'block' }}>IBS Status</label>
                    <div>
                      {renderIbsStatusBadge(selectedActionCall)}
                    </div>
                  </div>
                  {(selectedActionCall.ibsCaseNo || selectedActionCall.caseNo) && (
                    <div>
                      <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '4px', display: 'block' }}>IBS Case Number</label>
                      <div style={{ fontWeight: '600', fontSize: '15px', color: '#0f172a' }}>
                        {selectedActionCall.ibsCaseNo || selectedActionCall.caseNo}
                      </div>
                    </div>
                  )}
                  {/* Heat Number (RM) / Lot Number (Process/Final) */}
                  <HeatLotDetailsSection call={selectedActionCall} />
                </div>
              </div>

              <h3 style={{ fontSize: '18px', fontWeight: '700', marginBottom: '20px', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: '#f59e0b' }}>⚡</span> Actions & Documents
              </h3>

              {/* Correction Slips Download Status Banner */}
              {(() => {
                const currentCallNo = selectedActionCall?.call_no || selectedActionCall?.callNumber || selectedActionCall?.requestId || '';
                const callDownload = slipDownloadState[currentCallNo];
                if (!callDownload) return null;

                return (
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: '12px',
                    padding: '12px 16px', borderRadius: '12px', marginBottom: '16px',
                    background: callDownload.status === 'error' ? '#fef2f2' : (callDownload.status === 'completed' ? '#f0fdf4' : '#eff6ff'),
                    border: `1.5px solid ${callDownload.status === 'error' ? '#fecaca' : (callDownload.status === 'completed' ? '#86efac' : '#93c5fd')}`,
                    boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)',
                    transition: 'all 0.3s ease'
                  }}>
                    {callDownload.status === 'downloading' && (
                      <>
                        <div style={{ width: '24px', height: '24px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <svg style={{ animation: 'spin 0.8s linear infinite' }} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                          </svg>
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#1e40af' }}>
                            Downloading Correction Slips ({callDownload.current} of {callDownload.total})...
                          </div>
                          <div style={{ fontSize: '12px', color: '#3b82f6', marginTop: '2px' }}>
                            Please wait while PDF files are being downloaded to your computer.
                          </div>
                          <div style={{ width: '100%', height: '5px', background: '#dbeafe', borderRadius: '999px', marginTop: '6px', overflow: 'hidden' }}>
                            <div style={{
                              width: `${Math.round((callDownload.current / callDownload.total) * 100)}%`,
                              height: '100%',
                              background: '#2563eb',
                              transition: 'width 0.3s ease-in-out',
                              borderRadius: '999px'
                            }} />
                          </div>
                        </div>
                      </>
                    )}
                    {callDownload.status === 'completed' && (
                      <>
                        <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: '#22c55e', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '14px', flexShrink: 0 }}>
                          ✓
                        </div>
                        <div>
                          <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#166534' }}>
                            Downloaded Successfully!
                          </div>
                          <div style={{ fontSize: '12px', color: '#15803d', marginTop: '2px' }}>
                            All {callDownload.total} correction slip(s) for {currentCallNo} have been downloaded.
                          </div>
                        </div>
                      </>
                    )}
                    {callDownload.status === 'error' && (
                      <>
                        <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: '#ef4444', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '14px', flexShrink: 0 }}>
                          !
                        </div>
                        <div>
                          <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#991b1b' }}>
                            Download Failed
                          </div>
                          <div style={{ fontSize: '12px', color: '#b91c1c', marginTop: '2px' }}>
                            {callDownload.error || 'Failed to download correction slip files. Please try again.'}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '16px' }}>
                {/* 1. View IC */}
                <button
                  onClick={() => {
                    const row = selectedActionCall;
                    setSelectedActionCall(null);
                    handleViewIC(row);
                  }}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px',
                    padding: '24px 16px', background: 'linear-gradient(135deg, #ecfeff 0%, #cffafe 100%)',
                    border: '1px solid #a5f3fc', borderRadius: '16px',
                    cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                    color: '#0891b2', width: '100%',
                    boxShadow: '0 4px 6px -1px rgba(8, 145, 178, 0.1), 0 2px 4px -1px rgba(8, 145, 178, 0.06)'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-4px)';
                    e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(8, 145, 178, 0.2), 0 4px 6px -2px rgba(8, 145, 178, 0.1)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(8, 145, 178, 0.1), 0 2px 4px -1px rgba(8, 145, 178, 0.06)';
                  }}
                >
                  <div style={{ width: '48px', height: '48px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                    <PictureAsPdfRoundedIcon style={{ fontSize: '26px', color: '#0891b2' }} />
                  </div>
                  <span style={{ fontWeight: '700', fontSize: '15px' }}>View IC</span>
                </button>

                {/* 2. Correction Slip Actions: 0 -> Issue, 1 -> Issue New + View, >1 -> Issue New + View All Modal */}
                {(() => {
                  const currentCallNo = selectedActionCall?.call_no || selectedActionCall?.callNumber || selectedActionCall?.requestId || '';
                  const docs = slipDocsMap[currentCallNo] || [];
                  const hasCorrectionSlip = docs.length > 0;

                  if (!hasCorrectionSlip) {
                    return (
                      <button
                        onClick={() => {
                          const row = selectedActionCall;
                          setSelectedActionCall(null);
                          setCorrectionSlipModalCall(row);
                          setIsCorrectionSlipViewOnly(false);
                        }}
                        style={{
                          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px',
                          padding: '24px 16px',
                          background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
                          border: '1px solid #fde68a',
                          borderRadius: '16px',
                          cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                          color: '#d97706',
                          width: '100%',
                          boxShadow: '0 4px 6px -1px rgba(217, 119, 6, 0.1), 0 2px 4px -1px rgba(217, 119, 6, 0.06)'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.transform = 'translateY(-4px)';
                          e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(217, 119, 6, 0.2), 0 4px 6px -2px rgba(217, 119, 6, 0.1)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.transform = 'translateY(0)';
                          e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(217, 119, 6, 0.1), 0 2px 4px -1px rgba(217, 119, 6, 0.06)';
                        }}
                        title="Issue or View Correction Slip"
                      >
                        <div style={{ width: '48px', height: '48px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                          <EditNoteRoundedIcon style={{ fontSize: '26px', color: '#d97706' }} />
                        </div>
                        <span style={{ fontWeight: '700', fontSize: '15px', textAlign: 'center', lineHeight: '1.2' }}>
                          Issue or View Correction Slip
                        </span>
                      </button>
                    );
                  }

                  // When 1 or more correction slips exist:
                  return (
                    <React.Fragment>
                      {/* Issue New Correction Slip Button */}
                      <button
                        onClick={() => {
                          const row = selectedActionCall;
                          setSelectedActionCall(null);
                          setCorrectionSlipModalCall(row);
                          setIsCorrectionSlipViewOnly(false);
                        }}
                        style={{
                          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px',
                          padding: '24px 16px',
                          background: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)',
                          border: '1px solid #fed7aa',
                          borderRadius: '16px',
                          cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                          color: '#ea580c',
                          width: '100%',
                          boxShadow: '0 4px 6px -1px rgba(234, 88, 12, 0.1), 0 2px 4px -1px rgba(234, 88, 12, 0.06)'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.transform = 'translateY(-4px)';
                          e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(234, 88, 12, 0.2), 0 4px 6px -2px rgba(234, 88, 12, 0.1)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.transform = 'translateY(0)';
                          e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(234, 88, 12, 0.1), 0 2px 4px -1px rgba(234, 88, 12, 0.06)';
                        }}
                        title="Issue New Correction Slip"
                      >
                        <div style={{ width: '48px', height: '48px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                          <EditNoteRoundedIcon style={{ fontSize: '26px', color: '#ea580c' }} />
                        </div>
                        <span style={{ fontWeight: '700', fontSize: '15px', textAlign: 'center', lineHeight: '1.2' }}>
                          Issue New Correction Slip
                        </span>
                      </button>

                      {/* View / Download Slip(s) Button */}
                      {(() => {
                        const callDownload = slipDownloadState[currentCallNo];
                        const isDownloading = callDownload?.status === 'downloading';
                        const isCompleted = callDownload?.status === 'completed';

                        return (
                          <button
                            type="button"
                            disabled={isDownloading}
                            onClick={() => {
                              const row = selectedActionCall;
                              const call = currentCallNo || row?.call_no || row?.callNo || row?.requestId;
                              handleDownloadCorrectionSlips(call, docs);
                            }}
                            style={{
                              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px',
                              padding: '24px 16px',
                              background: isCompleted
                                ? 'linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%)'
                                : isDownloading
                                  ? 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)'
                                  : 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)',
                              border: isCompleted
                                ? '1.5px solid #22c55e'
                                : isDownloading
                                  ? '1.5px solid #4ade80'
                                  : '1px solid #86efac',
                              borderRadius: '16px',
                              cursor: isDownloading ? 'wait' : 'pointer',
                              opacity: isDownloading ? 0.85 : 1,
                              transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                              color: '#166534',
                              width: '100%',
                              boxShadow: '0 4px 6px -1px rgba(22, 101, 52, 0.1), 0 2px 4px -1px rgba(22, 101, 52, 0.06)'
                            }}
                            onMouseEnter={(e) => {
                              if (!isDownloading) {
                                e.currentTarget.style.transform = 'translateY(-4px)';
                                e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(22, 101, 52, 0.2), 0 4px 6px -2px rgba(22, 101, 52, 0.1)';
                              }
                            }}
                            onMouseLeave={(e) => {
                              if (!isDownloading) {
                                e.currentTarget.style.transform = 'translateY(0)';
                                e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(22, 101, 52, 0.1), 0 2px 4px -1px rgba(22, 101, 52, 0.06)';
                              }
                            }}
                            title={isDownloading ? "Downloading correction slip..." : "View Correction Slip"}
                          >
                            <div style={{
                              width: '48px', height: '48px',
                              background: isCompleted ? '#22c55e' : '#ffffff',
                              borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                              boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
                            }}>
                              {isDownloading ? (
                                <svg style={{ animation: 'spin 0.8s linear infinite' }} width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#166534" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                                </svg>
                              ) : isCompleted ? (
                                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="20 6 9 17 4 12" />
                                </svg>
                              ) : (
                                <VisibilityRoundedIcon style={{ fontSize: '26px', color: '#166534' }} />
                              )}
                            </div>
                            <span style={{ fontWeight: '700', fontSize: isDownloading ? '13px' : '15px', textAlign: 'center', lineHeight: '1.2' }}>
                              {isDownloading
                                ? "Downloading..."
                                : isCompleted
                                  ? "✓ Downloaded!"
                                  : "View Correction Slip"}
                            </span>
                          </button>
                        );
                      })()}
                    </React.Fragment>
                  );
                })()}

                {/* Merged IC & Correction Slip Button (for Closed Calls sent to IBS) */}
                {(() => {
                  const currentCallNo = selectedActionCall?.call_no || selectedActionCall?.callNumber || selectedActionCall?.requestId || '';
                  const isDownloading = !!mergedDownloadState[currentCallNo];

                  return (
                    <button
                      type="button"
                      disabled={isDownloading}
                      onClick={() => handleDownloadMerged(selectedActionCall)}
                      style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px',
                        padding: '24px 16px',
                        background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)',
                        border: '1px solid #bfdbfe',
                        borderRadius: '16px',
                        cursor: isDownloading ? 'wait' : 'pointer',
                        opacity: isDownloading ? 0.85 : 1,
                        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                        color: '#1d4ed8',
                        width: '100%',
                        boxShadow: '0 4px 6px -1px rgba(29, 78, 216, 0.1), 0 2px 4px -1px rgba(29, 78, 216, 0.06)'
                      }}
                      onMouseEnter={(e) => {
                        if (!isDownloading) {
                          e.currentTarget.style.transform = 'translateY(-4px)';
                          e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(29, 78, 216, 0.2), 0 4px 6px -2px rgba(29, 78, 216, 0.1)';
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (!isDownloading) {
                          e.currentTarget.style.transform = 'translateY(0)';
                          e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(29, 78, 216, 0.1), 0 2px 4px -1px rgba(29, 78, 216, 0.06)';
                        }
                      }}
                      title="Download Merged IC & Correction Slip"
                    >
                      <div style={{
                        width: '48px', height: '48px',
                        background: '#ffffff',
                        borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
                      }}>
                        {isDownloading ? (
                          <svg style={{ animation: 'spin 0.8s linear infinite' }} width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1d4ed8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                          </svg>
                        ) : (
                          <PictureAsPdfRoundedIcon style={{ fontSize: '26px', color: '#1d4ed8' }} />
                        )}
                      </div>
                      <span style={{ fontWeight: '700', fontSize: isDownloading ? '13px' : '15px', textAlign: 'center', lineHeight: '1.2' }}>
                        {isDownloading ? 'Merging & Downloading...' : 'IC & Correction Slip'}
                      </span>
                    </button>
                  );
                })()}

                {/* 3. Annexures */}
                <button
                  onClick={() => {
                    const row = selectedActionCall;
                    setSelectedActionCall(null);
                    handleViewAnnexures(row);
                  }}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px',
                    padding: '24px 16px', background: 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)',
                    border: '1px solid #bbf7d0', borderRadius: '16px',
                    cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                    color: '#16a34a', width: '100%',
                    boxShadow: '0 4px 6px -1px rgba(22, 163, 74, 0.1), 0 2px 4px -1px rgba(22, 163, 74, 0.06)'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-4px)';
                    e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(22, 163, 74, 0.2), 0 4px 6px -2px rgba(22, 163, 74, 0.1)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(22, 163, 74, 0.1), 0 2px 4px -1px rgba(22, 163, 74, 0.06)';
                  }}
                >
                  <div style={{ width: '48px', height: '48px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                    <AttachmentRoundedIcon style={{ fontSize: '26px', color: '#16a34a' }} />
                  </div>
                  <span style={{ fontWeight: '700', fontSize: '15px' }}>
                    {/* ERC calls: ITP & Annexures; Rail Pad keeps Annexures */}
                    {(() => {
                      const cNo = String(selectedActionCall?.call_no || selectedActionCall?.callNumber || '').toUpperCase();
                      const pType = String(selectedActionCall?.product_type || selectedActionCall?.productType || '').toUpperCase();
                      return cNo.startsWith('RP') || pType.includes('RAIL') ? 'Annexures' : 'ITP & Annexures';
                    })()}
                  </span>
                </button>

                {/* 4. Call Letter */}
                <button
                  onClick={() => handleDownloadLetter(selectedActionCall)}
                  disabled={pdfLoading}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px',
                    padding: '24px 16px', background: 'linear-gradient(135deg, #ecfeff 0%, #cffafe 100%)',
                    border: '1px solid #a5f3fc', borderRadius: '16px',
                    cursor: pdfLoading ? 'not-allowed' : 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                    color: '#0891b2', width: '100%',
                    boxShadow: '0 4px 6px -1px rgba(8, 145, 178, 0.1), 0 2px 4px -1px rgba(8, 145, 178, 0.06)'
                  }}
                  onMouseEnter={(e) => {
                    if (!pdfLoading) {
                      e.currentTarget.style.transform = 'translateY(-4px)';
                      e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(8, 145, 178, 0.2), 0 4px 6px -2px rgba(8, 145, 178, 0.1)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!pdfLoading) {
                      e.currentTarget.style.transform = 'translateY(0)';
                      e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(8, 145, 178, 0.1), 0 2px 4px -1px rgba(8, 145, 178, 0.06)';
                    }
                  }}
                >
                  <div style={{ width: '48px', height: '48px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                    <FileDownloadRoundedIcon style={{ fontSize: '26px', color: '#0891b2' }} />
                  </div>
                  <span style={{ fontWeight: '700', fontSize: '15px' }}>{pdfLoading ? 'Generating...' : 'Call Letter'}</span>
                </button>

                {/* 5. PO & MA */}
                <button
                  onClick={() => downloadPoDoc(selectedActionCall)}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px',
                    padding: '24px 16px', background: 'linear-gradient(135deg, #f3e8ff 0%, #e9d5ff 100%)',
                    border: '1px solid #d8b4fe', borderRadius: '16px',
                    cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                    color: '#7e22ce', width: '100%',
                    boxShadow: '0 4px 6px -1px rgba(126, 34, 206, 0.1), 0 2px 4px -1px rgba(126, 34, 206, 0.06)'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-4px)';
                    e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(126, 34, 206, 0.2), 0 4px 6px -2px rgba(126, 34, 206, 0.1)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(126, 34, 206, 0.1), 0 2px 4px -1px rgba(126, 34, 206, 0.06)';
                  }}
                >
                  <div style={{ width: '48px', height: '48px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                    <DescriptionRoundedIcon style={{ fontSize: '26px', color: '#7e22ce' }} />
                  </div>
                  <span style={{ fontWeight: '700', fontSize: '15px' }}>PO & MA</span>
                </button>

                {/* 6. Document (TC) */}
                <button
                  onClick={() => downloadTCDoc(selectedActionCall)}
                  disabled={tcPdfLoading}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px',
                    padding: '24px 16px', background: 'linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%)',
                    border: '1px solid #86efac', borderRadius: '16px',
                    cursor: tcPdfLoading ? 'not-allowed' : 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                    color: '#15803d', width: '100%',
                    boxShadow: '0 4px 6px -1px rgba(21, 128, 61, 0.1), 0 2px 4px -1px rgba(21, 128, 61, 0.06)',
                    opacity: tcPdfLoading ? 0.7 : 1
                  }}
                  onMouseEnter={(e) => {
                    if (!tcPdfLoading) {
                      e.currentTarget.style.transform = 'translateY(-4px)';
                      e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(21, 128, 61, 0.2), 0 4px 6px -2px rgba(21, 128, 61, 0.1)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!tcPdfLoading) {
                      e.currentTarget.style.transform = 'translateY(0)';
                      e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(21, 128, 61, 0.1), 0 2px 4px -1px rgba(21, 128, 61, 0.06)';
                    }
                  }}
                >
                  <div style={{ width: '48px', height: '48px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                    <DescriptionRoundedIcon style={{ fontSize: '26px', color: '#15803d' }} />
                  </div>
                  <span style={{ fontWeight: '700', fontSize: '15px' }}>{tcPdfLoading ? 'Downloading...' : 'TC Document'}</span>
                </button>

                {/* 7. View Case Letter */}
                <button
                  disabled={Boolean(downloadingCaseLetterCall)}
                  onClick={async () => {
                    const row = selectedActionCall;
                    const callNo = row?.call_no || row?.callNo || row?.requestId;
                    if (downloadingCaseLetterCall) return;
                    setDownloadingCaseLetterCall(callNo);
                    setNotificationType('info');
                    setNotificationMessage(`Fetching and downloading Case Letter for ${callNo}... Please wait.`);
                    try {
                      const res = await downloadOrNotifyCaseLetter(callNo, {
                        onNotFound: () => {
                          setSelectedActionCall(null);
                          setNotificationType('info');
                          setNotificationMessage('Case Letter not found for this call. Showing uploaded annexures & docs.');
                          setUploadAnnexureModal({ isOpen: true, call: row });
                        },
                        onError: () => {
                          setSelectedActionCall(null);
                          setNotificationType('info');
                          setNotificationMessage('Case Letter not found for this call. Showing uploaded annexures & docs.');
                          setUploadAnnexureModal({ isOpen: true, call: row });
                        }
                      });
                      if (res && res.success) {
                        setSelectedActionCall(null);
                        setNotificationType('success');
                        setNotificationMessage('Case letter downloaded successfully!');
                      }
                    } finally {
                      setDownloadingCaseLetterCall(null);
                    }
                  }}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px',
                    padding: '24px 16px', background: 'linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%)',
                    border: '1px solid #c7d2fe', borderRadius: '16px',
                    cursor: downloadingCaseLetterCall ? 'not-allowed' : 'pointer',
                    opacity: downloadingCaseLetterCall ? 0.75 : 1,
                    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                    color: '#4338ca', width: '100%',
                    boxShadow: '0 4px 6px -1px rgba(67, 56, 202, 0.1), 0 2px 4px -1px rgba(67, 56, 202, 0.06)'
                  }}
                  onMouseEnter={(e) => {
                    if (!downloadingCaseLetterCall) {
                      e.currentTarget.style.transform = 'translateY(-4px)';
                      e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(67, 56, 202, 0.2), 0 4px 6px -2px rgba(67, 56, 202, 0.1)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!downloadingCaseLetterCall) {
                      e.currentTarget.style.transform = 'translateY(0)';
                      e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(67, 56, 202, 0.1), 0 2px 4px -1px rgba(67, 56, 202, 0.06)';
                    }
                  }}
                  title="Directly download stored Inspection Call Documents for this call"
                >
                  <div style={{ width: '48px', height: '48px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                    {downloadingCaseLetterCall ? (
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4338ca" strokeWidth="2.5" style={{ animation: 'spin 1s linear infinite' }}>
                        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="31.4" strokeDashoffset="10" fill="none" opacity="0.25" />
                        <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                      </svg>
                    ) : (
                      <PictureAsPdfRoundedIcon style={{ fontSize: '26px', color: '#4338ca' }} />
                    )}
                  </div>
                  <span style={{ fontWeight: '700', fontSize: '15px', textAlign: 'center', lineHeight: '1.2' }}>
                    {downloadingCaseLetterCall ? "Downloading..." : "View Uploaded Inspection Call Documents"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Correction Slip Modal (Create / Edit) */}
      {correctionSlipModalCall && (
        <CorrectionSlipModal
          row={correctionSlipModalCall}
          viewOnly={isCorrectionSlipViewOnly}
          onClose={() => {
            const callNo = correctionSlipModalCall?.call_no || correctionSlipModalCall?.callNumber || correctionSlipModalCall?.requestId;
            setCorrectionSlipModalCall(null);
            if (callNo) {
              fetchCorrectionSlipDocuments(callNo).then(docs => {
                const list = Array.isArray(docs) ? docs : [];
                setSlipDocsMap(prev => ({ ...prev, [callNo]: list }));
              }).catch(() => { });
            }
          }}
        />
      )}

      {/* Correction Slip Selection Modal (When > 1 slip exists) */}
      {slipListModalCall && (
        <CorrectionSlipListModal
          isOpen={Boolean(slipListModalCall)}
          onClose={() => setSlipListModalCall(null)}
          callNo={slipListModalCall?.call_no || slipListModalCall?.callNumber || slipListModalCall?.requestId}
          icNumber={slipListModalCall?.ic_number || slipListModalCall?.icNo || ''}
          documents={slipDocsMap[slipListModalCall?.call_no || slipListModalCall?.callNumber || slipListModalCall?.requestId] || []}
          onIssueNew={() => {
            const call = slipListModalCall;
            setSlipListModalCall(null);
            setCorrectionSlipModalCall(call);
            setIsCorrectionSlipViewOnly(false);
          }}
        />
      )}

      {/* IBS Detail Modal */}
      {selectedIbsDetail && (
        <Modal
          isOpen={Boolean(selectedIbsDetail)}
          onClose={() => setSelectedIbsDetail(null)}
          title={`IBS Status Details - ${selectedIbsDetail.call_no}`}
          footer={
            <button className="btn btn-secondary" onClick={() => setSelectedIbsDetail(null)}>
              Close
            </button>
          }
        >
          <div style={{ padding: '8px 0', fontSize: '14px' }}>
            <div style={{ marginBottom: '12px' }}>
              <strong>IBS Status: </strong>
              <span>{selectedIbsDetail.ibsStatus || 'N/A'}</span>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <strong>IBS Case Number: </strong>
              <span>{selectedIbsDetail.ibsCaseNo || 'N/A'}</span>
            </div>
            {selectedIbsDetail.ibsReason && (
              <div style={{
                background: '#f8fafc',
                padding: '12px',
                borderRadius: '6px',
                border: '1px solid #e2e8f0'
              }}>
                <strong>Response / Reason:</strong>
                <p style={{ margin: '6px 0 0 0', whiteSpace: 'pre-wrap', color: '#334155' }}>
                  {selectedIbsDetail.ibsReason}
                </p>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Annexure & Document Upload Modal (View-only for Closed calls) */}
      {uploadAnnexureModal.isOpen && uploadAnnexureModal.call && (
        <AnnexureUploadModal
          isOpen={uploadAnnexureModal.isOpen}
          onClose={() => setUploadAnnexureModal({ isOpen: false, call: null })}
          callNo={uploadAnnexureModal.call.call_no || uploadAnnexureModal.call.callNo || uploadAnnexureModal.call.requestId}
          icNumber={uploadAnnexureModal.call.ic_number || uploadAnnexureModal.call.icNo || ""}
          moduleType={uploadAnnexureModal.call.product_type || "ERC"}
          uploadedBy={getCurrentUserId() || "Inspecting Engineer"}
          mode="view"
        />
      )}
    </div>
  );
};

export default ClosedCallsTab;
