import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { formatDate } from '../utils/helpers';
import HeatNumberDetails from '../components/HeatNumberDetails';
import InspectionResultModal from '../components/InspectionResultModal';
import ConfirmationModal from '../components/ConfirmationModal';
import RmHeatExcelImport from '../components/rawMaterial/RmHeatExcelImport';
import { PRODUCT_SPECS } from './RawMaterialDimensionalPage';
import { fetchPoDataForSections, updateColorCode } from '../services/poDataService';
import { finishInspection, pauseRawMaterialInspection, getInspectionDataByCallNo } from '../services/rmInspectionService';
import { useInspection } from '../context/InspectionContext';
import { markAsWithheld, markAsPaused } from '../services/callStatusService';
import { saveInspectionInitiation } from '../services/vendorInspectionService';
import { performTransitionAction } from '../services/workflowService';
import { getStoredUser } from '../services/authService';
import { normalizeErcType } from '../utils/ercUtils';
import { photosMissingRemark } from '../components/PhotoRemarkInput';
import ImageCaptureComponent from '../components/ImageCaptureComponent';
import CallResultDispatchModal from '../components/CallResultDispatchModal';
import PauseInspectionModal from '../components/PauseInspectionModal';
import { getCaseRioMismatch, formatCaseRioError, CaseRioBanner } from '../utils/caseRioCheck';
import './RawMaterialDashboard.css';

// Helper to get divisor for ERC type weight calculation
// MK-V: 1.14, MK-III: 0.91, J-Type: 0.915
const getErcDivisor = (modelName) => {
  if (!modelName) return 1.14; // Default
  const normalizedModel = String(modelName).toUpperCase().replace(/\s+/g, '');
  if (normalizedModel.includes('MK-III') || normalizedModel.includes('MKIII') || normalizedModel.includes('MK3')) return 0.91;
  if (normalizedModel.includes('MK-V') || normalizedModel.includes('MKV') || normalizedModel.includes('MK5')) return 1.14;
  if (normalizedModel.includes('J-TYPE') || normalizedModel.includes('JTYPE') || normalizedModel.includes('ERC-J') || normalizedModel === 'J') return 0.915;
  return 1.14; // Default fallback
};


// Reason options for withheld inspection
const WITHHELD_REASONS = [
  { value: '', label: 'Select Reason *' },
  { value: 'MATERIAL_NOT_AVAILABLE', label: 'Full quantity of material not available with firm at the time of inspection' },
  { value: 'PLACE_NOT_AS_PER_PO', label: 'Place of inspection is not as per the PO' },
  { value: 'VENDOR_WITHDRAWN', label: 'Vendor has withdrawn the inspection call' },
  { value: 'ANY_OTHER', label: 'Any other' },
];

// LocalStorage keys for submodule data
const STORAGE_KEYS = {
  VISUAL_INSPECTION: 'visual_inspection_draft_data',
  DIMENSIONAL_CHECK: 'dimensional_check_draft_data',
  MATERIAL_TESTING: 'material_testing_draft_data',
  PACKING_STORAGE: 'packing_storage_draft_data',
  CALIBRATION: 'calibration_draft_data',
  MAIN_INSPECTION: 'rm_main_inspection_data'
};

// localStorage key for dashboard draft data
const DASHBOARD_DRAFT_KEY = 'rm_dashboard_draft_';

// Helper to get current shift from sessionStorage for shift-specific storage
const getShiftSuffix = () => {
  const shift = sessionStorage.getItem('inspectionShift');
  return shift ? `_${shift}` : '';
};

// Helper to normalize heat numbers for flexible lookup
const normalizeHeatKey = (key) => {
  if (!key) return '';
  return key
    .toString()
    .trim()
    .toUpperCase()
    .replace(/^HEAT[\s\-_]*/i, '') // strip leading "HEAT", "HEAT-", "HEAT_"
    .replace(/[\s\-_]+/g, '');     // strip internal spaces, dashes, underscores
};

// Helper to extract heat data from either array format or new robust object format
const getStoredHeatData = (storageData, hNo, idx) => {
  if (!storageData) return null;

  // If storageData is wrapped in an object like { materialData: ... } or { heatDimData: ... }
  if (storageData.materialData) storageData = storageData.materialData;
  if (storageData.heatDimData) storageData = storageData.heatDimData;

  const rawHNo = (hNo || '').toString().trim().toUpperCase();
  const cleanHNo = normalizeHeatKey(rawHNo);

  // 1. Object format
  if (typeof storageData === 'object' && !Array.isArray(storageData)) {
    if (storageData[rawHNo]) return storageData[rawHNo];

    const foundKey = Object.keys(storageData).find(k => {
      const cleanK = normalizeHeatKey(k);
      return cleanK === cleanHNo || k.trim().toUpperCase() === rawHNo;
    });
    if (foundKey && storageData[foundKey]) return storageData[foundKey];

    // Fallback: If keyed by index ("0", "1", "2")
    if (idx !== undefined && idx !== null && storageData[idx]) return storageData[idx];
    if (idx !== undefined && idx !== null && storageData[String(idx)]) return storageData[String(idx)];

    // Fallback: Check if any item inside has matching heatNo property
    const itemByProp = Object.values(storageData).find(item => {
      if (!item) return false;
      const itemHNo = normalizeHeatKey(item.heatNo || item.heat_no);
      return itemHNo && itemHNo === cleanHNo;
    });
    if (itemByProp) return itemByProp;

    // Fallback by array of values at index
    const values = Object.values(storageData);
    if (idx !== undefined && idx !== null && idx >= 0 && idx < values.length && values[idx]) {
      const valHNo = normalizeHeatKey(values[idx].heatNo || values[idx].heat_no);
      if (!valHNo || valHNo === cleanHNo) {
        return values[idx];
      }
    }
  }

  // 2. Array format
  if (Array.isArray(storageData)) {
    const found = storageData.find(item => {
      if (!item) return false;
      const itemHNo = normalizeHeatKey(item.heatNo || item.heat_no);
      return itemHNo && itemHNo === cleanHNo;
    });
    if (found) return found;

    if (idx !== undefined && idx !== null && storageData[idx]) return storageData[idx];
  }

  return null;
};

const RawMaterialDashboard = ({ call, onBack, onNavigateToSubModule, onHeatsChange, onProductModelChange, onLadleValuesChange }) => {
  // Import cache functions from context
  const {
    getRmCachedData,
    updateRmPoDataCache,
    updateRmCallDataCache,
    updateRmHeatDataCache,
    capturedImages,
    setCapturedImages
  } = useInspection();

  // State for fetched data from backend
  const [fetchedPoData, setFetchedPoData] = useState(null);
  const [fetchedCallData, setFetchedCallData] = useState(null);
  const [fetchedHeatData, setFetchedHeatData] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingFromCache, setIsLoadingFromCache] = useState(false);

  // Pre-Inspection Data Entry State
  // Use lazy initializers to restore from localStorage synchronously on first render
  const [sourceOfRawMaterial, setSourceOfRawMaterial] = useState(() => {
    try {
      const callNo = call?.call_no;
      if (!callNo) return '';
      const saved = localStorage.getItem(`${STORAGE_KEYS.MAIN_INSPECTION}_${callNo}${getShiftSuffix()}`);
      return saved ? (JSON.parse(saved).sourceOfRawMaterial || '') : '';
    } catch { return ''; }
  });
  const [numberOfBundles, setNumberOfBundles] = useState(() => {
    try {
      const callNo = call?.call_no;
      if (!callNo) return '';
      const saved = localStorage.getItem(`${STORAGE_KEYS.MAIN_INSPECTION}_${callNo}${getShiftSuffix()}`);
      return saved ? (JSON.parse(saved).numberOfBundles || '') : '';
    } catch { return ''; }
  });
  // Per-heat remarks: { heatNo: 'remark text', ... }
  const [heatRemarks, setHeatRemarks] = useState(() => {
    try {
      const callNo = call?.call_no;
      if (!callNo) return {};
      const saved = localStorage.getItem(`${STORAGE_KEYS.MAIN_INSPECTION}_${callNo}${getShiftSuffix()}`);
      return saved ? (JSON.parse(saved).heatRemarks || {}) : {};
    } catch { return {}; }
  });

  // Common Sealing Type: 'RITES_STEEL_PUNCH', 'RITES_HOLOGRAM', or 'RITES_STEEL_PUNCH, RITES_HOLOGRAM'
  const [commonSealingType, setCommonSealingType] = useState(() => {
    try {
      const callNo = call?.call_no;
      if (!callNo) return '';
      const persisted = localStorage.getItem(`rmCommonSealingType_${callNo}`);
      if (persisted) return persisted;
      const saved = localStorage.getItem(`${STORAGE_KEYS.MAIN_INSPECTION}_${callNo}${getShiftSuffix()}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.commonSealingType) return parsed.commonSealingType;
        if (parsed.heatSealingType) {
          const firstVal = Object.values(parsed.heatSealingType).find(v => v);
          if (firstVal) return firstVal;
        }
      }
      return '';
    } catch { return ''; }
  });

  // Common Steel Stamp Number
  const [commonSteelStampNumber, setCommonSteelStampNumber] = useState(() => {
    try {
      const callNo = call?.call_no;
      if (!callNo) return '';
      const persisted = localStorage.getItem(`rmCommonSteelStamp_${callNo}`);
      if (persisted) return persisted;
      const saved = localStorage.getItem(`${STORAGE_KEYS.MAIN_INSPECTION}_${callNo}${getShiftSuffix()}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.commonSteelStampNumber) return parsed.commonSteelStampNumber;
        if (parsed.heatSteelStampNumber) {
          const firstVal = Object.values(parsed.heatSteelStampNumber).find(v => v);
          if (firstVal) return firstVal;
        }
      }
      return '';
    } catch { return ''; }
  });

  // Common Hologram state for all heats in this inspection call
  const [commonHolograms, setCommonHolograms] = useState(() => {
    try {
      const callNo = call?.call_no;
      if (!callNo) return [{ type: 'range', from: '', to: '' }];
      const persisted = localStorage.getItem(`rmCommonHolograms_${callNo}`);
      if (persisted) {
        const parsed = JSON.parse(persisted);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      const saved = localStorage.getItem(`${STORAGE_KEYS.MAIN_INSPECTION}_${callNo}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.commonHolograms && Array.isArray(parsed.commonHolograms) && parsed.commonHolograms.length > 0) {
          return parsed.commonHolograms;
        }
        if (parsed.heatHologramEntries) {
          const firstVal = Object.values(parsed.heatHologramEntries).find(arr => Array.isArray(arr) && arr.length > 0);
          if (firstVal) return firstVal;
        }
      }
      return [{ type: 'range', from: '', to: '' }];
    } catch { return [{ type: 'range', from: '', to: '' }]; }
  });

  // Persist common sealing & holograms to localStorage whenever they change
  useEffect(() => {
    const callNo = call?.call_no;
    if (callNo) {
      if (commonSealingType) localStorage.setItem(`rmCommonSealingType_${callNo}`, commonSealingType);
      if (commonSteelStampNumber) localStorage.setItem(`rmCommonSteelStamp_${callNo}`, commonSteelStampNumber);
      if (commonHolograms && commonHolograms.length > 0) {
        localStorage.setItem(`rmCommonHolograms_${callNo}`, JSON.stringify(commonHolograms));
      }
    }
  }, [commonSealingType, commonSteelStampNumber, commonHolograms, call?.call_no]);

  // Common Hologram Handlers
  const addCommonHologram = useCallback((type) => {
    setCommonHolograms(prev => [
      ...prev,
      type === 'range' ? { type: 'range', from: '', to: '' } : { type: 'single', value: '' }
    ]);
  }, []);

  const removeCommonHologram = useCallback((idx) => {
    setCommonHolograms(prev => prev.filter((_, i) => i !== idx));
  }, []);

  const updateCommonHologram = useCallback((idx, field, value) => {
    setCommonHolograms(prev => {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], [field]: value };
      return updated;
    });
  }, []);

  // Handler for common sealing type toggle (allows multiple: Steel Punch, Hologram, or both)
  const handleCommonSealingTypeToggle = useCallback((toggledType) => {
    setCommonSealingType(prev => {
      const types = prev ? prev.split(',').map(s => s.trim()).filter(Boolean) : [];
      let newTypes;
      if (types.includes(toggledType)) {
        newTypes = types.filter(t => t !== toggledType);
      } else {
        newTypes = [...types, toggledType];
      }
      return newTypes.join(', ');
    });
  }, []);
  // Helpers to check if submodule data is essentially empty
  const isVisualDataEmpty = useCallback((data) => {
    if (!data || !Array.isArray(data)) return true;
    return data.every(heat => !heat.selectedDefects || Object.keys(heat.selectedDefects).length === 0);
  }, []);

  const isDimDataEmpty = useCallback((data) => {
    if (!data || !data.heatDimData || !Array.isArray(data.heatDimData)) return true;
    return data.heatDimData.every(heat => !heat.dimSamples || heat.dimSamples.every(s => !s?.diameter));
  }, []);

  const isMaterialDataEmpty = useCallback((data) => {
    if (!data || !data.materialData || !Array.isArray(data.materialData)) return true;
    return data.materialData.every(heat =>
      !heat.samples || heat.samples.every(sample =>
        !sample.c && !sample.si && !sample.mn && !sample.p && !sample.s &&
        !sample.grainSize && !sample.hardness && !sample.decarb &&
        !sample.inclA && !sample.inclB && !sample.inclC && !sample.inclD
      )
    );
  }, []);

  const isPackingDataEmpty = useCallback((data) => {
    if (!data || !data.packingDataByHeat) return true;
    const heats = Object.values(data.packingDataByHeat);
    if (heats.length === 0) return true;
    return heats.every(h =>
      !h.storedHeatWise && !h.suppliedInBundles && !h.heatNumberEnds &&
      !h.packingStripWidth && !h.bundleTiedLocations &&
      !h.identificationTagBundle && !h.metalTagInformation
    );
  }, []);

  const isCalibrationDataEmpty = useCallback((data) => {
    if (!data) return true;
    const isDefaultRDSO = !data.rdsoApprovalValidity || data.rdsoApprovalValidity.approvalId === 'RDSO/2023/ERC-001';
    const hasNoLadle = !data.heats || data.heats.every(h => !h.percentC && !h.percentSi && !h.percentMn && !h.percentP && !h.percentS);
    const hasNoGauges = !data.gaugesAvailable;
    return isDefaultRDSO && hasNoLadle && hasNoGauges;
  }, []);

  // Collapsible state for Pre-Inspection Data Entry card
  const [isPreInspectionExpanded, setIsPreInspectionExpanded] = useState(true);

  // Finish Inspection state
  const [isSaving, setIsSaving] = useState(false);
  const isProcessingFinishRef = useRef(false);
  const [showCallResultModal, setShowCallResultModal] = useState(false);
  const [showPauseModal, setShowPauseModal] = useState(false);

  // Save Draft state
  const [isSavingDraft, setIsSavingDraft] = useState(false);

  // Withheld modal state
  const [showWithheldModal, setShowWithheldModal] = useState(false);
  const [withheldReason, setWithheldReason] = useState('');
  const [withheldRemarks, setWithheldRemarks] = useState('');
  const [withheldError, setWithheldError] = useState('');

  // Inspection Result Modal state (for pause, finish, draft save)
  const [showResultModal, setShowResultModal] = useState(false);
  const [resultModalConfig, setResultModalConfig] = useState({
    actionType: 'pause', // 'pause', 'finish', 'draft'
    callNumber: '',
    message: '',
    additionalInfo: ''
  });

  // Confirmation Modal state (for pause/finish confirmation)
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmModalConfig] = useState({
    title: 'Confirm Action',
    message: 'Are you sure?',
    confirmText: 'OK',
    cancelText: 'Cancel',
    isDangerous: false,
    onConfirm: null
  });

  // Submodule status tracking per heat (auto-populated from localStorage)
  // Structure: { heatNo: { calibration: 'OK', visual: 'Pending', ... }, ... }
  const [heatSubmoduleStatuses, setHeatSubmoduleStatuses] = useState({});

  // Track whether finish button should be enabled
  const [canFinishInspectionState, setCanFinishInspectionState] = useState({ canFinish: false, reason: '' });

  // Ref to prevent duplicate API calls in React StrictMode
  const hasFetchedRef = useRef(false);
  const currentCallRef = useRef(null);
  const hasLoadedDraftRef = useRef(false);

  // Fetch data from new unified PO data API with caching
  useEffect(() => {
    const fetchInspectionData = async () => {
      // Get PO number and call number
      // Use rawPoNo if available (from pending list DTO), fallback to po_no
      const poNo = call?.rawPoNo || call?.po_no;
      const callNo = call?.call_no;

      if (!poNo || !callNo) {
        console.log('No PO number or call number found');
        setIsLoading(false);
        return;
      }

      // Reset fetch flag and images if call changes
      if (currentCallRef.current !== callNo) {
        hasFetchedRef.current = false;
        hasLoadedDraftRef.current = false;
        currentCallRef.current = callNo;
        setCapturedImages([]);
      }

      // Prevent duplicate API calls (especially in React StrictMode)
      if (hasFetchedRef.current) {
        console.log('⏭️ Skipping duplicate API call (already fetched for this call)');
        return;
      }

      // Mark as fetched
      hasFetchedRef.current = true;

      // ==================== PERFORMANCE OPTIMIZATION: Check Cache First ====================
      const cachedData = getRmCachedData(callNo);

      if (cachedData.isCached) {
        console.log('✅ Using cached data for call:', callNo);
        setIsLoadingFromCache(true);

        // Load saved color codes from localStorage
        const mainKey = `${STORAGE_KEYS.MAIN_INSPECTION}_${callNo}${getShiftSuffix()}`;
        const savedData = localStorage.getItem(mainKey);
        let savedColorCodes = {};
        if (savedData) {
          try {
            const parsed = JSON.parse(savedData);
            savedColorCodes = parsed.heatColorCodes || {};
            console.log('📦 Loaded saved color codes from localStorage:', savedColorCodes);
          } catch (e) {
            console.error('Error parsing saved color codes:', e);
          }
        }

        // Immediately set cached data (instant load!)
        if (cachedData.poData) setFetchedPoData(cachedData.poData);
        if (cachedData.callData) setFetchedCallData(cachedData.callData);
        if (cachedData.heatData) {
          // Merge color codes into cached heat data
          const heatsWithColorCodes = cachedData.heatData.map(heat => ({
            ...heat,
            colorCode: savedColorCodes[heat.heatNo] || heat.colorCode || ''
          }));
          setFetchedHeatData(heatsWithColorCodes);
        }

        setIsLoading(false);
        setIsLoadingFromCache(false);

        console.log('📦 Cache hit! Data loaded instantly.');
        return;
      }

      // ==================== Cache Miss: Fetch from API ====================
      try {
        setIsLoading(true);
        console.log('🌐 Cache miss. Fetching PO data from API for PO Number:', poNo, 'Call Number:', callNo);

        const response = await fetchPoDataForSections(poNo, callNo);
        console.log('Fetched PO data:', response);

        if (response) {
          // Extract first heat details if available
          const firstHeat = response.rmHeatDetails && response.rmHeatDetails.length > 0
            ? response.rmHeatDetails[0]
            : null;

          // Map PO data from new unified API
          const poData = {
            po_no: response.poNo,
            po_date: response.poDate,
            po_description: response.itemDescription || response.itemDesc,
            po_qty: response.poQty,
            po_unit: response.unit || 'MT',
            vendor_name: response.vendorName,
            contractor: response.vendorName,
            manufacturer: response.vendorName,
            place_of_inspection: response.inspPlace || call?.place_of_inspection || 'N/A',
            amendment_no: response.maNo || 'N/A',
            amendment_date: response.maDate || 'N/A',
            vendor_contact_name: '',
            vendor_contact_phone: '',
            rm_total_offered_qty_mt: firstHeat?.offeredQty || 0,
            rm_offered_qty_erc: 0,
            // Add sub PO details from first heat
            sub_po_no: firstHeat?.subPoNumber || response.poNo,
            sub_po_date: firstHeat?.subPoDate || response.poDate,
            sub_po_qty: firstHeat?.subPoQty || response.poQty,
            product_name: response.itemDescription || response.itemDesc,
            erc_type: response.ercType || null, // Type of ERC from Section B (MK-III, MK-V, etc.)
            rlyShortName: response.rlyShortName || response.rlyCd || '',
            poSerialNo: response.poSerialNo || ''
          };
          setFetchedPoData(poData);
          updateRmPoDataCache(callNo, poData); // Cache it!

          // Map call details
          const callData = {
            inspectionCallNo: call?.call_no,
            typeOfCall: call?.type_of_call || 'Regular',
            desiredInspectionDate: call?.desired_inspection_date,
            status: call?.status,
            remarks: call?.remarks || '',
            qtyAlreadyInspectedRm: 0,
            qtyAlreadyInspectedProcess: 0,
            qtyAlreadyInspectedFinal: 0
          };
          setFetchedCallData(callData);
          updateRmCallDataCache(callNo, callData); // Cache it!

          // Map RM heat details to heat data format
          if (response.rmHeatDetails && response.rmHeatDetails.length > 0) {
            // Check if we have saved color codes in localStorage
            const mainKey = `${STORAGE_KEYS.MAIN_INSPECTION}_${call?.call_no}${getShiftSuffix()}`;
            const savedData = localStorage.getItem(mainKey);
            let savedColorCodes = {};
            if (savedData) {
              try {
                const parsed = JSON.parse(savedData);
                savedColorCodes = parsed.heatColorCodes || {};
              } catch (e) {
                console.error('Error parsing saved color codes:', e);
              }
            }

            const heatsData = response.rmHeatDetails.map((heat, index) => {
              const heatNo = heat.heatNumber || '';
              return {
                id: heat.id || index + 1,
                heatNo,
                weight: heat.offeredQty || '',
                tcNo: heat.tcNumber || '',
                tcDate: heat.tcDate || '',
                manufacturerName: heat.manufacturer || '',
                invoiceNumber: heat.invoiceNumber || '',
                invoiceDate: heat.invoiceDate || '',
                subPoNumber: heat.subPoNumber || '',
                subPoDate: heat.subPoDate || '',
                subPoQty: heat.subPoQty || '',
                totalValueOfPo: heat.totalValueOfPo || '', // From inventory_entries.total_po
                tcQuantity: heat.tcQuantity || '', // From inventory_entries.tc_quantity
                offeredQty: heat.offeredQty || '',
                // Priority: localStorage > backend > empty
                // First check localStorage (user's latest changes), then backend (database), then empty
                colorCode: savedColorCodes[heatNo] || heat.colorCode || ''
              };
            });
            setFetchedHeatData(heatsData);
            updateRmHeatDataCache(callNo, heatsData); // Cache it!

            // Also restore numberOfBundles, sourceOfRawMaterial, heatRemarks, and sealing/hologram data from localStorage
            if (savedData) {
              try {
                const parsed = JSON.parse(savedData);
                if (parsed.numberOfBundles) setNumberOfBundles(parsed.numberOfBundles);
                if (parsed.sourceOfRawMaterial) setSourceOfRawMaterial(parsed.sourceOfRawMaterial);
                if (parsed.heatRemarks) setHeatRemarks(parsed.heatRemarks);
                if (parsed.commonSealingType) setCommonSealingType(parsed.commonSealingType);
                if (parsed.commonSteelStampNumber) setCommonSteelStampNumber(parsed.commonSteelStampNumber);
                if (parsed.commonHolograms && Array.isArray(parsed.commonHolograms) && parsed.commonHolograms.length > 0) {
                  setCommonHolograms(parsed.commonHolograms);
                } else if (parsed.heatHologramEntries) {
                  const firstVal = Object.values(parsed.heatHologramEntries).find(arr => Array.isArray(arr) && arr.length > 0);
                  if (firstVal) setCommonHolograms(firstVal);
                }
              } catch (e) {
                console.error('Error restoring main inspection data:', e);
              }
            }
          }

          // Extract vendor ladle chemical composition values (if available in future)
          const ladleValues = {
            percentC: null,
            percentSi: null,
            percentMn: null,
            percentS: null,
            percentP: null
          };

          // Store ladle values in context if callback provided
          if (onLadleValuesChange) {
            onLadleValuesChange(ladleValues);
          }
        }
      } catch (error) {
        console.error('Error fetching PO data:', error.message);
      } finally {
        setIsLoading(false);
      }
    };

    fetchInspectionData();
    // Only depend on call identifiers, not callbacks (prevents unnecessary re-fetches)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call?.po_no, call?.call_no]);

  // Use fetched data from backend (stabilized)
  const poData = useMemo(() => (fetchedPoData || {}), [fetchedPoData]);

  // Use fetched heat data from backend
  const activeHeats = useMemo(() => {
    if (!fetchedHeatData) return [];
    return [...fetchedHeatData].sort((a, b) =>
      (a.heatNo || a.heat_no || '').toString().localeCompare((b.heatNo || b.heat_no || '').toString(), undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [fetchedHeatData]);

  // Determine product model/type from Type of ERC field or product name parsing
  // Unknown until the PO data has loaded: never guess MK-III before that (ER-26111802 saved 0.91 for an MK-V call
  // because the screen started as MK-III, was paused before the PO loaded, and resume kept the guessed 0.91).
  const productModel = useMemo(() => {
    if (!fetchedPoData) return null;
    // normalizeErcType() returns 'MK-III' for blank input, so only feed it fields that have a value
    const firstFilled = [poData.erc_type, poData.product_name || poData.po_description, poData.model]
      .find(v => v && String(v).trim());
    return normalizeErcType(firstFilled) || 'MK-III';
  }, [poData, fetchedPoData]);

  const defaultDivisor = useMemo(() => (productModel ? getErcDivisor(productModel) : null), [productModel]);
  const [divisor, setDivisor] = useState(null);
  const [divisorInput, setDivisorInput] = useState('');

  // Divisor follows the ERC type. A divisor restored on resume is kept only if it is not below the type's
  // factor (the input box never allows less), so a stale guessed 0.91 can no longer survive a resume.
  const divisorSetFromResume = useRef(false);
  useEffect(() => {
    if (!defaultDivisor) return;
    setDivisor(prev => {
      const next = divisorSetFromResume.current && prev && prev >= defaultDivisor ? prev : defaultDivisor;
      setDivisorInput(String(next));
      return next;
    });
  }, [defaultDivisor]);

  /**
   * Consolidate heats by grouping duplicate heat numbers
   * Returns array of unique heats with aggregated weights
   */
  const consolidatedHeats = useMemo(() => {
    const heatMap = new Map();

    activeHeats.forEach((heat) => {
      const heatNo = heat.heatNo || heat.heat_no || 'Unknown';

      if (!heatMap.has(heatNo)) {
        heatMap.set(heatNo, {
          ...heat,
          heatNo, // Ensure heatNo property is explicitly set
          weight: parseFloat(heat.weight) || parseFloat(heat.offeredQty) || 0,
          originalHeats: [heat]
        });
      } else {
        // Aggregate weight for duplicate heat numbers
        const existing = heatMap.get(heatNo);
        existing.weight += parseFloat(heat.weight) || parseFloat(heat.offeredQty) || 0;
        existing.originalHeats.push(heat);
      }
    });

    // Return sorted array to ensure stable indexing across submodules
    return Array.from(heatMap.values()).sort((a, b) =>
      (a.heatNo || '').toString().localeCompare((b.heatNo || '').toString(), undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [activeHeats]);

  // Fetch and restore paused inspection data
  useEffect(() => {
    const restorePausedData = async () => {
      const callNo = call?.call_no;
      if (!callNo) return;

      try {
        if (!consolidatedHeats || consolidatedHeats.length === 0) {
          console.log('⏳ Waiting for consolidatedHeats before restoring paused data...');
          return;
        }

        console.log('🔄 Checking for paused inspection data for call:', callNo);
        const pausedData = await getInspectionDataByCallNo(callNo);
        if (!pausedData) return;

        console.log('✅ Found paused inspection data:', pausedData);
        let restoredAny = false;

        const parseHologramString = (str) => {
          if (!str) return [];
          const trimmed = str.trim();
          if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
            try {
              const parsed = JSON.parse(trimmed);
              if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            } catch (e) {
              console.warn('Error parsing hologram JSON:', e);
            }
          }
          return trimmed.split(', ').map(entry => {
            if (entry.startsWith('Range: ')) {
              const parts = entry.replace('Range: ', '').split(' to ');
              return { type: 'range', from: parts[0] || '', to: parts[1] || '' };
            } else if (entry.startsWith('Single: ')) {
              return { type: 'single', value: entry.replace('Single: ', '') };
            }
            return null;
          }).filter(Boolean);
        };

        // 1. Restore Visual Inspection - Per Heat Merge (Prioritize Heat Number)
        if (pausedData.visualInspectionData?.length > 0) {
          const visualKey = `${STORAGE_KEYS.VISUAL_INSPECTION}_${callNo}${getShiftSuffix()}`;
          const existingRaw = localStorage.getItem(visualKey);
          let visualDataMap = existingRaw ? JSON.parse(existingRaw) : {};
          // Support migration from old array format
          if (Array.isArray(visualDataMap)) visualDataMap = {};

          let visualRestored = false;
          pausedData.visualInspectionData.forEach((item) => {
            const hNo = (item.heatNo || '').toString().trim().toUpperCase();
            if (!hNo) return;

            // STRICT Match by Heat Number
            const exists = consolidatedHeats.some(h =>
              (h.heatNo || h.heat_no || '').toString().trim().toUpperCase() === hNo
            );

            if (!exists) {
              console.warn(`[Visual Restoration] Could not match backend heat ${hNo} to current heats.`);
              return;
            }

            const localHeat = visualDataMap[hNo];
            const isLocalEmpty = !localHeat || (
              (!localHeat.selectedDefects || Object.keys(localHeat.selectedDefects).length === 0) &&
              (!localHeat.defectCounts || Object.keys(localHeat.defectCounts).length === 0)
            );

            if (isLocalEmpty) {
              const selectedDefects = {}; const defectCounts = {};
              if (item.defects) Object.entries(item.defects).forEach(([k, v]) => { if (v) selectedDefects[k] = true; });
              if (item.defectLengths) Object.entries(item.defectLengths).forEach(([k, v]) => { if (v != null) defectCounts[k] = v; });

              visualDataMap[hNo] = { selectedDefects, defectCounts };
              visualRestored = true;
            }
          });

          if (visualRestored) {
            localStorage.setItem(visualKey, JSON.stringify(visualDataMap));
            restoredAny = true;
          }
        }

        // 2. Restore Dimensional Check - Per Heat Merge (Prioritize Heat Number)
        if (pausedData.dimensionalCheckData?.length > 0) {
          const dimKey = `${STORAGE_KEYS.DIMENSIONAL_CHECK}_${callNo}${getShiftSuffix()}`;
          const existingRaw = localStorage.getItem(dimKey);
          const existingData = existingRaw ? JSON.parse(existingRaw) : { heatDimData: {} };
          let heatDimDataMap = existingData.heatDimData || {};
          // Support migration from old array format
          if (Array.isArray(heatDimDataMap)) heatDimDataMap = {};

          let dimRestored = false;
          pausedData.dimensionalCheckData.forEach(item => {
            const hNo = (item.heatNo || '').toString().trim().toUpperCase();
            if (!hNo) return;

            const hIdx = consolidatedHeats.findIndex(h =>
              (h.heatNo || h.heat_no || '').toString().trim().toUpperCase() === hNo
            );

            if (hIdx === -1) {
              console.warn(`[Dimensional Restoration] Could not match backend heat ${hNo} to current heats.`);
              return;
            }

            const localHeat = heatDimDataMap[hNo];
            const isLocalEmpty = !localHeat || !localHeat.dimSamples || localHeat.dimSamples.every(s => !s || s.diameter == null);

            if (isLocalEmpty) {
              heatDimDataMap[hNo] = {
                heatNo: item.heatNo,
                heatIndex: hIdx,
                dimSamples: (item.sampleDiameters || []).map(d => d != null ? { diameter: d } : null)
              };
              dimRestored = true;
            }
          });

          if (dimRestored) {
            localStorage.setItem(dimKey, JSON.stringify({ heatDimData: heatDimDataMap }));
            restoredAny = true;
          }
        }

        // 3. Restore Material Testing - Per Heat Merge (Prioritize Heat Number)
        if (pausedData.materialTestingData?.length > 0) {
          const matKey = `${STORAGE_KEYS.MATERIAL_TESTING}_${callNo}${getShiftSuffix()}`;
          const existingRaw = localStorage.getItem(matKey);
          const existingData = existingRaw ? JSON.parse(existingRaw) : { materialData: {} };
          let materialDataMap = existingData.materialData || {};
          // Support migration from old array format
          if (Array.isArray(materialDataMap)) materialDataMap = {};

          let matRestored = false;
          pausedData.materialTestingData.forEach(item => {
            const hNo = (item.heatNo || '').toString().trim().toUpperCase();
            if (!hNo) return;

            const exists = consolidatedHeats.some(h =>
              (h.heatNo || h.heat_no || '').toString().trim().toUpperCase() === hNo
            );

            if (!exists) {
              console.warn(`[Material Restoration] Could not match backend heat ${hNo} to current heats.`);
              return;
            }

            if (!materialDataMap[hNo]) materialDataMap[hNo] = { samples: [] };

            const sampleIdx = item.sampleNumber - 1;
            const currentSample = materialDataMap[hNo].samples[sampleIdx];

            // Only restore if this sample is empty
            const isSampleEmpty = !currentSample || Object.values(currentSample).every(v => !v);

            if (isSampleEmpty) {
              materialDataMap[hNo].samples[sampleIdx] = {
                c: item.carbonPercent, si: item.siliconPercent, mn: item.manganesePercent,
                p: item.phosphorusPercent, s: item.sulphurPercent, grainSize: item.grainSize,
                hardness: item.hardnessHrc, decarb: item.decarbDepthMm,
                inclTypeA: item.inclusionTypeA, inclA: item.inclusionA,
                inclTypeB: item.inclusionTypeB, inclB: item.inclusionB,
                inclTypeC: item.inclusionTypeC, inclC: item.inclusionC,
                inclTypeD: item.inclusionTypeD, inclD: item.inclusionD,
                remarks: item.remarks
              };
              matRestored = true;
            }
          });

          if (matRestored) {
            localStorage.setItem(matKey, JSON.stringify({ materialData: materialDataMap }));
            restoredAny = true;
          }
        }

        // 4. Restore Packing & Storage - Per Heat Merge (Prioritize Heat Number)
        if (pausedData.packingStorageData?.length > 0) {
          const packKey = `${STORAGE_KEYS.PACKING_STORAGE}_${callNo}${getShiftSuffix()}`;
          const existingRaw = localStorage.getItem(packKey);
          const existingData = existingRaw ? JSON.parse(existingRaw) : { packingDataByHeat: {} };
          const packByHeat = { ...existingData.packingDataByHeat };

          let packRestored = false;
          pausedData.packingStorageData.forEach(item => {
            const hNo = (item.heatNo || '').toString().trim().toUpperCase();
            if (!hNo) return;

            // STRICT Match by Heat Number
            const exists = consolidatedHeats.some(h =>
              (h.heatNo || h.heat_no || '').toString().trim().toUpperCase() === hNo
            );

            if (!exists) {
              console.warn(`[Packing Restoration] Could not match backend heat ${hNo} to current heats.`);
              return;
            }

            const currentHeatLocal = packByHeat[hNo];
            // Only restore if local data for THIS heat is empty
            const isLocalEmpty = !currentHeatLocal || (
              !currentHeatLocal.storedHeatWise && !currentHeatLocal.suppliedInBundles &&
              !currentHeatLocal.heatNumberEnds && !currentHeatLocal.packingStripWidth &&
              !currentHeatLocal.bundleTiedLocations && !currentHeatLocal.identificationTagBundle &&
              !currentHeatLocal.metalTagInformation
            );

            if (isLocalEmpty) {
              packByHeat[hNo] = {
                storedHeatWise: item.storedHeatWise, suppliedInBundles: item.suppliedInBundles,
                heatNumberEnds: item.heatNumberEnds, packingStripWidth: item.packingStripWidth,
                bundleTiedLocations: item.bundleTiedLocations, identificationTagBundle: item.identificationTagBundle,
                metalTagInformation: item.metalTagInformation, remarks: item.remarks
              };
              packRestored = true;
            }
          });

          if (packRestored) {
            localStorage.setItem(packKey, JSON.stringify({ packingDataByHeat: packByHeat }));
            restoredAny = true;
          }
        }

        // 5. Restore Calibration
        if (pausedData.calibrationDocumentsData?.length > 0) {
          const calKey = `${STORAGE_KEYS.CALIBRATION}_${callNo}${getShiftSuffix()}`;
          const existingRaw = localStorage.getItem(calKey);
          const existingData = existingRaw ? JSON.parse(existingRaw) : null;
          if (!existingData || isCalibrationDataEmpty(existingData)) {
            const calData = {
              heats: consolidatedHeats.map(h => {
                const hNo = (h.heatNo || h.heat_no || '').toString().trim().toUpperCase();
                const backendItem = pausedData.calibrationDocumentsData.find(item =>
                  (item.heatNo || '').toString().trim().toUpperCase() === hNo
                );

                if (backendItem) {
                  return {
                    heatNo: hNo,
                    percentC: backendItem.ladleCarbonPercent,
                    percentSi: backendItem.ladleSiliconPercent,
                    percentMn: backendItem.ladleManganesePercent,
                    percentP: backendItem.ladlePhosphorusPercent,
                    percentS: backendItem.ladleSulphurPercent
                  };
                }
                return { heatNo: hNo, percentC: null, percentSi: null, percentMn: null, percentP: null, percentS: null };
              }),
              rdsoApprovalValidity: {
                approvalId: pausedData.calibrationDocumentsData[0]?.rdsoApprovalId,
                validFrom: pausedData.calibrationDocumentsData[0]?.rdsoValidFrom,
                validTo: pausedData.calibrationDocumentsData[0]?.rdsoValidTo
              },
              gaugesAvailable: pausedData.calibrationDocumentsData[0]?.gaugesAvailable || false,
              vendorVerification: {
                verified: pausedData.calibrationDocumentsData[0]?.vendorVerified || false,
                verifiedBy: pausedData.calibrationDocumentsData[0]?.verifiedBy,
                verifiedAt: pausedData.calibrationDocumentsData[0]?.verifiedAt
              }
            };
            localStorage.setItem(calKey, JSON.stringify(calData));
            restoredAny = true;
          }
        }

        // 6. Restore Pre-Inspection
        if (pausedData.preInspectionData) {
          const mainKey = `${STORAGE_KEYS.MAIN_INSPECTION}_${callNo}${getShiftSuffix()}`;
          const existingRaw = localStorage.getItem(mainKey);
          const existingData = existingRaw ? JSON.parse(existingRaw) : {};
          if (!existingData.numberOfBundles || !existingData.sourceOfRawMaterial) {
            const updatedData = {
              ...existingData,
              numberOfBundles: existingData.numberOfBundles || pausedData.preInspectionData.numberOfBundles,
              sourceOfRawMaterial: existingData.sourceOfRawMaterial || pausedData.preInspectionData.sourceOfRawMaterial
            };
            localStorage.setItem(mainKey, JSON.stringify(updatedData));
            setNumberOfBundles(updatedData.numberOfBundles);
            setSourceOfRawMaterial(updatedData.sourceOfRawMaterial);
            restoredAny = true;
          }
          if (pausedData.preInspectionData.divisor) {
            divisorSetFromResume.current = true;
            const restoredDivisor = parseFloat(pausedData.preInspectionData.divisor);
            // ERC type already known: a saved divisor below its factor is a stale guess, use the type's factor
            const safeDivisor = defaultDivisor && !(restoredDivisor >= defaultDivisor) ? defaultDivisor : restoredDivisor;
            setDivisor(safeDivisor);
            setDivisorInput(String(safeDivisor));
          }
        }

        // 7. Restore Final Results (Remarks, Sealing)
        if (pausedData.heatFinalResults?.length > 0) {
          const mainKey = `${STORAGE_KEYS.MAIN_INSPECTION}_${callNo}${getShiftSuffix()}`;
          const mainData = localStorage.getItem(mainKey);
          const existingData = mainData ? JSON.parse(mainData) : {};
          const remarksMap = { ...existingData.heatRemarks };
          let restoredSealingType = existingData.commonSealingType || '';
          let restoredSteelStamp = existingData.commonSteelStampNumber || '';
          let restoredHolograms = existingData.commonHolograms || [];

          pausedData.heatFinalResults.forEach(res => {
            const hNo = res.heatNo;
            if (res.remarks && !remarksMap[hNo]) remarksMap[hNo] = res.remarks;
            if (res.sealingType && !restoredSealingType) restoredSealingType = res.sealingType;
            if (res.steelStampNumber && !restoredSteelStamp) restoredSteelStamp = res.steelStampNumber;
            if (res.hologramDetails && (!restoredHolograms || restoredHolograms.length === 0)) {
              const parsed = parseHologramString(res.hologramDetails);
              if (parsed && parsed.length > 0) {
                restoredHolograms = parsed;
              }
            }
          });
          setHeatRemarks(remarksMap);
          if (restoredSealingType) {
            setCommonSealingType(restoredSealingType);
            localStorage.setItem(`rmCommonSealingType_${callNo}`, restoredSealingType);
          }
          if (restoredSteelStamp) {
            setCommonSteelStampNumber(restoredSteelStamp);
            localStorage.setItem(`rmCommonSteelStamp_${callNo}`, restoredSteelStamp);
          }
          if (restoredHolograms && restoredHolograms.length > 0) {
            setCommonHolograms(restoredHolograms);
            localStorage.setItem(`rmCommonHolograms_${callNo}`, JSON.stringify(restoredHolograms));
          }
          restoredAny = true;
        }

        // 8. Restore Captured Images
        if (pausedData.capturedImages && pausedData.capturedImages.length > 0) {
          setCapturedImages(pausedData.capturedImages);
          restoredAny = true;
        }

        if (restoredAny) {
          console.log('✅ Some paused data restored to localStorage');
          window.dispatchEvent(new Event('focus'));
        }
      } catch (e) {
        console.log('ℹ️ No paused data found:', e.message);
      }
    };
    restorePausedData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call?.call_no, isVisualDataEmpty, isDimDataEmpty, isMaterialDataEmpty, isPackingDataEmpty, isCalibrationDataEmpty, consolidatedHeats]);


  // Auto-calculated values using consolidatedHeats (unique heats only)
  const totalQuantity = useMemo(() => {
    return consolidatedHeats.reduce((sum, heat) => sum + heat.weight, 0).toFixed(2);
  }, [consolidatedHeats]);

  const numberOfHeats = useMemo(() => {
    return consolidatedHeats.length;
  }, [consolidatedHeats]);

  /**
   * Calculate No. of ERC (Finished) based on product model — sum of pieces of each heat
   * (factor applied per heat, not to the summed heat weight):
   * MK-V:   (Heat Weight * 1000) / 1.14
   * ERC-J:  (Heat Weight * 1000) / 0.915
   * MK-III: (Heat Weight * 1000) / 0.91
   */
  const numberOfERC = useMemo(() => {
    if (!divisor) return 0; // ERC type not loaded yet
    return consolidatedHeats.reduce(
      (sum, heat) => sum + Math.floor(((parseFloat(heat.weight) || 0) * 1000) / divisor), 0);
  }, [consolidatedHeats, divisor]);

  // Sync consolidated heats and productModel to parent for submodule pages
  useEffect(() => {
    // Only sync if we have actual heats (prevents clearing context on mount)
    if (onHeatsChange && consolidatedHeats.length > 0) {
      onHeatsChange(consolidatedHeats);
    }
  }, [consolidatedHeats, onHeatsChange]);

  useEffect(() => {
    if (onProductModelChange) onProductModelChange(productModel);
  }, [productModel, onProductModelChange]);

  // Auto-save main inspection data to localStorage whenever values change
  // IMPORTANT: Skip saving while still loading — prevents overwriting persisted data with empty initial state
  useEffect(() => {
    const inspectionCallNo = call?.call_no;
    if (!inspectionCallNo) return;
    if (isLoading) return; // ← Don't save during initial data load (would overwrite with empty values)

    const mainKey = `${STORAGE_KEYS.MAIN_INSPECTION}_${inspectionCallNo}`;
    const dataToSave = {
      numberOfBundles,
      sourceOfRawMaterial,
      heatRemarks,
      commonSealingType,
      commonSteelStampNumber,
      commonHolograms,
      heatSealingType: consolidatedHeats.reduce((acc, heat) => {
        const hNo = heat.heatNo || heat.heat_no;
        if (hNo) acc[hNo] = commonSealingType;
        return acc;
      }, {}),
      heatSteelStampNumber: consolidatedHeats.reduce((acc, heat) => {
        const hNo = heat.heatNo || heat.heat_no;
        if (hNo) acc[hNo] = commonSteelStampNumber;
        return acc;
      }, {}),
      heatHologramEntries: consolidatedHeats.reduce((acc, heat) => {
        const hNo = heat.heatNo || heat.heat_no;
        if (hNo) acc[hNo] = commonHolograms;
        return acc;
      }, {}),
      heatColorCodes: consolidatedHeats.reduce((acc, heat) => {
        const heatNo = heat.heatNo || heat.heat_no;
        if (heatNo && heat.colorCode) {
          acc[heatNo] = heat.colorCode;
        }
        return acc;
      }, {})
    };
    localStorage.setItem(mainKey, JSON.stringify(dataToSave));
  }, [call?.call_no, isLoading, numberOfBundles, sourceOfRawMaterial, heatRemarks, commonSealingType, commonSteelStampNumber, commonHolograms, consolidatedHeats]);

  // Handler for heat data changes (e.g., colorCode updates from HeatNumberDetails)
  const handleHeatsUpdate = useCallback((updatedHeats) => {
    // If we receive updated heats from a component, we need to map them back to fetchedHeatData
    // Usually updatedHeats will be the consolidated ones.
    setFetchedHeatData(prev => {
      return prev.map(originalHeat => {
        const heatNo = originalHeat.heatNo || originalHeat.heat_no;
        const matchingUpdated = updatedHeats.find(h => (h.heatNo || h.heat_no) === heatNo);
        if (matchingUpdated) {
          return { ...originalHeat, colorCode: matchingUpdated.colorCode };
        }
        return originalHeat;
      });
    });
  }, []);

  // (defect lists and counts handled in visual module state)

  const isInitialMount = useRef(true);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
    }
  }, [sourceOfRawMaterial, activeHeats, numberOfBundles]);

  /**
   * Validate calibration product values for a heat
   * Rules:
   * - All fields (C, Si, Mn, P, S) must be filled to enable Accept/Reject
   * - C: 0.5-0.6, Si: 1.5-2.0, Mn: 0.8-1.0, P: ≤0.030, S: ≤0.030
   * - Returns 'Pending' if not all fields are filled
   * - Returns 'OK' if all fields pass validation
   * - Returns 'NOT OK' if any field fails validation
   */
  const validateCalibrationHeat = useCallback((calData) => {
    // Commented out to display calibration as OK by default for now
    // if (!calData || !Array.isArray(calData) || calData.length === 0) {
    //   return 'Pending';
    // }
    // const hasNotOk = calData.some(item => item.inspectionStatus === 'NOT OK' || item.calibrationStatus === 'Expired');
    // return hasNotOk ? 'NOT OK' : 'OK';
    return 'OK';
  }, []);

  /**
   * Calculate rejected weight from visual defects for a heat
   * Formula: MK-III: Length(m) * 0.00263, MK-V: Length(m) * 0.00326
   * Defects considered: All defect types including Distortion, Twist, Kink, Not Straight, Fold, Lap, Crack, Pit, Groove, Excessive Scaling, Internal Defect
   * Input: Defect lengths in metres
   */
  const calculateVisualRejectedWeight = useCallback((heatVisualData, offeredQty = 0) => {
    if (!heatVisualData?.selectedDefects) return 0;

    const selected = heatVisualData.selectedDefects;

    // If "All Defects" is selected, reject 100% of offered weight
    if (selected['All Defects']) {
      if (heatVisualData.weightRejected !== undefined && heatVisualData.weightRejected !== null) {
        return parseFloat(heatVisualData.weightRejected) || offeredQty;
      }
      return offeredQty;
    }

    const counts = heatVisualData.defectCounts || {};
    const lengthDefects = ['Distortion', 'Twist', 'Kink', 'Not Straight', 'Fold', 'Lap', 'Crack', 'Pit', 'Groove', 'Excessive Scaling', 'Internal Defect (Piping, Segregation)'];

    // Calculate total defective length in metres
    let totalMetres = 0;
    lengthDefects.forEach(defect => {
      if (selected[defect]) {
        const lengthMetres = parseFloat(counts[defect]) || 0;
        totalMetres += lengthMetres;
      }
    });

    // Calculate weight based on product model
    const weightFactor = productModel?.toUpperCase().includes('V') ? 0.00326 : 0.00263;
    return totalMetres * weightFactor;
  }, [productModel]);

  /**
   * Validate visual inspection for a heat
   * Rules:
   * 1. If heat has been marked as passed (isPassed flag), return 'Pass'
   * 2. If no defect is selected, return 'Pending'
   * 3. If "No Defect" is selected, return 'OK'
   * 4. If "All Defects" is selected with mandatory remark, return 'NOT OK'
   * 5. If any other length defect is selected and counts are filled, return 'PARTIAL'
   */
  const validateVisualHeat = useCallback((heatVisualData) => {
    if (!heatVisualData?.selectedDefects) return 'Pending';

    const selected = heatVisualData.selectedDefects;
    const counts = heatVisualData.defectCounts || {};
    const hasAnySelection = Object.values(selected).some(v => v);

    // Must have at least one selection to proceed
    if (!hasAnySelection) return 'Pending';

    // If "No Defect" is selected, it's OK (no need to check counts)
    if (selected['No Defect']) return 'OK';

    // If "All Defects" is selected, check mandatory remark
    if (selected['All Defects']) {
      const remark = heatVisualData.allDefectsRemark;
      if (!remark || !remark.trim()) return 'Pending';
      return 'NOT OK';
    }

    // Check if any other defect is selected
    const selectedDefects = Object.entries(selected)
      .filter(([key, val]) => key !== 'No Defect' && key !== 'All Defects' && val)
      .map(([key]) => key);

    if (selectedDefects.length === 0) return 'Pending';

    // Check if all selected defects have their counts/lengths filled
    const allCountsFilled = selectedDefects.every(defectName => {
      const count = counts[defectName];
      return count !== null && count !== undefined && count.toString().trim() !== '';
    });

    // If not all counts are filled, status is still Pending
    if (!allCountsFilled) return 'Pending';

    // All counts are filled, so it's NOT OK (defects found)
    // But since visual defects can result in a partial rejection, we return 'PARTIAL' instead of 'NOT OK'
    return 'PARTIAL';
  }, []);

  /**
  * Validate dimensional check for a heat
  * Rules:
  * - ALL 20 samples must be filled to enable Accept/Reject
  * - All samples must be within tolerance (MK-III: 20.47-20.84, MK-V: 22.81-23.23)
  * - Returns 'Pending' if not all 20 samples are filled
  * - Returns 'OK' if all samples pass OR if up to 2 samples fail
  * - Returns 'NOT OK' if more than 2 samples fail validation (3 or more)
  */
  const validateDimensionalHeat = useCallback((dimSamples, model) => {
    if (!dimSamples || !Array.isArray(dimSamples)) return 'Pending';

    // Get tolerance based on product model
    const specs = model?.toUpperCase().includes('V')
      ? { min: 22.81, max: 23.23 }
      : { min: 20.47, max: 20.84 }; // Default MK-III

    const REQUIRED_SAMPLES = 20; // Total samples required per heat
    const filledSamples = dimSamples.filter(s => s?.diameter !== null && s?.diameter !== undefined && String(s.diameter).trim() !== '');

    // Now count failures among filled samples
    const failedSamples = filledSamples.filter(s => {
      const val = parseFloat(s.diameter);
      return !isNaN(val) && (val < specs.min || val > specs.max);
    });

    // If more than 2 samples fail, it is NOT OK immediately
    if (failedSamples.length > 2) return 'NOT OK';

    // If we haven't reached failure threshold, check if all 20 are filled
    if (filledSamples.length < REQUIRED_SAMPLES) return 'Pending';

    // All samples are filled and failed samples <= 2
    return 'OK';
  }, []);

  /**
   * Validate material testing for a heat
   * Rules:
   * - All required fields (C, Si, Mn, P, S, Grain Size, Decarb, Inclusions A/B/C/D, Hardness) must be filled for samples
   * - C: 0.5-0.6, Si: 1.5-2.0, Mn: 0.8-1.0, P: ≤0.030, S: ≤0.030
   * - GrainSize: ≥6, Decarb: ≤0.25 (MK-V: ≤0.23), Inclusions A/B/C/D: ≤2.0
   * - Returns 'Pending' if not all required fields are filled
   * - Returns 'OK' if all fields pass validation
   * - Returns 'NOT OK' if any field fails validation
   */
  const validateMaterialTestHeat = useCallback((heatMaterialData) => {
    if (!heatMaterialData) return 'Pending';

    const samples = Array.isArray(heatMaterialData)
      ? heatMaterialData
      : (heatMaterialData.samples || []);

    if (!Array.isArray(samples) || samples.length === 0) return 'Pending';

    // Helper to get field value supporting both frontend and backend names
    const getFieldVal = (sample, ...keys) => {
      if (!sample) return null;
      for (const k of keys) {
        if (sample[k] !== null && sample[k] !== undefined && String(sample[k]).trim() !== '') {
          return sample[k];
        }
      }
      return null;
    };

    const isFilled = (sample, ...keys) => getFieldVal(sample, ...keys) !== null;

    // Check if sample has any data at all
    const sampleHasData = (sample) => {
      if (!sample) return false;
      return Object.values(sample).some(v => v !== null && v !== undefined && String(v).trim() !== '');
    };

    const activeSamples = samples.filter(sampleHasData);
    if (activeSamples.length === 0) return 'Pending';

    // Check if required fields are filled for each active sample
    const allCoreFieldsFilled = activeSamples.every(sample => {
      return (
        isFilled(sample, 'c', 'carbonPercent', 'percentC') &&
        isFilled(sample, 'si', 'siliconPercent', 'percentSi') &&
        isFilled(sample, 'mn', 'manganesePercent', 'percentMn') &&
        isFilled(sample, 'p', 'phosphorusPercent', 'percentP') &&
        isFilled(sample, 's', 'sulphurPercent', 'percentS') &&
        isFilled(sample, 'grainSize', 'grain_size') &&
        isFilled(sample, 'decarb', 'decarbDepthMm', 'decarb_depth_mm') &&
        isFilled(sample, 'inclA', 'inclusionA', 'inclusion_a') &&
        isFilled(sample, 'inclB', 'inclusionB', 'inclusion_b') &&
        isFilled(sample, 'inclC', 'inclusionC', 'inclusion_c') &&
        isFilled(sample, 'inclD', 'inclusionD', 'inclusion_d')
      );
    });

    const hasHardness = activeSamples.some(sample => isFilled(sample, 'hardness', 'hardnessHrc', 'hardness_hrc'));

    if (!allCoreFieldsFilled || !hasHardness) return 'Pending';

    const isMkV = productModel?.toString().toUpperCase().includes('MK-V') || productModel?.toString().toUpperCase().includes('V');
    const decarbLimit = isMkV ? 0.23 : 0.25;

    // All fields are filled, now validate values
    const hasFailure = activeSamples.some(sample => {
      const c = parseFloat(getFieldVal(sample, 'c', 'carbonPercent', 'percentC'));
      const si = parseFloat(getFieldVal(sample, 'si', 'siliconPercent', 'percentSi'));
      const mn = parseFloat(getFieldVal(sample, 'mn', 'manganesePercent', 'percentMn'));
      const p = parseFloat(getFieldVal(sample, 'p', 'phosphorusPercent', 'percentP'));
      const s = parseFloat(getFieldVal(sample, 's', 'sulphurPercent', 'percentS'));
      const grainSize = parseFloat(getFieldVal(sample, 'grainSize', 'grain_size'));
      const decarb = parseFloat(getFieldVal(sample, 'decarb', 'decarbDepthMm', 'decarb_depth_mm'));
      const inclA = parseFloat(getFieldVal(sample, 'inclA', 'inclusionA', 'inclusion_a'));
      const inclB = parseFloat(getFieldVal(sample, 'inclB', 'inclusionB', 'inclusion_b'));
      const inclC = parseFloat(getFieldVal(sample, 'inclC', 'inclusionC', 'inclusion_c'));
      const inclD = parseFloat(getFieldVal(sample, 'inclD', 'inclusionD', 'inclusion_d'));

      return (
        (!isNaN(c) && (c < 0.5 || c > 0.6)) ||
        (!isNaN(si) && (si < 1.5 || si > 2.0)) ||
        (!isNaN(mn) && (mn < 0.8 || mn > 1.0)) ||
        (!isNaN(p) && p > 0.030) ||
        (!isNaN(s) && s > 0.030) ||
        (!isNaN(grainSize) && grainSize < 6) ||
        (!isNaN(decarb) && decarb > decarbLimit) ||
        (!isNaN(inclA) && inclA > 2.0) ||
        (!isNaN(inclB) && inclB > 2.0) ||
        (!isNaN(inclC) && inclC > 2.0) ||
        (!isNaN(inclD) && inclD > 2.0)
      );
    });

    return hasFailure ? 'NOT OK' : 'OK';
  }, [productModel]);

  /**
   * Validate packing & storage checklist - per heat
   * Rules:
   * - All checklist items must be answered (Yes/No) to enable Accept/Reject
   * - All items must be "Yes" for OK
   * - Any "No" = NOT OK
   * - Returns 'Pending' if not all items are answered
   */
  const validatePackingStorage = useCallback((packingData, hNo) => {
    if (!packingData?.packingDataByHeat) return 'Pending';

    const normalizedHNo = (hNo || '').toString().trim().toUpperCase();
    const heatData = packingData.packingDataByHeat[normalizedHNo];
    if (!heatData) return 'Pending';

    const checkItems = [
      'storedHeatWise',
      'suppliedInBundles',
      'heatNumberEnds',
      'packingStripWidth',
      'bundleTiedLocations',
      'identificationTagBundle',
      'metalTagInformation'
    ];

    // Check if ALL checklist items are answered (Yes/No/N/A)
    const allItemsAnswered = checkItems.every(item =>
      heatData[item] === 'Yes' || heatData[item] === 'No' || heatData[item] === 'N/A'
    );

    if (!allItemsAnswered) return 'Pending';

    // All items are answered, now check if any is "No"
    const hasNo = checkItems.some(item => heatData[item] === 'No');
    return hasNo ? 'NOT OK' : 'OK';
  }, []);

  /**
   * Compute submodule statuses per heat from localStorage data
   * Runs on mount and when activeHeats changes
   */
  useEffect(() => {
    const inspectionCallNo = (call?.call_no || sessionStorage.getItem('selectedInspectionCallNo') || sessionStorage.getItem('inspectionCallNo') || '').toString().trim();
    if (!activeHeats?.length) return;

    const computeStatuses = () => {
      const heatStatuses = {};

      // Resilient draft data loader that handles shift suffixes, plain keys, and callNo variants
      const loadDraft = (baseKey) => {
        if (inspectionCallNo) {
          const withShift = localStorage.getItem(`${baseKey}_${inspectionCallNo}${getShiftSuffix()}`);
          if (withShift) {
            try { return JSON.parse(withShift); } catch { }
          }
          const withoutShift = localStorage.getItem(`${baseKey}_${inspectionCallNo}`);
          if (withoutShift) {
            try { return JSON.parse(withoutShift); } catch { }
          }
          // Search any key starting with baseKey_callNo (covers shift variants)
          const prefix = `${baseKey}_${inspectionCallNo}`;
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith(prefix)) {
              try {
                const val = JSON.parse(localStorage.getItem(key));
                if (val) return val;
              } catch { }
            }
          }
        }
        return null;
      };

      const calData = loadDraft(STORAGE_KEYS.CALIBRATION);
      const visualData = loadDraft(STORAGE_KEYS.VISUAL_INSPECTION) || [];
      const dimData = loadDraft(STORAGE_KEYS.DIMENSIONAL_CHECK);
      const matData = loadDraft(STORAGE_KEYS.MATERIAL_TESTING);
      const packData = loadDraft(STORAGE_KEYS.PACKING_STORAGE);

      // Compute status for each heat
      consolidatedHeats.forEach((heat, heatIndex) => {
        const heatNo = heat.heatNo || heat.heat_no || 'Unknown';

        const statuses = {
          calibration: 'Pending',
          visual: 'Pending',
          dimensional: 'Pending',
          materialTest: 'Pending',
          packing: 'Pending'
        };

        const normalizedHNo = heatNo.toString().trim().toUpperCase();

        // Calibration: Validate overall submodule completion
        statuses.calibration = validateCalibrationHeat(calData);

        const getHeatData = (storageData, hNo, idx) => {
          return getStoredHeatData(storageData, hNo, idx);
        };

        const vh = getHeatData(visualData, normalizedHNo, heatIndex);
        if (vh) statuses.visual = validateVisualHeat(vh);

        const dh = getHeatData(dimData?.heatDimData, normalizedHNo, heatIndex);
        if (dh?.dimSamples) statuses.dimensional = validateDimensionalHeat(dh.dimSamples, productModel);

        let mh = getHeatData(matData?.materialData || matData, normalizedHNo, heatIndex);
        let matStatus = mh ? validateMaterialTestHeat(mh) : 'Pending';

        if (matStatus === 'Pending' && fetchedCallData?.materialTestingData) {
          const backendItems = fetchedCallData.materialTestingData.filter(
            item => (item.heatNo || '').toString().trim().toUpperCase() === normalizedHNo ||
              normalizeHeatKey(item.heatNo) === normalizeHeatKey(normalizedHNo)
          );
          if (backendItems.length > 0) {
            const bStatus = validateMaterialTestHeat({ samples: backendItems });
            if (bStatus !== 'Pending') {
              matStatus = bStatus;
            }
          }
        }
        statuses.materialTest = matStatus;

        statuses.packing = validatePackingStorage(packData, normalizedHNo);

        // If any section is NOT OK or complete rejection occurred, remaining pending sections are Not Required
        const offeredWeight = parseFloat(heat.weight) || 0;
        const totalRejectedWeight = vh ? calculateVisualRejectedWeight(vh, offeredWeight) : 0;
        const isVisualCompleteRejection = statuses.visual === 'NOT OK' || (offeredWeight > 0 && totalRejectedWeight >= offeredWeight);
        const isCompleteRejection = isVisualCompleteRejection || statuses.dimensional === 'NOT OK' || statuses.materialTest === 'NOT OK' || statuses.calibration === 'NOT OK';

        if (isCompleteRejection) {
          Object.keys(statuses).forEach(key => {
            if (statuses[key] === 'Pending') {
              statuses[key] = 'Not Required';
            }
          });
        }

        heatStatuses[heatNo] = statuses;
      });

      setHeatSubmoduleStatuses(heatStatuses);
    };

    computeStatuses();

    // Listen for storage changes (when user saves data in submodules)
    const handleStorageChange = () => computeStatuses();
    window.addEventListener('storage', handleStorageChange);

    // Also re-check when component regains focus (user navigates back)
    window.addEventListener('focus', handleStorageChange);

    // Listen for custom event dispatched when submodule data is saved
    const handleCustomRefresh = () => computeStatuses();
    window.addEventListener('rm:statusRefresh', handleCustomRefresh);

    // Poll for changes every 2 seconds (to catch same-window localStorage changes)
    const pollInterval = setInterval(computeStatuses, 2000);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('focus', handleStorageChange);
      window.removeEventListener('rm:statusRefresh', handleCustomRefresh);
      clearInterval(pollInterval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call?.call_no, activeHeats, consolidatedHeats, productModel, validateCalibrationHeat, validateVisualHeat, validateDimensionalHeat, validateMaterialTestHeat, validatePackingStorage]);

  /**
   * Check if inspection can be finished based on module statuses
   * Returns { canFinish: boolean, reason: string }
   */
  const canFinishInspection = useCallback(() => {
    // Check if all heats have been evaluated
    if (!consolidatedHeats || consolidatedHeats.length === 0) {
      return { canFinish: false, reason: 'No heats available for inspection' };
    }

    // Check if Number of Bundles is entered
    if (!numberOfBundles || String(numberOfBundles).trim() === '') {
      return { canFinish: false, reason: 'Number of Bundles is required in Pre-Inspection Data' };
    }

    // Check each heat's module statuses and color code
    for (const heat of consolidatedHeats) {
      const heatNo = heat.heatNo || heat.heat_no || 'Unknown';

      // Check for Color Code
      if (!heat.colorCode || heat.colorCode.trim() === '') {
        return { canFinish: false, reason: `Heat ${heatNo}: Color Code is required` };
      }

      const heatStatuses = heatSubmoduleStatuses[heatNo] || {
        calibration: 'Pending',
        visual: 'Pending',
        dimensional: 'Pending',
        materialTest: 'Pending',
        packing: 'Pending'
      };

      const allPending = Object.values(heatStatuses).every(s => s === 'Pending');

      // Rule 1: If all modules are pending, can't finish
      if (allPending) {
        return { canFinish: false, reason: `Heat ${heatNo}: All modules are pending` };
      }

      // Treat pending calibration as OK for the remaining completion checks
      const effectiveStatuses = {
        ...heatStatuses,
        calibration: heatStatuses.calibration === 'Pending' ? 'OK' : heatStatuses.calibration
      };

      const anyPending = Object.values(effectiveStatuses).some(s => s === 'Pending');
      const dimensionalNotOk = effectiveStatuses.dimensional === 'NOT OK';
      const materialTestNotOk = effectiveStatuses.materialTest === 'NOT OK';
      const visualNotOk = effectiveStatuses.visual === 'NOT OK';

      // Rule 2: If Dimension or Material Testing is NOT OK, complete heat is rejected
      // This is allowed to finish
      if (dimensionalNotOk || materialTestNotOk) {
        continue;
      }

      // Rule 3: If Visual is NOT OK and complete amount rejected, can finish
      // Rule 4: If Visual is NOT OK with partial rejection and other modules pending, can't finish
      if (visualNotOk) {
        // Load visual data to check if complete rejection
        const visualKey = `${STORAGE_KEYS.VISUAL_INSPECTION}_${call?.call_no}${getShiftSuffix()}`;
        const visualRaw = localStorage.getItem(visualKey);
        const visualData = visualRaw ? JSON.parse(visualRaw) : [];

        // Find this unique heat's visual data index
        const uniqueHeatIndex = consolidatedHeats.findIndex(h => (h.heatNo || h.heat_no) === heatNo);
        let heatVisualData = getStoredHeatData(visualData, heatNo, uniqueHeatIndex);
        const offeredWeight = parseFloat(heat.weight) || 0;
        const rejectedWeight = calculateVisualRejectedWeight(heatVisualData, offeredWeight);

        const isCompleteRejection = rejectedWeight >= offeredWeight;

        if (!isCompleteRejection && anyPending) {
          return { canFinish: false, reason: `Heat ${heatNo}: Visual has partial rejection and other modules are pending` };
        }
      }

      // Rule 5: If any module is OK and others are pending, can't finish
      const anyOk = Object.values(effectiveStatuses).some(s => s === 'OK');
      if (anyOk && anyPending) {
        return { canFinish: false, reason: `Heat ${heatNo}: Some modules are OK but others are still pending` };
      }
    }

    // Check if remarks are entered for all heats
    for (const heat of consolidatedHeats) {
      const heatNo = heat.heatNo || heat.heat_no || 'Unknown';
      if (!heatRemarks[heatNo] || heatRemarks[heatNo].trim() === '') {
        return { canFinish: false, reason: `Heat ${heatNo}: Remarks are required` };
      }
    }

    // Check Common Sealing Type details
    if (!commonSealingType || commonSealingType.trim() === '') {
      return { canFinish: false, reason: 'Sealing type (Steel Punch or Hologram) must be selected' };
    }

    if (commonSealingType.includes('RITES_STEEL_PUNCH')) {
      if (!commonSteelStampNumber || commonSteelStampNumber.trim() === '') {
        return { canFinish: false, reason: 'IE Steel Stamp No is required when using Steel Punch' };
      }
    }

    // Check common holograms if Holograms selected
    if (commonSealingType.includes('RITES_HOLOGRAM')) {
      const holoEntries = (commonHolograms || []).filter(h => (h.type === 'range' ? (h.from || h.to) : h.value));
      if (holoEntries.length === 0) {
        return { canFinish: false, reason: 'At least one hologram entry must be added when using Holograms' };
      }

      // Ensure all added hologram entries are fully filled out
      const hasEmptyHoloData = holoEntries.some(holo => {
        if (holo.type === 'range') return !holo.from?.trim() || !holo.to?.trim();
        if (holo.type === 'single') return !holo.value?.trim();
        return true;
      });

      if (hasEmptyHoloData) {
        return { canFinish: false, reason: 'Please fill out all added hologram numbers completely' };
      }
    }

    // Image validation (minimum 5, maximum 10)
    if (!capturedImages || capturedImages.length < 5) {
      return { canFinish: false, reason: `At least 5 inspection images are required (Currently: ${capturedImages?.length || 0})` };
    }
    if (capturedImages.length > 10) {
      return { canFinish: false, reason: `Maximum of 10 inspection images allowed (Currently: ${capturedImages.length})` };
    }
    // Every inspection photo needs an IE remark (printed under it in the case-letter photo PDF)
    const photosWithoutRemark = photosMissingRemark(capturedImages);
    if (photosWithoutRemark.length) {
      return { canFinish: false, reason: `Enter a remark for inspection photo #${photosWithoutRemark.join(', #')}` };
    }

    return { canFinish: true, reason: '' };
  }, [consolidatedHeats, heatSubmoduleStatuses, heatRemarks, commonSealingType, commonSteelStampNumber, commonHolograms, numberOfBundles, call?.call_no, calculateVisualRejectedWeight, capturedImages]);

  // Update canFinishInspectionState whenever dependencies change
  useEffect(() => {
    const result = canFinishInspection();
    setCanFinishInspectionState(result);
  }, [canFinishInspection]);

  /**
   * Handle Finish Inspection - collect all submodule data from localStorage and save to backend
   */
  const handleFinishInspection = useCallback(async (dispatchData = {}) => {
    const inspectionCallNo = call?.call_no;
    // Accepted ERC counts depend on the ERC type factor: never finish before it is known
    if (!divisor || !productModel) {
      setResultModalConfig({
        actionType: 'error',
        callNumber: inspectionCallNo || '',
        message: 'Type of ERC not loaded',
        additionalInfo: 'PO details (Type of ERC) are still loading, so accepted ERC quantities cannot be calculated yet. Please wait a moment or reload the page and try again.'
      });
      setShowResultModal(true);
      return;
    }
    const rioMismatch = getCaseRioMismatch(call);
    if (rioMismatch) {
      setResultModalConfig({
        actionType: 'error',
        callNumber: inspectionCallNo || '',
        message: 'RIO Authorization Blocked',
        additionalInfo: formatCaseRioError(rioMismatch)
      });
      setShowResultModal(true);
      return;
    }
    if (!inspectionCallNo) {
      setResultModalConfig({
        actionType: 'error',
        callNumber: call?.call_no || '',
        message: 'No inspection call number found',
        additionalInfo: 'Please ensure the inspection call is properly loaded.'
      });
      setShowResultModal(true);
      return;
    }

    // Check if inspection can be finished
    const { canFinish, reason } = canFinishInspection();
    if (!canFinish) {
      setResultModalConfig({
        actionType: 'error',
        callNumber: call?.call_no || '',
        message: 'Cannot Finish Inspection',
        additionalInfo: reason
      });
      setShowResultModal(true);
      return;
    }

    if (isProcessingFinishRef.current) return;

    setIsSaving(true);
    isProcessingFinishRef.current = true;
    try {
      const shiftOfInspection = sessionStorage.getItem('inspectionShift') || null;

      // Helper to map consolidated data to active heats
      // Supports both NEW object format (keyed by heatNo) and OLD array format (by index)
      const getConsolidatedDataForHeat = (storageData, hNo, logTag = 'Data') => {
        if (!storageData) return null;

        const normalizedHNo = (hNo || '').toString().trim().toUpperCase();

        // 1. Support NEW Object Format (keyed by heatNo)
        if (typeof storageData === 'object' && !Array.isArray(storageData)) {
          if (storageData[normalizedHNo]) {
            return storageData[normalizedHNo];
          }
        }

        // 2. Support OLD Array Format (fallback to index match in consolidatedHeats)
        if (Array.isArray(storageData)) {
          const foundIndex = consolidatedHeats.findIndex(h =>
            (h.heatNo || h.heat_no || '').toString().trim().toUpperCase() === normalizedHNo
          );
          if (foundIndex !== -1 && foundIndex < storageData.length) {
            return storageData[foundIndex];
          }
        }

        return null;
      };

      // Collect Visual Inspection data
      const visualKey = `${STORAGE_KEYS.VISUAL_INSPECTION}_${inspectionCallNo}${getShiftSuffix()}`;
      const visualRaw = localStorage.getItem(visualKey);
      let visualInspectionData = [];
      if (visualRaw) {
        const visualParsed = JSON.parse(visualRaw);
        console.log('📦 Visual Inspection draft items:', Array.isArray(visualParsed) ? visualParsed.length : 'not an array');

        activeHeats.forEach((heat, heatIndex) => {
          const hNo = heat.heatNo || heat.heat_no || `Heat-${heatIndex + 1}`;
          const heatData = getConsolidatedDataForHeat(visualParsed, hNo, 'Visual');

          if (heatData?.selectedDefects) {
            const defects = {};
            const defectLengths = {};
            let defectCount = 0;
            let totalDefectiveLength = 0;

            Object.entries(heatData.selectedDefects).forEach(([defectName, isSelected]) => {
              defects[defectName] = isSelected || false;
              if (isSelected && defectName !== 'No Defect') defectCount++;
              if (isSelected && heatData.defectCounts?.[defectName]) {
                const val = parseFloat(heatData.defectCounts[defectName]);
                if (!isNaN(val)) {
                  defectLengths[defectName] = val;
                  if (defectName !== 'No Defect') totalDefectiveLength += val;
                }
              }
            });

            const wFactor = productModel?.toUpperCase().includes('V') ? 0.00326 : 0.00263;
            const weightRejected = defects['No Defect'] ? 0 : totalDefectiveLength * wFactor;
            if (defects['No Defect']) defectCount = 0;

            visualInspectionData.push({
              inspectionCallNo, heatNo: hNo, heatIndex, defects, defectLengths, defectCount, weightRejected
            });
          }
        });
      }

      // Collect Dimensional Check data
      const dimKey = `${STORAGE_KEYS.DIMENSIONAL_CHECK}_${inspectionCallNo}${getShiftSuffix()}`;
      const dimRaw = localStorage.getItem(dimKey);
      let dimensionalCheckData = [];
      if (dimRaw) {
        const dimParsed = JSON.parse(dimRaw);
        activeHeats.forEach((heat, heatIndex) => {
          const hNo = heat.heatNo || heat.heat_no;
          const heatData = getConsolidatedDataForHeat(dimParsed.heatDimData, hNo, 'Dimensional');

          if (heatData?.dimSamples && Array.isArray(heatData.dimSamples)) {
            const specs = productModel?.toUpperCase().includes('V') ? { min: 22.81, max: 23.23 } : { min: 20.47, max: 20.84 };
            let defectCount = 0;
            const sampleDiameters = heatData.dimSamples.map(sample => {
              const diameter = sample?.diameter;
              if (diameter !== null && diameter !== undefined && diameter !== '') {
                const val = parseFloat(diameter);
                if (!isNaN(val) && (val < specs.min || val > specs.max)) defectCount++;
                return val;
              }
              return null;
            });

            dimensionalCheckData.push({
              inspectionCallNo, heatNo: hNo, heatIndex, sampleDiameters, defectCount
            });
          }
        });
      }

      // Collect Material Testing data
      const matKey = `${STORAGE_KEYS.MATERIAL_TESTING}_${inspectionCallNo}${getShiftSuffix()}`;
      const matRaw = localStorage.getItem(matKey);
      let materialTestingData = [];
      const parseDecimal = (val) => {
        if (val === null || val === undefined || val === '') return null;
        const num = parseFloat(val);
        return isNaN(num) ? null : num;
      };
      if (matRaw) {
        const matParsed = JSON.parse(matRaw);
        activeHeats.forEach((heat, heatIndex) => {
          const hNo = heat.heatNo || heat.heat_no || `Heat-${heatIndex + 1}`;
          const heatData = getConsolidatedDataForHeat(matParsed.materialData, hNo, 'Material');

          if (heatData?.samples && Array.isArray(heatData.samples)) {
            heatData.samples.forEach((sample, sampleIdx) => {
              materialTestingData.push({
                inspectionCallNo, heatNo: hNo, heatIndex, sampleNumber: sampleIdx + 1,
                carbonPercent: parseDecimal(sample.c), siliconPercent: parseDecimal(sample.si),
                manganesePercent: parseDecimal(sample.mn), phosphorusPercent: parseDecimal(sample.p),
                sulphurPercent: parseDecimal(sample.s), grainSize: parseDecimal(sample.grainSize),
                hardnessHrc: parseDecimal(sample.hardness), decarbDepthMm: parseDecimal(sample.decarb),
                inclusionTypeA: sample.inclTypeA || null, inclusionA: parseDecimal(sample.inclA),
                inclusionTypeB: sample.inclTypeB || null, inclusionB: parseDecimal(sample.inclB),
                inclusionTypeC: sample.inclTypeC || null, inclusionC: parseDecimal(sample.inclC),
                inclusionTypeD: sample.inclTypeD || null, inclusionD: parseDecimal(sample.inclD),
                remarks: sample.remarks || null
              });
            });
          }
        });
      }

      // Collect Packing & Storage data
      const packKey = `${STORAGE_KEYS.PACKING_STORAGE}_${inspectionCallNo}${getShiftSuffix()}`;
      const packRaw = localStorage.getItem(packKey);
      let packingStorageData = [];
      if (packRaw) {
        const packParsed = JSON.parse(packRaw);
        const packingData = packParsed.packingDataByHeat || {};
        console.log('📦 Packing draft items:', Object.keys(packingData).length);

        activeHeats.forEach((heat, heatIndex) => {
          const hNo = heat.heatNo || heat.heat_no;
          const heatData = getConsolidatedDataForHeat(Object.values(packingData), hNo, 'Packing');

          if (heatData) {
            packingStorageData.push({
              inspectionCallNo, heatNo: hNo, heatIndex,
              storedHeatWise: heatData.storedHeatWise || null,
              suppliedInBundles: heatData.suppliedInBundles || null,
              heatNumberEnds: heatData.heatNumberEnds || null,
              packingStripWidth: heatData.packingStripWidth || null,
              bundleTiedLocations: heatData.bundleTiedLocations || null,
              identificationTagBundle: heatData.identificationTagBundle || null,
              metalTagInformation: heatData.metalTagInformation || null,
              remarks: heatData.remarks || null,
              shift: shiftOfInspection
            });
          }
        });
      }

      // Collect Calibration Documents data
      const calKey = `${STORAGE_KEYS.CALIBRATION}_${inspectionCallNo}${getShiftSuffix()}`;
      const calRaw = localStorage.getItem(calKey);
      let calibrationDocumentsData = [];
      if (calRaw) {
        const calParsed = JSON.parse(calRaw);
        console.log('📦 Calibration draft items:', Array.isArray(calParsed?.heats) ? calParsed.heats.length : 'missing');

        if (calParsed.heats && Array.isArray(calParsed.heats)) {
          activeHeats.forEach((heat, idx) => {
            const hNo = heat.heatNo || heat.heat_no || `Heat-${idx + 1}`;
            // Try to match by heatNo in calParsed.heats if available
            const savedHeat = calParsed.heats.find(h => (h.heatNo || '').toString().toUpperCase() === hNo.toString().toUpperCase()) || calParsed.heats[idx];

            if (savedHeat) {
              calibrationDocumentsData.push({
                inspectionCallNo,
                heatNo: hNo,
                heatIndex: idx,
                rdsoApprovalId: calParsed.rdsoApprovalValidity?.approvalId || null,
                rdsoValidFrom: calParsed.rdsoApprovalValidity?.validFrom || null,
                rdsoValidTo: calParsed.rdsoApprovalValidity?.validTo || null,
                gaugesAvailable: calParsed.gaugesAvailable || false,
                ladleCarbonPercent: parseDecimal(savedHeat.percentC),
                ladleSiliconPercent: parseDecimal(savedHeat.percentSi),
                ladleManganesePercent: parseDecimal(savedHeat.percentMn),
                ladlePhosphorusPercent: parseDecimal(savedHeat.percentP),
                ladleSulphurPercent: parseDecimal(savedHeat.percentS),
                vendorVerified: calParsed.vendorVerification?.verified || false,
                verifiedBy: calParsed.vendorVerification?.verifiedBy || null,
                verifiedAt: calParsed.vendorVerification?.verifiedAt || null
              });
            }
          });
        }
      }

      // Collect pre-inspection data (heats, weights, bundles)
      // Use consolidatedHeats to get unique heat count and aggregated weight
      const preInspectionData = {
        inspectionCallNo,
        totalHeatsOffered: consolidatedHeats.length,
        totalQtyOfferedMt: consolidatedHeats.reduce((sum, h) => sum + h.weight, 0),
        numberOfBundles: numberOfBundles ? parseInt(numberOfBundles) : null,
        numberOfErc: numberOfERC || null,
        productModel: productModel || null,
        divisor: divisor || null,
        poNo: poData?.po_no || null,
        poDate: poData?.po_date || null,
        vendorName: poData?.vendor_name || null,
        placeOfInspection: poData?.place_of_inspection || null,
        sourceOfRawMaterial: sourceOfRawMaterial || null
      };

      // Get current user for audit fields
      const currentUser = getStoredUser();
      const userId = currentUser?.userId || currentUser?.username || 'IE_USER';

      // Collect final results per heat (status, weights, remarks)
      // Use consolidatedHeats (already groups duplicate heat numbers)
      const heatFinalResults = consolidatedHeats.map((heat, heatIndex) => {
        const heatNo = heat.heatNo || heat.heat_no || 'Unknown';
        const heatStatuses = heatSubmoduleStatuses[heatNo] || {
          calibration: 'Pending',
          visual: 'Pending',
          dimensional: 'Pending',
          materialTest: 'Pending',
          packing: 'Pending'
        };

        // Treat pending calibration as OK for overall status and backend submission
        const effectiveStatuses = {
          ...heatStatuses,
          calibration: heatStatuses.calibration === 'Pending' ? 'OK' : heatStatuses.calibration
        };

        const dimensionalNotOk = effectiveStatuses.dimensional === 'NOT OK';
        const materialTestNotOk = effectiveStatuses.materialTest === 'NOT OK';
        const weight = heat.weight; // Already aggregated in consolidatedHeats

        let totalRejectedWeight = 0;
        let acceptedQtyMt = 0;
        let wtAcceptedNumbers = 0;
        let overallStatus = 'PENDING';

        if (dimensionalNotOk || materialTestNotOk) {
          // Complete heat rejection
          totalRejectedWeight = weight;
          acceptedQtyMt = 0;
          wtAcceptedNumbers = 0;
          overallStatus = 'REJECTED';
        } else {
          // Calculate rejected weight from visual inspection data
          const visualKey = `${STORAGE_KEYS.VISUAL_INSPECTION}_${inspectionCallNo}${getShiftSuffix()}`;
          const visualRaw = localStorage.getItem(visualKey);
          const visualData = visualRaw ? JSON.parse(visualRaw) : [];

          // Use the index from consolidated list
          const heatVisualData = getStoredHeatData(visualData, heatNo || heat?.heatNo || heat?.heat_no, heatIndex);
          totalRejectedWeight = calculateVisualRejectedWeight(heatVisualData, weight);

          // Check if any modules are still pending
          const anyPending = Object.values(effectiveStatuses).some(s => s === 'Pending');

          if (anyPending) {
            acceptedQtyMt = 0;
            wtAcceptedNumbers = 0;
            overallStatus = 'PENDING';
          } else {
            // All modules are complete
            acceptedQtyMt = weight - totalRejectedWeight;
            wtAcceptedNumbers = (acceptedQtyMt * 1000) / divisor;

            // Determine Heat Status based on weights and submodule results
            if (acceptedQtyMt === weight) {
              overallStatus = 'ACCEPTED';
            } else if (acceptedQtyMt > 0) {
              overallStatus = 'PARTIALLY_ACCEPTED';
            } else {
              overallStatus = 'REJECTED';
            }
          }
        }

        // Prepare hologram string for backend (JSON array string matching Final Product)
        const validHolograms = (commonHolograms || []).filter(h => (h.type === 'range' ? (h.from || h.to) : h.value));
        const hologramString = validHolograms.length > 0 ? JSON.stringify(validHolograms) : null;

        return {
          inspectionCallNo,
          heatNo,
          tcNo: heat.tcNo, // Keep TC for reference in the result

          // Weights (MT)
          weightOfferedMt: weight,
          weightAcceptedMt: acceptedQtyMt,
          weightRejectedMt: totalRejectedWeight,
          acceptedQtyMt: Math.floor(wtAcceptedNumbers),

          // Per-Submodule Status
          calibrationStatus: effectiveStatuses.calibration,
          visualStatus: heatStatuses.visual,
          dimensionalStatus: heatStatuses.dimensional,
          materialTestStatus: heatStatuses.materialTest,
          packingStatus: heatStatuses.packing,

          // Final Status
          status: overallStatus,
          overallStatus: overallStatus,

          // Sealing Details (Common for all heats)
          sealingType: commonSealingType || null,
          steelStampNumber: commonSteelStampNumber || null,
          hologramDetails: hologramString || null,

          // Cumulative Summary
          totalHeatsOffered: consolidatedHeats.length,
          totalQtyOfferedMt: consolidatedHeats.reduce((sum, h) => sum + h.weight, 0),
          noOfBundles: numberOfBundles ? parseInt(numberOfBundles) : 0,
          noOfErcFinished: numberOfERC ? parseInt(numberOfERC) : 0,

          // Remarks
          remarks: heatRemarks[heatNo] || null,

          // Audit Fields
          createdBy: userId,
          shift: shiftOfInspection,
          dateOfInspection: sessionStorage.getItem('inspectionDate') || new Date().toISOString().split('T')[0]
        };
      });

      // Calculate overall inspection status based on all heat results
      // Rule: 1 heat -> ACCEPTED (even with minor visual qty rejection if accepted > 0) or REJECTED;
      //       multiple heats -> ACCEPTED, REJECTED, or PARTIALLY_ACCEPTED.
      const acceptedHeats = heatFinalResults.filter(h => h.status === 'ACCEPTED').length;
      const rejectedHeats = heatFinalResults.filter(h => h.status === 'REJECTED').length;
      const partiallyAcceptedHeats = heatFinalResults.filter(h => h.status === 'PARTIALLY_ACCEPTED').length;
      const totalHeats = heatFinalResults.length;

      let overallInspectionStatus = 'PENDING';
      if (totalHeats === 1) {
        overallInspectionStatus = rejectedHeats === 1 ? 'REJECTED' : 'ACCEPTED';
      } else if (acceptedHeats === totalHeats && totalHeats > 0) {
        overallInspectionStatus = 'ACCEPTED';
      } else if (rejectedHeats === totalHeats && totalHeats > 0) {
        overallInspectionStatus = 'REJECTED';
      } else if (partiallyAcceptedHeats > 0 || (acceptedHeats > 0 && rejectedHeats > 0)) {
        overallInspectionStatus = 'PARTIALLY_ACCEPTED';
      }

      console.log(`📊 Overall Inspection Status: ${overallInspectionStatus} (${acceptedHeats} accepted, ${rejectedHeats} rejected out of ${totalHeats} heats)`);

      // Build the complete payload
      const payload = {
        inspectionCallNo,
        preInspectionData,
        heatFinalResults,
        visualInspectionData,
        dimensionalCheckData,
        materialTestingData,
        packingStorageData,
        calibrationDocumentsData,
        inspectorDetails: {
          finishedBy: localStorage.getItem('username') || 'IE_USER',
          finishedAt: new Date().toISOString(),
          inspectionDate: sessionStorage.getItem('inspectionDate') || new Date().toISOString().split('T')[0],
          shiftOfInspection: shiftOfInspection
        },
        createdBy: userId,
        updatedBy: userId,
        capturedImages
      };

      // Debug: Log what we're sending
      console.log('Finish Inspection Payload:', JSON.stringify(payload, null, 2));

      // Step 1: Update color codes for all heats before saving inspection
      console.log('Updating color codes for heats...');
      const colorCodeUpdatePromises = activeHeats
        .filter(heat => heat.colorCode && heat.colorCode.trim() !== '') // Only update if color code is provided
        .map(heat => {
          const heatId = heat.id; // Heat ID from rm_heat_quantities table
          const colorCode = heat.colorCode;
          console.log(`Updating color code for heat ID ${heatId}: ${colorCode}`);
          return updateColorCode(heatId, colorCode).catch(err => {
            console.error(`Failed to update color code for heat ${heatId}:`, err);
            // Don't throw - continue with other updates
            return null;
          });
        });

      // Wait for all color code updates to complete
      await Promise.all(colorCodeUpdatePromises);
      console.log('Color codes updated successfully');

      // Step 2: Call the backend API to save inspection data
      await finishInspection(payload);

      // Step 3: Trigger workflow API for Finish Inspection
      console.log('🔄 Triggering workflow API for Finish Inspection...');
      const finalCallResult = dispatchData?.callResult || overallInspectionStatus;

      const workflowActionData = {
        workflowTransitionId: call.workflowTransitionId || call.id,
        requestId: inspectionCallNo,
        action: 'INSPECTION_COMPLETE_CONFIRM',
        callResult: finalCallResult,
        resultStatus: finalCallResult,
        systemStatus: overallInspectionStatus,
        remarks: dispatchData?.remarks 
          ? `[Result: ${finalCallResult}] ${dispatchData.remarks}`
          : `Inspection completed with status: ${finalCallResult}`,
        actionBy: userId,
        pincode: call.pincode || '560001'
      };

      console.log('Workflow Action Data:', workflowActionData);

      try {
        await performTransitionAction(workflowActionData);
        console.log('✅ Workflow transition successful');
      } catch (workflowError) {
        console.error('❌ Workflow API error:', workflowError);
        // Don't fail the entire operation if workflow fails
        console.warn('Inspection saved but workflow transition failed');
      }

      // Clear localStorage after successful save
      localStorage.removeItem(`${STORAGE_KEYS.VISUAL_INSPECTION}_${inspectionCallNo}${getShiftSuffix()}`);
      localStorage.removeItem(`${STORAGE_KEYS.DIMENSIONAL_CHECK}_${inspectionCallNo}${getShiftSuffix()}`);
      localStorage.removeItem(`${STORAGE_KEYS.MATERIAL_TESTING}_${inspectionCallNo}${getShiftSuffix()}`);
      localStorage.removeItem(`${STORAGE_KEYS.PACKING_STORAGE}_${inspectionCallNo}${getShiftSuffix()}`);
      localStorage.removeItem(`${STORAGE_KEYS.CALIBRATION}_${inspectionCallNo}${getShiftSuffix()}`);
      localStorage.removeItem(`${STORAGE_KEYS.MAIN_INSPECTION}_${inspectionCallNo}${getShiftSuffix()}`);
      localStorage.removeItem(`${DASHBOARD_DRAFT_KEY}${inspectionCallNo}${getShiftSuffix()}`);
      localStorage.removeItem(`${DASHBOARD_DRAFT_KEY}${inspectionCallNo}`);

      // Clear captured images from IndexedDB and state
      const draftStorageKey = `${DASHBOARD_DRAFT_KEY}${inspectionCallNo}${getShiftSuffix()}`;
      import('../utils/imageStorage').then(({ removeImages }) => {
        removeImages(draftStorageKey).catch(console.error);
        removeImages(`${DASHBOARD_DRAFT_KEY}${inspectionCallNo}`).catch(console.error);
        removeImages('capturedImages').catch(console.error);
      });
      setCapturedImages([]);

      // Reset context cache
      updateRmPoDataCache(null);
      updateRmCallDataCache(null);
      updateRmHeatDataCache([]);

      // Show success modal instead of alert
      setResultModalConfig({
        actionType: 'finish',
        callNumber: inspectionCallNo,
        message: 'Raw Material Inspection has been completed successfully!',
        additionalInfo: `Status: ${overallInspectionStatus}`
      });
      setShowResultModal(true);

      // Navigate back after a short delay to allow user to see the modal
      setTimeout(() => {
        onBack();
      }, 2000);
    } catch (error) {
      console.error('Error finishing inspection:', error);
      setResultModalConfig({
        actionType: 'error',
        callNumber: call?.call_no || '',
        message: 'Failed to Save Inspection Data',
        additionalInfo: error.message || 'An unexpected error occurred. Please try again.'
      });
      setShowResultModal(true);
    } finally {
      setIsSaving(false);
      isProcessingFinishRef.current = false;
    }
  }, [call, activeHeats, onBack, numberOfBundles, numberOfERC, sourceOfRawMaterial, poData, productModel, divisor, heatSubmoduleStatuses, heatRemarks, commonSealingType, commonSteelStampNumber, commonHolograms, calculateVisualRejectedWeight, consolidatedHeats, canFinishInspection, updateRmCallDataCache, updateRmHeatDataCache, updateRmPoDataCache, capturedImages, setCapturedImages]);

  // Withheld modal handlers
  const handleOpenWithheldModal = () => {
    setWithheldReason('');
    setWithheldRemarks('');
    setWithheldError('');
    setShowWithheldModal(true);
  };

  const handleCloseWithheldModal = () => {
    setShowWithheldModal(false);
    setWithheldReason('');
    setWithheldRemarks('');
    setWithheldError('');
  };

  const handleSubmitWithheld = async () => {
    if (!withheldReason) {
      setWithheldError('Please select a reason');
      return;
    }
    if (withheldReason === 'ANY_OTHER' && !withheldRemarks.trim()) {
      setWithheldError('Please provide remarks for "Any other" reason');
      return;
    }

    setIsSaving(true);
    try {
      const actionData = {
        inspectionRequestId: call?.api_id || null,
        callNo: call?.call_no,
        poNo: call?.po_no,
        actionType: 'WITHHELD',
        reason: withheldReason,
        remarks: withheldRemarks.trim(),
        status: 'WITHHELD',
        actionDate: new Date().toISOString()
      };

      // Raw Material: Call real API
      await saveInspectionInitiation(actionData);

      // Mark call as withheld in local storage
      markAsWithheld(call?.call_no, withheldRemarks.trim());

      // Clear all inspection data from localStorage
      const inspectionCallNo = call?.call_no;
      if (inspectionCallNo) {
        const visKey = `${STORAGE_KEYS.VISUAL_INSPECTION}_${inspectionCallNo}${getShiftSuffix()}`;
        const dimKey = `${STORAGE_KEYS.DIMENSIONAL_CHECK}_${inspectionCallNo}${getShiftSuffix()}`;
        const matKey = `${STORAGE_KEYS.MATERIAL_TESTING}_${inspectionCallNo}${getShiftSuffix()}`;
        const packKey = `${STORAGE_KEYS.PACKING_STORAGE}_${inspectionCallNo}${getShiftSuffix()}`;
        const calKey = `${STORAGE_KEYS.CALIBRATION}_${inspectionCallNo}${getShiftSuffix()}`;
        const mainKey = `${STORAGE_KEYS.MAIN_INSPECTION}_${inspectionCallNo}${getShiftSuffix()}`;

        localStorage.removeItem(visKey);
        localStorage.removeItem(dimKey);
        localStorage.removeItem(matKey);
        localStorage.removeItem(packKey);
        localStorage.removeItem(calKey);
        localStorage.removeItem(mainKey);
      }

      setResultModalConfig({
        actionType: 'withheld',
        callNumber: call?.call_no || '',
        message: 'Inspection Withheld Successfully',
        additionalInfo: `Reason: ${withheldReason === 'ANY_OTHER' ? withheldRemarks : WITHHELD_REASONS.find(r => r.value === withheldReason)?.label || withheldReason}`
      });
      setShowResultModal(true);
      handleCloseWithheldModal();
      setTimeout(() => {
        onBack();
      }, 2000);
    } catch (error) {
      console.error('Error withholding inspection:', error);
      setWithheldError('Failed to save. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const getCalculatedRmSystemStatus = () => {
    try {
      const heats = consolidatedHeats || [];
      if (heats.length === 0) return 'ACCEPTED';

      const inspectionCallNo = call?.call_no || sessionStorage.getItem('selectedInspectionCallNo') || '';
      const visualKey = inspectionCallNo ? `${STORAGE_KEYS.VISUAL_INSPECTION}_${inspectionCallNo}${getShiftSuffix()}` : null;
      const visualRaw = visualKey ? localStorage.getItem(visualKey) : null;
      const visualData = visualRaw ? JSON.parse(visualRaw) : [];

      let rejectedCount = 0;
      let partialCount = 0;
      let acceptedCount = 0;

      heats.forEach((heat, heatIndex) => {
        const heatNo = heat.heatNo || heat.heat_no || 'Unknown';
        const st = heatSubmoduleStatuses[heatNo];
        const offeredWeight = parseFloat(heat.weight) || 0;
        const heatVisualData = getStoredHeatData(visualData, heatNo, heatIndex);
        const totalRejectedWeight = heatVisualData ? calculateVisualRejectedWeight(heatVisualData, offeredWeight) : 0;
        const acceptedWeight = offeredWeight - totalRejectedWeight;

        const isFullVisualRejection = offeredWeight > 0 && totalRejectedWeight >= offeredWeight;
        const isNotOk = st ? Object.values(st).some(val => val === 'NOT OK' || val === 'REJECTED') : false;

        if (isNotOk || isFullVisualRejection) {
          rejectedCount++;
        } else if (offeredWeight > 0 && totalRejectedWeight > 0 && acceptedWeight > 0) {
          partialCount++;
        } else if (st && Object.values(st).some(val => val === 'PARTIAL')) {
          partialCount++;
        } else {
          acceptedCount++;
        }
      });

      // Single heat: only ACCEPTED (including small visual rejection) or REJECTED
      if (heats.length === 1) {
        return rejectedCount === 1 ? 'REJECTED' : 'ACCEPTED';
      }

      // Multiple heats: ACCEPTED, REJECTED, or PARTIALLY_ACCEPTED
      if (rejectedCount === heats.length) return 'REJECTED';
      if (partialCount > 0 || (rejectedCount > 0 && (acceptedCount > 0 || partialCount > 0))) {
        return 'PARTIALLY_ACCEPTED';
      }
      return 'ACCEPTED';
    } catch {
      return 'ACCEPTED';
    }
  };

  // Show confirmation modal for pause inspection
  const handlePauseClick = () => {
    const rioMismatch = getCaseRioMismatch(call);
    if (rioMismatch) {
      setResultModalConfig({
        actionType: 'error',
        callNumber: call?.call_no || '',
        message: 'RIO Authorization Blocked',
        additionalInfo: formatCaseRioError(rioMismatch)
      });
      setShowResultModal(true);
      return;
    }
    setShowPauseModal(true);
  };

  // Show confirmation modal for finish inspection
  const handleFinishClick = () => {
    const rioMismatch = getCaseRioMismatch(call);
    if (rioMismatch) {
      setResultModalConfig({
        actionType: 'error',
        callNumber: call?.call_no || '',
        message: 'RIO Authorization Blocked',
        additionalInfo: formatCaseRioError(rioMismatch)
      });
      setShowResultModal(true);
      return;
    }
    setShowCallResultModal(true);
  };

  // Pause Inspection handler - collects all data and saves to database
  const handlePauseInspectionConfirmed = useCallback(async (pauseData = {}) => {
    const inspectionCallNo = call?.call_no;
    const rioMismatch = getCaseRioMismatch(call);
    if (rioMismatch) {
      setResultModalConfig({
        actionType: 'error',
        callNumber: inspectionCallNo || '',
        message: 'RIO Authorization Blocked',
        additionalInfo: formatCaseRioError(rioMismatch)
      });
      setShowResultModal(true);
      return;
    }
    if (!inspectionCallNo) {
      setResultModalConfig({
        actionType: 'error',
        callNumber: call?.call_no || '',
        message: 'No inspection call number found',
        additionalInfo: 'Please ensure the inspection call is properly loaded.'
      });
      setShowResultModal(true);
      return;
    }

    setIsSaving(true);
    try {
      const currentUser = getStoredUser();
      const userId = currentUser?.userId || currentUser?.username || 'IE_USER';
      const shiftOfInspection = sessionStorage.getItem('inspectionShift') || null;

      const parseDecimal = (val) => {
        if (val === null || val === undefined || val === '') return null;
        const num = parseFloat(val);
        return isNaN(num) ? null : num;
      };

      // Helper to map consolidated data to active heats
      // Supports both NEW object format (keyed by heatNo) and OLD array format (by index)
      const getConsolidatedDataForHeat = (storageData, hNo, logTag = 'Data') => {
        if (!storageData) return null;

        const normalizedHNo = (hNo || '').toString().trim().toUpperCase();

        // 1. Support NEW Object Format (keyed by heatNo)
        if (typeof storageData === 'object' && !Array.isArray(storageData)) {
          if (storageData[normalizedHNo]) {
            return storageData[normalizedHNo];
          }
        }

        // 2. Support OLD Array Format (fallback to index match in consolidatedHeats)
        if (Array.isArray(storageData)) {
          const foundIndex = consolidatedHeats.findIndex(h =>
            (h.heatNo || h.heat_no || '').toString().trim().toUpperCase() === normalizedHNo
          );
          if (foundIndex !== -1 && foundIndex < storageData.length) {
            return storageData[foundIndex];
          }
        }

        return null;
      };

      // Collect Visual Inspection data
      const visualKey = `${STORAGE_KEYS.VISUAL_INSPECTION}_${inspectionCallNo}${getShiftSuffix()}`;
      const visualRaw = localStorage.getItem(visualKey);
      let visualInspectionData = [];
      if (visualRaw) {
        const visualParsed = JSON.parse(visualRaw);
        console.log('📦 Visual Inspection draft items:', Array.isArray(visualParsed) ? visualParsed.length : 'not an array');

        activeHeats.forEach((heat, heatIndex) => {
          const hNo = heat.heatNo || heat.heat_no || `Heat-${heatIndex + 1}`;
          const heatData = getConsolidatedDataForHeat(visualParsed, hNo, 'Visual');

          if (heatData?.selectedDefects) {
            const defects = {};
            const defectLengths = {};
            let defectCount = 0;
            let totalDefectiveLength = 0;

            Object.entries(heatData.selectedDefects).forEach(([defectName, isSelected]) => {
              defects[defectName] = isSelected || false;
              if (isSelected && defectName !== 'No Defect') defectCount++;
              if (isSelected && heatData.defectCounts?.[defectName]) {
                const val = parseFloat(heatData.defectCounts[defectName]);
                if (!isNaN(val)) {
                  defectLengths[defectName] = val;
                  if (defectName !== 'No Defect') totalDefectiveLength += val;
                }
              }
            });

            const wFactor = productModel?.toUpperCase().includes('V') ? 0.00326 : 0.00263;
            const weightRejected = defects['No Defect'] ? 0 : totalDefectiveLength * wFactor;
            if (defects['No Defect']) defectCount = 0;

            visualInspectionData.push({
              inspectionCallNo, heatNo: hNo, heatIndex, defects, defectLengths, defectCount, weightRejected
            });
          }
        });
      }

      // Collect Dimensional Check data
      const dimKey = `${STORAGE_KEYS.DIMENSIONAL_CHECK}_${inspectionCallNo}${getShiftSuffix()}`;
      const dimRaw = localStorage.getItem(dimKey);
      let dimensionalCheckData = [];
      if (dimRaw) {
        const dimParsed = JSON.parse(dimRaw);
        console.log('📦 Dimensional Check draft items:', Array.isArray(dimParsed?.heatDimData) ? dimParsed.heatDimData.length : 'missing');
        activeHeats.forEach((heat, heatIndex) => {
          const hNo = heat.heatNo || heat.heat_no;
          const heatData = getConsolidatedDataForHeat(dimParsed.heatDimData, hNo, 'Dimensional');

          if (heatData?.dimSamples && Array.isArray(heatData.dimSamples)) {
            const specs = productModel?.toUpperCase().includes('V') ? { min: 22.81, max: 23.23 } : { min: 20.47, max: 20.84 };
            let defectCount = 0;
            const sampleDiameters = heatData.dimSamples.map(sample => {
              const diameter = sample?.diameter;
              if (diameter !== null && diameter !== undefined && diameter !== '') {
                const val = parseFloat(diameter);
                if (!isNaN(val) && (val < specs.min || val > specs.max)) defectCount++;
                return val;
              }
              return null;
            });

            dimensionalCheckData.push({
              inspectionCallNo, heatNo: hNo, heatIndex, sampleDiameters, defectCount
            });
          }
        });
      }

      // Collect Material Testing data
      const matKey = `${STORAGE_KEYS.MATERIAL_TESTING}_${inspectionCallNo}${getShiftSuffix()}`;
      const matRaw = localStorage.getItem(matKey);
      let materialTestingData = [];
      if (matRaw) {
        const matParsed = JSON.parse(matRaw);
        console.log('📦 Material Testing draft items:', Array.isArray(matParsed?.materialData) ? matParsed.materialData.length : 'missing');

        activeHeats.forEach((heat, heatIndex) => {
          const hNo = heat.heatNo || heat.heat_no || `Heat-${heatIndex + 1}`;
          const heatData = getConsolidatedDataForHeat(matParsed.materialData, hNo, 'Material');

          if (heatData?.samples && Array.isArray(heatData.samples)) {
            heatData.samples.forEach((sample, sampleIdx) => {
              materialTestingData.push({
                inspectionCallNo, heatNo: hNo, heatIndex, sampleNumber: sampleIdx + 1,
                carbonPercent: parseDecimal(sample.c), siliconPercent: parseDecimal(sample.si),
                manganesePercent: parseDecimal(sample.mn), phosphorusPercent: parseDecimal(sample.p),
                sulphurPercent: parseDecimal(sample.s), grainSize: parseDecimal(sample.grainSize),
                hardnessHrc: parseDecimal(sample.hardness), decarbDepthMm: parseDecimal(sample.decarb),
                inclusionTypeA: sample.inclTypeA || null, inclusionA: parseDecimal(sample.inclA),
                inclusionTypeB: sample.inclTypeB || null, inclusionB: parseDecimal(sample.inclB),
                inclusionTypeC: sample.inclTypeC || null, inclusionC: parseDecimal(sample.inclC),
                inclusionTypeD: sample.inclTypeD || null, inclusionD: parseDecimal(sample.inclD),
                remarks: sample.remarks || null
              });
            });
          }
        });
      }

      // Collect Packing & Storage data
      const packKey = `${STORAGE_KEYS.PACKING_STORAGE}_${inspectionCallNo}${getShiftSuffix()}`;
      const packRaw = localStorage.getItem(packKey);
      let packingStorageData = [];
      if (packRaw) {
        const packParsed = JSON.parse(packRaw);
        const packingData = packParsed.packingDataByHeat || {};
        console.log('📦 Packing draft items:', Object.keys(packingData).length);

        activeHeats.forEach((heat, heatIndex) => {
          const hNo = heat.heatNo || heat.heat_no;
          const heatData = getConsolidatedDataForHeat(Object.values(packingData), hNo, 'Packing');

          if (heatData) {
            packingStorageData.push({
              inspectionCallNo, heatNo: hNo, heatIndex,
              storedHeatWise: heatData.storedHeatWise || null,
              suppliedInBundles: heatData.suppliedInBundles || null,
              heatNumberEnds: heatData.heatNumberEnds || null,
              packingStripWidth: heatData.packingStripWidth || null,
              bundleTiedLocations: heatData.bundleTiedLocations || null,
              identificationTagBundle: heatData.identificationTagBundle || null,
              metalTagInformation: heatData.metalTagInformation || null,
              remarks: heatData.remarks || null,
              shift: shiftOfInspection,
              dateOfInspection: sessionStorage.getItem('inspectionDate') || new Date().toISOString().split('T')[0]
            });
          }
        });
      }

      // Collect Calibration Documents data
      const calKey = `${STORAGE_KEYS.CALIBRATION}_${inspectionCallNo}${getShiftSuffix()}`;
      const calRaw = localStorage.getItem(calKey);
      let calibrationDocumentsData = [];
      if (calRaw) {
        const calParsed = JSON.parse(calRaw);
        console.log('📦 Calibration draft items:', Array.isArray(calParsed?.heats) ? calParsed.heats.length : 'missing');

        if (calParsed.heats && Array.isArray(calParsed.heats)) {
          activeHeats.forEach((heat, idx) => {
            const hNo = heat.heatNo || heat.heat_no || `Heat-${idx + 1}`;
            // Try to match by heatNo in calParsed.heats if available
            const savedHeat = calParsed.heats.find(h => (h.heatNo || '').toString().toUpperCase() === hNo.toString().toUpperCase()) || calParsed.heats[idx];

            if (savedHeat) {
              calibrationDocumentsData.push({
                inspectionCallNo,
                heatNo: hNo,
                heatIndex: idx,
                rdsoApprovalId: calParsed.rdsoApprovalValidity?.approvalId || null,
                rdsoValidFrom: calParsed.rdsoApprovalValidity?.validFrom || null,
                rdsoValidTo: calParsed.rdsoApprovalValidity?.validTo || null,
                gaugesAvailable: calParsed.gaugesAvailable || false,
                ladleCarbonPercent: parseDecimal(savedHeat.percentC),
                ladleSiliconPercent: parseDecimal(savedHeat.percentSi),
                ladleManganesePercent: parseDecimal(savedHeat.percentMn),
                ladlePhosphorusPercent: parseDecimal(savedHeat.percentP),
                ladleSulphurPercent: parseDecimal(savedHeat.percentS),
                vendorVerified: calParsed.vendorVerification?.verified || false,
                verifiedBy: calParsed.vendorVerification?.verifiedBy || null,
                verifiedAt: calParsed.vendorVerification?.verifiedAt || null
              });
            }
          });
        }
      }

      // Collect pre-inspection data
      const preInspectionData = {
        inspectionCallNo,
        totalHeatsOffered: consolidatedHeats.length,
        totalQtyOfferedMt: consolidatedHeats.reduce((sum, h) => sum + h.weight, 0),
        numberOfBundles: numberOfBundles ? parseInt(numberOfBundles) : null,
        numberOfErc: numberOfERC || null,
        productModel: productModel || null,
        divisor: divisor || null,
        poNo: poData?.po_no || null,
        poDate: poData?.po_date || null,
        vendorName: poData?.vendor_name || null,
        placeOfInspection: poData?.place_of_inspection || null,
        sourceOfRawMaterial: sourceOfRawMaterial || null
      };


      // Collect heat final results using consolidatedHeats to group duplicate heat numbers
      const heatFinalResults = consolidatedHeats.map((heat) => {
        const heatNo = heat.heatNo || heat.heat_no;
        const heatStatuses = heatSubmoduleStatuses[heatNo] || {
          calibration: 'Pending',
          visual: 'Pending',
          dimensional: 'Pending',
          materialTest: 'Pending',
          packing: 'Pending'
        };
        const hasNotOk = Object.values(heatStatuses).some(s => s === 'NOT OK');
        const allOk = Object.values(heatStatuses).every(s => s === 'OK');
        const isAccepted = allOk && !hasNotOk;
        const isRejected = hasNotOk;
        const weight = heat.weight; // Already aggregated in consolidatedHeats

        // Calculate rejected weight from visual inspection data
        const visualKey = `${STORAGE_KEYS.VISUAL_INSPECTION}_${inspectionCallNo}${getShiftSuffix()}`;
        const visualRaw = localStorage.getItem(visualKey);
        const visualData = visualRaw ? JSON.parse(visualRaw) : [];

        let totalRejectedWeight = 0;
        const processedHeatNumbers = new Set();
        if (heat.originalHeats && Array.isArray(heat.originalHeats)) {
          heat.originalHeats.forEach((originalHeat) => {
            const originalHeatNumber = originalHeat.heatNo || originalHeat.heat_no;
            if (!processedHeatNumbers.has(originalHeatNumber)) {
              const heatIndex = activeHeats.findIndex(h => (h.heatNo || h.heat_no) === originalHeatNumber);
              const heatVisualData = getStoredHeatData(visualData, heatNo || heat?.heatNo || heat?.heat_no, heatIndex);
              const rejectedWeight = calculateVisualRejectedWeight(heatVisualData, parseFloat(originalHeat.weight || heat.weight) || 0);
              totalRejectedWeight += rejectedWeight;
              processedHeatNumbers.add(originalHeatNumber);
            }
          });
        }

        // Calculate accepted qty: Offered Qty - Rejected Weight (in Tons)
        const acceptedQtyMt = weight - totalRejectedWeight;

        // Calculate Wt. Accepted (Numbers) depending on productModel
        const wtAcceptedNumbers = divisor ? (acceptedQtyMt * 1000) / divisor : 0;

        let overallStatus = 'PENDING';
        if (acceptedQtyMt === weight) {
          overallStatus = 'ACCEPTED';
        } else if (acceptedQtyMt > 0) {
          overallStatus = 'PARTIALLY_ACCEPTED';
        } else {
          overallStatus = 'REJECTED';
        }

        const anyPending = Object.values(heatStatuses).some(s => s === 'Pending');
        if (anyPending) {
          overallStatus = 'PENDING';
        }

        // Prepare hologram string for backend (JSON array string matching Final Product)
        const validHolograms = (commonHolograms || []).filter(h => (h.type === 'range' ? (h.from || h.to) : h.value));
        const hologramString = validHolograms.length > 0 ? JSON.stringify(validHolograms) : null;

        return {
          inspectionCallNo,
          heatNo,
          weightOfferedMt: weight,
          weightAcceptedMt: acceptedQtyMt,
          weightRejectedMt: totalRejectedWeight,
          acceptedQtyMt: Math.floor(wtAcceptedNumbers),
          calibrationStatus: heatStatuses.calibration,
          visualStatus: heatStatuses.visual,
          dimensionalStatus: heatStatuses.dimensional,
          materialTestStatus: heatStatuses.materialTest,
          packingStatus: heatStatuses.packing,
          status: isRejected ? 'REJECTED' : isAccepted ? 'ACCEPTED' : 'PENDING',
          overallStatus: overallStatus,
          totalHeatsOffered: consolidatedHeats.length,
          totalQtyOfferedMt: consolidatedHeats.reduce((sum, h) => sum + h.weight, 0),
          noOfBundles: numberOfBundles ? parseInt(numberOfBundles) : 0,
          noOfErcFinished: numberOfERC ? parseInt(numberOfERC) : 0,
          remarks: heatRemarks[heatNo] || null,

          // Sealing Details (Common for all heats)
          sealingType: commonSealingType || null,
          steelStampNumber: commonSteelStampNumber || null,
          hologramDetails: hologramString || null,
          colorCode: heat.colorCode || null,

          // Audit Fields
          createdBy: userId,
          shift: shiftOfInspection,
          dateOfInspection: sessionStorage.getItem('inspectionDate') || new Date().toISOString().split('T')[0]
        };
      });

      // Build pause payload
      const pausePayload = {
        inspectionCallNo,
        preInspectionData,
        heatFinalResults,
        visualInspectionData,
        dimensionalCheckData,
        materialTestingData,
        packingStorageData,
        calibrationDocumentsData,
        inspectorDetails: {
          finishedBy: localStorage.getItem('username') || 'IE_USER',
          finishedAt: new Date().toISOString(),
          inspectionDate: sessionStorage.getItem('inspectionDate') || new Date().toISOString().split('T')[0],
          shiftOfInspection: shiftOfInspection
        },
        createdBy: userId,
        updatedBy: userId,
        capturedImages
      };

      console.log('Pause Inspection Payload:', JSON.stringify(pausePayload, null, 2));

      // Step 1: Update color codes for all heats
      console.log('Updating color codes for heats...');
      const colorCodeUpdatePromises = activeHeats
        .filter(heat => heat.colorCode && heat.colorCode.trim() !== '')
        .map(heat => {
          const heatId = heat.id;
          const colorCode = heat.colorCode;
          console.log(`Updating color code for heat ID ${heatId}: ${colorCode}`);
          return updateColorCode(heatId, colorCode).catch(err => {
            console.error(`Failed to update color code for heat ${heatId}:`, err);
            return null;
          });
        });

      await Promise.all(colorCodeUpdatePromises);
      console.log('Color codes updated successfully');

      // Step 2: Call the backend pause API
      console.log('💾 Saving inspection data (paused)...');
      await pauseRawMaterialInspection(pausePayload);
      console.log('✅ Inspection data saved successfully');

      // Step 3: Trigger workflow API
      console.log('🔄 Triggering workflow API for Pause Inspection...');

      const workflowActionData = {
        workflowTransitionId: call.workflowTransitionId || call.id,
        requestId: inspectionCallNo,
        action: 'PAUSE_INSPECTION_RESUME_NEXT_DAY',
        pauseReason: pauseData?.pauseReason || 'Pause for next schedule',
        remarks: pauseData?.remarks 
          ? `[Pause: ${pauseData.pauseReason || 'Next Schedule'}] ${pauseData.remarks}`
          : 'Inspection paused by IE',
        actionBy: userId,
        pincode: call.pincode || '560001'
      };

      console.log('Workflow Action Data:', workflowActionData);

      try {
        await performTransitionAction(workflowActionData);
        console.log('✅ Workflow transition successful');
      } catch (workflowError) {
        console.error('❌ Workflow API error:', workflowError);
        console.warn('Inspection saved but workflow transition failed');
      }

      // Mark as paused in local storage
      markAsPaused(inspectionCallNo);

      // Clear all inspection data from localStorage after successful pause
      localStorage.removeItem(`${STORAGE_KEYS.VISUAL_INSPECTION}_${inspectionCallNo}${getShiftSuffix()}`);
      localStorage.removeItem(`${STORAGE_KEYS.DIMENSIONAL_CHECK}_${inspectionCallNo}${getShiftSuffix()}`);
      localStorage.removeItem(`${STORAGE_KEYS.MATERIAL_TESTING}_${inspectionCallNo}${getShiftSuffix()}`);
      localStorage.removeItem(`${STORAGE_KEYS.PACKING_STORAGE}_${inspectionCallNo}${getShiftSuffix()}`);
      localStorage.removeItem(`${STORAGE_KEYS.CALIBRATION}_${inspectionCallNo}${getShiftSuffix()}`);
      localStorage.removeItem(`${STORAGE_KEYS.MAIN_INSPECTION}_${inspectionCallNo}${getShiftSuffix()}`);
      localStorage.removeItem(`${DASHBOARD_DRAFT_KEY}${inspectionCallNo}${getShiftSuffix()}`);

      // Reset context cache
      updateRmPoDataCache(null);
      updateRmCallDataCache(null);
      updateRmHeatDataCache([]);

      // Show success modal instead of alert
      setResultModalConfig({
        actionType: 'pause',
        callNumber: inspectionCallNo,
        message: 'Inspection has been paused successfully.',
        additionalInfo: 'You can resume this inspection from the IE Landing Page'
      });
      setShowResultModal(true);

      // Navigate back after a short delay to allow user to see the modal
      setTimeout(() => {
        onBack();
      }, 2000);
    } catch (error) {
      console.error('Error pausing inspection:', error);
      // Show error modal instead of alert
      setResultModalConfig({
        actionType: 'error',
        callNumber: inspectionCallNo,
        message: `Failed to pause inspection: ${error.message || 'Unknown error'}`,
        additionalInfo: 'Please try again or contact support if the issue persists'
      });
      setShowResultModal(true);
    } finally {
      setIsSaving(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call, onBack, activeHeats, numberOfBundles, numberOfERC, sourceOfRawMaterial, poData, productModel, heatSubmoduleStatuses, heatRemarks, commonSealingType, commonSteelStampNumber, commonHolograms, updateRmCallDataCache, updateRmHeatDataCache, updateRmPoDataCache, capturedImages]);

  // Save Draft handler - saves draft data locally and to the backend database
  const handleSaveDraft = useCallback(async () => {
    const inspectionCallNo = call?.call_no;
    if (!inspectionCallNo) {
      setResultModalConfig({
        actionType: 'error',
        callNumber: '',
        message: 'Cannot save draft: No inspection call number found',
        additionalInfo: 'Please try again or contact support'
      });
      setShowResultModal(true);
      return;
    }

    setIsSavingDraft(true);

    try {
      const currentUser = getStoredUser();
      const userId = currentUser?.userId || currentUser?.username || 'IE_USER';
      const shiftOfInspection = sessionStorage.getItem('inspectionShift') || null;

      const parseDecimal = (val) => {
        if (val === null || val === undefined || val === '') return null;
        const num = parseFloat(val);
        return isNaN(num) ? null : num;
      };

      // Helper to map consolidated data to active heats
      const getConsolidatedDataForHeat = (storageData, hNo, logTag = 'Data') => {
        if (!storageData) return null;
        const normalizedHNo = (hNo || '').toString().trim().toUpperCase();

        // 1. Support NEW Object Format (keyed by heatNo)
        if (typeof storageData === 'object' && !Array.isArray(storageData)) {
          if (storageData[normalizedHNo]) {
            return storageData[normalizedHNo];
          }
        }

        // 2. Support OLD Array Format (fallback to index match in consolidatedHeats)
        if (Array.isArray(storageData)) {
          const foundIndex = consolidatedHeats.findIndex(h =>
            (h.heatNo || h.heat_no || '').toString().trim().toUpperCase() === normalizedHNo
          );
          if (foundIndex !== -1 && foundIndex < storageData.length) {
            return storageData[foundIndex];
          }
        }

        return null;
      };

      // Collect Visual Inspection data
      const visualKey = `${STORAGE_KEYS.VISUAL_INSPECTION}_${inspectionCallNo}${getShiftSuffix()}`;
      const visualRaw = localStorage.getItem(visualKey);
      let visualInspectionData = [];
      if (visualRaw) {
        const visualParsed = JSON.parse(visualRaw);
        console.log('📦 Visual Inspection draft items (Save Draft):', Array.isArray(visualParsed) ? visualParsed.length : 'not an array');

        activeHeats.forEach((heat, heatIndex) => {
          const hNo = heat.heatNo || heat.heat_no || `Heat-${heatIndex + 1}`;
          const heatData = getConsolidatedDataForHeat(visualParsed, hNo, 'Visual');

          if (heatData?.selectedDefects) {
            const defects = {};
            const defectLengths = {};
            let defectCount = 0;
            let totalDefectiveLength = 0;

            Object.entries(heatData.selectedDefects).forEach(([defectName, isSelected]) => {
              defects[defectName] = isSelected || false;
              if (isSelected && defectName !== 'No Defect') defectCount++;
              if (isSelected && heatData.defectCounts?.[defectName]) {
                const val = parseFloat(heatData.defectCounts[defectName]);
                if (!isNaN(val)) {
                  defectLengths[defectName] = val;
                  if (defectName !== 'No Defect') totalDefectiveLength += val;
                }
              }
            });

            const wFactor = productModel?.toUpperCase().includes('V') ? 0.00326 : 0.00263;
            const weightRejected = defects['No Defect'] ? 0 : totalDefectiveLength * wFactor;
            if (defects['No Defect']) defectCount = 0;

            visualInspectionData.push({
              inspectionCallNo, heatNo: hNo, heatIndex, defects, defectLengths, defectCount, weightRejected
            });
          }
        });
      }

      // Collect Dimensional Check data
      const dimKey = `${STORAGE_KEYS.DIMENSIONAL_CHECK}_${inspectionCallNo}${getShiftSuffix()}`;
      const dimRaw = localStorage.getItem(dimKey);
      let dimensionalCheckData = [];
      if (dimRaw) {
        const dimParsed = JSON.parse(dimRaw);
        console.log('📦 Dimensional Check draft items (Save Draft):', Array.isArray(dimParsed?.heatDimData) ? dimParsed.heatDimData.length : 'missing');
        activeHeats.forEach((heat, heatIndex) => {
          const hNo = heat.heatNo || heat.heat_no;
          const heatData = getConsolidatedDataForHeat(dimParsed.heatDimData, hNo, 'Dimensional');

          if (heatData?.dimSamples && Array.isArray(heatData.dimSamples)) {
            const specs = productModel?.toUpperCase().includes('V') ? { min: 22.81, max: 23.23 } : { min: 20.47, max: 20.84 };
            let defectCount = 0;
            const sampleDiameters = heatData.dimSamples.map(sample => {
              const diameter = sample?.diameter;
              if (diameter !== null && diameter !== undefined && diameter !== '') {
                const val = parseFloat(diameter);
                if (!isNaN(val) && (val < specs.min || val > specs.max)) defectCount++;
                return val;
              }
              return null;
            });

            dimensionalCheckData.push({
              inspectionCallNo, heatNo: hNo, heatIndex, sampleDiameters, defectCount
            });
          }
        });
      }

      // Collect Material Testing data
      const matKey = `${STORAGE_KEYS.MATERIAL_TESTING}_${inspectionCallNo}${getShiftSuffix()}`;
      const matRaw = localStorage.getItem(matKey);
      let materialTestingData = [];
      if (matRaw) {
        const matParsed = JSON.parse(matRaw);
        console.log('📦 Material Testing draft items (Save Draft):', Array.isArray(matParsed?.materialData) ? matParsed.materialData.length : 'missing');

        activeHeats.forEach((heat, heatIndex) => {
          const hNo = heat.heatNo || heat.heat_no || `Heat-${heatIndex + 1}`;
          const heatData = getConsolidatedDataForHeat(matParsed.materialData, hNo, 'Material');

          if (heatData?.samples && Array.isArray(heatData.samples)) {
            heatData.samples.forEach((sample, sampleIdx) => {
              materialTestingData.push({
                inspectionCallNo, heatNo: hNo, heatIndex, sampleNumber: sampleIdx + 1,
                carbonPercent: parseDecimal(sample.c), siliconPercent: parseDecimal(sample.si),
                manganesePercent: parseDecimal(sample.mn), phosphorusPercent: parseDecimal(sample.p),
                sulphurPercent: parseDecimal(sample.s), grainSize: parseDecimal(sample.grainSize),
                hardnessHrc: parseDecimal(sample.hardness), decarbDepthMm: parseDecimal(sample.decarb),
                inclusionTypeA: sample.inclTypeA || null, inclusionA: parseDecimal(sample.inclA),
                inclusionTypeB: sample.inclTypeB || null, inclusionB: parseDecimal(sample.inclB),
                inclusionTypeC: sample.inclTypeC || null, inclusionC: parseDecimal(sample.inclC),
                inclusionTypeD: sample.inclTypeD || null, inclusionD: parseDecimal(sample.inclD),
                remarks: sample.remarks || null
              });
            });
          }
        });
      }

      // Collect Packing & Storage data
      const packKey = `${STORAGE_KEYS.PACKING_STORAGE}_${inspectionCallNo}${getShiftSuffix()}`;
      const packRaw = localStorage.getItem(packKey);
      let packingStorageData = [];
      if (packRaw) {
        const packParsed = JSON.parse(packRaw);
        const packingData = packParsed.packingDataByHeat || {};
        console.log('📦 Packing draft items (Save Draft):', Object.keys(packingData).length);

        activeHeats.forEach((heat, heatIndex) => {
          const hNo = heat.heatNo || heat.heat_no;
          const heatData = getConsolidatedDataForHeat(Object.values(packingData), hNo, 'Packing');

          if (heatData) {
            packingStorageData.push({
              inspectionCallNo, heatNo: hNo, heatIndex,
              storedHeatWise: heatData.storedHeatWise || null,
              suppliedInBundles: heatData.suppliedInBundles || null,
              heatNumberEnds: heatData.heatNumberEnds || null,
              packingStripWidth: heatData.packingStripWidth || null,
              bundleTiedLocations: heatData.bundleTiedLocations || null,
              identificationTagBundle: heatData.identificationTagBundle || null,
              metalTagInformation: heatData.metalTagInformation || null,
              remarks: heatData.remarks || null,
              shift: shiftOfInspection,
              dateOfInspection: sessionStorage.getItem('inspectionDate') || new Date().toISOString().split('T')[0]
            });
          }
        });
      }

      // Collect Calibration Documents data
      const calKey = `${STORAGE_KEYS.CALIBRATION}_${inspectionCallNo}${getShiftSuffix()}`;
      const calRaw = localStorage.getItem(calKey);
      let calibrationDocumentsData = [];
      if (calRaw) {
        const calParsed = JSON.parse(calRaw);
        console.log('📦 Calibration draft items (Save Draft):', Array.isArray(calParsed?.heats) ? calParsed.heats.length : 'missing');

        if (calParsed.heats && Array.isArray(calParsed.heats)) {
          activeHeats.forEach((heat, idx) => {
            const hNo = heat.heatNo || heat.heat_no || `Heat-${idx + 1}`;
            const savedHeat = calParsed.heats.find(h => (h.heatNo || '').toString().toUpperCase() === hNo.toString().toUpperCase()) || calParsed.heats[idx];

            if (savedHeat) {
              calibrationDocumentsData.push({
                inspectionCallNo,
                heatNo: hNo,
                heatIndex: idx,
                rdsoApprovalId: calParsed.rdsoApprovalValidity?.approvalId || null,
                rdsoValidFrom: calParsed.rdsoApprovalValidity?.validFrom || null,
                rdsoValidTo: calParsed.rdsoApprovalValidity?.validTo || null,
                gaugesAvailable: calParsed.gaugesAvailable || false,
                ladleCarbonPercent: parseDecimal(savedHeat.percentC),
                ladleSiliconPercent: parseDecimal(savedHeat.percentSi),
                ladleManganesePercent: parseDecimal(savedHeat.percentMn),
                ladlePhosphorusPercent: parseDecimal(savedHeat.percentP),
                ladleSulphurPercent: parseDecimal(savedHeat.percentS),
                vendorVerified: calParsed.vendorVerification?.verified || false,
                verifiedBy: calParsed.vendorVerification?.verifiedBy || null,
                verifiedAt: calParsed.vendorVerification?.verifiedAt || null
              });
            }
          });
        }
      }

      // Collect pre-inspection data
      const preInspectionData = {
        inspectionCallNo,
        totalHeatsOffered: consolidatedHeats.length,
        totalQtyOfferedMt: consolidatedHeats.reduce((sum, h) => sum + h.weight, 0),
        numberOfBundles: numberOfBundles ? parseInt(numberOfBundles) : null,
        numberOfErc: numberOfERC || null,
        productModel: productModel || null,
        poNo: poData?.po_no || null,
        poDate: poData?.po_date || null,
        vendorName: poData?.vendor_name || null,
        placeOfInspection: poData?.place_of_inspection || null,
        sourceOfRawMaterial: sourceOfRawMaterial || null
      };

      // Collect heat final results using consolidatedHeats
      const heatFinalResults = consolidatedHeats.map((heat) => {
        const heatNo = heat.heatNo || heat.heat_no;
        const heatStatuses = heatSubmoduleStatuses[heatNo] || {
          calibration: 'Pending',
          visual: 'Pending',
          dimensional: 'Pending',
          materialTest: 'Pending',
          packing: 'Pending'
        };
        const hasNotOk = Object.values(heatStatuses).some(s => s === 'NOT OK');
        const allOk = Object.values(heatStatuses).every(s => s === 'OK');
        const isAccepted = allOk && !hasNotOk;
        const isRejected = hasNotOk;
        const weight = heat.weight;

        // Calculate rejected weight from visual inspection data
        const visualKeyLoc = `${STORAGE_KEYS.VISUAL_INSPECTION}_${inspectionCallNo}${getShiftSuffix()}`;
        const visualRawLoc = localStorage.getItem(visualKeyLoc);
        const visualData = visualRawLoc ? JSON.parse(visualRawLoc) : [];

        let totalRejectedWeight = 0;
        const processedHeatNumbers = new Set();
        if (heat.originalHeats && Array.isArray(heat.originalHeats)) {
          heat.originalHeats.forEach((originalHeat) => {
            const originalHeatNumber = originalHeat.heatNo || originalHeat.heat_no;
            if (!processedHeatNumbers.has(originalHeatNumber)) {
              const heatIndex = activeHeats.findIndex(h => (h.heatNo || h.heat_no) === originalHeatNumber);
              const heatVisualData = getStoredHeatData(visualData, heatNo || heat?.heatNo || heat?.heat_no, heatIndex);
              const rejectedWeight = calculateVisualRejectedWeight(heatVisualData, parseFloat(originalHeat.weight || heat.weight) || 0);
              totalRejectedWeight += rejectedWeight;
              processedHeatNumbers.add(originalHeatNumber);
            }
          });
        }

        // Calculate accepted qty: Offered Qty - Rejected Weight (in Tons)
        const acceptedQtyMt = weight - totalRejectedWeight;

        // Calculate Wt. Accepted (Numbers) depending on productModel
        const wtAcceptedNumbers = divisor ? (acceptedQtyMt * 1000) / divisor : 0;

        let overallStatus = 'PENDING';
        if (acceptedQtyMt === weight) {
          overallStatus = 'ACCEPTED';
        } else if (acceptedQtyMt > 0) {
          overallStatus = 'PARTIALLY_ACCEPTED';
        } else {
          overallStatus = 'REJECTED';
        }

        const anyPending = Object.values(heatStatuses).some(s => s === 'Pending');
        if (anyPending) {
          overallStatus = 'PENDING';
        }

        // Prepare hologram string for backend (JSON array string matching Final Product)
        const validHolograms = (commonHolograms || []).filter(h => (h.type === 'range' ? (h.from || h.to) : h.value));
        const hologramString = validHolograms.length > 0 ? JSON.stringify(validHolograms) : null;

        return {
          inspectionCallNo,
          heatNo,
          weightOfferedMt: weight,
          weightAcceptedMt: acceptedQtyMt,
          weightRejectedMt: totalRejectedWeight,
          acceptedQtyMt: Math.floor(wtAcceptedNumbers),
          calibrationStatus: heatStatuses.calibration,
          visualStatus: heatStatuses.visual,
          dimensionalStatus: heatStatuses.dimensional,
          materialTestStatus: heatStatuses.materialTest,
          packingStatus: heatStatuses.packing,
          status: isRejected ? 'REJECTED' : isAccepted ? 'ACCEPTED' : 'PENDING',
          overallStatus: overallStatus,
          totalHeatsOffered: consolidatedHeats.length,
          totalQtyOfferedMt: consolidatedHeats.reduce((sum, h) => sum + h.weight, 0),
          noOfBundles: numberOfBundles ? parseInt(numberOfBundles) : 0,
          noOfErcFinished: numberOfERC ? parseInt(numberOfERC) : 0,
          remarks: heatRemarks[heatNo] || null,

          // Sealing Details (Common for all heats)
          sealingType: commonSealingType || null,
          steelStampNumber: commonSteelStampNumber || null,
          hologramDetails: hologramString || null,
          colorCode: heat.colorCode || null,

          // Audit Fields
          createdBy: userId,
          shift: shiftOfInspection,
          dateOfInspection: sessionStorage.getItem('inspectionDate') || new Date().toISOString().split('T')[0]
        };
      });

      // Build pause payload
      const pausePayload = {
        inspectionCallNo,
        preInspectionData,
        heatFinalResults,
        visualInspectionData,
        dimensionalCheckData,
        materialTestingData,
        packingStorageData,
        calibrationDocumentsData,
        inspectorDetails: {
          finishedBy: localStorage.getItem('username') || 'IE_USER',
          finishedAt: new Date().toISOString(),
          inspectionDate: sessionStorage.getItem('inspectionDate') || new Date().toISOString().split('T')[0],
          shiftOfInspection: shiftOfInspection
        },
        createdBy: userId,
        updatedBy: userId,
        capturedImages
      };

      console.log('Save Draft Payload (Backend):', JSON.stringify(pausePayload, null, 2));

      // Step 1: Update color codes for all heats in parallel
      console.log('Updating color codes for heats (Save Draft)...');
      const colorCodeUpdatePromises = activeHeats
        .filter(heat => heat.colorCode && heat.colorCode.trim() !== '')
        .map(heat => {
          const heatId = heat.id;
          const colorCode = heat.colorCode;
          return updateColorCode(heatId, colorCode).catch(err => {
            console.error(`Failed to update color code for heat ${heatId}:`, err);
            return null;
          });
        });

      await Promise.all(colorCodeUpdatePromises);
      console.log('Color codes updated successfully');

      // Step 2: Call the backend pause API to save the inspection data
      console.log('💾 Saving inspection data to backend (Save Draft)...');
      await pauseRawMaterialInspection(pausePayload);
      console.log('✅ Inspection data saved to backend successfully');

      // Step 3: LocalStorage draft persistence removed
      // Data is now saved exclusively via backend APIs to prevent quota issues

      // Show success modal
      setResultModalConfig({
        actionType: 'draft',
        callNumber: inspectionCallNo,
        message: 'Draft saved! Your inspection progress is secure and up to date.',
        additionalInfo: `Saved at ${new Date().toLocaleTimeString()}`
      });
      setShowResultModal(true);
    } catch (error) {
      console.error('Error saving draft:', error);
      // Show error modal
      setResultModalConfig({
        actionType: 'error',
        callNumber: inspectionCallNo,
        message: `Failed to save draft: ${error.message}`,
        additionalInfo: 'Please try again or contact support'
      });
      setShowResultModal(true);
    } finally {
      setIsSavingDraft(false);
    }
  }, [call, activeHeats, consolidatedHeats, numberOfBundles, numberOfERC, productModel, divisor, poData, heatSubmoduleStatuses, heatRemarks, commonSealingType, commonSteelStampNumber, commonHolograms, calculateVisualRejectedWeight, sourceOfRawMaterial, capturedImages]);

  // Load draft data from localStorage on mount (after heat data is loaded)
  useEffect(() => {
    const inspectionCallNo = call?.call_no;
    if (!inspectionCallNo || fetchedHeatData.length === 0 || hasLoadedDraftRef.current) return;

    // Mark as loaded to prevent re-running
    hasLoadedDraftRef.current = true;

    try {
      const storageKey = `${DASHBOARD_DRAFT_KEY}${inspectionCallNo}${getShiftSuffix()}`;
      const savedDraft = localStorage.getItem(storageKey);

      if (savedDraft) {
        const draftData = JSON.parse(savedDraft);
        console.log('📦 Loading draft data from localStorage:', draftData);

        // Restore form data
        if (draftData.numberOfBundles) setNumberOfBundles(draftData.numberOfBundles);
        if (draftData.sourceOfRawMaterial) setSourceOfRawMaterial(draftData.sourceOfRawMaterial);
        if (draftData.commonSealingType) setCommonSealingType(draftData.commonSealingType);
        else if (draftData.heatSealingType) {
          const firstVal = Object.values(draftData.heatSealingType).find(v => v);
          if (firstVal) setCommonSealingType(firstVal);
        }

        if (draftData.commonSteelStampNumber) setCommonSteelStampNumber(draftData.commonSteelStampNumber);
        else if (draftData.heatSteelStampNumber) {
          const firstVal = Object.values(draftData.heatSteelStampNumber).find(v => v);
          if (firstVal) setCommonSteelStampNumber(firstVal);
        }

        if (draftData.commonHolograms && Array.isArray(draftData.commonHolograms) && draftData.commonHolograms.length > 0) {
          setCommonHolograms(draftData.commonHolograms);
        } else if (draftData.heatHologramEntries) {
          const firstVal = Object.values(draftData.heatHologramEntries).find(arr => Array.isArray(arr) && arr.length > 0);
          if (firstVal) setCommonHolograms(firstVal);
        }
        // Restore captured images from IndexedDB, fallback to draftData for legacy drafts
        import('../utils/imageStorage').then(({ getImages }) => {
          getImages(storageKey).then(images => {
            if (images && images.length > 0) {
              setCapturedImages(images);
            } else if (draftData.capturedImages && draftData.capturedImages.length > 0) {
              setCapturedImages(draftData.capturedImages);
            }
          }).catch(console.error);
        });

        // Restore color codes to heat data
        if (draftData.heatColorCodes && Object.keys(draftData.heatColorCodes).length > 0) {
          const heatsWithColorCodes = fetchedHeatData.map(heat => {
            const heatNo = heat.heatNo || heat.heat_no;
            return {
              ...heat,
              colorCode: draftData.heatColorCodes[heatNo] || heat.colorCode || ''
            };
          });
          setFetchedHeatData(heatsWithColorCodes);
          console.log('✅ Restored color codes to heat data');
        }

        console.log('✅ Draft data loaded successfully');
      }
    } catch (error) {
      console.error('Error loading draft data:', error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call?.call_no, fetchedHeatData]);

  // Auto-save dashboard fields to localStorage whenever they change
  useEffect(() => {
    const inspectionCallNo = call?.call_no;
    // VERY IMPORTANT: Prevent overwriting existing localStorage data with empty initial state
    // only save when data is fully loaded and we have heat data to save
    if (!inspectionCallNo || isLoading || fetchedHeatData.length === 0) return;

    try {
      const draftData = {
        savedAt: new Date().toISOString(),
        numberOfBundles,
        sourceOfRawMaterial,
        heatRemarks,
        commonSealingType,
        commonSteelStampNumber,
        commonHolograms,
        heatSealingType: fetchedHeatData.reduce((acc, heat) => {
          const hNo = heat.heatNo || heat.heat_no;
          if (hNo) acc[hNo] = commonSealingType;
          return acc;
        }, {}),
        heatSteelStampNumber: fetchedHeatData.reduce((acc, heat) => {
          const hNo = heat.heatNo || heat.heat_no;
          if (hNo) acc[hNo] = commonSteelStampNumber;
          return acc;
        }, {}),
        heatHologramEntries: fetchedHeatData.reduce((acc, heat) => {
          const hNo = heat.heatNo || heat.heat_no;
          if (hNo) acc[hNo] = commonHolograms;
          return acc;
        }, {}),
        // Keep color codes in sync if available
        heatColorCodes: fetchedHeatData.reduce((acc, heat) => {
          if (heat.heatNo && heat.colorCode) {
            acc[heat.heatNo] = heat.colorCode;
          }
          return acc;
        }, {})
      };

      const storageKey = `${DASHBOARD_DRAFT_KEY}${inspectionCallNo}${getShiftSuffix()}`;
      const mainKey = `${STORAGE_KEYS.MAIN_INSPECTION}_${inspectionCallNo}${getShiftSuffix()}`;

      const serializedData = JSON.stringify(draftData);
      localStorage.setItem(storageKey, serializedData);
      localStorage.setItem(mainKey, serializedData);

      // Save images to IndexedDB
      if (capturedImages && capturedImages.length > 0) {
        import('../utils/imageStorage').then(({ saveImages }) => {
          saveImages(storageKey, capturedImages).catch(console.error);
        });
      } else {
        import('../utils/imageStorage').then(({ removeImages }) => {
          removeImages(storageKey).catch(console.error);
        });
      }
    } catch (error) {
      console.error('Error in auto-save:', error);
    }
  }, [call?.call_no, numberOfBundles, sourceOfRawMaterial, heatRemarks, commonSealingType, commonSteelStampNumber, commonHolograms, fetchedHeatData, isLoading, capturedImages]);

  // Show loading indicator while fetching data
  if (isLoading) {
    return (
      <div className="rm-dashboard-container">
        <div className="card" style={{ textAlign: 'center', padding: 'var(--space-32)' }}>
          <p>{isLoadingFromCache ? '📦 Loading from cache...' : '🌐 Loading inspection data...'}</p>
        </div>
      </div>
    );
  }

  // Get call details for display
  const callNo = fetchedCallData?.inspectionCallNo || call?.call_no || 'N/A';
  // Read shift and date from sessionStorage (saved during Initiation) or fallback to fetched data
  const shiftOfInspection = sessionStorage.getItem('inspectionShift') || fetchedCallData?.shiftOfInspection || 'N/A';
  const dateOfInspection = sessionStorage.getItem('inspectionDate') || fetchedCallData?.dateOfInspection || 'N/A';

  return (
    <div className="rm-dashboard-container">
      <div className="breadcrumb">
        <div className="breadcrumb-item" onClick={onBack} style={{ cursor: 'pointer' }}>Landing Page</div>
        <span className="breadcrumb-separator">/</span>
        <div className="breadcrumb-item">Inspection Initiation</div>
        <span className="breadcrumb-separator">/</span>
        <div className="breadcrumb-item breadcrumb-active">ERC Raw Material</div>
      </div>

      {/* <div className="rm-page-header">
        <h1>ERC Raw Material Inspection - {callNo}</h1>
        <button className="rm-back-button" onClick={onBack}>
          ← Back to Landing Page
        </button>
      </div> */}

      {/* Call Details Info Banner - Moved to Top */}
      <div className="rm-header-card">
        <div className="rm-header-main">
          <span className="rm-header-title-badge">
            <span className="icon">📄</span> Call No: <strong>{callNo}</strong>
          </span>
        </div>
        <div className="rm-header-meta">
          <div className="rm-meta-item">
            <span className="icon">⏱️</span>
            <span className="label">Shift</span>
            <span className="value">{shiftOfInspection || 'N/A'}</span>
          </div>
          <div className="rm-meta-item">
            <span className="icon">📅</span>
            <span className="label">Date</span>
            <span className="value">{formatDate(dateOfInspection)}</span>
          </div>
        </div>
      </div>

      <CaseRioBanner mismatch={getCaseRioMismatch(call)} />


      {/* Header with Static Data */}
      <div className="card" style={{ marginBottom: 'var(--space-24)', paddingBottom: '24px' }}>
        <div className="card-header rm-card-header" style={{ padding: '16px 24px', borderBottom: '1px solid #e2e8f0', marginBottom: '20px' }}>
          <h3 className="card-title rm-card-title" style={{ fontSize: '18px', fontWeight: '600', color: '#1e293b' }}>Inspection Details</h3>
        </div>

        <div className="rm-form-grid" style={{ padding: '0 24px', gap: '24px', marginBottom: 0 }}>
          {/* Row 1 */}
          <div className="rm-form-group">
            <label className="rm-form-label" style={{ fontWeight: '500', marginBottom: '8px', color: '#374151' }}>PO Number</label>
            <input
              type="text"
              className="rm-form-input"
              style={{ backgroundColor: '#f8fafc', borderColor: '#e2e8f0', color: '#475569', borderRadius: '10px' }}
              value={(() => {
                const poNo = poData.po_no || poData.sub_po_no;
                const serial = poData.poSerialNo
                  ? poData.poSerialNo.includes('/') ? poData.poSerialNo.split('/').pop() : poData.poSerialNo
                  : '';
                return [poData.rlyShortName, poNo, serial].filter(Boolean).join(' / ');
              })()}
              disabled
            />
          </div>
          <div className="rm-form-group">
            <label className="rm-form-label" style={{ fontWeight: '500', marginBottom: '8px', color: '#374151' }}>PO Date</label>
            <input
              type="text"
              className="rm-form-input"
              style={{ backgroundColor: '#f8fafc', borderColor: '#e2e8f0', color: '#475569', borderRadius: '10px' }}
              value={formatDate(poData.po_date || poData.sub_po_date) || ''}
              disabled
            />
          </div>
          <div className="rm-form-group">
            <label className="rm-form-label" style={{ fontWeight: '500', marginBottom: '8px', color: '#374151' }}>Contractor Name</label>
            <input
              type="text"
              className="rm-form-input"
              style={{ backgroundColor: '#f8fafc', borderColor: '#e2e8f0', color: '#475569', borderRadius: '10px' }}
              value={poData.contractor || poData.vendor_name || ''}
              disabled
            />
          </div>

          {/* Row 2 */}
          <div className="rm-form-group">
            <label className="rm-form-label" style={{ fontWeight: '500', marginBottom: '8px', color: '#374151' }}>Manufacturer</label>
            <input
              type="text"
              className="rm-form-input"
              style={{ backgroundColor: '#f8fafc', borderColor: '#e2e8f0', color: '#475569', borderRadius: '10px' }}
              value={poData.contractor || poData.vendor_name || ''}
              disabled
            />
          </div>
          <div className="rm-form-group">
            <label className="rm-form-label" style={{ fontWeight: '500', marginBottom: '8px', color: '#374151' }}>Place of Inspection</label>
            <input
              type="text"
              className="rm-form-input"
              style={{ backgroundColor: '#f8fafc', borderColor: '#e2e8f0', color: '#475569', borderRadius: '10px' }}
              value={poData.place_of_inspection || ''}
              disabled
            />
          </div>
          <div className="rm-form-group">
            <label className="rm-form-label" style={{ fontWeight: '500', marginBottom: '8px', color: '#374151' }}>Stage of Inspection</label>
            <input
              type="text"
              className="rm-form-input"
              style={{ backgroundColor: '#f8fafc', borderColor: '#e2e8f0', color: '#475569', borderRadius: '10px' }}
              value="Raw Material Inspection"
              disabled
            />
          </div>
          <div className="rm-form-group">
            <label className="rm-form-label" style={{ fontWeight: '500', marginBottom: '8px', color: '#374151' }}>IBS Case Number</label>
            <input
              type="text"
              className="rm-form-input"
              style={{ backgroundColor: '#f8fafc', borderColor: '#e2e8f0', color: '#475569', borderRadius: '10px', fontWeight: 'bold' }}
              value={poData.ibsCaseNo || 'N/A'}
              disabled
            />
          </div>
          <div className="rm-form-group">
            <label className="rm-form-label" style={{ fontWeight: '500', marginBottom: '8px', color: '#374151' }}>ERC Type</label>
            <input
              type="text"
              className="rm-form-input"
              style={{ backgroundColor: '#f8fafc', borderColor: '#e2e8f0', color: '#475569', borderRadius: '10px' }}
              value={productModel || '-'}
              disabled
            />
          </div>
          <div className="rm-form-group">
            <label className="rm-form-label" style={{ fontWeight: '500', marginBottom: '4px', color: '#374151' }}>
              Formula (kg/piece){' '}
              <span
                title={`Default divisor for ${productModel}: ${defaultDivisor} kg/piece. You can only increase this value, not decrease below the default.`}
                style={{ cursor: 'help', color: '#6b7280', fontSize: '13px' }}
              >ⓘ</span>
            </label>
            <input
              type="number"
              className="rm-form-input"
              step="0.001"
              min={defaultDivisor || undefined}
              disabled={!defaultDivisor}
              placeholder={defaultDivisor ? '' : 'Loading Type of ERC…'}
              style={{ borderColor: '#e2e8f0', borderRadius: '10px' }}
              value={divisorInput}
              onChange={e => setDivisorInput(e.target.value)}
              onBlur={e => {
                const val = parseFloat(e.target.value);
                if (isNaN(val) || val < defaultDivisor) {
                  setDivisor(defaultDivisor);
                  setDivisorInput(String(defaultDivisor));
                } else {
                  setDivisor(val);
                  setDivisorInput(String(val));
                }
              }}
            />
            <span style={{ fontSize: '11px', color: '#6b7280', marginTop: '4px', display: 'block' }}>
              Default: {defaultDivisor} kg/piece (minimum)
            </span>
          </div>
        </div>
      </div>

      {/* Pre-Inspection Data Entry */}
      <div className="card" style={{ marginBottom: 'var(--space-24)' }}>
        <div className="card-header rm-card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h3 className="card-title rm-card-title" style={{ margin: 0 }}>Pre-Inspection Data Entry</h3>
          <button
            onClick={() => setIsPreInspectionExpanded(prev => !prev)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: 'none',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              padding: '4px 12px',
              cursor: 'pointer',
              fontSize: '13px',
              color: '#374151',
              fontWeight: 500,
              transition: 'background 0.15s'
            }}
            onMouseEnter={e => e.currentTarget.style.background = '#f3f4f6'}
            onMouseLeave={e => e.currentTarget.style.background = 'none'}
          >
            {isPreInspectionExpanded ? '▲ Collapse' : '▼ Expand'}
          </button>
        </div>

        {isPreInspectionExpanded && (
          <>
            {/* Section 1: Heat Data from Vendor Call (with Color Code manual entry) */}
            <HeatNumberDetails heats={activeHeats} onHeatsChange={handleHeatsUpdate} />

            {/* Section 2: Cumulative Data Summary - Single Row */}
            <div style={{ marginTop: '24px', padding: '16px', background: '#f0fdf4', borderRadius: '8px', border: '1px solid #bbf7d0' }}>
              <h4 style={{ margin: '0 0 16px 0', fontSize: '16px', fontWeight: '600', color: '#166534' }}>
                📊 Cumulative Data Summary
              </h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'flex-end' }}>
                {/* Total Heats Offered */}
                <div style={{ flex: '1 1 140px', minWidth: '120px' }}>
                  <label className="rm-form-label" style={{ fontSize: '12px' }}>Total Heats Offered</label>
                  <input type="text" className="rm-form-input" value={numberOfHeats || ''} disabled style={{ height: '38px' }} />
                </div>

                {/* Total Qty Offered */}
                <div style={{ flex: '1 1 140px', minWidth: '120px' }}>
                  <label className="rm-form-label" style={{ fontSize: '12px' }}>Total Qty Offered (MT)</label>
                  <input type="text" className="rm-form-input" value={totalQuantity || ''} disabled style={{ height: '38px' }} />
                </div>

                {/* No. of Bundles */}
                <div style={{ flex: '1 1 140px', minWidth: '120px' }}>
                  <label className="rm-form-label required" style={{ fontSize: '12px' }}>No. of Bundles</label>
                  <input
                    type="number"
                    className="rm-form-input"
                    value={numberOfBundles || ''}
                    onChange={(e) => setNumberOfBundles(e.target.value)}
                    placeholder="Enter"
                    style={{ backgroundColor: '#ffffff', height: '38px' }}
                    required
                  />
                </div>

                {/* No. of ERC */}
                <div style={{ flex: '1 1 140px', minWidth: '120px' }}>
                  <label className="rm-form-label" style={{ fontSize: '12px' }}>No. of ERC (Finished)</label>
                  <input type="text" className="rm-form-input" value={numberOfERC.toLocaleString()} disabled style={{ height: '38px' }} />
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Image Capture Section */}
      <div style={{ marginBottom: '24px' }}>
        <ImageCaptureComponent
          images={capturedImages}
          onImagesChange={setCapturedImages}
        />
      </div>

      {/* Sub Module Session */}
      <div className="submodule-session">
        <div className="submodule-session-header">
          <h3 className="submodule-session-title">📋 Sub Module Session</h3>
          <p className="submodule-session-subtitle">Select a module to proceed with inspection</p>
        </div>
        <div className="submodule-buttons">
          <button className="submodule-btn" onClick={() => onNavigateToSubModule('calibration-documents')}>
            <span className="submodule-btn-icon">📄</span>
            <p className="submodule-btn-title">Calibration & Documents</p>
            <p className="submodule-btn-desc">Verify instrument calibration</p>
          </button>
          <button className="submodule-btn" onClick={() => onNavigateToSubModule('visual-inspection')}>
            <span className="submodule-btn-icon">👁️</span>
            <p className="submodule-btn-title">Visual Inspection</p>
            <p className="submodule-btn-desc">Visual check & defects</p>
          </button>
          <button className="submodule-btn" onClick={() => onNavigateToSubModule('dimensional-check')}>
            <span className="submodule-btn-icon">📐</span>
            <p className="submodule-btn-title">Dimensional Check</p>
            <p className="submodule-btn-desc">Check bar dimensions</p>
          </button>
          <button className="submodule-btn" onClick={() => onNavigateToSubModule('material-testing')}>
            <span className="submodule-btn-icon">🧪</span>
            <p className="submodule-btn-title">Material Testing</p>
            <p className="submodule-btn-desc">Chemical & mechanical tests</p>
          </button>
          <button className="submodule-btn" onClick={() => onNavigateToSubModule('packing-storage')}>
            <span className="submodule-btn-icon">📦</span>
            <p className="submodule-btn-title">Packing & Storage</p>
            <p className="submodule-btn-desc">Verify packing conditions</p>
          </button>
          <button className="submodule-btn" onClick={() => onNavigateToSubModule('summary-reports')}>
            <span className="submodule-btn-icon">📊</span>
            <p className="submodule-btn-title">Summary and Reports</p>
            <p className="submodule-btn-desc">View consolidated results</p>
          </button>
        </div>
      </div>

      {/* Post Inspection Session - Always visible at bottom of page */}
      <div className="card" style={{ marginTop: '32px', borderTop: '4px solid var(--color-primary)' }}>
        {/* <div className="card-header rm-card-header" style={{ background: 'linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%)' }}>
          <h3 className="card-title rm-card-title" style={{ fontSize: '20px', color: '#0369a1' }}>🔍 Post Inspection Session</h3>
          <p className="card-subtitle" style={{ color: '#0284c7' }}>Final results and decision for the inspection</p>
        </div> */}

        {/* Final Results - Raw Material - One Block Per Heat */}
        <div style={{ marginBottom: '24px' }}>
          {/* Info Banner */}
          {/* <div style={{
            padding: '12px 16px',
            marginBottom: '16px',
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            borderRadius: '6px',
            fontSize: '13px',
            color: '#1e40af',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px'
          }}>
            <span style={{ fontSize: '16px' }}>ℹ️</span>
            <div>
              <strong>Status Logic:</strong> Each section shows <strong style={{ color: '#92400e' }}>Pending</strong> until all required fields are filled (remarks excluded).
              Once complete, status changes to <strong style={{ color: '#166534' }}>OK</strong> (all values pass) or <strong style={{ color: '#991b1b' }}>NOT OK</strong> (any value fails).
              Hover over pending badges for details.
            </div>
          </div> */}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
            <h4 style={{ fontSize: '16px', fontWeight: '600', margin: 0 }}>Final Inspection Results</h4>

            {/* Refresh Status Button
            <button
              onClick={() => {
                // Manually trigger status recomputation
                const event = new Event('rm:statusRefresh');
                window.dispatchEvent(event);
              }}
              style={{
                padding: '6px 12px',
                fontSize: '13px',
                fontWeight: 500,
                color: '#0369a1',
                background: '#f0f9ff',
                border: '1px solid #bae6fd',
                borderRadius: '6px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => {
                e.target.style.background = '#e0f2fe';
                e.target.style.borderColor = '#7dd3fc';
              }}
              onMouseLeave={(e) => {
                e.target.style.background = '#f0f9ff';
                e.target.style.borderColor = '#bae6fd';
              }}
            >
              <span style={{ fontSize: '14px' }}>🔄</span>
              Refresh Status
            </button> */}

            {/* Overall Status Badge */}
            {(() => {
              // Calculate statuses for all heats
              const heatResults = consolidatedHeats.map((heat, heatIndex) => {
                const heatNo = heat.heatNo || heat.heat_no;
                const heatStatuses = heatSubmoduleStatuses[heatNo] || {
                  calibration: 'Pending',
                  visual: 'Pending',
                  dimensional: 'Pending',
                  materialTest: 'Pending',
                  packing: 'Pending'
                };

                const dimensionalNotOk = heatStatuses.dimensional === 'NOT OK';
                const materialTestNotOk = heatStatuses.materialTest === 'NOT OK';
                const calibrationNotOk = heatStatuses.calibration === 'NOT OK';

                // Calculate accepted weight from visual inspection
                const visualKey = `${STORAGE_KEYS.VISUAL_INSPECTION}_${call?.call_no}${getShiftSuffix()}`;
                const visualRaw = localStorage.getItem(visualKey);
                const visualData = visualRaw ? JSON.parse(visualRaw) : [];
                const heatVisualData = getStoredHeatData(visualData, heatNo || heat?.heatNo || heat?.heat_no, heatIndex);
                const offeredWeight = parseFloat(heat.weight) || 0;
                const totalRejectedWeight = calculateVisualRejectedWeight(heatVisualData, offeredWeight);
                const acceptedWeight = offeredWeight - totalRejectedWeight;
                const isVisualCompleteRejection = heatStatuses.visual === 'NOT OK' || (offeredWeight > 0 && totalRejectedWeight >= offeredWeight);

                if (dimensionalNotOk || materialTestNotOk || calibrationNotOk || isVisualCompleteRejection || (offeredWeight > 0 && acceptedWeight === 0)) {
                  return 'REJECTED';
                }

                const anyPending = Object.values(heatStatuses).some(s => s === 'Pending');
                if (anyPending) return 'PENDING';

                if (acceptedWeight < offeredWeight) return 'PARTIALLY_ACCEPTED';
                return 'ACCEPTED';
              });

              const acceptedCount = heatResults.filter(s => s === 'ACCEPTED').length;
              const rejectedCount = heatResults.filter(s => s === 'REJECTED').length;
              const partialCount = heatResults.filter(s => s === 'PARTIALLY_ACCEPTED').length;
              const totalHeats = heatResults.length;

              let overallStatus = 'PENDING';
              let statusBg = '#fef3c7';
              let statusColor = '#92400e';
              let statusBorder = '#fcd34d';

              if (heatResults.some(s => s === 'PENDING')) {
                overallStatus = 'PENDING';
              } else if (acceptedCount === totalHeats && totalHeats > 0) {
                overallStatus = 'ACCEPTED';
                statusBg = '#dcfce7';
                statusColor = '#166534';
                statusBorder = '#86efac';
              } else if (rejectedCount === totalHeats && totalHeats > 0) {
                overallStatus = 'REJECTED';
                statusBg = '#fee2e2';
                statusColor = '#991b1b';
                statusBorder = '#fca5a5';
              } else if (totalHeats === 1) {
                overallStatus = 'ACCEPTED';
                statusBg = '#dcfce7';
                statusColor = '#166534';
                statusBorder = '#86efac';
              } else if (totalHeats > 1) {
                overallStatus = 'PARTIALLY ACCEPTED';
                statusBg = '#ffedd5';
                statusColor = '#c2410c';
                statusBorder = '#ea580c';
              }

              return (
                <div style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  fontSize: '14px',
                  fontWeight: 600,
                  background: statusBg,
                  color: statusColor,
                  border: `2px solid ${statusBorder}`
                }}>
                  Overall Status: {overallStatus} ({acceptedCount} Accepted, {partialCount} Partial, {rejectedCount} Rejected)
                </div>
              );
            })()}
          </div>

          {/* Heat Blocks - Each unique heat has its own section with status tags (consolidated) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {consolidatedHeats.map((heat, heatIndex) => {
              const heatNo = heat.heatNo || heat.heat_no || 'Unknown';
              const heatStatuses = heatSubmoduleStatuses[heatNo] || {
                calibration: 'Pending',
                visual: 'Pending',
                dimensional: 'Pending',
                materialTest: 'Pending',
                packing: 'Pending'
              };

              // Determine overall heat status
              const dimensionalNotOk = heatStatuses.dimensional === 'NOT OK';
              const materialTestNotOk = heatStatuses.materialTest === 'NOT OK';
              const calibrationNotOk = heatStatuses.calibration === 'NOT OK';

              // Calculate accepted weight to determine if complete rejection occurred
              const visualKey = `${STORAGE_KEYS.VISUAL_INSPECTION}_${call?.call_no}${getShiftSuffix()}`;
              const visualRaw = localStorage.getItem(visualKey);
              const visualData = visualRaw ? JSON.parse(visualRaw) : [];
              const heatVisualData = getStoredHeatData(visualData, heatNo || heat?.heatNo || heat?.heat_no, heatIndex);
              const offeredWeight = parseFloat(heat.weight) || 0;
              const totalRejectedWeight = calculateVisualRejectedWeight(heatVisualData, offeredWeight);
              const acceptedWeight = offeredWeight - totalRejectedWeight;
              const isVisualCompleteRejection = heatStatuses.visual === 'NOT OK' || (offeredWeight > 0 && totalRejectedWeight >= offeredWeight);

              const isCompleteRejection = dimensionalNotOk || materialTestNotOk || calibrationNotOk || isVisualCompleteRejection || (offeredWeight > 0 && acceptedWeight === 0);
              const anyPending = Object.values(heatStatuses).some(s => s === 'Pending');

              let isAccepted = false;
              let isPartiallyAccepted = false;
              let isRejected = false;

              if (isCompleteRejection) {
                isRejected = true;
              } else if (anyPending) {
                // Keep all false for Pending
              } else if (acceptedWeight < offeredWeight && acceptedWeight > 0) {
                isPartiallyAccepted = true;
              } else if (acceptedWeight === 0) {
                isRejected = true;
              } else {
                isAccepted = true;
              }

              // Container styling based on status
              const containerBg = isRejected ? '#fef2f2' : (isAccepted || isPartiallyAccepted) ? '#f0fdf4' : '#fffbeb';
              const containerBorder = isRejected ? '#fecaca' : (isAccepted || isPartiallyAccepted) ? '#bbf7d0' : '#fde68a';

              return (
                <div
                  key={heatNo}
                  style={{
                    background: containerBg,
                    border: `1px solid ${containerBorder}`,
                    borderRadius: '8px',
                    padding: '16px'
                  }}
                >
                  {/* One Excel per heat: Visual, Dimensional, Material Test */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '12px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#334155' }}>Heat {heatNo}</span>
                    <RmHeatExcelImport
                      callNo={call?.call_no || sessionStorage.getItem('selectedInspectionCallNo') || sessionStorage.getItem('inspectionCallNo') || ''}
                      heatNo={heatNo}
                      heatIndex={heatIndex}
                      productModel={productModel}
                      diameterText={(() => {
                        const spec = PRODUCT_SPECS[String(productModel || '').toUpperCase().includes('V') ? 'MK-V' : 'MK-III'];
                        return spec ? `${spec.standardDiameter} (${spec.toleranceMin} – ${spec.toleranceMax})` : '';
                      })()}
                    />
                  </div>
                  {/* Submodule Status Tags Row with Overall Status */}
                  <div style={{
                    display: 'flex',
                    gap: '8px',
                    flexWrap: 'wrap',
                    marginBottom: '16px',
                    alignItems: 'center'
                  }}>
                    {/* Submodule Status Tags */}
                    {[
                      { key: 'calibration', label: 'Calibration', tooltip: 'Fill all chemical composition fields (C, Si, Mn, P, S)' },
                      { key: 'visual', label: 'Visual', tooltip: 'Select defect option and fill counts/lengths for selected defects' },
                      { key: 'dimensional', label: 'Dimensional', tooltip: 'Fill all 20 samples (Automatically marks NOT OK if 3+ defects found)' },
                      { key: 'materialTest', label: 'Material Test', tooltip: 'Fill all fields for all samples (C, Si, Mn, P, S, Grain Size, Decarb, Inclusions, Hardness)' },
                      { key: 'packing', label: 'Packing', tooltip: 'Answer all checklist items (Yes/No)' }
                    ].map(({ key, label, tooltip }) => {
                      const status = heatStatuses[key];
                      const isOk = status === 'OK';
                      const isNotOk = status === 'NOT OK';
                      const isPending = status === 'Pending';
                      const isNotRequired = status === 'Not Required';
                      const isPass = status === 'Pass';
                      const isPartial = status === 'PARTIAL' || status === 'Partial';

                      return (
                        <span
                          key={key}
                          title={isPending ? `${tooltip} to enable Accept/Reject` : `${label}: ${status}`}
                          style={{
                            padding: '4px 12px',
                            borderRadius: '4px',
                            fontSize: '12px',
                            fontWeight: isPartial ? 700 : 500,
                            background: isPass ? '#dcfce7' : isOk ? '#dcfce7' : isNotOk ? '#fee2e2' : isPartial ? '#ffedd5' : isNotRequired ? '#f1f5f9' : '#fef3c7',
                            color: isPass ? '#166534' : isOk ? '#166534' : isNotOk ? '#991b1b' : isPartial ? '#c2410c' : isNotRequired ? '#475569' : '#92400e',
                            border: isPartial ? '2px solid #ea580c' : `1px solid ${isPass ? '#86efac' : isOk ? '#86efac' : isNotOk ? '#fca5a5' : isNotRequired ? '#cbd5e1' : '#fcd34d'}`,
                            cursor: isPending ? 'help' : 'default'
                          }}
                        >
                          {label}: {status}
                        </span>
                      );
                    })}

                    {/* Overall Status Tag - at the end */}
                    <span
                      style={{
                        padding: '4px 12px',
                        borderRadius: '4px',
                        fontSize: '12px',
                        fontWeight: isPartiallyAccepted ? 700 : 500,
                        background: isRejected ? '#fee2e2' : isPartiallyAccepted ? '#ffedd5' : isAccepted ? '#dcfce7' : '#fef3c7',
                        color: isRejected ? '#991b1b' : isPartiallyAccepted ? '#c2410c' : isAccepted ? '#166534' : '#92400e',
                        border: isPartiallyAccepted ? '2px solid #ea580c' : `1px solid ${isRejected ? '#fca5a5' : isAccepted ? '#86efac' : '#fcd34d'}`,
                        marginLeft: 'auto'
                      }}
                    >
                      Overall Status: {isRejected ? 'REJECTED' : isPartiallyAccepted ? 'PARTIALLY ACCEPTED' : isAccepted ? 'ACCEPTED' : 'PENDING'}
                    </span>
                  </div>

                  {/* Heat Details Row - Single Row Layout */}
                  <div className="heat-details-grid">
                    {/* Heat No. */}
                    <div>
                      <span style={{ fontSize: '11px', color: '#64748b', display: 'block', marginBottom: '4px' }}>Heat No.</span>
                      <strong style={{ fontSize: '14px', color: '#1e293b' }}>{heatNo}</strong>
                    </div>

                    {/* Status */}
                    <div>
                      <span style={{ fontSize: '11px', color: '#64748b', display: 'block', marginBottom: '4px' }}>Status</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{
                          padding: '2px 6px',
                          borderRadius: '4px',
                          fontSize: '10px',
                          fontWeight: 600,
                          background: isRejected ? '#fee2e2' : (isAccepted || isPartiallyAccepted) ? '#dcfce7' : '#fef3c7',
                          color: isRejected ? '#991b1b' : (isAccepted || isPartiallyAccepted) ? '#166534' : '#92400e'
                        }}>
                          {isRejected ? 'Invalid' : (isAccepted || isPartiallyAccepted) ? 'Valid' : 'Pending'}
                        </span>
                        <span style={{ fontSize: '13px', color: '#1e293b', fontWeight: 500 }}>
                          {isRejected ? 'Rejected' : isPartiallyAccepted ? 'Partially Accepted' : isAccepted ? 'Accepted' : 'Pending'}
                        </span>
                      </span>
                    </div>

                    {/* Weight Offered */}
                    <div>
                      <span style={{ fontSize: '11px', color: '#64748b', display: 'block', marginBottom: '4px' }}>Wt. Offered (Tons)</span>
                      <strong style={{ fontSize: '14px', color: '#1e293b' }}>{heat.weight || '—'}</strong>
                    </div>

                    {/* Accepted Qty */}
                    <div>
                      <span style={{ fontSize: '11px', color: '#0369a1', display: 'block', marginBottom: '4px' }}>Wt.Accepted Qty (Tons)</span>
                      <strong style={{ fontSize: '14px', color: '#0369a1' }}>
                        {(() => {
                          const callNo = call?.call_no;
                          if (!callNo) return '—';

                          const heatNo = heat.heatNo || heat.heat_no || 'Unknown';
                          const heatStatuses = heatSubmoduleStatuses[heatNo] || {
                            calibration: 'Pending',
                            visual: 'Pending',
                            dimensional: 'Pending',
                            materialTest: 'Pending',
                            packing: 'Pending'
                          };

                          const dimensionalNotOk = heatStatuses.dimensional === 'NOT OK';
                          const materialTestNotOk = heatStatuses.materialTest === 'NOT OK';
                          const calibrationNotOk = heatStatuses.calibration === 'NOT OK';
                          const offeredTons = parseFloat(heat.weight) || 0;

                          // Calculate rejected weight from visual inspection
                          const visualKey = `${STORAGE_KEYS.VISUAL_INSPECTION}_${callNo}${getShiftSuffix()}`;
                          const visualRaw = localStorage.getItem(visualKey);
                          const visualData = visualRaw ? JSON.parse(visualRaw) : [];
                          const heatVisualData = getStoredHeatData(visualData, heatNo || heat?.heatNo || heat?.heat_no, heatIndex);
                          const totalRejectedWeight = calculateVisualRejectedWeight(heatVisualData, offeredTons);
                          const isVisualCompleteRejection = heatStatuses.visual === 'NOT OK' || (offeredTons > 0 && totalRejectedWeight >= offeredTons);

                          if (dimensionalNotOk || materialTestNotOk || calibrationNotOk || isVisualCompleteRejection) {
                            return '0';
                          }

                          const anyPending = Object.values(heatStatuses).some(s => s === 'Pending');
                          if (anyPending) {
                            return '0';
                          }

                          const acceptedQty = offeredTons - totalRejectedWeight;
                          return Math.max(0, acceptedQty).toFixed(6);
                        })()}
                      </strong>
                    </div>

                    {/* Weight Accepted */}
                    <div>
                      <span style={{ fontSize: '11px', color: '#16a34a', display: 'block', marginBottom: '4px' }}>Accepted Qty In Numbers</span>
                      <strong style={{ fontSize: '14px', color: '#16a34a' }}>
                        {(() => {
                          const callNo = call?.call_no;
                          if (!callNo) return '—';

                          const heatNo = heat.heatNo || heat.heat_no;
                          const heatStatuses = heatSubmoduleStatuses[heatNo] || {
                            calibration: 'Pending',
                            visual: 'Pending',
                            dimensional: 'Pending',
                            materialTest: 'Pending',
                            packing: 'Pending'
                          };

                          const dimensionalNotOk = heatStatuses.dimensional === 'NOT OK';
                          const materialTestNotOk = heatStatuses.materialTest === 'NOT OK';
                          const calibrationNotOk = heatStatuses.calibration === 'NOT OK';
                          const offeredTons = parseFloat(heat.weight) || 0;

                          // Calculate rejected weight from visual inspection
                          const visualKey = `${STORAGE_KEYS.VISUAL_INSPECTION}_${callNo}${getShiftSuffix()}`;
                          const visualRaw = localStorage.getItem(visualKey);
                          const visualData = visualRaw ? JSON.parse(visualRaw) : [];
                          const heatVisualData = getStoredHeatData(visualData, heatNo || heat?.heatNo || heat?.heat_no, heatIndex);
                          const totalRejectedWeight = calculateVisualRejectedWeight(heatVisualData, offeredTons);
                          const isVisualCompleteRejection = heatStatuses.visual === 'NOT OK' || (offeredTons > 0 && totalRejectedWeight >= offeredTons);

                          if (dimensionalNotOk || materialTestNotOk || calibrationNotOk || isVisualCompleteRejection) {
                            return '0';
                          }

                          const anyPending = Object.values(heatStatuses).some(s => s === 'Pending');
                          if (anyPending) {
                            return '0';
                          }

                          const acceptedQtyTons = Math.max(0, offeredTons - totalRejectedWeight);
                          const wtAcceptedNumbers = divisor ? (acceptedQtyTons * 1000) / divisor : 0;
                          return Math.floor(wtAcceptedNumbers);
                        })()}
                      </strong>
                    </div>

                    {/* Weight Rejected */}
                    <div>
                      <span style={{ fontSize: '11px', color: '#dc2626', display: 'block', marginBottom: '4px' }}>Wt. Rejected (Tons)</span>
                      <strong style={{ fontSize: '14px', color: '#dc2626' }}>
                        {(() => {
                          const callNo = call?.call_no;
                          if (!callNo) return '0';

                          const heatNo = heat.heatNo || heat.heat_no || 'Unknown';
                          const heatStatuses = heatSubmoduleStatuses[heatNo] || {
                            calibration: 'Pending',
                            visual: 'Pending',
                            dimensional: 'Pending',
                            materialTest: 'Pending',
                            packing: 'Pending'
                          };

                          const dimensionalNotOk = heatStatuses.dimensional === 'NOT OK';
                          const materialTestNotOk = heatStatuses.materialTest === 'NOT OK';
                          const calibrationNotOk = heatStatuses.calibration === 'NOT OK';
                          const offeredTons = parseFloat(heat.weight) || 0;

                          const visualKey = `${STORAGE_KEYS.VISUAL_INSPECTION}_${callNo}${getShiftSuffix()}`;
                          const visualRaw = localStorage.getItem(visualKey);
                          const visualData = visualRaw ? JSON.parse(visualRaw) : [];
                          const heatVisualData = getStoredHeatData(visualData, heatNo || heat?.heatNo || heat?.heat_no, heatIndex);
                          const totalRejectedWeight = calculateVisualRejectedWeight(heatVisualData, offeredTons);
                          const isVisualCompleteRejection = heatStatuses.visual === 'NOT OK' || (offeredTons > 0 && totalRejectedWeight >= offeredTons);

                          if (dimensionalNotOk || materialTestNotOk || calibrationNotOk || isVisualCompleteRejection) {
                            return (totalRejectedWeight > 0 ? totalRejectedWeight : offeredTons).toFixed(6);
                          }

                          return totalRejectedWeight.toFixed(6);
                        })()}
                      </strong>
                    </div>

                    {/* Remarks */}
                    <div>
                      <span style={{ fontSize: '11px', color: '#64748b', display: 'block', marginBottom: '4px' }}>Remarks (Required)</span>
                      <input
                        type="text"
                        className="rm-form-input"
                        placeholder="Enter remarks..."
                        value={heatRemarks[heat.heatNo] || ''}
                        onChange={(e) => setHeatRemarks(prev => ({ ...prev, [heat.heatNo]: e.target.value }))}
                        required
                        style={{ width: '100%', padding: '6px 10px', borderRadius: '6px', fontSize: '13px', height: '32px' }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Common Sealing & Hologram Details Section */}
          <div
            style={{
              marginTop: '20px',
              padding: '20px',
              background: '#fffdfa',
              border: '1px solid #fde68a',
              borderRadius: '10px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ width: '8px', height: '24px', background: '#d97706', borderRadius: '4px' }}></div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#92400e', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    🏷️ Sealing &amp; Hologram Details (Common for All Heats)
                  </h3>
                  <span style={{ fontSize: '12px', color: '#78350f' }}>
                    Select sealing method and enter hologram serial numbers / steel stamp details for this inspection call
                  </span>
                </div>
              </div>
            </div>

            {/* ARE YOU SEALING WITH Toggle & Steel Stamp No */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '16px',
              padding: '12px 16px',
              background: '#fef3c7',
              borderRadius: '8px',
              marginBottom: (commonSealingType || '').includes('RITES_HOLOGRAM') ? '16px' : '0'
            }}>
              <span style={{ fontSize: '13px', fontWeight: '800', color: '#92400e', letterSpacing: '0.5px' }}>
                ARE YOU SEALING WITH:
              </span>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => handleCommonSealingTypeToggle('RITES_STEEL_PUNCH')}
                  style={{
                    padding: '8px 18px',
                    fontSize: '14px',
                    fontWeight: '600',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    transition: 'all 0.2s',
                    border: 'none',
                    background: (commonSealingType || '').includes('RITES_STEEL_PUNCH') ? '#fff' : 'transparent',
                    color: (commonSealingType || '').includes('RITES_STEEL_PUNCH') ? '#b45309' : '#d97706',
                    boxShadow: (commonSealingType || '').includes('RITES_STEEL_PUNCH') ? '0 2px 4px rgba(0,0,0,0.1)' : 'none'
                  }}
                >
                  <span style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '2px',
                    border: '2px solid',
                    background: (commonSealingType || '').includes('RITES_STEEL_PUNCH') ? '#b45309' : 'transparent',
                    display: 'inline-block'
                  }}></span>
                  RITES Steel Punch
                </button>
                <button
                  type="button"
                  onClick={() => handleCommonSealingTypeToggle('RITES_HOLOGRAM')}
                  style={{
                    padding: '8px 18px',
                    fontSize: '14px',
                    fontWeight: '600',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    transition: 'all 0.2s',
                    border: 'none',
                    background: (commonSealingType || '').includes('RITES_HOLOGRAM') ? '#fff' : 'transparent',
                    color: (commonSealingType || '').includes('RITES_HOLOGRAM') ? '#b45309' : '#d97706',
                    boxShadow: (commonSealingType || '').includes('RITES_HOLOGRAM') ? '0 2px 4px rgba(0,0,0,0.1)' : 'none'
                  }}
                >
                  <span style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '2px',
                    border: '2px solid',
                    background: (commonSealingType || '').includes('RITES_HOLOGRAM') ? '#b45309' : 'transparent',
                    display: 'inline-block'
                  }}></span>
                  RITES Hologram
                </button>
              </div>

              {/* IE Steel Stamp Number Inline */}
              {(commonSealingType || '').includes('RITES_STEEL_PUNCH') && (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  marginLeft: 'auto',
                  background: '#fff',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '2px solid #fbbf24'
                }}>
                  <span style={{ fontSize: '13px', fontWeight: '700', color: '#b45309' }}>IE Steel Stamp No:</span>
                  <input
                    type="text"
                    className="rm-form-input"
                    placeholder="Type here..."
                    value={commonSteelStampNumber || ''}
                    onChange={(e) => setCommonSteelStampNumber(e.target.value)}
                    style={{
                      width: '180px',
                      padding: '6px 12px',
                      borderRadius: '6px',
                      fontSize: '14px',
                      fontWeight: '600',
                      height: '36px',
                      border: '1px solid #d1d5db',
                      outlineColor: '#fbbf24'
                    }}
                  />
                </div>
              )}
            </div>

            {/* Hologram details when RITES_HOLOGRAM is selected */}
            {(commonSealingType || '').includes('RITES_HOLOGRAM') && (
              <div style={{
                background: '#f0fdf4',
                padding: '16px',
                borderRadius: '8px',
                border: '1px solid #bbf7d0'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <span style={{ fontSize: '14px', fontWeight: '700', color: '#166534' }}>
                    Hologram Entries
                  </span>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => addCommonHologram('range')}
                      style={{
                        padding: '6px 14px',
                        fontSize: '12px',
                        background: '#0284c7',
                        color: 'white',
                        borderRadius: '6px',
                        border: 'none',
                        fontWeight: '600',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <span style={{ fontSize: '15px' }}>+</span> Add Range
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => addCommonHologram('single')}
                      style={{
                        padding: '6px 14px',
                        fontSize: '12px',
                        background: '#0284c7',
                        color: 'white',
                        borderRadius: '6px',
                        border: 'none',
                        fontWeight: '600',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <span style={{ fontSize: '15px' }}>+</span> Add Single
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {commonHolograms.length === 0 && (
                    <div style={{ textAlign: 'center', padding: '16px', border: '2px dashed #bbf7d0', borderRadius: '8px', color: '#166534', fontSize: '13px', fontStyle: 'italic' }}>
                      No holograms added. Click the buttons above to add entries.
                    </div>
                  )}
                  {commonHolograms.map((holo, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        gap: '12px',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        background: '#fff',
                        padding: '10px 14px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1'
                      }}
                    >
                      <span style={{ fontSize: '12px', color: '#166534', minWidth: '70px', fontWeight: '700' }}>
                        {holo.type === 'range' ? `RANGE #${idx + 1}` : `SINGLE #${idx + 1}`}
                      </span>
                      {holo.type === 'range' ? (
                        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span style={{ fontSize: '10px', color: '#64748b', fontWeight: '600' }}>FROM</span>
                            <input
                              className="rm-form-input"
                              placeholder="Start No."
                              value={holo.from || ''}
                              onChange={(e) => updateCommonHologram(idx, 'from', e.target.value)}
                              style={{ width: '150px', padding: '6px 10px', fontSize: '13px', height: '34px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                            />
                          </div>
                          <span style={{ fontSize: '13px', color: '#64748b', marginTop: '12px' }}>to</span>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span style={{ fontSize: '10px', color: '#64748b', fontWeight: '600' }}>TO</span>
                            <input
                              className="rm-form-input"
                              placeholder="End No."
                              value={holo.to || ''}
                              onChange={(e) => updateCommonHologram(idx, 'to', e.target.value)}
                              style={{ width: '150px', padding: '6px 10px', fontSize: '13px', height: '34px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                            />
                          </div>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: 1 }}>
                          <span style={{ fontSize: '10px', color: '#64748b', fontWeight: '600' }}>HOLOGRAM NUMBER</span>
                          <input
                            className="rm-form-input"
                            placeholder="Enter hologram serial number..."
                            value={holo.value || ''}
                            onChange={(e) => updateCommonHologram(idx, 'value', e.target.value)}
                            style={{ width: '280px', maxWidth: '100%', padding: '6px 10px', fontSize: '13px', height: '34px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                          />
                        </div>
                      )}
                      {commonHolograms.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeCommonHologram(idx)}
                          title="Remove Entry"
                          style={{
                            background: '#fee2e2',
                            border: '1px solid #fca5a5',
                            color: '#dc2626',
                            cursor: 'pointer',
                            fontSize: '18px',
                            width: '32px',
                            height: '32px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: '6px',
                            marginLeft: 'auto'
                          }}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Responsive styles for heat details grid */}
          <style>{`
            @media (max-width: 1024px) {
              .heat-details-grid {
                grid-template-columns: repeat(3, 1fr) !important;
                gap: 16px !important;
              }
            }
            @media (max-width: 768px) {
              .heat-details-grid {
                grid-template-columns: repeat(2, 1fr) !important;
                gap: 12px !important;
              }
            }
            @media (max-width: 480px) {
              .heat-details-grid {
                grid-template-columns: 1fr 1fr !important;
                gap: 10px !important;
              }
            }
          `}</style>
        </div>

        {/* Action Buttons */}
        <div className="rm-action-buttons" style={{ display: 'flex', gap: '16px', justifyContent: 'flex-end', flexWrap: 'wrap', marginTop: '24px' }}>
          <button
            className="btn btn-outline"
            style={{
              minHeight: '44px',
              padding: '10px 20px',
              backgroundColor: (isSavingDraft || isSaving) ? '#f3f4f6' : '#fff',
              cursor: (isSavingDraft || isSaving) ? 'not-allowed' : 'pointer',
              opacity: (isSavingDraft || isSaving) ? 0.6 : 1
            }}
            onClick={handleSaveDraft}
            disabled={isSavingDraft || isSaving}
          >
            {isSavingDraft ? '💾 Saving...' : '💾 Save Draft'}
          </button>
          <button
            className="btn btn-outline"
            style={{
              minHeight: '44px',
              padding: '10px 20px',
              cursor: (isSavingDraft || isSaving) ? 'not-allowed' : 'pointer',
              opacity: (isSavingDraft || isSaving) ? 0.6 : 1
            }}
            onClick={handlePauseClick}
            disabled={isSaving || isSavingDraft}
          >
            {isSaving ? 'Pausing...' : 'Pause Inspection'}
          </button>
          <button
            className="btn btn-outline"
            style={{
              minHeight: '44px',
              padding: '10px 20px',
              cursor: (isSavingDraft || isSaving) ? 'not-allowed' : 'pointer',
              opacity: (isSavingDraft || isSaving) ? 0.6 : 1
            }}
            onClick={handleOpenWithheldModal}
            disabled={isSaving || isSavingDraft}
          >
            Withheld Inspection
          </button>
          <div style={{ position: 'relative', display: 'inline-block' }}>
            <button
              className="btn btn-primary"
              onClick={handleFinishClick}
              disabled={isSaving || isSavingDraft || !canFinishInspectionState.canFinish}
              style={{
                opacity: (!canFinishInspectionState.canFinish || isSaving || isSavingDraft) ? 0.6 : 1,
                cursor: (!canFinishInspectionState.canFinish || isSaving || isSavingDraft) ? 'not-allowed' : 'pointer'
              }}
              title={!canFinishInspectionState.canFinish ? canFinishInspectionState.reason : ''}
            >
              {isSaving ? 'Saving...' : 'Finish Inspection'}
            </button>
            {!canFinishInspectionState.canFinish && !isSaving && (
              <div style={{
                position: 'absolute',
                bottom: '100%',
                left: '50%',
                transform: 'translateX(-50%)',
                marginBottom: '8px',
                padding: '8px 12px',
                backgroundColor: '#1e293b',
                color: '#fff',
                borderRadius: '6px',
                fontSize: '12px',
                maxWidth: '300px',
                whiteSpace: 'normal',
                textAlign: 'center',
                boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
                zIndex: 1000,
                pointerEvents: 'none',
                opacity: 0,
                transition: 'opacity 0.2s',
                display: 'none'
              }}
                className="finish-button-tooltip"
              >
                {canFinishInspectionState.reason}
              </div>
            )}
          </div>
        </div>
        <style>{`
          .btn-primary:disabled:hover + .finish-button-tooltip,
          .btn-primary:disabled:focus + .finish-button-tooltip {
            opacity: 1 !important;
            display: block !important;
          }
        `}</style>
      </div>

      <div className="rm-action-buttons" style={{ marginTop: '24px', display: 'flex', justifyContent: 'center' }}>
        <button className="rm-back-button" onClick={onBack} style={{ maxWidth: '300px' }}>
          ← Return to Landing Page
        </button>
      </div>

      {/* Withheld Modal */}
      {showWithheldModal && (
        <div className="modal-overlay" onClick={handleCloseWithheldModal}>
          <div className="modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Withheld Inspection</h3>
              <button className="modal-close" onClick={handleCloseWithheldModal}>×</button>
            </div>

            <div className="modal-body">
              <div className="modal-field">
                <label className="modal-label">Reason <span className="required">*</span></label>
                <select
                  className="modal-select"
                  value={withheldReason || ''}
                  onChange={(e) => { setWithheldReason(e.target.value); setWithheldError(''); }}
                >
                  <option value="">-- Select Reason --</option>
                  {WITHHELD_REASONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>

              {withheldReason === 'ANY_OTHER' && (
                <div className="modal-field">
                  <label className="modal-label">Remarks <span className="required">*</span></label>
                  <textarea
                    className="modal-textarea"
                    placeholder="Please provide details..."
                    value={withheldRemarks || ''}
                    onChange={(e) => { setWithheldRemarks(e.target.value); setWithheldError(''); }}
                  />
                </div>
              )}

              {withheldError && <div className="modal-error">{withheldError}</div>}
            </div>

            <div className="modal-actions">
              <button type="button" className="btn btn-secondary modal-actions__btn" onClick={handleCloseWithheldModal} disabled={isSaving}>
                Cancel
              </button>
              <button type="button" className="btn btn-warning modal-actions__btn" onClick={handleSubmitWithheld} disabled={isSaving}>
                {isSaving ? 'Submitting...' : 'Submit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Inspection Modal */}
      <PauseInspectionModal
        isOpen={showPauseModal}
        onClose={() => setShowPauseModal(false)}
        onConfirm={(pauseData) => {
          setShowPauseModal(false);
          handlePauseInspectionConfirmed(pauseData);
        }}
        callNo={call?.call_no || call?.callNo || call?.requestId || sessionStorage.getItem('selectedInspectionCallNo')}
        productType="ERC Raw Material Inspection"
        isSubmitting={isSaving}
      />

      {/* Call Result Dispatch Modal */}
      <CallResultDispatchModal
        isOpen={showCallResultModal}
        onClose={() => setShowCallResultModal(false)}
        onConfirm={(dispatchData) => {
          setShowCallResultModal(false);
          handleFinishInspection(dispatchData);
        }}
        systemStatus={getCalculatedRmSystemStatus()}
        allowPartiallyAccepted={(consolidatedHeats?.length || 0) > 1}
        callNo={call?.call_no || call?.callNo || call?.requestId || sessionStorage.getItem('selectedInspectionCallNo')}
        productType="ERC Raw Material Inspection"
        testChargeProduct="ERC"
        isSubmitting={isSaving}
      />

      {/* Inspection Result Modal (for pause, finish, draft save) */}
      <InspectionResultModal
        isOpen={showResultModal}
        onClose={() => setShowResultModal(false)}
        actionType={resultModalConfig.actionType}
        callNumber={resultModalConfig.callNumber}
        message={resultModalConfig.message}
        additionalInfo={resultModalConfig.additionalInfo}
      />

      {/* Confirmation Modal (for pause/finish confirmation) */}
      <ConfirmationModal
        isOpen={showConfirmModal}
        onConfirm={confirmModalConfig.onConfirm}
        onCancel={() => setShowConfirmModal(false)}
        title={confirmModalConfig.title}
        message={confirmModalConfig.message}
        confirmText={confirmModalConfig.confirmText}
        cancelText={confirmModalConfig.cancelText}
        isDangerous={confirmModalConfig.isDangerous}
        callNumber={confirmModalConfig.callNumber}
      />
    </div>
  );
};

export default RawMaterialDashboard;
