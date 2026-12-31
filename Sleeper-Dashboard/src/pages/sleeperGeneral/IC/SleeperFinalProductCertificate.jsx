import React, { useState, useEffect, useRef } from "react";
import SleeperFinalIc from "./SleeperFinalIc";
import { apiService, API_BASE_URL } from "../../../services/api";
import { getStoredUser } from '../../../services/authService';
import { exportToPdf, generatePdfBase64, calculateSignatureCoords, signAllPagesValue } from "../../../utils/exportUtils";
import IcPhotoUploadModal from "../../../components/ic/IcPhotoUploadModal";
import IcPhotoPage from "../../../components/ic/IcPhotoPage";
import { icPageNumbers } from '../../../utils/icPageNumbers';
import { getIcPhoto, saveIcPhoto, loadIcPhotoDraft, saveIcPhotoDraft, clearIcPhotoDraft } from "../../../services/icPhotoService";
import { 
  uploadSignedCertificate, 
  saveFinalIcEditData, 
  saveFinalIcSaveChanges, 
  getFinalIcSaveChanges, 
  getFinalIcEditData 
} from "../../../services/certificateService";
import { getQtyUomRule } from "../../../utils/uomQuantity";

// Line icons for the IC toolbar (16px, 1.5 stroke), same set as the Rail Pad / ERC IC
const IC_ICON_PATHS = {
  back: <><path d="M15 6l-6 6 6 6" /></>,
  edit: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  download: <><path d="M12 4v11" /><path d="m7 10 5 5 5-5" /><path d="M5 20h14" /></>,
  sign: <><path d="M4 20c3-1 5-4 6-7l7-7 3 3-7 7c-3 1-6 3-7 6" /><path d="M14 6l4 4" /></>,
  check: <><path d="M5 12.5l4.5 4.5L19 7.5" /></>,
  close: <><path d="M6 6l12 12M18 6L6 18" /></>
};
const IcIcon = ({ name }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{IC_ICON_PATHS[name]}</svg>
);

// Formats a quantity exactly as stored (up to 3 decimals), dropping trailing zeros: 15.00 -> "15", 14.91 -> "14.91"
const formatQty = (num) => {
    const n = parseFloat(num);
    if (isNaN(n)) return "0";
    return String(parseFloat(n.toFixed(3)));
};

const DIGIT_WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

const numberToWords = (num) => {
    num = parseFloat(num) || 0;
    const [intStr, decStr] = formatQty(Math.abs(num)).split('.');
    if (decStr) {
        const decWords = decStr.split('').map(d => DIGIT_WORDS[Number(d)]).join(' ');
        return `${integerToWords(Number(intStr))} Point ${decWords}`;
    }
    return integerToWords(Number(intStr));
};

const integerToWords = (num) => {
    num = Math.floor(num) || 0;
    if (num === 0) return "Zero";
    const a = ["", "One ", "Two ", "Three ", "Four ", "Five ", "Six ", "Seven ", "Eight ", "Nine ", "Ten ", "Eleven ", "Twelve ", "Thirteen ", "Fourteen ", "Fifteen ", "Sixteen ", "Seventeen ", "Eighteen ", "Nineteen "];
    const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
    
    if ((num = num.toString()).length > 9) return "Overflow";
    let n = ("000000000" + num).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
    if (!n) return "";
    let str = "";
    str += (Number(n[1]) !== 0) ? (a[Number(n[1])] || b[n[1][0]] + " " + a[n[1][1]]) + "Crore " : "";
    str += (Number(n[2]) !== 0) ? (a[Number(n[2])] || b[n[2][0]] + " " + a[n[2][1]]) + "Lakh " : "";
    str += (Number(n[3]) !== 0) ? (a[Number(n[3])] || b[n[3][0]] + " " + a[n[3][1]]) + "Thousand " : "";
    str += (Number(n[4]) !== 0) ? (a[Number(n[4])] || b[n[4][0]] + " " + a[n[4][1]]) + "Hundred " : "";
    str += (Number(n[5]) !== 0) ? ((str !== "") ? "and " : "") + (a[Number(n[5])] || b[n[5][0]] + " " + a[n[5][1]]) : "";
    return str.trim();
};

const formatDate = (val) => {
    if (!val) return "";
    if (typeof val === 'string' && /^\d{2}\.\d{2}\.\d{4}$/.test(val.trim())) return val.trim();
    try {
        const d = new Date(val);
        if (isNaN(d.getTime())) return String(val);
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year = d.getFullYear();
        return `${day}.${month}.${year}`;
    } catch {
        return String(val);
    }
};

const extractNumber = (val, fallback = "") => {
    if (val === null || val === undefined || val === "") return fallback;
    if (typeof val === 'number') return formatQty(val);
    const str = String(val).trim();
    const parts = str.split('-');
    const numPart = parts.length > 1 ? parts[parts.length - 1].trim() : str;
    const parsed = parseFloat(numPart.replace(/[^0-9.-]/g, ''));
    if (isNaN(parsed)) return str.replace(/\D/g, '') || fallback;
    return formatQty(parsed);
};

const resolveSleeperCaseNo = (rawCaseNo, rio) => {
    if (!rawCaseNo || !String(rawCaseNo).trim()) return null;
    const parts = String(rawCaseNo).split(',').map(s => s.trim()).filter(Boolean);
    const cleanRio = (rio || (typeof localStorage !== 'undefined' ? (localStorage.getItem('plantRio') || localStorage.getItem('rio')) : '')) || '';
    if (cleanRio && String(cleanRio).trim()) {
        const firstLetter = String(cleanRio).trim().charAt(0).toUpperCase();
        const matched = parts.find(p => p.toUpperCase().startsWith(firstLetter));
        if (matched) return matched;
    }
    return parts[0] || null;
};

const getRegionHeader = (rioCode, fallback = "RITES LIMITED, CENTRAL REGION, BHILAI") => {
    const code = String(rioCode || '').trim().toUpperCase();
    if (!code) return fallback;
    if (code === 'CRIO' || code === 'CR' || code.includes('CENTRAL') || code.includes('BHILAI')) {
        return "RITES LIMITED, CENTRAL REGION, BHILAI";
    } else if (code === 'ERIO' || code === 'ER' || code.includes('EASTERN') || code.includes('KOLKATA')) {
        return "RITES LIMITED, EASTERN REGION, KOLKATA";
    } else if (code === 'NRIO' || code === 'NR' || code.includes('NORTHERN') || code.includes('DELHI')) {
        return "RITES LIMITED, NORTHERN REGION, DELHI";
    } else if (code === 'WRIO' || code === 'WR' || code.includes('WESTERN') || code.includes('MUMBAI')) {
        return "RITES LIMITED, WESTERN REGION, MUMBAI";
    } else if (code === 'SRIO' || code === 'SR' || code.includes('SOUTHERN') || code.includes('CHENNAI')) {
        return "RITES LIMITED, SOUTHERN REGION, CHENNAI";
    }
    return `RITES LIMITED, ${code}`;
};

export default function SleeperFinalProductCertificate() {
  const printAreaRef = useRef();
  const [isEditing, setIsEditing] = useState(false);
  const [isESigning, setIsESigning] = useState(false);
  const [notification, setNotification] = useState({ open: false, message: '', severity: 'info' });
  const [bookSetValidation, setBookSetValidation] = useState({ isValid: null, message: null, isValidating: false });
  const [bookWarningModal, setBookWarningModal] = useState({ show: false, onProceed: null });
  const [call, setCall] = useState({});
  const callRef = useRef(call);
  const dataRef = useRef(null);

  useEffect(() => {
    callRef.current = call;
  }, [call]);

  useEffect(() => {
    try {
        const storedCallStr = localStorage.getItem('selectedICCall') || sessionStorage.getItem('activeInspectionCall');
        if (storedCallStr) {
            const parsed = JSON.parse(storedCallStr);
            setCall(parsed);
            callRef.current = parsed;
        }
    } catch (e) {
        console.error('Error parsing stored call:', e);
    }
  }, []);

  const handleCloseNotification = () => setNotification({ ...notification, open: false });

  const transformCallToIC = (c, ic = null) => {
    const qtyOnOrder = extractNumber(ic?.quantityOnOrder, c?.qtyOnOrder || c?.poQty || "");
    const qtyOfferedPreviously = extractNumber(ic?.cumulativeQtyOfferedPreviously, c?.qtyOfferedPreviously || "0");
    const qtyPassedPreviously = extractNumber(ic?.quantityPreviouslyPassed, c?.qtyPassedPreviously || "0");
    const qtyNowPassed = extractNumber(ic?.qtyNowPassed, c?.qtyNowPassed || c?.accepted || c?.totalAccepted || "");
    const qtyNowRejected = extractNumber(ic?.qtyNowRejected, c?.qtyNowRejected || c?.rejected || c?.totalRejected || "0");
    const sumOffered = (parseFloat(qtyNowPassed || 0) + parseFloat(qtyNowRejected || 0));
    const fallbackOffered = sumOffered > 0 ? formatQty(sumOffered) : (c?.qtyNowOffered || c?.qtyOfferedNow || c?.totalOfferedQuantity || c?.total_offered_quantity || c?.totalOffered || c?.qty || "");
    const qtyNowOffered = extractNumber(ic?.qtyNowOffered, c?.qtyNowOffered || fallbackOffered);

    const numOrder = parseFloat(qtyOnOrder) || 0;
    const numPrevPassed = parseFloat(qtyPassedPreviously) || 0;
    const numNowPassed = parseFloat(qtyNowPassed) || 0;
    const calculatedStillDue = Math.max(0, numOrder - numPrevPassed - numNowPassed);
    const qtyStillDue = extractNumber(ic?.qtyStillDue, formatQty(calculatedStillDue));

    // Date of call + Desired date
    let dateOfCall = ic?.dateOfCall || c?.dateOfCall || "";
    if (!dateOfCall || !dateOfCall.includes("Desired Date:")) {
        const cDate = c?.callDate || c?.createdDate || c?.date || new Date().toISOString();
        const dDate = c?.desiredInspectionDate || c?.desiredDate || cDate;
        const fmtCDate = formatDate(cDate);
        const fmtDDate = formatDate(dDate);
        dateOfCall = `${fmtCDate}, Desired Date: ${fmtDDate}`;
    }

    // Date of inspection
    let datesOfInspection = ic?.dateOfInspection || ic?.datesOfInspection || c?.datesOfInspection || c?.dateOfInspection || c?.inspectionDate || "";
    if (datesOfInspection) {
        datesOfInspection = formatDate(datesOfInspection);
    } else {
        datesOfInspection = formatDate(new Date().toISOString());
    }

    const numPassed = parseFloat(qtyNowPassed) || 0;
    const numRejected = parseFloat(qtyNowRejected) || 0;
    const mfCount = parseFloat(c?.mfCount || c?.mfTestingQty || (Array.isArray(c?.mfSleepers) ? c.mfSleepers.length : 0) || ic?.mfCount || 0) || 0;

    const uomStr = String(ic?.unit || ic?.uom || c?.uom || c?.unit || c?.callUnit || c?.qtyUnit || "").toLowerCase();
    const sleeperTypeStr = String(c?.sleeperType || c?.description || ic?.descriptionOfStores || "").toLowerCase();
    // A measured UOM (QTY_UOM_RULES, e.g. Mtr / RMT) is never a Set IC, even for a PnC / turnout sleeper type
    const measuredRule = getQtyUomRule(ic?.unit, ic?.uom, c?.uom, c?.unit, c?.callUnit, c?.qtyUnit);
    // The PO item's own UOM decides when it is known; the sleeper type / description is only a guess
    // (e.g. "Sleepers SEJ ... for Turnouts" is ordered in Nos.).
    const isSetUom = !measuredRule && (uomStr.trim() !== ''
        ? uomStr.includes('set')
        : (sleeperTypeStr.includes('pnc') ||
           sleeperTypeStr.includes('turnout') ||
           sleeperTypeStr.includes('set') ||
           sleeperTypeStr.includes('rt-9790') ||
           sleeperTypeStr.includes('rt-4218') ||
           sleeperTypeStr.includes('rt-4865')));

    // UOMs configured in QTY_UOM_RULES (e.g. RMT) carry their own unit words / label
    const qtyUomRule = isSetUom ? null : measuredRule;
    const unitNoun = isSetUom ? "sets" : (qtyUomRule ? qtyUomRule.wordsNoun : "numbers");
    const showMfText = !isSetUom && !qtyUomRule;

    let batchStr = "";
    if (ic?.quantityNowPassedBatchNos) {
        batchStr = ic.quantityNowPassedBatchNos;
    } else if (c?.batchNos) {
        batchStr = c.batchNos;
    } else if (Array.isArray(c?.batches) && c.batches.length > 0) {
        batchStr = c.batches.map(b => (typeof b === 'object' ? (b.batchNo || b.batch_no || '') : b)).filter(Boolean).join(', ');
    }

    const passedWords = numberToWords(numPassed);
    let defaultQtyPassedText = `Quantity Now Passed- ${passedWords} ${unitNoun} only`;
    if (mfCount > 0 && showMfText) {
        const mfWords = numberToWords(mfCount).toLowerCase();
        defaultQtyPassedText += ` including ${mfWords} numbers destroyed during MFT Testing. `;
    } else {
        defaultQtyPassedText += `. `;
    }

    if (numRejected > 0) {
        const rejWords = numberToWords(numRejected);
        defaultQtyPassedText += `${rejWords} ${unitNoun} rejected during inspection as detailed in Annexure–I to IC attached.`;
    } else {
        defaultQtyPassedText += `Nil ${unitNoun} rejected during inspection.`;
    }

    if (batchStr && String(batchStr).trim().length > 0) {
        defaultQtyPassedText += ` Casting Batch No ${batchStr.trim()}`;
    }

    const rawCaseNo = ic?.caseNo || c?.caseNo || c?.ibsCaseNo || c?.poCaseNo || "";
    const effectiveRio = ic?.rio || c?.rio || c?.plantRio || localStorage.getItem('plantRio') || "";
    const resolvedCaseNo = resolveSleeperCaseNo(rawCaseNo, effectiveRio);
    if (resolvedCaseNo && String(resolvedCaseNo).trim().length > 0) {
        defaultQtyPassedText += ` (CASE NO. ${String(resolvedCaseNo).trim()})`;
    }

    let defaultRejectionReason = "Not Applicable";
    if (numRejected > 0) {
        const rejWords = numberToWords(numRejected);
        if (mfCount > 0 && showMfText) {
            const mfWords = numberToWords(mfCount).toLowerCase();
            defaultRejectionReason = `${rejWords} numbers rejected during inspection and ${mfWords} number destroyed during MFT as detailed in Annexure-I to IC attached.`;
        } else {
            defaultRejectionReason = `${rejWords} ${unitNoun} rejected during inspection as detailed in Annexure-I to IC attached.`;
        }
    }

    let itemSr = ic?.itemNo || c?.itemNo || c?.srNo || "001";
    try {
        if (/^\d+$/.test(String(itemSr).trim())) {
            itemSr = String(itemSr).trim().padStart(3, '0');
        }
    } catch (_) {}

    let rawDesc = ic?.descriptionOfStores || c?.descriptionOfStores || c?.description || "MANUFACTURE AND SUPPLY OF PRESTRESSED MONO-BLOCK CONCRETE LINE SLEEPERES (RT-8746) (PRETENSIONED TYPE) FOR BROAD GAUGE(1673 MM)";
    
    // Strip any legacy prefix including call numbers or old prefixes
    let cleanDesc = rawDesc
        .replace(/^CALL NO:\s*[^,]+,\s*PO SR NO:\s*\S+\s*-\s*/i, '')
        .replace(/^[A-Z0-9-]+\/\d+\s*-\s*/i, '')
        .replace(/^PO SR NO:?\s*\d+\s*-\s*/i, '')
        .replace(/^PO SR NO\s+\d+\s*-\s*/i, '');

    let finalDesc = `PO SR NO ${itemSr} - ${cleanDesc}`;

    return {
        certificateNo: ic?.certificateNo || c?.certificateNo || c?.icNo || "",
        certificateDate: ic?.date || c?.certificateDate || formatDate(new Date().toISOString()),
        bookNo: ic?.bookNo || c?.bookNo || "",
        setNo: ic?.setNo || c?.setNo || "",
        // Installment no. per PO (backend); empty from the backend = not applicable ("–": withdrawn / not accepted)
        offeredInstNo: ic?.offeredInstallmentNumber ? String(ic.offeredInstallmentNumber) : (ic ? "–" : (c?.offeredInstNo || "1")),
        passedInstNo: ic?.passedInstallmentNumber ? String(ic.passedInstallmentNumber) : (ic ? "–" : (c?.passedInstNo || "1")),
        contractor: (ic?.contractor || c?.contractor || c?.vendorName || c?.vendorCode || "").replace(/~/g, ',\n'),
        placeOfInspection: (ic?.placeOfInspection || c?.placeOfInspection || "").replace(/~/g, ',\n'),
        contractRef: (() => {
            if (ic?.contractRefAndDate) return ic.contractRefAndDate;
            if (c?.contractRef) return c.contractRef;
            const poNumber = c?.poNo || ic?.poNo || "";
            if (!poNumber) return "";
            const rly = c?.zonalRailway || c?.rlyShortName || ic?.rlyShortName || "";
            const poSr = itemSr || "001";
            const poDate = c?.poDate || ic?.poDate || "";
            const basePo = (rly ? `${rly}/` : "") + (poNumber.includes('/') ? poNumber : `${poNumber}/${poSr}`);
            return basePo + (poDate ? ` dated ${poDate}` : "");
        })(),
        maNumberAndDate: ic?.maNumberAndDate || c?.maNumberAndDate || c?.maNo || "",
        billPayingOfficer: ic?.billPayingOffice || ic?.billPayingOfficer || c?.billPayingOfficer || c?.billPayOffDesc || "",
        consignee: ic?.consignee || c?.consignee || "",
        purchasingAuthority: ic?.purchasingAuthority || c?.purchasingAuthority || "",
        itemNo: itemSr,
        description: finalDesc,
        qtyOnOrder,
        qtyOfferedPreviously,
        qtyPassedPreviously,
        qtyNowOffered,
        qtyNowPassed,
        qtyNowRejected,
        qtyStillDue,
        noOfItemsChecked: ic?.noOfItemsChecked || c?.noOfItemsChecked || "1",
        dateOfCall,
        noOfVisits: ic?.noOfVisits ? String(ic.noOfVisits) : (c?.noOfVisits || "1"),
        datesOfInspection,
        trRecDate: ic?.trRecDate || c?.trRecDate || "",
        quantityNowPassedText: ic?.quantityNowPassedText || c?.quantityNowPassedText || defaultQtyPassedText,
        sealingPattern: ic?.sealingPattern || c?.sealingPattern || "RITES Stencil R↑I 12 marked on the top surface of each PSC sleeper in presence of vendor.",
        facsimileText: ic?.facsimileText || c?.facsimileText || "",
        reasonsForRejection: ic?.reasonsForRejection || c?.reasonsForRejection || defaultRejectionReason,
        inspectingEngineer: ic?.inspectingEngineer || c?.inspectingEngineer || "",
        unit: isSetUom ? 'SETS.' : (qtyUomRule ? qtyUomRule.label : (ic?.unit || ic?.uom || c?.uom || c?.unit || c?.callUnit || "NOS.")),
        region: ic?.region || c?.region || getRegionHeader(ic?.rio || c?.rio || c?.plantRio || (typeof localStorage !== 'undefined' ? (localStorage.getItem('plantRio') || localStorage.getItem('rio')) : ''))
    };
  };

  const [data, setData] = useState(() => transformCallToIC(call));

  // IC inspection photo: saved one (from server) and the not-yet-saved one picked in the pop-up
  const [icPhoto, setIcPhoto] = useState(null);
  const [pendingPhoto, setPendingPhoto] = useState(null);
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const photoIcNo = data?.certificateNo || call?.certificateNo || call?.icNo || call?.requestId || call?.callNo || call?.call_no;
  useEffect(() => {
    let alive = true;
    // Unsaved image survives a refresh until Save Changes; a change of IC key keeps the image already picked
    setPendingPhoto(prev => loadIcPhotoDraft(photoIcNo) || prev);
    if (photoIcNo) getIcPhoto(photoIcNo).then(p => { if (alive) setIcPhoto(p); });
    return () => { alive = false; };
  }, [photoIcNo]);

  // Fetch IC data from backend and any draft edits
  useEffect(() => {
      const fetchICData = async (requestId) => {
          try {
              const res = await apiService.getSleeperIc(requestId);
              const icData = res.data || res.responseData || res;

              const candidateKeys = Array.from(new Set([
                icData?.certificateNo,
                icData?.icNo,
                call?.certificateNo,
                call?.icNo,
                requestId,
                call?.callNo,
                call?.call_no,
                call?.requestId
              ].filter(Boolean)));

              let savedEdit = null;
              for (const key of candidateKeys) {
                try {
                  savedEdit = await getFinalIcSaveChanges(key);
                  if (!savedEdit) {
                    savedEdit = await getFinalIcEditData(key);
                  }
                  if (savedEdit) break;
                } catch (_) {}
              }

              if (icData || savedEdit) {
                  setData(prev => {
                      const updated = transformCallToIC(call, icData);
                      if (savedEdit) {
                        let cleanSavedDesc = savedEdit.description;
                        if (cleanSavedDesc && (cleanSavedDesc.includes('/') || /^[A-Z0-9-]+\/\d+/i.test(cleanSavedDesc))) {
                          cleanSavedDesc = cleanSavedDesc
                            .replace(/^CALL NO:\s*[^,]+,\s*PO SR NO:\s*\S+\s*-\s*/i, '')
                            .replace(/^[A-Z0-9-]+\/\d+\s*-\s*/i, '')
                            .replace(/^PO SR NO:?\s*\d+\s*-\s*/i, '')
                            .replace(/^PO SR NO\s+\d+\s*-\s*/i, '');
                          cleanSavedDesc = `PO SR NO ${updated.itemNo || "001"} - ${cleanSavedDesc}`;
                        }

                        return {
                          ...prev,
                          ...updated,
                          bookNo: savedEdit.bookNo || updated.bookNo || prev.bookNo,
                          setNo: savedEdit.setNo || updated.setNo || prev.setNo,
                          offeredInstNo: savedEdit.offeredInstallmentNo || updated.offeredInstNo || prev.offeredInstNo,
                          passedInstNo: savedEdit.passedInstallmentNo || updated.passedInstNo || prev.passedInstNo,
                          consignee: savedEdit.consignee || updated.consignee || prev.consignee,
                          qtyOfferedPreviously: savedEdit.cummQtyOfferedPrev || updated.qtyOfferedPreviously || prev.qtyOfferedPreviously,
                          qtyPassedPreviously: savedEdit.qtyPrevPassed || updated.qtyPassedPreviously || prev.qtyPassedPreviously,
                          qtyStillDue: savedEdit.qtyStillDue || updated.qtyStillDue || prev.qtyStillDue,
                          maNumberAndDate: savedEdit.maNumberAndDate || updated.maNumberAndDate || prev.maNumberAndDate,
                          billPayingOfficer: savedEdit.billPayingOfficer || updated.billPayingOfficer || prev.billPayingOfficer,
                          purchasingAuthority: savedEdit.purchasingAuthority || updated.purchasingAuthority || prev.purchasingAuthority,
                          description: cleanSavedDesc || updated.description || prev.description,
                          contractor: (updated.contractor || savedEdit.contractor || (savedEdit.manufacturer && !savedEdit.placeOfInspection ? savedEdit.manufacturer : null) || prev.contractor || "").replace(/~/g, ',\n'),
                          placeOfInspection: (updated.placeOfInspection || savedEdit.placeOfInspection || (savedEdit.manufacturer && savedEdit.contractor && savedEdit.manufacturer !== savedEdit.contractor ? savedEdit.manufacturer : null) || prev.placeOfInspection || "").replace(/~/g, ',\n'),
                          trRecDate: savedEdit.trRecDate || updated.trRecDate || prev.trRecDate,
                          noOfVisits: savedEdit.noOfVisits || updated.noOfVisits || prev.noOfVisits,
                          datesOfInspection: savedEdit.datesOfInspection || updated.datesOfInspection || prev.datesOfInspection,
                          dateOfCall: updated.dateOfCall || prev.dateOfCall || savedEdit.dateOfCall,
                          sealingPattern: savedEdit.sealingPattern || updated.sealingPattern || prev.sealingPattern,
                          reasonsForRejection: (savedEdit.reasonsForRejection && savedEdit.reasonsForRejection !== 'Not Applicable') ? savedEdit.reasonsForRejection : (updated.reasonsForRejection || prev.reasonsForRejection),
                          facsimileText: savedEdit.facsimileText || updated.facsimileText || prev.facsimileText,
                          inspectingEngineer: savedEdit.inspectingEngineer || updated.inspectingEngineer || prev.inspectingEngineer,
                        };
                      }
                      return {
                          ...prev,
                          ...updated,
                          certificateNo: updated.certificateNo || prev.certificateNo,
                          certificateDate: updated.certificateDate || prev.certificateDate,
                          bookNo: updated.bookNo || prev.bookNo,
                          setNo: updated.setNo || prev.setNo,
                      };
                  });
              }
          } catch (e) {
              console.error('Failed to fetch IC data:', e);
          }
      };

      if (call && Object.keys(call).length > 0) {
          setData(prev => ({
              ...prev,
              ...transformCallToIC(call)
          }));

          const requestId = call.requestId || call.callNo || call.call_no;
          if (requestId) {
              fetchICData(requestId);
          }
      }
  }, [call]);

  // Keep dataRef synchronized with the latest data state
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  // PKI Digital Signature Status Listener
  useEffect(() => {
    const handlePkiStatus = async (event) => {
      const { status, message, signedData, certificateNo, fileName } = event.detail;
      setNotification({ open: true, message, severity: status === 'success' ? 'success' : 'error' });

      if (status === 'success' && signedData) {
        try {
          const user = getStoredUser();
          const latestCall = (callRef.current && Object.keys(callRef.current).length > 0)
            ? callRef.current
            : (call && Object.keys(call).length > 0
                ? call
                : (() => {
                    try {
                      return JSON.parse(localStorage.getItem('selectedICCall') || sessionStorage.getItem('activeInspectionCall') || '{}');
                    } catch (_) {
                      return {};
                    }
                  })());

          const currentData = dataRef.current || data;
          const targetIcNo = certificateNo || currentData?.certificateNo || latestCall?.certificateNo || latestCall?.icNo || latestCall?.callNo || latestCall?.call_no || latestCall?.requestId || "Sleeper_IC";

          // Extract clean base64 data for Azure upload
          const cleanBase64 = typeof signedData === 'string' && signedData.includes(',') ? signedData.split(',')[1] : signedData;
          const outFileName = fileName || `${(targetIcNo || "Sleeper_IC").replace(/[/\\?%*:|"<>]/g, '_')}.pdf`;

          // =========================================================================
          // Auto-download disabled: users can download from Completed Calls tab
          // if (cleanBase64 && cleanBase64.startsWith('JVBER')) {
          //   try {
          //     const byteCharacters = atob(cleanBase64);
          //     const byteNumbers = new Array(byteCharacters.length);
          //     for (let i = 0; i < byteCharacters.length; i++) {
          //       byteNumbers[i] = byteCharacters.charCodeAt(i);
          //     }
          //     const byteArray = new Uint8Array(byteNumbers);
          //     const blob = new Blob([byteArray], { type: 'application/pdf' });
          //     const blobUrl = URL.createObjectURL(blob);
          //     const downloadLink = document.createElement('a');
          //     downloadLink.href = blobUrl;
          //     downloadLink.download = outFileName;
          //     document.body.appendChild(downloadLink);
          //     downloadLink.click();
          //     document.body.removeChild(downloadLink);
          //     setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
          //   } catch (dlErr) {
          //     console.warn("⚠️ Auto-download PDF error:", dlErr);
          //   }
          // }
          // =========================================================================

          // Step 2: Save IC edit changes to DB – if refused (e.g. Book/Set not verified) stop before generating the IC
          setNotification({ open: true, message: "Saving IC details...", severity: "info" });
            await saveFinalIcEditData({
              icNumber: targetIcNo,
              certificateId: null,
              bookNo: currentData.bookNo,
              setNo: currentData.setNo,
              offeredInstallmentNo: currentData.offeredInstNo,
              passedInstallmentNo: currentData.passedInstNo,
              consignee: currentData.consignee,
              cummQtyOfferedPrev: currentData.qtyOfferedPreviously,
              qtyPrevPassed: currentData.qtyPassedPreviously,
              qtyStillDue: currentData.qtyStillDue,
              maNumberAndDate: currentData.maNumberAndDate,
              billPayingOfficer: currentData.billPayingOfficer,
              purchasingAuthority: currentData.purchasingAuthority,
              description: currentData.description,
              manufacturer: currentData.contractor || currentData.placeOfInspection,
              trRecDate: currentData.trRecDate,
              noOfVisits: currentData.noOfVisits,
              datesOfInspection: currentData.datesOfInspection,
              dateOfCall: currentData.dateOfCall,
              sealingPattern: currentData.sealingPattern,
              reasonsForRejection: currentData.reasonsForRejection,
              facsimileText: currentData.facsimileText,
              inspectingEngineer: currentData.inspectingEngineer,
              createdBy: user?.userId ? String(user.userId) : "Inspecting Engineer",
              updatedBy: user?.userId ? String(user.userId) : "Inspecting Engineer"
            });

          // Step 3: Trigger workflow transition API to IC_GENERATION / GENERATE_IC
          setNotification({ open: true, message: "Updating workflow status...", severity: "info" });
          
          const rawTransitionId = latestCall?.workflowTransitionId || latestCall?.transitionId || (latestCall?.id && Number(latestCall.id) > 100 ? latestCall.id : 0);
          const transitionId = rawTransitionId ? Number(rawTransitionId) : 0;
          const reqId = latestCall?.requestId || latestCall?.callNo || latestCall?.call_no || targetIcNo;
          const effectiveUserId = Number(user?.userId || localStorage.getItem('userId') || latestCall?.assignedToUser || 1);

          const payload = {
            workflowTransitionId: transitionId,
            moduleId: Number(latestCall?.moduleId || 0),
            requestId: reqId,
            action: 'IC_GENERATION',
            bookNo: currentData.bookNo || '',
            setNo: currentData.setNo || '',
            remarks: 'Digital signature applied and IC generated',
            actionBy: effectiveUserId
          };

          let transitionSuccess = false;
          try {
            console.log('🔄 Triggering workflow transition to IC_GENERATION:', payload);
            await apiService.performTransitionAction(payload);
            console.log('✅ Workflow transition to IC_GENERATION succeeded');
            transitionSuccess = true;
          } catch (transErr) {
            console.warn('⚠️ performTransitionAction with IC_GENERATION failed, trying fallback GENERATE_IC:', transErr);
            try {
              payload.action = 'GENERATE_IC';
              await apiService.performTransitionAction(payload);
              console.log('✅ Workflow transition to GENERATE_IC succeeded');
              transitionSuccess = true;
            } catch (fallbackErr) {
              console.error('❌ Both IC_GENERATION and GENERATE_IC transition actions failed:', fallbackErr);
              throw new Error("Workflow transition action failed: " + (fallbackErr.response?.data?.message || fallbackErr.message || "Unknown error"));
            }
          }

          // Step 4: When workflow API is successful, save signed PDF to Azure Blob Storage
          setNotification({ open: true, message: "Workflow updated. Storing signed certificate in Azure...", severity: "info" });
          await uploadSignedCertificate({
            icNumber: targetIcNo,
            signedData: cleanBase64,
            fileName: outFileName,
            uploadedBy: user?.fullName || user?.loginId || user?.employeeCode || "Inspecting Engineer"
          });

          setNotification({ open: true, message: "Certificate e-Signed, Generated & Saved to Azure Successfully!", severity: "success" });

          // Only navigate to Completed Calls when the transition action definitely succeeded
          if (transitionSuccess) {
            setTimeout(() => {
              sessionStorage.setItem('attendingCallActiveTab', 'completed');
              const navEvent = new CustomEvent('navigate', { detail: { target: 'Completed Calls' } });
              window.dispatchEvent(navEvent);
            }, 1500);
          }
        } catch (err) {
          console.error("E-Sign processing error:", err);
          setNotification({ open: true, message: "Failed during E-Sign processing: " + err.message, severity: "error" });
          // Note: When transition action fails, we stay on the current screen so the user can retry or address the issue,
          // rather than prematurely transferring them to Completed Calls where the un-transitioned call won't appear properly.
        } finally {
          setIsESigning(false);
        }
      } else {
        setIsESigning(false);
      }
    };

    window.addEventListener('pki-status', handlePkiStatus);
    return () => window.removeEventListener('pki-status', handlePkiStatus);
  }, [call, data]);

  const handleFieldChange = (fieldName, value) => {
    if (fieldName === 'dateOfCall' || fieldName === 'callDate') return;
    setData(prev => {
      const updated = { ...prev, [fieldName]: value };
      if (['qtyOnOrder', 'qtyPassedPreviously', 'qtyNowPassed', 'qtyOfferedPreviously'].includes(fieldName)) {
        const order = parseFloat(updated.qtyOnOrder) || 0;
        const prevPassed = parseFloat(updated.qtyPassedPreviously) || 0;
        const nowPassed = parseFloat(updated.qtyNowPassed) || 0;
        updated.qtyStillDue = formatQty(Math.max(0, order - prevPassed - nowPassed));
      }
      return updated;
    });

    if (fieldName === 'bookNo' || fieldName === 'setNo') {
      setBookSetValidation({ isValid: null, message: null, isValidating: false });
    }
  };

  const handleVerifyBookSet = async () => {
    if (!data.bookNo || !data.setNo) {
      setNotification({ open: true, message: "Please fill in both Book No. and Set No. before verifying.", severity: 'warning' });
      return;
    }

    if (!/^\d{3}$/.test(data.setNo)) {
      setNotification({ open: true, message: "Set No. must be exactly 3 digits (e.g. 001).", severity: 'warning' });
      return;
    }

    setBookSetValidation(prev => ({ ...prev, isValidating: true }));
    try {
      const user = getStoredUser();
      const empNo = user?.employeeCode || "UNKNOWN";
      const response = await fetch(`${API_BASE_URL.replace(/\/api\/?$/, '')}/api/ibs-validation/validate-book-set`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('authToken') || localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          EMP_NO: empNo,
          BK_NO: data.bookNo,
          SET_NO: data.setNo,
          STATUS: "F",
          IC_NO: data.certificateNo || call.certificateNo || call.icNo || call.requestId || call.callNo || call.call_no
        })
      });
      
      // Unreadable reply or HTTP error = not verified
      const resData = await response.json().catch(() => ({ resultFlag: 0, message: "Could not verify Book No. / Set No. Please try again." }));
      if (response.ok && (resData.resultFlag === 1 || resData.status === 'SUCCESS' || resData.valid)) {
        setBookSetValidation({ isValid: true, message: null, isValidating: false });
        setNotification({ open: true, message: "Book No. and Set No. are valid.", severity: 'success' });
      } else {
        setBookSetValidation({ isValid: false, message: resData.message || "Invalid Book/Set No.", isValidating: false });
        setNotification({ open: true, message: resData.message || "Invalid Book/Set No.", severity: 'error' });
      }
    } catch (e) {
      // Network / server error: not verified
      setBookSetValidation({ isValid: false, message: "Could not verify Book No. / Set No.", isValidating: false });
      setNotification({ open: true, message: "Could not verify Book No. / Set No. Please try again.", severity: 'error' });
    }
  };

  const handleSaveChanges = async () => {
    if (!data.bookNo || !data.setNo) {
      setNotification({ open: true, message: "Please fill in both Book No. and Set No. before saving.", severity: 'warning' });
      return;
    }

    if (!/^\d{3}$/.test(data.setNo)) {
      setNotification({ open: true, message: "Set No. must be exactly 3 digits.", severity: 'warning' });
      return;
    }

    if (!bookSetValidation?.isValid) {
      setNotification({ open: true, message: "Please Verify the Book No. and Set No. before saving changes.", severity: 'warning' });
      return;
    }

    try {
      const user = getStoredUser();
      const primaryIcNo = data.certificateNo || call.certificateNo || call.icNo || call.requestId || call.callNo || call.call_no || "Sleeper_IC";
      const savePayload = {
        icNumber: primaryIcNo,
        certificateId: null,
        bookNo: data.bookNo,
        setNo: data.setNo,
        offeredInstallmentNo: data.offeredInstNo,
        passedInstallmentNo: data.passedInstNo,
        consignee: data.consignee,
        cummQtyOfferedPrev: data.qtyOfferedPreviously,
        qtyPrevPassed: data.qtyPassedPreviously,
        qtyStillDue: data.qtyStillDue,
        maNumberAndDate: data.maNumberAndDate,
        billPayingOfficer: data.billPayingOfficer,
        purchasingAuthority: data.purchasingAuthority,
        description: data.description,
        contractor: data.contractor,
        placeOfInspection: data.placeOfInspection,
        manufacturer: data.placeOfInspection || data.contractor,
        trRecDate: data.trRecDate,
        noOfVisits: data.noOfVisits,
        datesOfInspection: data.datesOfInspection,
        dateOfCall: data.dateOfCall,
        sealingPattern: data.sealingPattern,
        reasonsForRejection: data.reasonsForRejection,
        facsimileText: data.facsimileText,
        inspectingEngineer: data.inspectingEngineer,
        createdBy: user?.userId ? String(user.userId) : "Inspecting Engineer",
        updatedBy: user?.userId ? String(user.userId) : "Inspecting Engineer"
      };

      await saveFinalIcSaveChanges(savePayload);

      // Also save with call.requestId / call.callNo if different, ensuring seamless lookup
      const altId = call.requestId || call.callNo || call.call_no;
      if (altId && String(altId).trim() !== String(primaryIcNo).trim()) {
        try {
          await saveFinalIcSaveChanges({ ...savePayload, icNumber: String(altId).trim() });
        } catch (_) {}
      }

      // IC inspection photo is stored with Save Changes (required before E SIGN)
      if (pendingPhoto) {
        await saveIcPhoto({
          icNumber: photoIcNo, product: 'SLEEPER', callNo: call.requestId || call.callNo || call.call_no,
          base64Data: pendingPhoto.base64Data, remarks: pendingPhoto.remarks,
          latitude: pendingPhoto.latitude, longitude: pendingPhoto.longitude, capturedAt: pendingPhoto.capturedAt
        });
        // Drop the local copy only once the server returns the saved photo, so the image is never lost
        const saved = await getIcPhoto(photoIcNo);
        if (!saved) throw new Error('The inspection image could not be confirmed. Please click Save Changes again.');
        setIcPhoto(saved);
        clearIcPhotoDraft(photoIcNo);
        setPendingPhoto(null);
      }
      setNotification({ open: true, message: "Changes saved successfully as draft!", severity: 'success' });
      setIsEditing(false);
    } catch (e) {
      console.error("Failed to save changes:", e);
      setNotification({ open: true, message: "Failed to save draft changes: " + e.message, severity: 'error' });
    }
  };

  const handleExport = async () => {
    if (!printAreaRef.current) return;
    try {
      if (isEditing) {
        setIsEditing(false);
        await new Promise(resolve => setTimeout(resolve, 300));
      }
      setNotification({ open: true, message: "Exporting PDF...", severity: 'info' });
      const certificateNo = data.certificateNo || call.requestId || call.callNo || "Sleeper_IC";
      const sanitizedFilename = certificateNo.replace(/[/\\?%*:|"<>]/g, '-') + '.pdf';
      await exportToPdf(printAreaRef.current, sanitizedFilename);
      setNotification({ open: true, message: "PDF downloaded successfully!", severity: 'success' });
    } catch (err) {
      console.error("Export error:", err);
      window.print();
    }
  };

  const handleBack = () => {
    sessionStorage.setItem('attendingCallActiveTab', 'issuance');
    const event = new CustomEvent('navigate', { detail: { target: 'Issuance of IC' } });
    window.dispatchEvent(event);
  };

  const executeESign = async () => {
    setBookWarningModal({ show: false, onProceed: null });
    try {
      setIsESigning(true);

      if (isEditing) {
        setIsEditing(false);
        await new Promise(resolve => setTimeout(resolve, 300));
      }

      setNotification({ open: true, message: "Generating PDF snapshot for digital signature...", severity: 'info' });
      await new Promise(resolve => setTimeout(resolve, 300));

      const element = printAreaRef.current;
      const base64Pdf = await generatePdfBase64(element);
      if (!base64Pdf || !base64Pdf.startsWith('JVBER')) {
        throw new Error('Failed to generate PDF snapshot from UI.');
      }

      const callNo = call.requestId || call.callNo || call.call_no || "Sleeper_IC";
      const certificateNo = data.certificateNo || callNo;
      const sanitizedFilename = certificateNo.replace(/[/\\?%*:|"<>]/g, '-') + '.pdf';

      const now = new Date();
      const pad = (n) => n.toString().padStart(2, '0');
      const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}+05:30`;
      const txn = Math.random().toString(16).slice(2, 10).toUpperCase();

      const sigCoords = calculateSignatureCoords(element, "400,185", "180,50");

      const xmlRequest = `
        <request>
          <command>pkiNetworkSign</command>
          <ts>${timestamp}</ts>
          <txn>${txn}</txn>
          <certificate>
            <attribute name='CN'></attribute>
            <attribute name='O'></attribute>
            <attribute name='OU'></attribute>
            <attribute name='T'></attribute>
            <attribute name='E'></attribute>
            <attribute name='SN'></attribute>
            <attribute name='CA'></attribute>
            <attribute name='TC'>SG</attribute>
            <attribute name='AP'>1</attribute>
          </certificate>
          <file>
            <attribute name='type'>pdf</attribute>
          </file>
          <pdf>
            <page>${signAllPagesValue(element)}</page>
            <cood>${sigCoords.cood}</cood>
            <size>${sigCoords.size}</size>
          </pdf>
          <data>${base64Pdf}</data>
        </request>
      `.replace(/>\s+</g, "><").trim();

      if (typeof window.abc === 'function') {
        setNotification({ open: true, message: "Please complete digital signature in Capricorn bridge...", severity: 'info' });
        window.abc(xmlRequest, certificateNo || callNo, sanitizedFilename);
      } else {
        throw new Error("Digital signature bridge (abc.js) not found. Please ensure the PKI client is running.");
      }

    } catch (error) {
      console.error("E-Sign error:", error);
      setNotification({ open: true, message: "Failed to initiate digital signature: " + error.message, severity: 'error' });
      setIsESigning(false);
    }
  };

  const isBookNoPresent = Boolean(data.bookNo && String(data.bookNo).trim());
  const isSetNoPresent = Boolean(data.setNo && String(data.setNo).trim());
  const isESignDisabled = isESigning || isEditing || !isBookNoPresent || !isSetNoPresent || !icPhoto;

  const handleESign = () => {
    if (isESignDisabled) return;

    if (!data.bookNo || !data.setNo) {
      setNotification({ open: true, message: "Please fill in both 'Book No.' and 'Set No.' before signing.", severity: 'warning' });
      return;
    }

    if (!/^\d{3}$/.test(data.setNo)) {
      setNotification({ open: true, message: "Set No. must be exactly 3 digits (e.g. 001).", severity: 'warning' });
      return;
    }

    if (!bookSetValidation?.isValid) {
      setNotification({ open: true, message: "Please Verify the Book No. and Set No. before signing.", severity: 'warning' });
      return;
    }

    if (data.bookNo.trim().length < 4) {
      setBookWarningModal({
        show: true,
        onProceed: executeESign
      });
      return;
    }

    executeESign();
  };

  return (
    <div style={{ padding: '24px', maxWidth: '850px', margin: '0 auto' }}>
      <style>
        {`
          @media print {
            @page { size: A4 portrait; margin: 10mm 8mm 8mm 8mm; }
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .no-print, .main-header, .sidebar { display: none !important; }
            .certificate-print-wrapper { padding: 0 !important; box-shadow: none !important; margin: 0 !important; }
            .sleeper-ic-page { padding: 0 !important; width: 100% !important; }
            .main-content-wrapper, .main-content { padding: 0 !important; margin: 0 !important; overflow: visible !important; }
          }
        `}
      </style>
      {/* IC toolbar (same as Rail Pad / ERC): one primary action, quiet outlined secondaries, line icons */}
      <style>{`
        .ic-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 8px; }
        .ic-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .ic-btn { display: inline-flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 14px; font: inherit;
          font-size: 13.5px; font-weight: 500; border-radius: 8px; cursor: pointer; white-space: nowrap;
          transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease; }
        .ic-btn svg { flex: none; }
        .ic-btn.secondary { color: #1f2937; background: #fff; border: 1px solid rgba(17, 24, 39, 0.16); }
        .ic-btn.secondary:hover:not(:disabled) { background: #f6f7f9; border-color: rgba(17, 24, 39, 0.24); }
        .ic-btn.primary { color: #fff; background: #1d4ed8; border: 1px solid #1d4ed8; }
        .ic-btn.primary:hover:not(:disabled) { background: #1e40af; border-color: #1e40af; }
        .ic-btn.danger { color: #b91c1c; background: #fff; border: 1px solid rgba(185, 28, 28, 0.3); }
        .ic-btn.danger:hover:not(:disabled) { background: #fef2f2; }
        .ic-btn:disabled { cursor: not-allowed; color: #9ca3af; background: #f3f4f6; border-color: #e5e7eb; }
        .ic-btn:focus-visible { outline: 2px solid #93c5fd; outline-offset: 2px; }
        .ic-hint { display: flex; justify-content: flex-end; align-items: center; gap: 8px; min-height: 20px; margin-bottom: 12px;
          font-size: 12.5px; color: #6b7280; }
        .ic-hint-dot { width: 6px; height: 6px; border-radius: 3px; background: #d97706; flex: none; }
        .ic-spin { width: 14px; height: 14px; border: 2px solid currentColor; border-top-color: transparent; border-radius: 7px;
          animation: ic-spin 0.8s linear infinite; }
        @keyframes ic-spin { to { transform: rotate(360deg); } }
        @media (max-width: 640px) {
          .ic-actions { width: 100%; }
          .ic-actions .ic-btn { flex: 1 1 auto; justify-content: center; }
          .ic-hint { justify-content: flex-start; }
        }
      `}</style>
      {(() => {
        const signBlocker = !isBookNoPresent || !isSetNoPresent ? 'Enter Book No. and Set No. to e-sign'
          : !icPhoto ? 'Save the inspection image to e-sign' : '';
        const imageLabel = icPhoto || pendingPhoto ? 'Change image' : 'Upload image';
        return (
          <div className="no-print">
            <div className="ic-toolbar">
              <button type="button" className="ic-btn secondary" onClick={handleBack}><IcIcon name="back" />Back to list</button>
              <div className="ic-actions">
                {!isEditing ? (
                  <>
                    <button type="button" className="ic-btn secondary" onClick={() => setIsEditing(true)} disabled={isESigning}>
                      <IcIcon name="edit" />Edit
                    </button>
                    <button type="button" className="ic-btn secondary" onClick={() => setShowPhotoModal(true)} disabled={isESigning}>
                      <IcIcon name="camera" />{imageLabel}
                    </button>
                    <button type="button" className="ic-btn secondary" onClick={handleExport} disabled={isESigning}>
                      <IcIcon name="download" />Export PDF
                    </button>
                    <button type="button" className="ic-btn primary" onClick={handleESign} disabled={isESignDisabled}
                      aria-describedby={signBlocker ? 'ic-sign-hint' : undefined}>
                      {isESigning ? <><span className="ic-spin" aria-hidden="true" />Signing…</> : <><IcIcon name="sign" />E-sign IC</>}
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="ic-btn secondary" onClick={() => setShowPhotoModal(true)} disabled={isESigning}>
                      <IcIcon name="camera" />{imageLabel}
                    </button>
                    <button type="button" className="ic-btn danger" onClick={() => setIsEditing(false)} disabled={isESigning}>
                      <IcIcon name="close" />Cancel
                    </button>
                    <button type="button" className="ic-btn primary" onClick={handleSaveChanges} disabled={isESigning}>
                      <IcIcon name="check" />Save changes
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="ic-hint" id="ic-sign-hint" aria-live="polite">
              {!isEditing && signBlocker && !isESigning && (<><span className="ic-hint-dot" aria-hidden="true" />{signBlocker}</>)}
              {isEditing && pendingPhoto && (<><span className="ic-hint-dot" aria-hidden="true" />Inspection image added · save changes to keep it</>)}
            </div>
          </div>
        );
      })()}

      <div className="certificate-print-wrapper" ref={printAreaRef} style={{ background: 'white', padding: '24px 32px', boxShadow: '0 0 10px rgba(0,0,0,0.1)' }}>
        <div className="certificate-page">
          <SleeperFinalIc 
            data={{ ...data, ...icPageNumbers(0, 1 + (pendingPhoto || icPhoto ? 1 : 0)) }} 
            isEditing={isEditing} 
            isBusy={isESigning} 
            onFieldChange={handleFieldChange} 
            onVerifyBookSet={handleVerifyBookSet}
            bookSetValidation={bookSetValidation}
          />
        </div>
        <IcPhotoPage photo={pendingPhoto || icPhoto} />
      </div>
      <IcPhotoUploadModal
        open={showPhotoModal}
        initial={pendingPhoto || icPhoto}
        onClose={() => setShowPhotoModal(false)}
        onDone={(photo) => {
          setPendingPhoto(photo);
          saveIcPhotoDraft(photoIcNo, photo);
          setShowPhotoModal(false);
          setIsEditing(true); // Save Changes stores the image
          setNotification({ open: true, message: 'Image added. Click Save Changes to store it.', severity: 'info' });
        }}
      />

      {/* Book Warning Confirmation Modal */}
      {bookWarningModal.show && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10000
        }}>
          <div style={{
            background: 'white',
            borderRadius: '8px',
            padding: '24px',
            maxWidth: '450px',
            width: '90%',
            boxShadow: '0 4px 20px rgba(0,0,0,0.2)'
          }}>
            <h3 style={{ margin: '0 0 12px 0', color: '#b45309', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '18px' }}>
              ⚠️ Confirm Book Number
            </h3>
            <p style={{ margin: '0 0 20px 0', color: '#374151', fontSize: '14px', lineHeight: '1.5' }}>
              Book Number is generally of 4 characters (you entered <strong>{data.bookNo}</strong>). Are you sure you want to proceed with this Book Number?
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                onClick={() => setBookWarningModal({ show: false, onProceed: null })}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  border: '1px solid #d1d5db',
                  background: 'white',
                  cursor: 'pointer',
                  fontWeight: '600'
                }}
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (bookWarningModal.onProceed) {
                    bookWarningModal.onProceed();
                  }
                }}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  border: 'none',
                  background: '#2563eb',
                  color: 'white',
                  cursor: 'pointer',
                  fontWeight: '600'
                }}
              >
                Proceed
              </button>
            </div>
          </div>
        </div>
      )}

      {notification.open && (
        <div style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            padding: '16px 24px',
            background: notification.severity === 'warning' ? '#f59e0b' : notification.severity === 'error' ? '#ef4444' : notification.severity === 'info' ? '#3b82f6' : '#10b981',
            color: 'white',
            borderRadius: '6px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            zIndex: 9999,
            fontWeight: '600',
            fontSize: '14px'
        }}>
          {notification.message}
          <button 
            onClick={handleCloseNotification}
            style={{ marginLeft: '16px', background: 'transparent', border: 'none', color: 'white', fontWeight: 'bold', cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
