import React, { useState, useEffect, useRef, useCallback } from 'react';
import { getBaseUrl } from '../services/apiConfig';
import { getStoredUser } from '../services/authService';
import { viewSignedCertificate, checkSignedCertificateExists } from '../services/certificateService';
import { generateRailpadCallLetterPDF } from '../utils/generateCallLetterPDF';
import { generateInspectionPhotosPDF } from '../utils/generateInspectionPhotosPDF';
import RailpadProcessAnnexureA from './ProcessInspection/RailpadProcessAnnexureA';
import RailpadFinalPdfGenerator from './FinalInspection/RailpadFinalPdfGenerator';
import { isAzureBlobUrl, fetchStoredFile } from '../services/storedFileService';
import { getPlantCalibration, calibrationDocBlobs, plantIdOf } from '../services/plantCalibrationService';
import { 
  fetchCaseLetterMetadata, 
  fetchSavedCaseLetterInfo,
  mergePreviewCaseLetter, 
  saveCaseLetter, 
  viewSavedCaseLetterPdf, 
  downloadSavedCaseLetterPdf,
  deleteSavedCaseLetter
} from '../services/caseLetterService';
import { CASE_LETTER_ESIGN_STAGES, esignAndSaveCaseLetter } from '../utils/caseLetterEsign';
import CornerToast from './common/CornerToast';


// Master document definitions for Railpad module matching 16-item specification
export const RAILPAD_DOC_DEFINITIONS = [
  { srNo: 1, key: 'CALL_LETTER', name: 'Call Letter', currentSource: 'System Generated', finalSource: 'System Generated', rpp: true, rpf: true, isAutoFetch: true, isSystem: true },
  { srNo: 2, key: 'PO', name: 'PO', currentSource: 'IREPS', finalSource: 'IREPS', rpp: true, rpf: true, isAutoFetch: true, isSystem: true },
  { srNo: 3, key: 'MA', name: 'MA', currentSource: 'Upload PDF', finalSource: 'IREPS', rpp: true, rpf: true, isAutoFetch: false, isSystem: false },
  { srNo: 4, key: 'QAP', name: 'QAP', currentSource: 'System Generated', finalSource: 'Plant wise Stationary Document to be uploaded by Vendor', rpp: true, rpf: true, isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  // From the plant's calibration register (vendor Calibration module); IE uploads when the vendor has not attached it
  { srNo: 5, key: 'FIRMS_APPROVAL', name: "Firms Approval Letter", currentSource: 'Calibration Module', finalSource: 'Calibration Module', rpp: true, rpf: true, isAutoFetch: true, isSystem: true, remarks: 'RDSO firm approval PDF from plant calibration register' },
  { srNo: 6, key: 'GAUGE_APPROVAL', name: 'Gauge Approval Letter', currentSource: 'Calibration Module', finalSource: 'Calibration Module', rpp: true, rpf: true, isAutoFetch: true, isSystem: true, remarks: 'Gauge approval PDF from plant calibration register' },
  { srNo: 7, key: 'CALIBRATION_CERT', name: 'Instrument & Equipment Calibration Certificate', currentSource: 'Calibration Module', finalSource: 'Calibration Module', rpp: true, rpf: true, isAutoFetch: true, isSystem: true, remarks: 'Combined calibration certificate from plant calibration register' },
  { srNo: 8, key: 'RUBBER_LICENCE_PURCHASER', name: 'Rubber Licence Purchaser', currentSource: 'System Generated', finalSource: 'Calibration Module', rpp: true, rpf: true, isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 9, key: 'RUBBER_LICENCE_MANUFACTURER', name: 'Rubber Licence Manufacturer', currentSource: 'System Generated', finalSource: 'Calibration Module', rpp: true, rpf: true, isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 10, key: 'MTC_TEST_CERT', name: 'MTC Test Certificate', currentSource: 'System Generated', finalSource: 'Uploaded by Vendor', rpp: true, rpf: false, isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 11, key: 'OFFER_LETTER', name: 'Offer Letter', currentSource: 'System Generated', finalSource: 'Uploaded by Vendor', rpp: true, rpf: true, isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 12, key: 'PHOTO_PDF', name: 'Photo pdf', currentSource: 'System Generated', finalSource: 'System Generated', rpp: true, rpf: true, isAutoFetch: true, isSystem: true, remarks: '6 pic on page' },
  { srNo: 13, key: 'IC_PROCESS', name: 'IC - Process', currentSource: 'System Generated', finalSource: 'System Generated', rpp: false, rpf: true, isAutoFetch: true, isSystem: true, remarks: 'Linked Process IC' },
  { srNo: 14, key: 'RELEVANT_ANNEXURES', name: 'Relevant Annexures as per stage of Inspection', currentSource: 'System Generated', finalSource: 'Uploaded by IE', rpp: true, rpf: true, isAutoFetch: false, isSystem: true, isDisabled: true, remarks: 'To be Developed' },
  { srNo: 15, key: 'ITP', name: 'Inspection Test Plan (ITP) / Annexure (IE needs to upload in addition to System Generated Annexures)', currentSource: 'Upload PDF', finalSource: 'Uploaded by IE', rpp: true, rpf: true, isItp: true, isMandatory: true, isAutoFetch: false, isSystem: false, remarks: 'Mandatory' },
  { srNo: 16, key: 'IC', name: 'Inspection Certificate IC', currentSource: 'Auto-Fetched', finalSource: 'System Generated', rpp: true, rpf: true, isAutoFetch: true, isSystem: true }
];

const GenerateCaseLetterModal = ({
  isOpen,
  onClose,
  call,
  onCaseLetterSaved
}) => {
  const [stage, setStage] = useState('RPF'); // 'RPP' | 'RPF'
  const [docList, setDocList] = useState([]);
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
    const { signedData } = await viewSignedCertificate(icNo);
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
  const moduleType = 'RAILPAD';

  // Get maximum upload file size in MB: 20 MB for ITP/Annexure, 3 MB for rest
  const getMaxUploadSizeMb = (key) => {
    const isItpOrAnnexure = 
      key === 'ITP' || 
      key === 'ANNEXURES' || 
      key === 'RELEVANT_ANNEXURES' || 
      key === 'ANNEXURE_TO_IC' ||
      docList.find(d => d.key === key)?.isItp;

    if (isItpOrAnnexure) {
      return 20; // 20 MB for Railpad (ITP / Annexure)
    }
    return 3; // 3 MB for all other documents
  };

  // Detect stage (RPP or RPF)
  const detectStage = useCallback((callObj) => {
    if (!callObj) return 'RPF';
    const candidates = [
      callObj?.stage,
      callObj?.call_stage,
      callObj?.callType,
      callObj?.call_type,
      callObj?.inspectionStage,
      callObj?.railPadType,
      callObj?.productType,
      callObj?.call_no,
      callObj?.callNo,
      callObj?.requestId
    ].filter(Boolean);

    for (const c of candidates) {
      const upper = String(c).toUpperCase().trim();
      if (upper === 'RPP' || upper.startsWith('RPP-') || upper.startsWith('RPP_') || upper.includes('/RPP-') || upper.includes('_RPP-') || upper.includes('PROCESS')) {
        return 'RPP';
      }
      if (upper === 'RPF' || upper.startsWith('RPF-') || upper.startsWith('RPF_') || upper.includes('/RPF-') || upper.includes('_RPF-') || upper.includes('FINAL')) {
        return 'RPF';
      }
    }
    return 'RPF';
  }, []);

  // Filter documents based on stage
  const getDocumentDefinitions = useCallback((currentStage) => {
    return RAILPAD_DOC_DEFINITIONS.filter(doc => {
      if (currentStage === 'RPP') return doc.rpp;
      if (currentStage === 'RPF') return doc.rpf;
      return true;
    }).map(doc => {
      // RPP: "Relevant Annexures" = the call's process hourly shift report (Annexure-A), built by the system.
      // The IE can still upload a file instead when the call has no process records.
      if (currentStage === 'RPP' && doc.key === 'RELEVANT_ANNEXURES') {
        return { ...doc, isAutoFetch: true, isDisabled: false, remarks: 'Process hourly shift report (Annexure-A)',
          finalSource: 'System Generated (Process hourly shift report)' };
      }
      // RPF: ITP and Annexures I–VIII are system generated; ITP keeps an Upload for now (IE file wins), Annexures do not
      if (currentStage === 'RPF' && doc.key === 'ITP') {
        return { ...doc, name: 'Inspection Test Plan (ITP)', isAutoFetch: true, isSystem: true, systemOnly: true, allowUploadOverSystem: true,
          currentSource: 'System Generated', finalSource: 'System Generated', remarks: 'Rail Pad ITP (IE-edited observations included)' };
      }
      if (currentStage === 'RPF' && doc.key === 'RELEVANT_ANNEXURES') {
        return { ...doc, isAutoFetch: true, isDisabled: false, isSystem: true, systemOnly: true,
          currentSource: 'System Generated', finalSource: 'System Generated', remarks: 'Final inspection Annexure-I to VIII' };
      }
      return doc;
    });
  }, []);

  // Process hourly shift report (RPP): rendered off-screen once per open, PDF handed back via onPdfReady
  const [annexureJob, setAnnexureJob] = useState(0);   // 0 = not running; otherwise a run id (remounts the generator)
  const [annexureNote, setAnnexureNote] = useState('');
  const onAnnexureReady = useCallback((blob, reason) => {
    setAnnexureJob(0);
    if (blob && blob.size > 0) {
      setSystemDocBlobs(prev => ({ ...prev, RELEVANT_ANNEXURES: blob }));
      setAnnexureNote('');
    } else {
      setFetchFailed(prev => ({ ...prev, RELEVANT_ANNEXURES: true }));
      setAnnexureNote(reason || 'Process annexure could not be generated.');
    }
    setLoadingItems(prev => ({ ...prev, RELEVANT_ANNEXURES: false }));
  }, []);
  // RPF: ITP and Annexures I–VIII built off-screen from the final inspection results
  const [finalJob, setFinalJob] = useState(0);
  const onFinalReady = useCallback((blobs, reason) => {
    setFinalJob(0);
    ['ITP', 'RELEVANT_ANNEXURES'].forEach(key => {
      const blob = blobs?.[key];
      if (blob && blob.size > 0) setSystemDocBlobs(prev => ({ ...prev, [key]: blob }));
      else setFetchFailed(prev => ({ ...prev, [key]: true }));
    });
    if (!blobs) setAnnexureNote(reason || 'ITP / Annexures could not be generated.');
    setLoadingItems(prev => ({ ...prev, ITP: false, RELEVANT_ANNEXURES: false }));
  }, []);
  useEffect(() => {
    if (!finalJob) return undefined;
    const t = setTimeout(() => onFinalReady(null, 'Generating the ITP / Annexures took too long. Please reopen the case letter.'), 120000);
    return () => clearTimeout(t);
  }, [finalJob, onFinalReady]);

  // Safety net: never leave the row spinning (e.g. a very long date range)
  useEffect(() => {
    if (!annexureJob) return undefined;
    const t = setTimeout(() => onAnnexureReady(null, 'Generating the process annexure took too long. Please upload it instead.'), 120000);
    return () => clearTimeout(t);
  }, [annexureJob, onAnnexureReady]);

  // Initialize on modal open
  useEffect(() => {
    if (!isOpen || !callNo) return;
    const currentStage = detectStage(call);
    setStage(currentStage);
    const filteredDocs = getDocumentDefinitions(currentStage);
    setDocList(filteredDocs);
    setUploadedFiles({});
    setSystemDocBlobs({});
    setLazyDocs({});
    lazyLoadersRef.current = {};
    // Pre-populate loading items for all auto-fetched documents so upload button is not shown initially
    const initialLoading = {};
    filteredDocs.forEach(d => {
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

    // Process hourly shift report (RPP) / ITP + Annexures I–VIII (RPF): start the off-screen generator
    setAnnexureNote('');
    const needsAnnexure = filteredDocs.some(d => d.key === 'RELEVANT_ANNEXURES' && d.isAutoFetch && !d.isDisabled);
    setAnnexureJob(currentStage === 'RPP' && needsAnnexure ? Date.now() : 0);
    setFinalJob(currentStage === 'RPF' ? Date.now() : 0);

    // Auto-fetch metadata and all system documents
    loadAllDocuments(callNo, currentStage, filteredDocs);
  }, [isOpen, call, callNo, detectStage, getDocumentDefinitions]);

  const getAuthToken = () => {
    return localStorage.getItem('authToken') || localStorage.getItem('token') || '';
  };

  // Main loader for all auto-fetched documents
  const loadAllDocuments = async (cNo, currentStage, activeDocList) => {
    setLoadingDocs(true);
    const filteredDocs = activeDocList || getDocumentDefinitions(currentStage);
    const baseUrl = getBaseUrl();
    const token = getAuthToken();

    // 0. Metadata & Existing Case Letter
    try {
      const meta = await fetchCaseLetterMetadata(cNo, 'RAILPAD');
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
        const user = getStoredUser();
        const enrichedCall = {
          ...call,
          callNumber: cNo,
          callNo: cNo,
          requestId: cNo,
          poNumber: poNumber,
          vendorName: vendorName,
          rio: call?.rio || user?.rio || ''
        };
        const doc = generateRailpadCallLetterPDF(enrichedCall, false);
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

    // Firms Approval / Gauge Approval / Calibration Certificate (SR 5–7) from the plant calibration register
    (async () => {
      const keys = ['FIRMS_APPROVAL', 'GAUGE_APPROVAL', 'CALIBRATION_CERT'].filter(k => filteredDocs.some(d => d.key === k && d.isAutoFetch));
      if (!keys.length) return;
      let blobs = {};
      try {
        blobs = await calibrationDocBlobs(await getPlantCalibration(plantIdOf(call)));
      } catch (err) {
        console.warn('Plant calibration register could not be loaded:', err);
      }
      keys.forEach(k => {
        if (blobs[k]) setSystemDocBlobs(prev => ({ ...prev, [k]: blobs[k] }));
        else setFetchFailed(prev => ({ ...prev, [k]: true }));
      });
      setLoadingItems(prev => ({ ...prev, ...Object.fromEntries(keys.map(k => [k, false])) }));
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

        let foundPo = false;

        // Only look up the PO path (small JSON) now; the PDF is downloaded on 👁 View or Save
        for (const candidate of allCandidates) {
          if (!candidate || candidate === '-') continue;
          try {
            const poPathRes = await fetch(`${baseUrl}/vendor/po-pdf-path?rawPoNo=${encodeURIComponent(candidate)}`, {
              headers: token ? { Authorization: `Bearer ${token}` } : {}
            });
            if (poPathRes.ok) {
              const poPathData = await poPathRes.json();
              const pdfPath = poPathData?.responseData;
              if (pdfPath && typeof pdfPath === 'string') {
                if (pdfPath.startsWith('http') || pdfPath.includes('ireps.gov.in') || pdfPath.includes('blob.core.windows.net')) {
                  registerLazy('PO', async () => {
                    // Azure files: read by the backend with its key (public access is off); IREPS links: via proxy
                    if (isAzureBlobUrl(pdfPath)) return fetchStoredFile(pdfPath);
                    const proxyRes = await fetch(`${baseUrl}/vendor/proxy-pdf?url=${encodeURIComponent(pdfPath)}`, {
                      headers: token ? { Authorization: `Bearer ${token}` } : {}
                    });
                    if (!proxyRes.ok) throw new Error('PO download failed');
                    return proxyRes.blob();
                  });
                  foundPo = true;
                  break;
                }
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

    // 3. Fetch Inspection Photo PDF (SR 12 - 6 pic on page)
    if (filteredDocs.some(d => d.key === 'PHOTO_PDF' && d.isAutoFetch)) {
      (async () => {
        setLoadingItems(prev => ({ ...prev, PHOTO_PDF: true }));
        try {
          let images = [];
          try {
            const apiRes = await fetch(`${baseUrl}/images/call/${encodeURIComponent(cNo)}`, {
              headers: token ? { Authorization: `Bearer ${token}` } : {}
            });
            if (apiRes.ok) {
              const rawData = await apiRes.json();
              images = Array.isArray(rawData) ? rawData : (rawData?.responseData || rawData?.images || []);
            }
          } catch (imgFetchErr) {
            console.warn('Could not fetch inspection images:', imgFetchErr);
          }

          if (images && images.length > 0) {
            // Format images to have full URLs if relative
            const formattedImages = images.map(img => {
              let url = img.url || img.photoUrl || img.preview || img.base64Data || img;
              if (typeof url === 'string' && url.startsWith('/api/')) {
                url = `${baseUrl.replace(/\/api$/, '')}${url}`;
              } else if (typeof url === 'string' && url.startsWith('/') && !url.startsWith('http')) {
                url = `${baseUrl}${url}`;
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
              callNo: cNo,
              requestId: cNo,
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
    }

    // 4. Fetch Process IC (SR 13) - Auto-fetch for Railpad RPF (Final stage)
    if (filteredDocs.some(d => d.key === 'IC_PROCESS' && d.isAutoFetch)) {
      (async () => {
        setLoadingItems(prev => ({ ...prev, IC_PROCESS: true }));
        try {
          const processCandidates = [
            call?.process_ic_number,
            call?.processIcNo,
            call?.processCallNo,
            call?.process_call_no,
            call?.linkedProcessCallNo,
            call?.linked_process_call_no,
            call?.processCallNumber
          ].filter(Boolean);

          // Existence check only (tiny JSON); the signed PDF is downloaded on 👁 View or Save
          let foundProcess = false;
          for (const cand of processCandidates) {
            if (await checkSignedCertificateExists(cand)) {
              registerLazy('IC_PROCESS', () => loadSignedCertBlob(cand));
              foundProcess = true;
              break;
            }
          }

          if (!foundProcess) {
            setFetchFailed(prev => ({ ...prev, IC_PROCESS: true }));
          }
        } catch (procErr) {
          console.warn('Process IC fetch error:', procErr);
          setFetchFailed(prev => ({ ...prev, IC_PROCESS: true }));
        } finally {
          setLoadingItems(prev => ({ ...prev, IC_PROCESS: false }));
        }
      })();
    }

    // 5. Fetch IC (Inspection Certificate - SR 16)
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

  // Get sequence of documents based on orderDirection (bottom-to-top matches UI display 1..N)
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

      const mergedPdfBlob = await mergePreviewCaseLetter(formData);
      if (previewBlobUrl) {
        URL.revokeObjectURL(previewBlobUrl);
      }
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
      formData.append('moduleType', 'RAILPAD');
      formData.append('stage', stage);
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
      const needsEsign = CASE_LETTER_ESIGN_STAGES.includes(stage);
      if (needsEsign) setSuccessMessage('Preparing the case letter for e-sign. Connect the USB token and enter the PIN when asked.');
      const res = needsEsign ? await esignAndSaveCaseLetter(formData) : await saveCaseLetter(formData);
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
        zIndex: 99999, padding: '20px'
      }}
      onClick={e => {
        if (e.target === e.currentTarget && !merging && !saving) {
          onClose();
        }
      }}
    >
      {/* Off-screen generator of the process hourly shift report (RPP): not visible, not clickable */}
      {/* Off-screen generator of the RPF ITP and Annexures I–VIII: not visible, not clickable */}
      {finalJob ? (
        <div aria-hidden="true" style={{ position: 'fixed', left: '-12000px', top: 0, width: '1150px', pointerEvents: 'none' }}>
          <RailpadFinalPdfGenerator key={finalJob} call={{ ...call, requestId: callNo }} onPdfReady={onFinalReady} />
        </div>
      ) : null}
      {annexureJob ? (
        <div aria-hidden="true" style={{ position: 'fixed', left: '-12000px', top: 0, width: '1100px', pointerEvents: 'none' }}>
          <RailpadProcessAnnexureA
            key={annexureJob}
            // same call shape as the "Daily Report" button: plant + vendor normalised; dates come from the batches
            call={{
              ...call,
              callNo,
              requestId: callNo,
              plantId: String(call?.plantId || call?.plant_id || call?.unit || '').replace(/^:/, '').trim(),
              unit: String(call?.plantId || call?.plant_id || call?.unit || '').replace(/^:/, '').trim(),
              vendorName: call?.vendorName || call?.vendor_code || call?.vendorCode || '',
              company: call?.vendorName || call?.vendor_code || call?.vendorCode || '',
            }}
            onPdfReady={onAnnexureReady}
          />
        </div>
      ) : null}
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
        border: '1px solid #e2e8f0'
      }}>
        
        {/* MODAL HEADER */}
        <div style={{
          padding: '16px 24px',
          background: '#ffffff',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '16px',
          borderBottom: '1px solid #e2e8f0'
        }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '12px', fontWeight: 500, color: '#64748b' }}>Rail Pad · {stage}</div>
            <h2 style={{ fontSize: '18px', fontWeight: 600, margin: '2px 0 0', color: '#0f172a' }}>
              Inspection call documents
            </h2>
            <p style={{ margin: '6px 0 0', fontSize: '13px', color: '#64748b', display: 'flex', flexWrap: 'wrap', columnGap: '16px', rowGap: '2px' }}>
              <span>Call No. <span style={{ color: '#0f172a', fontWeight: 500 }}>{callNo}</span></span>
              <span>PO No. <span style={{ color: '#0f172a', fontWeight: 500 }}>{poNumber}</span></span>
              <span>IC No. <span style={{ color: '#0f172a', fontWeight: 500 }}>{icNumber}</span></span>
              <span>Vendor <span style={{ color: '#0f172a', fontWeight: 500 }}>{vendorName}</span></span>
            </p>
          </div>

          <button
            type="button"
            disabled={merging || saving}
            onClick={onClose}
            aria-label="Close"
            title={merging || saving ? 'Please wait, operation in progress' : 'Close'}
            style={{
              background: 'transparent', border: '1px solid #e2e8f0', borderRadius: '8px',
              width: '36px', height: '36px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#475569', fontSize: '18px', lineHeight: 1,
              cursor: merging || saving ? 'not-allowed' : 'pointer', opacity: merging || saving ? 0.4 : 1
            }}
          >
            ×
          </button>
        </div>

        {/* NOTIFICATIONS: top-right toasts */}
        <CornerToast message={errorMessage} tone="error" onClose={() => setErrorMessage('')} />
        {!errorMessage && <CornerToast message={successMessage} tone="success" onClose={() => setSuccessMessage('')} />}

        {/* MODAL BODY (TWO COLUMN LAYOUT) */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: previewBlobUrl ? '1.15fr 1fr' : '1fr',
          gap: '20px',
          padding: '20px 24px',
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
                  Required document matrix ({docList.length} Items)
                </h3>
                <span style={{ fontSize: '12px', color: '#64748b' }}>
                  Accepted format: PDF only. Max size: 20 MB for ITP/Annexure, 3 MB for other documents.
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
                    // RPF ITP keeps an Upload for now (to be removed later): an IE upload replaces the system ITP.
                    // Annexures I–VIII stay system only.
                    const canReplaceSystem = Boolean(doc.allowUploadOverSystem) && !isLoadingThis;
                    const canUpload = canReplaceSystem
                      || (!doc.systemOnly && !doc.isDisabled && !isFetched && !isLoadingThis && (uploaded || !doc.isAutoFetch || isFailed));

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
                                {doc.key === 'RELEVANT_ANNEXURES' && annexureNote && !uploadedFiles[doc.key] && (
                                  <span style={{ display: 'block', marginTop: '2px', color: '#b45309' }}>
                                    {annexureNote} You can upload it instead.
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
                            ) : isLoadingThis ? (
                              <span style={{
                                fontSize: '11px',
                                color: '#64748b',
                                fontStyle: 'italic',
                                padding: '4px 8px'
                              }}>
                                Fetching...
                              </span>
                            ) : isFetched && !canReplaceSystem ? (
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
                    background: (merging || loadingDocs || savedCaseLetter) ? '#94a3b8' : 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '13px',
                    fontWeight: '700',
                    cursor: mergeBlocked ? 'not-allowed' : 'pointer',
                    boxShadow: (merging || loadingDocs || savedCaseLetter) ? 'none' : '0 4px 12px rgba(2, 132, 199, 0.25)',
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
            Module: <strong>Railpad ({stage})</strong> • Case Letter Dossier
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
          zIndex: 100000, padding: '24px'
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
          zIndex: 100001, padding: '20px'
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '480px',
            padding: '24px',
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
                {CASE_LETTER_ESIGN_STAGES.includes(stage) ? 'Yes, E-sign & Save' : 'Yes, Save Case Letter'}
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
          zIndex: 100002, padding: '20px'
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '460px',
            padding: '24px',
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
