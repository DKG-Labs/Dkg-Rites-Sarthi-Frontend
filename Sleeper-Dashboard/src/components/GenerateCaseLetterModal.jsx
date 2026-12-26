import React, { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import { API_BASE_URL, apiService } from '../services/api';
import { getStoredUser } from '../services/authService';
import { viewSignedCertificate, getAnnexureDocuments, checkSignedCertificateExists } from '../services/certificateService';
import { generateCallLetterPDF } from '../utils/generateCallLetterPDF';
import { 
  fetchCaseLetterMetadata, 
  fetchSavedCaseLetterInfo,
  mergePreviewCaseLetter, 
  saveCaseLetter, 
  viewSavedCaseLetterPdf, 
  downloadSavedCaseLetterPdf,
  deleteSavedCaseLetter
} from '../services/caseLetterService';

import { generateInspectionPhotosPDF } from '../utils/generateInspectionPhotosPDF';
import { CASE_LETTER_ESIGN_STAGES, esignAndSaveCaseLetter } from '../utils/caseLetterEsign';
import { buildSleeperItpPdf, buildSleeperAnnexuresPdf } from '../utils/sleeperAnnexurePdf';


// Master document definitions for Sleeper module matching Excel matrix (25 items)
export const SLEEPER_DOC_DEFINITIONS = [
  { srNo: 1, key: 'CALL_LETTER', name: 'Call Letter', currentSource: 'System Generated', finalSource: 'System Generated', isAutoFetch: true, isSystem: true },
  { srNo: 2, key: 'PO', name: 'PO', currentSource: 'IREPS', finalSource: 'IREPS', isAutoFetch: true, isSystem: true },
  { srNo: 3, key: 'MA', name: 'MA', currentSource: 'Upload PDF', finalSource: 'IREPS', isAutoFetch: false, isSystem: false },
  { srNo: 4, key: 'QAP', name: 'QAP', currentSource: 'System Generated', finalSource: 'Plant wise Stationary Document to be uploaded by Vendor', isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 5, key: 'CSP_APPROVAL', name: 'CSP Approval Letter', currentSource: 'System Generated', finalSource: 'Calibration Module', isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 6, key: 'MIX_DESIGN_APPROVAL', name: 'Mix Design Approval Letter', currentSource: 'System Generated', finalSource: 'Calibration Module', isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 7, key: 'GAUGE_APPROVAL', name: 'Gauge Approval Letter', currentSource: 'System Generated', finalSource: 'Calibration Module', isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 8, key: 'RM_SUPPLIER_APPROVAL', name: 'RM Supplier/Source Approval letter', currentSource: 'System Generated', finalSource: 'Calibration Module', isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 9, key: 'INSTRUMENT_CALIBRATION_CERT', name: 'Instrument Calibration Certificate', currentSource: 'System Generated', finalSource: 'Calibration Module', isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 10, key: 'EQUIPMENT_CALIBRATION_CERT', name: 'Equipment Calibration Certificate', currentSource: 'System Generated', finalSource: 'Calibration Module', isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 11, key: 'CALIBRATION_BATCHING_PLANT', name: 'Calibration of Batching of Plant, Water meter, SBT, CCTM, Tensioning Jack & CMTM', currentSource: 'System Generated', finalSource: 'Uploaded by Vendor with each Call', isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 12, key: 'EXTERNAL_TEST_REPORT', name: 'External Test Report (Cement, Aggregates)', currentSource: 'System Generated', finalSource: 'Calibration Module', isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 13, key: 'RM_TEST_CERT_INVOICE', name: 'RM Test Certificate & Invoice', currentSource: 'System Generated', finalSource: 'Uploaded by Vendor with each Call', isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 14, key: 'RM_PERIODIC_TEST_REPORT', name: 'RM Periodic Test Report', currentSource: 'System Generated', finalSource: 'Uploaded by Vendor with each Call', isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 15, key: 'RM_INVENTORY_ACCOUNTAL_REPORT', name: 'RM Inventory Accountal Report', currentSource: 'System Generated', finalSource: 'Uploaded by Vendor with each Call', isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 16, key: 'RDSO_REGISTERS', name: 'RDSO Registers', currentSource: 'Upload PDF', finalSource: 'Uploaded by Vendor with each Call', isAutoFetch: false, isSystem: false },
  { srNo: 17, key: 'PROCESS_SHIFTWISE_REPORT', name: 'Process Shiftwise (A, B, C, G) Report', currentSource: 'System Generated', finalSource: 'Uploaded by Vendor with each Call', isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 18, key: 'OFFER_LETTER', name: 'Offer Letter', currentSource: 'System Generated', finalSource: 'Uploaded by Vendor', isAutoFetch: false, isSystem: true },
  { srNo: 19, key: 'PHOTO_PDF', name: 'Photo pdf', currentSource: 'System Generated', finalSource: 'System Generated', isAutoFetch: true, isSystem: true, remarks: '6 pic on page' },
  { srNo: 20, key: 'RM_IC_HTS_WIRE', name: 'RM IC HTS Wire', currentSource: 'Upload PDF', finalSource: 'System Generated', isAutoFetch: false, isSystem: false, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 21, key: 'RM_IC_SGCI_INSERT', name: 'RM IC SGCI Insert', currentSource: 'Upload PDF', finalSource: 'System Generated', isAutoFetch: false, isSystem: false, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 22, key: 'RELEVANT_ANNEXURES', name: 'Relevant Annexures as per stage of inspection (Critical & General Dimension Report, Visual Check Report, FTC, SBT(MR, MF) Test)', currentSource: 'Autofetched', finalSource: 'Auto Generated (IE upload replaces it)', isAutoFetch: true, isSystem: true, allowUploadOverride: true },
  { srNo: 23, key: 'ITP', name: 'Inspection Test Plan (ITP) / Annexure (IE needs to upload in addition to System Generated Annexures)', currentSource: 'Autofetched', finalSource: 'Auto Generated (IE upload replaces it)', isItp: true, isMandatory: true, isAutoFetch: true, isSystem: true, allowUploadOverride: true, remarks: 'Mandatory' },
  { srNo: 24, key: 'ANNEXURE_TO_IC', name: 'Annexure to IC', currentSource: 'Upload PDF', finalSource: 'System Generated', isAutoFetch: false, isSystem: false },
  { srNo: 25, key: 'IC', name: 'Inspection Certificate IC', currentSource: 'Auto-Fetched', finalSource: 'System Generated', isAutoFetch: true, isSystem: true }
];

// Full-card overlay shown while the dossier is uploaded and merged/saved on the server
const MergeProgressOverlay = ({ mode, progress }) => {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  const { loaded = 0, total = 0 } = progress || {};
  const pct = total > 0 ? Math.min(100, Math.round((loaded * 100) / total)) : 0;
  const uploading = total > 0 && loaded < total;
  const mb = (b) => (b / (1024 * 1024)).toFixed(1);
  const mmss = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;
  const isSave = mode === 'save';

  const steps = [
    { label: 'Uploading documents', done: total > 0 && !uploading, active: uploading || total === 0 },
    { label: isSave ? 'Merging & saving to storage' : 'Merging & preparing preview', done: false, active: total > 0 && !uploading }
  ];

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'absolute', inset: 0, zIndex: 20,
        background: 'rgba(255, 255, 255, 0.92)', backdropFilter: 'blur(3px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
      }}
    >
      <style>{`@keyframes clm-spin { to { transform: rotate(360deg); } }`}</style>
      <div style={{
        width: '100%', maxWidth: '420px', background: '#ffffff', border: '1px solid #e2e8f0',
        borderRadius: '16px', boxShadow: '0 12px 32px rgba(15, 23, 42, 0.12)', padding: '16px', textAlign: 'center'
      }}>
        <div style={{
          width: '52px', height: '52px', margin: '0 auto 14px', borderRadius: '50%',
          border: '4px solid #e0e7ff', borderTopColor: '#4f46e5', animation: 'clm-spin 0.9s linear infinite'
        }} />
        <div style={{ fontSize: '17px', fontWeight: 700, color: '#0f172a' }}>
          {isSave ? 'Saving Case Letter…' : 'Merging Documents…'}
        </div>
        <div style={{ fontSize: '13px', color: '#64748b', marginTop: '4px' }}>
          Large files can take a minute or two. Please don't close this window.
        </div>

        <div style={{ marginTop: '18px', textAlign: 'left' }}>
          {steps.map((s) => (
            <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '6px 0', fontSize: '13px' }}>
              <span style={{
                width: '20px', height: '20px', borderRadius: '50%', flexShrink: 0,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 700,
                background: s.done ? '#dcfce7' : s.active ? '#e0e7ff' : '#f1f5f9',
                color: s.done ? '#16a34a' : s.active ? '#4f46e5' : '#94a3b8'
              }}>{s.done ? '✓' : '•'}</span>
              <span style={{ color: s.active || s.done ? '#0f172a' : '#94a3b8', fontWeight: s.active ? 600 : 500 }}>{s.label}</span>
            </div>
          ))}
        </div>

        {uploading && (
          <div style={{ marginTop: '10px' }}>
            <div style={{ height: '8px', background: '#eef2ff', borderRadius: '999px', overflow: 'hidden' }}>
              <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg, #6366f1, #4f46e5)', transition: 'width 0.3s ease' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#475569', marginTop: '6px' }}>
              <span>{mb(loaded)} / {mb(total)} MB</span>
              <span>{pct}%</span>
            </div>
          </div>
        )}

        <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '14px' }}>Elapsed {mmss}</div>
      </div>
    </div>
  );
};

const GenerateCaseLetterModal = ({
  isOpen,
  onClose,
  call,
  onCaseLetterSaved
}) => {
  const [docList, setDocList] = useState(SLEEPER_DOC_DEFINITIONS);
  const [uploadedFiles, setUploadedFiles] = useState({});
  const [systemDocBlobs, setSystemDocBlobs] = useState({});
  // Docs confirmed to exist (cheap check on open) but not downloaded yet: docKey -> true.
  // Their loader runs only on 👁 View or on Save, so opening the popup costs ~0 MB.
  const [lazyDocs, setLazyDocs] = useState({});
  const lazyLoadersRef = useRef({}); // docKey -> async () => Blob
  const registerLazy = (docKey, loader) => {
    lazyLoadersRef.current[docKey] = loader;
    setLazyDocs(prev => ({ ...prev, [docKey]: true }));
  };
  const loadSignedCertBlob = async (icNo) => {
    const response = await viewSignedCertificate(icNo);
    const signedData = response?.signedData || response?.responseData?.signedData;
    if (!signedData) throw new Error('Signed certificate not found');
    const byteCharacters = atob(signedData);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    return new Blob([new Uint8Array(byteNumbers)], { type: 'application/pdf' });
  };
  // Download a lazy doc once and keep it for later views / save
  const ensureLazyBlob = async (docKey) => {
    if (systemDocBlobs[docKey]) return systemDocBlobs[docKey];
    const loader = lazyLoadersRef.current[docKey];
    if (!loader) return null;
    setLoadingItems(prev => ({ ...prev, [docKey]: true }));
    try {
      const blob = await loader();
      if (!blob || blob.size === 0) throw new Error('Document is empty');
      setSystemDocBlobs(prev => ({ ...prev, [docKey]: blob }));
      return blob;
    } finally {
      setLoadingItems(prev => ({ ...prev, [docKey]: false }));
    }
  };
  const [loadingItems, setLoadingItems] = useState({});
  const [fetchFailed, setFetchFailed] = useState({});
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [merging, setMerging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const trackUpload = (e) => setUploadProgress({ loaded: e.loaded || 0, total: e.total || 0 });
  const [deletingCaseLetter, setDeletingCaseLetter] = useState(false);
  const [showDeleteConfirmDialog, setShowDeleteConfirmDialog] = useState(false);
  const [previewBlobUrl, setPreviewBlobUrl] = useState(null);
  const [viewingDocUrl, setViewingDocUrl] = useState(null);
  const [viewingDocTitle, setViewingDocTitle] = useState('');
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [savedCaseLetter, setSavedCaseLetter] = useState(null);
  // One download of the saved Case Letter per version, shared by Preview, Fullscreen and Download
  const savedPdfCacheRef = useRef({ key: null, blob: null });
  const getSavedPdfBlob = async () => {
    const key = `${callNo}|${savedCaseLetter?.id ?? ""}|${savedCaseLetter?.uploadedAt ?? ""}`;
    if (savedPdfCacheRef.current.key === key && savedPdfCacheRef.current.blob) return savedPdfCacheRef.current.blob;
    const blob = await viewSavedCaseLetterPdf(callNo);
    savedPdfCacheRef.current = { key, blob };
    return blob;
  };
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [orderDirection, setOrderDirection] = useState('bottom-to-top');

  const fileInputRefs = useRef({});

  const callNo = call?.requestId || call?.call_no || call?.callNo || call?.callNumber || '';
  const icNumber = call?.ic_number || call?.icNo || call?.certificateNo || callNo;
  const poNumber = call?.rlyPoSrNo || call?.po_no || call?.poNo || call?.poNumber || call?.rawPoNo || '-';
  const vendorName = call?.vendorName || call?.vendor_name || call?.vendorCode || '-';
  const moduleType = 'SLEEPER';
  const stage = 'SF';

  // Get maximum upload file size in MB: 50 MB for ITP/Annexure in Sleeper, 3 MB for rest
  const getMaxUploadSizeMb = (key) => {
    const isItpOrAnnexure = 
      key === 'ITP' || 
      key === 'ANNEXURES' || 
      key === 'RELEVANT_ANNEXURES' || 
      key === 'ANNEXURE_TO_IC' ||
      docList.find(d => d.key === key)?.isItp;

    if (isItpOrAnnexure) {
      return 50; // 50 MB for Sleeper (ITP / Annexure)
    }
    return 3; // 3 MB for all other documents
  };

  // Initialize on modal open
  useEffect(() => {
    if (!isOpen || !callNo) return;
    setDocList(SLEEPER_DOC_DEFINITIONS);
    setUploadedFiles({});
    setSystemDocBlobs({});
    setLazyDocs({});
    lazyLoadersRef.current = {};
    // Pre-populate loading items for all auto-fetched documents so upload button is not shown initially
    const initialLoading = {};
    SLEEPER_DOC_DEFINITIONS.forEach(d => {
      if (d.isAutoFetch && !d.isDisabled) {
        initialLoading[d.key] = true;
      }
    });
    setLoadingItems(initialLoading);
    setFetchFailed({});
    setPreviewBlobUrl(null);
    setViewingDocUrl(null);
    setErrorMessage('');
    setSuccessMessage('');
    setShowConfirmDialog(false);
    setOrderDirection('bottom-to-top');

    // Auto-fetch metadata and all system documents
    loadAllDocuments(callNo, SLEEPER_DOC_DEFINITIONS);
  }, [isOpen, call, callNo]);

  const getAuthToken = () => {
    return localStorage.getItem('authToken') || localStorage.getItem('token') || '';
  };

  // Main loader for all auto-fetched documents
  const loadAllDocuments = async (cNo, activeDocList) => {
    setLoadingDocs(true);

    // 0. Metadata & Existing Case Letter
    try {
      const meta = await fetchCaseLetterMetadata(cNo, 'SLEEPER');
      if (meta?.existingCaseLetter) {
        setSavedCaseLetter(meta.existingCaseLetter);
      } else {
        try {
          const info = await fetchSavedCaseLetterInfo(cNo);
          if (info && (info.id || info.originalFileName || info.blobFileName)) {
            setSavedCaseLetter(info);
          }
        } catch (infoErr) {
          // ignore
        }
      }
    } catch (e) {
      console.warn('Metadata check error:', e);
      try {
        const info = await fetchSavedCaseLetterInfo(cNo);
        if (info && (info.id || info.originalFileName || info.blobFileName)) {
          setSavedCaseLetter(info);
        }
      } catch (infoErr) {
        // ignore
      }
    }

    // 1. Fetch Call Letter (SR 1)
    (async () => {
      setLoadingItems(prev => ({ ...prev, CALL_LETTER: true }));
      try {
        let enrichedCall = {
          ...call,
          callNumber: cNo,
          call_no: cNo,
          requestId: cNo,
          poNumber: poNumber,
          vendorName: vendorName
        };

        try {
          const res = await apiService.getCallLetterDetails(cNo);
          const dataObj = res?.data || res;
          if (dataObj && (dataObj.responseData || dataObj.data)) {
            const details = dataObj.responseData || dataObj.data;
            enrichedCall = { ...enrichedCall, ...details };
          } else if (dataObj && typeof dataObj === 'object') {
            enrichedCall = { ...enrichedCall, ...dataObj };
          }
        } catch (fetchErr) {
          console.warn('Could not fetch online call letter details, using call context:', fetchErr);
        }

        const user = getStoredUser();
        enrichedCall.rio = enrichedCall.rio || call?.rio || user?.rio || '';

        const doc = generateCallLetterPDF(enrichedCall, false);
        if (doc) {
          const letterBlob = doc.output('blob');
          setSystemDocBlobs(prev => ({ ...prev, CALL_LETTER: letterBlob }));
        } else {
          setFetchFailed(prev => ({ ...prev, CALL_LETTER: true }));
        }
      } catch (clErr) {
        console.warn('Call letter generation error:', clErr);
        setFetchFailed(prev => ({ ...prev, CALL_LETTER: true }));
      } finally {
        setLoadingItems(prev => ({ ...prev, CALL_LETTER: false }));
      }
    })();

    // 2. Fetch PO Document (SR 2)
    (async () => {
      setLoadingItems(prev => ({ ...prev, PO: true }));
      try {
        const candidates = [
          poNumber,
          call?.po_no,
          call?.poNo,
          call?.poNumber,
          call?.rawPoNo
        ].filter(Boolean);

        const allCandidates = [];
        candidates.forEach(c => {
          allCandidates.push(c);
          if (c.includes('/')) {
            c.split('/').forEach(part => {
              const trimmed = part.trim();
              if (trimmed && !allCandidates.includes(trimmed)) {
                allCandidates.push(trimmed);
              }
            });
          }
        });

        const token = getAuthToken();
        let foundPo = false;

        // Only look up the PO path (small JSON) now; the PDF is downloaded on 👁 View or Save
        for (const candidate of allCandidates) {
          if (!candidate || candidate === '-') continue;
          try {
            const poPathRes = await axios.get(`${API_BASE_URL}/vendor/po-pdf-path`, {
              params: { rawPoNo: candidate },
              headers: token ? { Authorization: `Bearer ${token}` } : {}
            });
            const pdfPath = poPathRes.data?.responseData;
            if (pdfPath && typeof pdfPath === 'string') {
              if (pdfPath.startsWith('http') || pdfPath.includes('ireps.gov.in') || pdfPath.includes('blob.core.windows.net')) {
                registerLazy('PO', async () => {
                  const t = getAuthToken();
                  const proxyRes = await axios.get(`${API_BASE_URL}/vendor/proxy-pdf`, {
                    params: { url: pdfPath },
                    headers: t ? { Authorization: `Bearer ${t}` } : {},
                    responseType: 'blob'
                  });
                  return proxyRes.data;
                });
                foundPo = true;
                break;
              }
            }
          } catch (e) {
            // try next candidate
          }
        }

        if (!foundPo) {
          setFetchFailed(prev => ({ ...prev, PO: true }));
        }
      } catch (poErr) {
        console.warn('PO fetch error:', poErr);
        setFetchFailed(prev => ({ ...prev, PO: true }));
      } finally {
        setLoadingItems(prev => ({ ...prev, PO: false }));
      }
    })();

    // 3. Fetch Inspection Photo PDF (SR 19 - 6 pics per page)
    (async () => {
      setLoadingItems(prev => ({ ...prev, PHOTO_PDF: true }));
      try {
        let images = [];
        try {
          const res = await apiService.getInspectionImages(cNo, 'SLEEPER');
          const dataObj = res?.data || res;
          images = dataObj?.responseData || dataObj?.images || dataObj || [];
          if (!Array.isArray(images) && typeof images === 'object') {
            images = images.images || [];
          }
        } catch (fetchErr) {
          console.warn('Could not fetch inspection images from API:', fetchErr);
        }

        if (images && images.length > 0) {
          const formattedImages = images.map(img => {
            let url = img.url || img.photoUrl || img.preview || img.base64Data || img;
            if (typeof url === 'string' && url.startsWith('/api/')) {
              url = `${API_BASE_URL.replace(/\/api$/, '')}${url}`;
            } else if (typeof url === 'string' && url.startsWith('/') && !url.startsWith('http')) {
              url = `${API_BASE_URL}${url}`;
            }
            return {
              ...img,
              url,
              caption: img.caption || img.label || 'Inspection Photo',
              timestamp: img.timestamp || img.createdAt || '',
              remarks: img.remarks || ''  // IE remark printed under the photo
            };
          });

          // Photos exist — the photo files are downloaded and the PDF is built on 👁 View or Save
          registerLazy('PHOTO_PDF', () => generateInspectionPhotosPDF(formattedImages, {
            ...call,
            callNumber: cNo,
            call_no: cNo,
            poNumber,
            vendorName
          }));
        } else {
          setFetchFailed(prev => ({ ...prev, PHOTO_PDF: true }));
        }
      } catch (photoErr) {
        console.warn('Photo PDF generation error:', photoErr);
        setFetchFailed(prev => ({ ...prev, PHOTO_PDF: true }));
      } finally {
        setLoadingItems(prev => ({ ...prev, PHOTO_PDF: false }));
      }
    })();

    // ITP (SR 23): system-generated from the call's records; an IE upload replaces it
    registerLazy('ITP', () => buildSleeperItpPdf(call, cNo));
    setLoadingItems(prev => ({ ...prev, ITP: false }));

    // 4. Fetch Relevant Annexures (SR 22)
    (async () => {
      setLoadingItems(prev => ({ ...prev, RELEVANT_ANNEXURES: true }));
      try {
        const annexureRes = await getAnnexureDocuments(cNo, 'SLEEPER');
        const annexures = annexureRes?.data || annexureRes?.responseData || [];
        if (Array.isArray(annexures) && annexures.length > 0) {
          const primary = annexures[0];
          if (primary?.id) {
            // Annexure record exists (list is small JSON); the file is downloaded on 👁 View or Save
            registerLazy('RELEVANT_ANNEXURES', async () => {
              const token = getAuthToken();
              const base = API_BASE_URL.endsWith('/api') ? API_BASE_URL : `${API_BASE_URL}/api`;
              const resp = await fetch(`${base}/ic-annexures/download/${primary.id}`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {}
              });
              if (!resp.ok) throw new Error('Annexure download failed');
              return resp.blob();
            });
          } else {
            registerLazy('RELEVANT_ANNEXURES', () => buildSleeperAnnexuresPdf(call, cNo));
          }
        } else {
          // No annexure uploaded on record: the system-generated annexures A–H and 1–4 are used
          registerLazy('RELEVANT_ANNEXURES', () => buildSleeperAnnexuresPdf(call, cNo));
        }
      } catch (annexErr) {
        console.warn('Relevant Annexures fetch error:', annexErr);
        setFetchFailed(prev => ({ ...prev, RELEVANT_ANNEXURES: true }));
      } finally {
        setLoadingItems(prev => ({ ...prev, RELEVANT_ANNEXURES: false }));
      }
    })();

    // 5. Fetch IC (Inspection Certificate - SR 25)
    (async () => {
      setLoadingItems(prev => ({ ...prev, IC: true }));
      try {
        const icCandidates = [
          icNumber,
          call?.ic_number,
          call?.icNo,
          call?.certificateNo,
          cNo
        ].filter(Boolean);

        // Existence check only (tiny JSON); the signed IC is downloaded on 👁 View or Save
        let foundIc = false;
        for (const candidate of icCandidates) {
          if (await checkSignedCertificateExists(candidate)) {
            registerLazy('IC', () => loadSignedCertBlob(candidate));
            foundIc = true;
            break;
          }
        }

        if (!foundIc) {
          setFetchFailed(prev => ({ ...prev, IC: true }));
        }
      } catch (icErr) {
        console.warn('IC fetch error:', icErr);
        setFetchFailed(prev => ({ ...prev, IC: true }));
      } finally {
        setLoadingItems(prev => ({ ...prev, IC: false }));
      }
    })();

    setLoadingDocs(false);
  };

  // Handle individual user file upload
  const handleFileUpload = (docKey, file) => {
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setErrorMessage(`"${file.name}" is not a PDF. Only PDF files are allowed.`);
      return;
    }

    const maxMb = getMaxUploadSizeMb(docKey);
    const maxBytes = maxMb * 1024 * 1024;
    if (file.size > maxBytes) {
      const selectedMb = (file.size / (1024 * 1024)).toFixed(2);
      const docName = docList.find(d => d.key === docKey)?.name || docKey;
      setErrorMessage(`"${file.name}" exceeds maximum allowed file size of ${maxMb} MB for ${docName} (Selected file: ${selectedMb} MB).`);
      return;
    }

    setErrorMessage('');
    const blobUrl = URL.createObjectURL(file);
    setUploadedFiles(prev => ({
      ...prev,
      [docKey]: {
        file,
        name: file.name,
        size: file.size,
        blobUrl,
        isUploaded: true
      }
    }));
  };

  const handleRemoveUploadedFile = (docKey) => {
    setUploadedFiles(prev => {
      const copy = { ...prev };
      if (copy[docKey]?.blobUrl) {
        URL.revokeObjectURL(copy[docKey].blobUrl);
      }
      delete copy[docKey];
      return copy;
    });
  };

  // View individual document
  const handleViewIndividualDoc = (doc) => {
    const uploaded = uploadedFiles[doc.key];
    if (uploaded?.blobUrl) {
      setViewingDocTitle(doc.name);
      setViewingDocUrl(uploaded.blobUrl);
      return;
    }

    const systemBlob = systemDocBlobs[doc.key];
    if (systemBlob) {
      const url = URL.createObjectURL(systemBlob);
      setViewingDocTitle(doc.name);
      setViewingDocUrl(url);
      return;
    }

    if (lazyDocs[doc.key]) {
      // First view: download now, then reuse for later views and for Save
      ensureLazyBlob(doc.key)
        .then(blob => {
          if (!blob) return;
          setViewingDocTitle(doc.name);
          setViewingDocUrl(URL.createObjectURL(blob));
        })
        .catch(() => setErrorMessage(`Could not load "${doc.name}". Please try again.`));
      return;
    }

    setErrorMessage(`"${doc.name}" is not available yet. Please upload or generate it.`);
  };

  // Check if document is available
  const isDocAvailable = (doc) => {
    if (uploadedFiles[doc.key]) return true;
    if (systemDocBlobs[doc.key]) return true;
    if (lazyDocs[doc.key]) return true; // exists on server, downloaded on view/save
    return false;
  };

  // Get sequence of documents based on orderDirection
  const getOrderedDocuments = useCallback(() => {
    const copy = [...docList];
    if (orderDirection === 'bottom-to-top') {
      return copy.reverse();
    }
    return copy;
  }, [docList, orderDirection]);

  // Merge All Available Documents
  // eslint-disable-next-line no-unused-vars -- old Merge & Preview flow, kept for rollback
  const handleMergePdfs = async () => {
    const anyFetching = Object.values(loadingItems).some(Boolean);
    if (anyFetching) {
      setErrorMessage('Please wait — some documents are still being fetched. Try merging once all fetches complete.');
      return;
    }
    const missingMandatory = docList.filter(d => d.isMandatory && !d.isDisabled && !isDocAvailable(d));
    if (missingMandatory.length > 0) {
      const names = missingMandatory.map(d => d.name || d.key).join(', ');
      setErrorMessage(`Mandatory document(s) must be uploaded before merging: ${names}`);
      return;
    }
    try {
      setMerging(true);
      setErrorMessage('');
      setSuccessMessage('');

      const orderedList = getOrderedDocuments();
      const formData = new FormData();
      let attachedCount = 0;

      for (let i = 0; i < orderedList.length; i++) {
        const doc = orderedList[i];
        const uploaded = uploadedFiles[doc.key];
        const systemBlob = systemDocBlobs[doc.key];
        const filePrefix = String(i + 1).padStart(2, '0');

        if (uploaded?.file) {
          formData.append('files', uploaded.file, `${filePrefix}_${doc.srNo}_${doc.key}.pdf`);
          attachedCount++;
        } else if (systemBlob) {
          const file = new File([systemBlob], `${filePrefix}_${doc.srNo}_${doc.key}.pdf`, { type: 'application/pdf' });
          formData.append('files', file);
          attachedCount++;
        }
      }

      if (attachedCount === 0) {
        setErrorMessage('No documents are currently available to merge. Please ensure at least one document is available or uploaded.');
        setMerging(false);
        return;
      }

      const mergedPdfBlob = await mergePreviewCaseLetter(formData, trackUpload);
      const url = URL.createObjectURL(mergedPdfBlob);
      setPreviewBlobUrl(url);
      setSuccessMessage(`Successfully merged ${attachedCount} documents! Review the preview below.`);
    } catch (err) {
      console.error('Merge error:', err);
      let errorMsg = err.message || 'Failed to merge documents into Case Letter PDF.';
      if (err.response) {
        const headerErr = err.response.headers?.['x-error-message'];
        if (headerErr) {
          errorMsg = headerErr;
        } else if (err.response.data instanceof Blob) {
          try {
            const text = await err.response.data.text();
            const parsed = JSON.parse(text);
            if (parsed.message) errorMsg = parsed.message;
          } catch (_) {}
        } else if (err.response.data?.message) {
          errorMsg = err.response.data.message;
        }
      }
      setErrorMessage(errorMsg);
    } finally {
      setUploadProgress(null);
      setMerging(false);
    }
  };

  // Confirm and Save to Azure Blob Storage
  const handleConfirmSave = async () => {
    setShowConfirmDialog(false);
    try {
      setSaving(true);
      setErrorMessage('');
      setSuccessMessage('');

      const orderedList = getOrderedDocuments();
      const formData = new FormData();
      formData.append('callNo', callNo);
      formData.append('icNumber', icNumber || '');
      formData.append('moduleType', 'SLEEPER');
      formData.append('stage', 'SF');
      formData.append('uploadedBy', localStorage.getItem('username') || localStorage.getItem('userName') || 'Inspecting Engineer');

      // Download lazy docs now — only once, at save time — unless the user uploaded a replacement
      const resolvedBlobs = { ...systemDocBlobs };
      for (const key of Object.keys(lazyDocs)) {
        if (!resolvedBlobs[key] && !uploadedFiles[key]?.file) {
          try {
            resolvedBlobs[key] = await ensureLazyBlob(key);
          } catch (e) {
            const d = orderedList.find(x => x.key === key);
            setErrorMessage(`Could not download "${d?.name || key}" for merging. Please try again.`);
            setSaving(false);
            return;
          }
        }
      }

      let attachedCount = 0;
      for (let i = 0; i < orderedList.length; i++) {
        const doc = orderedList[i];
        const uploaded = uploadedFiles[doc.key];
        const systemBlob = resolvedBlobs[doc.key];
        const filePrefix = String(i + 1).padStart(2, '0');

        if (uploaded?.file) {
          formData.append('files', uploaded.file, `${filePrefix}_${doc.srNo}_${doc.key}.pdf`);
          attachedCount++;
        } else if (systemBlob) {
          const file = new File([systemBlob], `${filePrefix}_${doc.srNo}_${doc.key}.pdf`, { type: 'application/pdf' });
          formData.append('files', file);
          attachedCount++;
        }
      }

      if (attachedCount === 0) {
        setErrorMessage('Cannot save empty case letter. Please upload or merge at least one document.');
        setSaving(false);
        return;
      }

      // ER / EF / SF / RPF: saved only after the IE's digital signature (pages after the IC), compressed before signing
      const needsEsign = CASE_LETTER_ESIGN_STAGES.includes('SF');
      if (needsEsign) setSuccessMessage('Preparing the case letter for e-sign. Connect the USB token and enter the PIN when asked.');
      const res = needsEsign ? await esignAndSaveCaseLetter(formData) : await saveCaseLetter(formData, trackUpload);
      if (res && res.status === 'success') {
        setSavedCaseLetter(res.data);
        setSuccessMessage(`Case Letter for call ${callNo} has been ${needsEsign ? 'e-signed' : 'merged'} and saved successfully!`);
        if (onCaseLetterSaved) {
          onCaseLetterSaved(res.data);
        }
      } else {
        setErrorMessage(res?.message || 'Failed to save Case Letter.');
      }
    } catch (err) {
      console.error('Save Case Letter error:', err);
      setSuccessMessage('');
      if (!err?.shownByBridge) setErrorMessage(err.message || 'Error occurred while saving Case Letter. Please try again.');
    } finally {
      setUploadProgress(null);
      setSaving(false);
    }
  };

  // Delete saved Case Letter and unlock matrix
  const handleDeleteCaseLetter = async () => {
    setShowDeleteConfirmDialog(false);
    try {
      setDeletingCaseLetter(true);
      setErrorMessage('');
      setSuccessMessage('');
      await deleteSavedCaseLetter(callNo);
      savedPdfCacheRef.current = { key: null, blob: null }; // drop the cached copy of the deleted letter
      setSavedCaseLetter(null);
      if (previewBlobUrl) {
        URL.revokeObjectURL(previewBlobUrl);
        setPreviewBlobUrl(null);
      }
      setSuccessMessage(`Case Letter for call ${callNo} deleted successfully. Document matrix is now unlocked.`);
      if (onCaseLetterSaved) {
        onCaseLetterSaved(null);
      }
    } catch (err) {
      console.error('Delete Case Letter error:', err);
      setErrorMessage(err.message || 'Failed to delete Case Letter.');
    } finally {
      setDeletingCaseLetter(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 99999, padding: '14px'
      }}
      onClick={e => {
        if (e.target === e.currentTarget && !merging && !saving) {
          onClose();
        }
      }}
    >
      <div style={{
        background: '#ffffff',
        borderRadius: '20px',
        width: '96%',
        maxWidth: '1350px',
        maxHeight: '94vh',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
        overflow: 'hidden',
        position: 'relative',
        border: '1px solid #e2e8f0'
      }}>
        {(merging || saving) && <MergeProgressOverlay mode={saving ? 'save' : 'merge'} progress={uploadProgress} />}
        
        {/* MODAL HEADER */}
        <div style={{
          padding: '14px 18px',
          background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid #334155'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{
                background: 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)',
                color: '#ffffff',
                padding: '4px 10px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: '700',
                letterSpacing: '0.5px'
              }}>
                SLEEPER • SF
              </span>
              <h2 style={{ fontSize: '19px', fontWeight: '700', margin: 0, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#818cf8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                  <polyline points="14 2 14 8 20 8"></polyline>
                  <line x1="16" y1="13" x2="8" y2="13"></line>
                  <line x1="16" y1="17" x2="8" y2="17"></line>
                  <polyline points="10 9 9 9 8 9"></polyline>
                </svg>
                Upload/ Generate Inspection Call Documents
              </h2>
            </div>
            <p style={{ margin: '6px 0 0', fontSize: '13px', color: '#94a3b8' }}>
              Call No: <strong style={{ color: '#e2e8f0' }}>{callNo}</strong> | 
              PO No: <strong style={{ color: '#e2e8f0' }}>{poNumber}</strong> | 
              IC No: <strong style={{ color: '#e2e8f0' }}>{icNumber}</strong> | 
              Vendor: <strong style={{ color: '#e2e8f0' }}>{vendorName}</strong>
            </p>
          </div>

          <button
            disabled={merging || saving}
            onClick={onClose}
            style={{
              background: 'rgba(255, 255, 255, 0.1)',
              border: 'none',
              borderRadius: '50%',
              width: '36px',
              height: '36px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              cursor: merging || saving ? 'not-allowed' : 'pointer',
              opacity: merging || saving ? 0.4 : 1,
              fontSize: '18px',
              transition: 'background 0.2s'
            }}
            onMouseEnter={e => {
              if (!merging && !saving) e.currentTarget.style.background = 'rgba(255, 255, 255, 0.2)';
            }}
            onMouseLeave={e => {
              if (!merging && !saving) e.currentTarget.style.background = 'rgba(255, 255, 255, 0.1)';
            }}
            title={merging || saving ? 'Please wait, operation in progress...' : 'Close Modal'}
          >
            ✕
          </button>
        </div>

        {/* NOTIFICATIONS */}
        {errorMessage && (
          <div style={{
            background: '#fef2f2', color: '#991b1b',
            borderLeft: '4px solid #ef4444',
            padding: '10px 24px', fontSize: '13px', fontWeight: '500', display: 'flex', alignItems: 'center', gap: '8px'
          }}>
            <span>⚠️</span> <span>{errorMessage}</span>
          </div>
        )}
        {successMessage && (
          <div style={{
            background: '#f0fdf4', color: '#166534',
            borderLeft: '4px solid #22c55e',
            padding: '10px 24px', fontSize: '13px', fontWeight: '500', display: 'flex', alignItems: 'center', gap: '8px'
          }}>
            <span>✅</span> <span>{successMessage}</span>
          </div>
        )}

        {/* MODAL BODY (TWO COLUMN LAYOUT) */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: previewBlobUrl ? '1.15fr 1fr' : '1fr',
          gap: '14px',
          padding: '14px 18px',
          overflowY: 'auto',
          flex: 1
        }}>
           {/* LEFT: DOCUMENT CHECKLIST TABLE */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            
            {/* LOCKED BANNER WHEN CASE LETTER EXISTS */}
            {savedCaseLetter && (
              <div style={{
                background: '#f0fdf4',
                border: '1px dashed #86efac',
                borderRadius: '12px',
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px'
              }}>
                <span style={{ fontSize: '22px' }}>🔒</span>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#166534' }}>
                    Case Letter already generated & saved for this call
                  </div>
                  <div style={{ fontSize: '12px', color: '#15803d', marginTop: '2px' }}>
                    Document upload and merging are disabled. You can preview, view, or download the active Case Letter below. To upload new documents or re-merge, delete the current Case Letter first.
                  </div>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: '700', margin: 0, color: '#1e293b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>📋</span> Required Document Matrix ({docList.length} Items)
                </h3>
                <span style={{ fontSize: '12px', color: '#64748b' }}>
                  Accepted format: PDF only. Max size: 50 MB for ITP/Annexure, 3 MB for other documents.
                </span>
              </div>
            </div>

            {/* TABLE */}
            <div style={{
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              overflow: 'hidden',
              boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
              maxHeight: '480px',
              overflowY: 'auto',
              opacity: savedCaseLetter ? 0.85 : 1
            }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12.5px' }}>
                <thead style={{ position: 'sticky', top: 0, zIndex: 2 }}>
                  <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569', fontWeight: '700' }}>
                    <th style={{ padding: '10px 12px', width: '60px', textAlign: 'center' }}>SR NO</th>
                    <th style={{ padding: '10px 12px' }}>Name of Document</th>
                    <th style={{ padding: '10px 12px', width: '140px' }}>Current Source</th>
                    <th style={{ padding: '10px 12px', width: '110px', textAlign: 'center' }}>Status</th>
                    <th style={{ padding: '10px 12px', width: '190px', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {[...docList].reverse().map((doc, index) => {
                    const available = isDocAvailable(doc);
                    const uploaded = uploadedFiles[doc.key];
                    const isLoadingThis = loadingItems[doc.key];
                    const isFetched = Boolean(systemDocBlobs[doc.key] || lazyDocs[doc.key]);
                    const isFailed = Boolean(fetchFailed[doc.key]);
                    const maxMb = getMaxUploadSizeMb(doc.key);

                    // Show upload only if:
                    // 1. Not disabled
                    // 2. Not fetched by system
                    // 3. Not currently loading
                    // 4. User already uploaded OR it's a manual upload doc (!doc.isAutoFetch) OR auto-fetch failed
                    const canUpload = !doc.isDisabled && (doc.allowUploadOverride || (!isLoadingThis && !isFetched && (uploaded || !doc.isAutoFetch || isFailed)));

                    return (
                      <tr
                        key={doc.key}
                        style={{
                          borderBottom: index !== docList.length - 1 ? '1px solid #f1f5f9' : 'none',
                          background: available ? '#f0fdf4' : (doc.isDisabled ? '#fafafa' : (index % 2 === 0 ? '#ffffff' : '#f8fafc')),
                          opacity: doc.isDisabled ? 0.75 : 1,
                          transition: 'background 0.2s'
                        }}
                      >
                        <td style={{ padding: '10px 12px', fontWeight: '700', color: '#64748b', textAlign: 'center' }}>
                          <span style={{
                            display: 'inline-block',
                            width: '24px',
                            height: '24px',
                            lineHeight: '24px',
                            borderRadius: '50%',
                            background: '#e2e8f0',
                            color: '#1e293b',
                            fontSize: '11px',
                            fontWeight: '700'
                          }}>
                            {index + 1}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ fontWeight: '600', color: '#1e293b', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                            <span>{doc.name}</span>
                            {doc.isMandatory && (
                              <span style={{ fontSize: '10px', background: '#fef2f2', color: '#dc2626', border: '1px solid #fca5a5', padding: '1px 6px', borderRadius: '4px', fontWeight: '700' }}>
                                Mandatory
                              </span>
                            )}
                            {doc.isDisabled && (
                              <span style={{ fontSize: '10px', background: '#f1f5f9', color: '#64748b', border: '1px solid #cbd5e1', padding: '1px 6px', borderRadius: '4px', fontWeight: '600' }}>
                                To be Developed
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                            {uploaded ? (
                              <span style={{ color: '#059669', fontWeight: '600' }}>
                                📁 {uploaded.name} ({(uploaded.size / (1024 * 1024)).toFixed(2)} MB)
                              </span>
                            ) : (
                              <span>
                                Final Source: {doc.finalSource} {doc.remarks && !doc.isDisabled ? `(${doc.remarks})` : ''}
                                {!doc.isDisabled && (
                                  <span style={{ marginLeft: '6px', color: '#94a3b8' }}>
                                    • Max {maxMb} MB
                                  </span>
                                )}
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: '10px 12px', color: '#475569', fontSize: '12px' }}>
                          <span style={{
                            display: 'inline-block',
                            background: doc.isDisabled ? '#f1f5f9' : (doc.isSystem ? '#e0f2fe' : '#f1f5f9'),
                            color: doc.isDisabled ? '#94a3b8' : (doc.isSystem ? '#0369a1' : '#475569'),
                            padding: '2px 8px',
                            borderRadius: '6px',
                            fontWeight: '600',
                            fontSize: '11px'
                          }}>
                            {doc.currentSource}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                          {isLoadingThis ? (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: '4px',
                              background: '#eff6ff', color: '#1d4ed8',
                              padding: '3px 8px', borderRadius: '6px',
                              fontSize: '11px', fontWeight: '600'
                            }}>
                              Fetching...
                            </span>
                          ) : available ? (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: '4px',
                              background: '#dcfce7', color: '#166534',
                              padding: '3px 8px', borderRadius: '6px',
                              fontSize: '11px', fontWeight: '700'
                            }}>
                              ✓ Available
                            </span>
                          ) : doc.isDisabled ? (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: '4px',
                              background: '#f8fafc', color: '#94a3b8',
                              padding: '3px 8px', borderRadius: '6px',
                              fontSize: '11px', fontWeight: '500'
                            }}>
                              Inactive
                            </span>
                          ) : (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: '4px',
                              background: '#f1f5f9', color: '#64748b',
                              padding: '3px 8px', borderRadius: '6px',
                              fontSize: '11px', fontWeight: '600'
                            }}>
                              Pending
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center', justifyContent: 'flex-end' }}>
                            {/* View PDF Button */}
                            {available && (
                              <button
                                onClick={() => handleViewIndividualDoc(doc)}
                                style={{
                                  display: 'inline-flex', alignItems: 'center', gap: '4px',
                                  padding: '5px 10px',
                                  background: '#3b82f6',
                                  color: '#ffffff',
                                  border: 'none',
                                  borderRadius: '6px',
                                  fontSize: '11px',
                                  fontWeight: '600',
                                  cursor: 'pointer'
                                }}
                                title="View document in viewer"
                              >
                                View PDF
                              </button>
                            )}

                            {/* Disabled rows show To be Developed message */}
                            {doc.isDisabled ? (
                              <span style={{
                                fontSize: '11px',
                                color: '#94a3b8',
                                fontStyle: 'italic',
                                padding: '4px 8px',
                                background: '#f8fafc',
                                borderRadius: '4px',
                                border: '1px dashed #cbd5e1'
                              }}>
                                To be Developed
                              </span>
                            ) : isLoadingThis && !doc.allowUploadOverride ? (
                              <span style={{
                                fontSize: '11px',
                                color: '#64748b',
                                fontStyle: 'italic',
                                padding: '4px 8px'
                              }}>
                                Fetching...
                              </span>
                            ) : isFetched && !doc.allowUploadOverride ? (
                              /* Documents fetched from system should not provide a replace button */
                              null
                            ) : canUpload ? (
                              /* Active rows provide Upload / Replace / Remove functionality */
                              <>
                                <div>
                                  <input
                                    type="file"
                                    accept=".pdf,application/pdf"
                                    ref={el => (fileInputRefs.current[doc.key] = el)}
                                    style={{ display: 'none' }}
                                    disabled={merging || saving || Boolean(savedCaseLetter)}
                                    onChange={e => handleFileUpload(doc.key, e.target.files?.[0])}
                                  />
                                  <button
                                    disabled={merging || saving || Boolean(savedCaseLetter)}
                                    onClick={() => !savedCaseLetter && fileInputRefs.current[doc.key]?.click()}
                                    style={{
                                      display: 'inline-flex', alignItems: 'center', gap: '4px',
                                      padding: '5px 10px',
                                      background: uploaded ? '#f8fafc' : '#ffffff',
                                      color: '#334155',
                                      border: '1px solid #cbd5e1',
                                      borderRadius: '6px',
                                      fontSize: '11px',
                                      fontWeight: '600',
                                      cursor: merging || saving || savedCaseLetter ? 'not-allowed' : 'pointer',
                                      opacity: merging || saving || savedCaseLetter ? 0.4 : 1
                                    }}
                                    title={savedCaseLetter ? 'Case Letter already saved. Delete current Case Letter to upload replacements.' : (uploaded ? `Replace PDF (Max ${maxMb} MB)` : `Upload PDF (Max ${maxMb} MB)`)}
                                  >
                                    {uploaded ? 'Replace' : 'Upload'}
                                  </button>
                                </div>

                                {/* Remove Upload Button */}
                                {uploaded && (
                                  <button
                                    disabled={merging || saving || Boolean(savedCaseLetter)}
                                    onClick={() => handleRemoveUploadedFile(doc.key)}
                                    style={{
                                      background: '#fee2e2',
                                      color: '#b91c1c',
                                      border: '1px solid #fecaca',
                                      borderRadius: '6px',
                                      padding: '5px 8px',
                                      cursor: merging || saving || savedCaseLetter ? 'not-allowed' : 'pointer',
                                      opacity: merging || saving || savedCaseLetter ? 0.4 : 1,
                                      fontSize: '11px'
                                    }}
                                    title={savedCaseLetter ? 'Case Letter already saved. Delete current Case Letter to modify documents.' : 'Remove uploaded file'}
                                  >
                                    🗑️
                                  </button>
                                )}
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* ACTION TOOLBAR */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '16px',
              background: '#f8fafc',
              borderRadius: '12px',
              border: '1px solid #e2e8f0',
              marginTop: '4px'
            }}>
              <div>
                <span style={{ fontSize: '13px', fontWeight: '700', color: '#1e293b' }}>
                  Available to Merge: {docList.filter(d => isDocAvailable(d)).length} of {docList.length}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                {(() => {
                  const anyFetching = Object.values(loadingItems).some(Boolean);
                  const missingMandatory = docList.filter(d => d.isMandatory && !d.isDisabled && !isDocAvailable(d));
                  const mergeBlocked = merging || saving || loadingDocs || Boolean(savedCaseLetter) || anyFetching || missingMandatory.length > 0;
                  const mergeTitle = savedCaseLetter
                    ? 'Case Letter already saved. Delete current Case Letter below to re-merge.'
                    : anyFetching
                      ? 'Please wait — documents are still being fetched.'
                      : missingMandatory.length > 0
                        ? `Upload mandatory document(s) first: ${missingMandatory.map(d => d.name || d.key).join(', ')}`
                        : loadingDocs ? 'Please wait while documents are loading...' : 'Merge all available documents in the order shown and save';
                  return (
                <button
                  disabled={mergeBlocked}
                  onClick={() => setShowConfirmDialog(true)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '6px',
                    padding: '10px 18px',
                    background: (merging || loadingDocs || savedCaseLetter) ? '#94a3b8' : 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '13px',
                    fontWeight: '700',
                    cursor: mergeBlocked ? 'not-allowed' : 'pointer',
                    boxShadow: (merging || loadingDocs || savedCaseLetter) ? 'none' : '0 4px 12px rgba(79, 70, 229, 0.25)',
                    opacity: savedCaseLetter ? 0.6 : (mergeBlocked ? 0.7 : 1)
                  }}
                  title={mergeTitle}
                >
                  {saving ? 'Merging & Saving...' : (loadingDocs ? 'Loading Documents...' : (savedCaseLetter ? '🔒 Case Letter Saved' : 'Save Case Letter'))}
                </button>
                  );
                })()}

                {false && previewBlobUrl && !savedCaseLetter && ( /* old Save button — replaced by the single Save button above */
                  <button
                    disabled={saving}
                    onClick={() => setShowConfirmDialog(true)}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '6px',
                      padding: '10px 18px',
                      background: saving ? '#94a3b8' : 'linear-gradient(135deg, #16a34a 0%, #15803d 100%)',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      fontSize: '13px',
                      fontWeight: '700',
                      cursor: saving ? 'not-allowed' : 'pointer',
                      boxShadow: '0 4px 12px rgba(22, 163, 74, 0.25)'
                    }}
                  >
                    {saving ? 'Compressing & Saving...' : 'Save Case Letter'}
                  </button>
                )}
              </div>
            </div>

            {/* SAVED CASE LETTER INFO CARD */}
            {savedCaseLetter && (
              <div style={{
                background: 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)',
                border: '1px solid #86efac',
                borderRadius: '12px',
                padding: '14px 18px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                boxShadow: '0 2px 4px rgba(22, 163, 74, 0.08)'
              }}>
                <div style={{ flex: 1, minWidth: '260px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ color: '#16a34a', fontWeight: '700', fontSize: '13.5px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span>📁</span> Saved Case Letter Available
                    </span>
                    <span style={{ fontSize: '11px', background: '#bbf7d0', color: '#166534', padding: '2px 8px', borderRadius: '4px', fontWeight: '700' }}>
                      ACTIVE
                    </span>
                  </div>
                  <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#15803d' }}>
                    File: <strong>{savedCaseLetter.originalFileName || savedCaseLetter.blobFileName || `Case_Letter_${callNo}.pdf`}</strong> | 
                    Size: <strong>{((savedCaseLetter.fileSizeCompressed || savedCaseLetter.fileSizeOriginal || 0) / (1024 * 1024)).toFixed(2)} MB</strong> | 
                    Saved On: <strong>{new Date(savedCaseLetter.uploadedAt || Date.now()).toLocaleString('en-GB')}</strong>
                  </p>
                  <p style={{ margin: '4px 0 0', fontSize: '11.5px', color: '#166534' }}>
                    To upload replacements or generate a fresh Case Letter, click <strong>Delete</strong> below.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {/* Preview Dossier + Fullscreen hidden: saved letter is only downloaded (saves outbound MB) */}
                  {false && (<>
                  <button
                    onClick={async () => {
                      try {
                        setErrorMessage('');
                        const blob = await getSavedPdfBlob();
                        if (previewBlobUrl) {
                          URL.revokeObjectURL(previewBlobUrl);
                        }
                        const url = URL.createObjectURL(blob);
                        setPreviewBlobUrl(url);
                        setSuccessMessage('Loaded saved Case Letter into preview panel.');
                      } catch (e) {
                        setErrorMessage('Could not load saved Case Letter PDF.');
                      }
                    }}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '4px',
                      padding: '7px 13px',
                      background: '#3b82f6',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      boxShadow: '0 2px 4px rgba(59, 130, 246, 0.2)'
                    }}
                  >
                    👁️ Preview Dossier
                  </button>

                  <button
                    onClick={async () => {
                      try {
                        const blob = await getSavedPdfBlob();
                        const url = URL.createObjectURL(blob);
                        setViewingDocTitle(`Saved Case Letter: ${callNo}`);
                        setViewingDocUrl(url);
                      } catch (e) {
                        setErrorMessage('Could not load saved Case Letter PDF.');
                      }
                    }}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '4px',
                      padding: '7px 13px',
                      background: '#ffffff',
                      color: '#166534',
                      border: '1px solid #86efac',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    🔍 Fullscreen
                  </button>
                  </>)}

                  <button
                    onClick={async () => {
                      try {
                        const blob = await getSavedPdfBlob();
                        const url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `Case_Letter_${callNo}.pdf`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        setTimeout(() => URL.revokeObjectURL(url), 1000);
                      } catch (e) {
                        downloadSavedCaseLetterPdf(callNo);
                      }
                    }}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '4px',
                      padding: '7px 13px',
                      background: '#16a34a',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      boxShadow: '0 2px 4px rgba(22, 163, 74, 0.2)'
                    }}
                  >
                    ⬇️ Download
                  </button>

                  <button
                    disabled={deletingCaseLetter}
                    onClick={() => setShowDeleteConfirmDialog(true)}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '4px',
                      padding: '7px 13px',
                      background: '#fee2e2',
                      color: '#dc2626',
                      border: '1px solid #fecaca',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: deletingCaseLetter ? 'not-allowed' : 'pointer',
                      boxShadow: '0 2px 4px rgba(220, 38, 38, 0.1)'
                    }}
                    title="Delete current Case Letter to unlock matrix"
                  >
                    🗑️ {deletingCaseLetter ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: PDF PREVIEW PANEL */}
          {previewBlobUrl && (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '12px',
              overflow: 'hidden',
              height: '100%',
              minHeight: '520px'
            }}>
              <div style={{
                padding: '10px 16px',
                background: '#0f172a',
                color: '#ffffff',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}>
                <span style={{ fontSize: '13px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  📄 Case Letter Dossier Preview
                </span>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    onClick={() => window.open(previewBlobUrl, '_blank')}
                    style={{
                      background: 'rgba(255, 255, 255, 0.15)',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '4px 8px',
                      fontSize: '11px',
                      cursor: 'pointer'
                    }}
                  >
                    Open New Tab ↗
                  </button>
                  <button
                    onClick={() => setPreviewBlobUrl(null)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#94a3b8',
                      fontSize: '16px',
                      cursor: 'pointer',
                      padding: '0 4px'
                    }}
                  >
                    ✕
                  </button>
                </div>
              </div>
              <iframe
                src={previewBlobUrl}
                title="Case Letter PDF Preview"
                style={{ width: '100%', height: '100%', flex: 1, border: 'none' }}
              />
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div style={{
          padding: '12px 24px',
          background: '#f8fafc',
          borderTop: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <span style={{ fontSize: '12px', color: '#64748b' }}>
            Module: <strong>Sleeper (SF)</strong> • Case Letter Dossier
          </span>
          <button
            disabled={merging || saving}
            onClick={onClose}
            style={{
              padding: '8px 20px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#475569',
              fontWeight: '700',
              fontSize: '13px',
              cursor: merging || saving ? 'not-allowed' : 'pointer',
              opacity: merging || saving ? 0.5 : 1
            }}
          >
            Close
          </button>
        </div>

      </div>

      {/* INDIVIDUAL DOCUMENT VIEWER MODAL */}
      {viewingDocUrl && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.85)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 100000, padding: '16px'
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            width: '90%',
            maxWidth: '1100px',
            height: '90vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}>
            <div style={{ padding: '12px 16px 12px 20px', background: '#ffffff', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#0f172a', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={viewingDocTitle}>{viewingDocTitle}</h3>
              <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                <button type="button" onClick={() => window.open(viewingDocUrl, '_blank')} style={{ height: '32px', padding: '0 12px', background: '#ffffff', color: '#334155', border: '1px solid #e2e8f0', borderRadius: '8px', fontSize: '13px', fontWeight: 500, cursor: 'pointer' }}>
                  Open in new tab
                </button>
                <button
                  type="button"
                  aria-label="Close preview"
                  onClick={() => {
                    setViewingDocUrl(null);
                    setViewingDocTitle('');
                  }}
                  style={{ width: '32px', height: '32px', background: 'transparent', color: '#475569', border: '1px solid #e2e8f0', borderRadius: '8px', fontSize: '18px', lineHeight: 1, cursor: 'pointer' }}
                >
                  ×
                </button>
              </div>
            </div>
            <iframe
              src={viewingDocUrl}
              title={viewingDocTitle}
              style={{ width: '100%', height: '100%', flex: 1, border: 'none' }}
            />
          </div>
        </div>
      )}

      {/* CONFIRMATION SAVE DIALOG */}
      {showConfirmDialog && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.7)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 100001, padding: '14px'
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '480px',
            padding: '16px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)'
          }}>
            <h3 style={{ margin: '0 0 12px', fontSize: '18px', fontWeight: '700', color: '#0f172a' }}>
              {savedCaseLetter ? 'Confirm Update Case Letter' : 'Confirm Save Case Letter'}
            </h3>
            <p style={{ margin: '0 0 20px', fontSize: '13.5px', color: '#475569', lineHeight: '1.5' }}>
              {savedCaseLetter ? (
                <>
                  An active Case Letter is already on record for call <strong>{callNo}</strong>.
                  <br /><br />
                  Saving will merge the current documents into a <strong>new updated version</strong> and supersede the existing Case Letter.
                </>
              ) : (
                <>
                  Are you sure you want to save the final Case Letter for call <strong>{callNo}</strong>?
                  <br /><br />
                  All available documents will be merged and saved as the official Case Letter dossier for this call.
                </>
              )}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                onClick={() => setShowConfirmDialog(false)}
                style={{
                  padding: '8px 18px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#475569',
                  fontWeight: '600',
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmSave}
                style={{
                  padding: '8px 20px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#16a34a',
                  color: '#ffffff',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                {CASE_LETTER_ESIGN_STAGES.includes('SF') ? 'Yes, E-sign & Save' : 'Yes, Save Case Letter'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION DELETE DIALOG */}
      {showDeleteConfirmDialog && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.7)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 100002, padding: '14px'
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '460px',
            padding: '16px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)'
          }}>
            <div style={{
              width: '48px', height: '48px', background: '#fee2e2', color: '#dc2626',
              borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '22px', margin: '0 auto 12px'
            }}>
              🗑️
            </div>
            <h3 style={{ margin: '0 0 10px', fontSize: '17px', fontWeight: '700', color: '#0f172a', textAlign: 'center' }}>
              Delete Saved Case Letter?
            </h3>
            <p style={{ margin: '0 0 20px', fontSize: '13px', color: '#475569', lineHeight: '1.5', textAlign: 'center' }}>
              Are you sure you want to delete the active Case Letter for call <strong>{callNo}</strong>?
              <br /><br />
              This will remove the current Case Letter and unlock the document matrix so you can upload or merge a new Case Letter.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                disabled={deletingCaseLetter}
                onClick={() => setShowDeleteConfirmDialog(false)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#475569',
                  fontWeight: '600',
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                disabled={deletingCaseLetter}
                onClick={handleDeleteCaseLetter}
                style={{
                  padding: '8px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#dc2626',
                  color: '#ffffff',
                  fontWeight: '700',
                  fontSize: '13px',
                  cursor: deletingCaseLetter ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 6px -1px rgba(220, 38, 38, 0.25)'
                }}
              >
                {deletingCaseLetter ? 'Deleting...' : 'Yes, Delete Case Letter'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GenerateCaseLetterModal;
