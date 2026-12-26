// src/IC/erc/RawMaterialCertificate.jsx

import React, { useRef, useState, useEffect } from "react";
import { 
    Button, 
    CircularProgress,
    Snackbar,
    Alert,
    Box
} from "@mui/material";
import { exportToPdf, generatePdfBase64, calculateSignatureCoords } from "../../utils/exportUtils";
import IcPhotoUploadModal from "../../components/ic/IcPhotoUploadModal";
import IcPhotoPage from "../../components/ic/IcPhotoPage";
import { getIcPhoto, saveIcPhoto, loadIcPhotoDraft, saveIcPhotoDraft, clearIcPhotoDraft } from "../../services/icPhotoService";
import { uploadSignedCertificate, saveRmIcEditData, getRmIcEditData, saveRmIcSaveChanges, getRmIcSaveChanges, validateBookSetNo } from "../../services/certificateService";
import { performTransitionAction } from "../../services/workflowService";
import { getCurrentUserId } from "../../services/workflowApiService";
import { getStoredUser } from "../../services/authService";
import ErcRmIC from "./ErcRmIc";
import reportService from "../../services/reportService";
import { fetchPoDataForSections } from "../../services/poDataService";
import { normalizeErcType } from "../../utils/ercUtils";
import { buildRmClearedQtyPages, signPagesValue } from "./icPagination";

// IC number in "RIO/call/IE" form: the backend certificate no. when it has that form, else the one the
// Issuance list builds (RIO letter / call no / IE short name) — same as the Process IC. Diversion ICs
// (partial or complete) have no completion row, so the backend sends only the bare call no.
const pickIcNumber = (c) => {
  const cert = (c && c.certificateNo) ? String(c.certificateNo) : "";
  const listNo = (c && c.icNo) ? String(c.icNo) : "";
  if (cert.includes("/")) return cert;
  if (listNo.includes("/")) return listNo;
  return cert || listNo || "";
};


export default function RawMaterialCertificate({ call = {}, onBack }) {
  const printAreaRef = useRef();
  const [poDetails, setPoDetails] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isESigning, setIsESigning] = useState(false);
  const [editableData, setEditableData] = useState(null);
  const [notification, setNotification] = useState({ open: false, message: '', severity: 'info' });
  const [bookSetValidation, setBookSetValidation] = useState({ isValid: null, message: null, isValidating: false });
  const [bookWarningModal, setBookWarningModal] = useState({ show: false, onProceed: null });

  useEffect(() => {
    if (call?.po_no && call?.call_no) {
      // Remove spaces around slashes for the API call (e.g., "SCR / 123" -> "SCR/123")
      const cleanPoNo = typeof call.po_no === 'string' ? call.po_no.replace(/\s*\/\s*/g, '/') : call.po_no;
      fetchPoDataForSections(cleanPoNo, call.call_no)
        .then(res => setPoDetails(res))
        .catch(err => console.error("Failed to load PO Details:", err));
    }
  }, [call?.po_no, call?.call_no]);

  useEffect(() => {
    const handlePkiStatus = async (event) => {
      const { status, message, signedData, certificateNo, fileName } = event.detail;
      setNotification({ open: true, message, severity: status });
      
      if (status === 'success' && signedData) {
          try {
              setNotification({ open: true, message: "Uploading signed certificate to Azure...", severity: "info" });
              await uploadSignedCertificate({
                  icNumber: certificateNo,
                  signedData: signedData,
                  fileName: fileName,
                  uploadedBy: "Inspecting Engineer"
              });
              setNotification({ open: true, message: "Signed certificate successfully saved to Azure!", severity: "success" });
              
              try {
                  console.log('🔄 Calling performTransitionAction to update status to DSC_SIGN_IC');
                      await performTransitionAction({
                          workflowTransitionId: call?.id || call?.transitionId,
                          requestId: typeof call?.call_no === 'string' && call.call_no.includes('/') ? call.call_no.split('/')[1] : call?.call_no,
                          action: 'DSC_SIGN_IC',
                          remarks: 'Digital signature applied and IC stored in Azure',
                          actionBy: getCurrentUserId()
                      });
                      
                      console.log('✅ Workflow status updated. Redirecting to Completed Calls Tab.');
                      sessionStorage.setItem('ie_landing_active_tab', 'completed');
                      
                      // Using window.location to trigger a navigation to the landing page
                      window.location.href = '/';
              } catch (workflowErr) {
                  console.error('⚠️ Failed to update workflow status to DSC_SIGN_IC:', workflowErr);
              }
          } catch (err) {
              console.error("Upload error:", err);
              setNotification({ open: true, message: "Signed successfully, but failed to save to Azure. " + err.message, severity: "error" });
          }
      }
    };
    window.addEventListener('pki-status', handlePkiStatus);
    return () => window.removeEventListener('pki-status', handlePkiStatus);
  }, [call?.call_no, call?.id, call?.transitionId]);

  const handleCloseNotification = () => setNotification({ ...notification, open: false });

  const transformCallToIC = (c, po) => {
    if (!c || Object.keys(c).length === 0) return {};
    let updatedContractRef = c.contractRef || "";
    let datePart = updatedContractRef.includes("dated") ? updatedContractRef.split("dated")[1].trim() : (po?.poDate || "");
    
    if (po && po.rlyShortName && po.poSerialNo) {
      const basePoString = po.poSerialNo.includes(po.poNo) ? `${po.rlyShortName} / ${po.poSerialNo}` : `${po.rlyShortName} / ${po.poNo} / ${po.poSerialNo}`;
      updatedContractRef = datePart ? `${basePoString} dated ${datePart}` : basePoString;
    }
    
    let contractorPoDisplay = c.contractorPo || c.poNo || c.po_no || "";
    if (contractorPoDisplay && datePart && !contractorPoDisplay.includes("dated")) {
      contractorPoDisplay = `${contractorPoDisplay} dated ${datePart}`;
    }

    const vendorName = c.contractor || c.vendorName || c.vendor_name || "";
    const inspPlace = c.placeOfInspection || po?.placeOfInspection || po?.inspPlace || "";
    // Always use place of inspection as default (overrides old stored vendor name for old ICs too)
    const storedConsigneeManuf = c.consigneeManufacturer || c.consigneeFinished || "";
    const consigneeManufacturerDefault = inspPlace || storedConsigneeManuf;

    return {
      certificateNo: pickIcNumber(c),
      certificateDate: c.certificateDate || "",
      offeredInstNo: c.offeredInstNo || "",
      passedInstNo: c.passedInstNo || "",
      contractor: vendorName,
      manufacturer: c.manufacturer || "",
      placeOfInspection: inspPlace,
      contractRef: updatedContractRef,
      contractorPo: contractorPoDisplay,
      billPayingOfficer: c.billPayingOfficer || c.billOfficer || "",
      consigneeRailway: c.consigneeRailway || c.consignee || "",
      purchasingAuthority: c.purchasingAuthority || "",
      consigneeManufacturer: consigneeManufacturerDefault,
      description: c.description || c.productDescription || "",
      drgNo: c.drgNo || "",
      specNo: c.specNo || "",
      qapNo: c.qapNo || "",
      inspectionType: c.inspectionType || "",
      inspectionDetails: (c.inspectionDetails || c.contractChpReq || "Visual, Dimensional, Mechanical, Chemical & Metallurgical").replace(/Visual[\s,]*Dimensional[\s,]*Mechanical\s*&\s*Chemical/gi, "Visual, Dimensional, Mechanical, Chemical & Metallurgical"),
      chpClause: c.chpClause || "",
      contractChpReq: (c.contractChpReq || "Visual, Dimensional, Mechanical, Chemical & Metallurgical").replace(/Visual[\s,]*Dimensional[\s,]*Mechanical\s*&\s*Chemical/gi, "Visual, Dimensional, Mechanical, Chemical & Metallurgical"),
      result: c.result || "",
      clearedQty: (() => {
        if (c.heatDetails && Array.isArray(c.heatDetails) && c.heatDetails.length > 0) {
          const searchString = c.ercType || `${c.description || ''} ${c.productDescription || ''} ${c.remarks || ''}`;
          const ercType = normalizeErcType(searchString);
          const perErc = ercType === "MK-III" ? 0.91 : (ercType === "ERC-J" || ercType === "J-Type" || ercType === "J") ? 0.915 : 1.14;

          // No. of ERC = sum of pieces of each accepted heat (factor applied per heat, not to the summed weight)
          let totalMt = 0;
          let ercNos = 0;
          const lines = c.heatDetails.map(h => {
            if (h.status === "ACCEPTED" || h.status === "PARTIALLY_ACCEPTED") {
              const val = parseFloat(h.weightAcceptedMt || 0);
              totalMt += val;
              ercNos += Math.floor((val * 1000) / perErc);
              return `${h.heatNo}\u00A0\u2011\u00A0${val.toFixed(3)}MT`;
            } else {
              return `${h.heatNo}\u00A0\u2011\u00A0Nill`;
            }
          });
          
          if (totalMt > 0) {
            if (ercNos > 0) {
              return `${lines.join("\n")}\nTotal\u00A0Qty\u00A0\u2011\u00A0${totalMt.toFixed(3)}MT\n${ercNos}\u00A0NOs\u00A0(Approx.)`;
            } else {
              return `${lines.join("\n")}\nTotal\u00A0Qty\u00A0\u2011\u00A0${totalMt.toFixed(3)}MT`;
            }
          } else {
            return `${lines.join("\n")}\nTotal\u00A0Qty\u00A0\u2011\u00A0Nill`;
          }
        }
        return c.clearedQty || "";
      })(),
      // More than 5 heats → one IC page per group of heats (page total on each, overall total on the last)
      clearedQtyPages: (() => {
        if (!(c.heatDetails && Array.isArray(c.heatDetails) && c.heatDetails.length > 0)) return null;
        const searchString = c.ercType || `${c.description || ''} ${c.productDescription || ''} ${c.remarks || ''}`;
        const ercType = normalizeErcType(searchString);
        const perErc = ercType === "MK-III" ? 0.91 : (ercType === "ERC-J" || ercType === "J-Type" || ercType === "J") ? 0.915 : 1.14;
        return buildRmClearedQtyPages(c.heatDetails, (mt) => Math.floor((mt * 1000) / perErc));
      })(),
      qtyRejected: (() => {
        if (c.heatDetails && Array.isArray(c.heatDetails) && c.heatDetails.length > 0) {
          let totalMt = 0;
          const lines = c.heatDetails.filter(h => ["REJECTED", "PARTIALLY_ACCEPTED"].includes(h.status)).map(h => {
              const val = parseFloat(h.weightRejectedMt || 0);
              totalMt += val;
              return `${h.heatNo}\u00A0\u2011\u00A0${val.toFixed(3)}MT`;
          });
          return lines.length > 0 ? `${lines.join("\n")}\nTotal\u00A0Qty\u00A0\u2011\u00A0${totalMt.toFixed(3)}MT` : "Nil";
        }
        return c.qtyRejected || "Nil";
      })(),
      remarks: (() => {
        let remarkBody = "";
        if (c.heatDetails && Array.isArray(c.heatDetails) && c.heatDetails.length > 0) {
          const acceptedCount = c.heatDetails.filter(h => h.status === "ACCEPTED").length;
          const rejectedCount = c.heatDetails.filter(h => h.status === "REJECTED").length;
          const searchString = c.ercType || `${c.description || ''} ${c.productDescription || ''} ${c.remarks || ''}`;
          const ercType = normalizeErcType(searchString) || "MK-V";
          const formattedErcType = ercType === "MK-III" ? "MK-III" : ercType === "MK-IV" ? "MK-IV" : ercType === "ERC-J" ? "ERC-J" : "MK-V";

          if (acceptedCount > 0 && rejectedCount === 0) {
            remarkBody = `LOT FOUND ACCEPTABLE AND CLEARED FOR MANUFACTURING OF ERC ${formattedErcType}.`;
          } else if (acceptedCount === 0 && rejectedCount > 0) {
            remarkBody = `LOT FOUND NOT ACCEPTABLE AND NOT CLEARED FOR MANUFACTURING OF ERC ${formattedErcType}`;
          } else {
            remarkBody = `LOT FOUND PARTIALLY ACCEPTABLE. ACCEPTED QUANTITY CLEARED FOR MANUFACTURING OF ERC ${formattedErcType}; BALANCE QUANTITY REJECTED.`;
          }
        } else {
          remarkBody = c.remarks || "";
        }

        // Diverted IC (partial or complete): keep the backend's "[Material diverted from Source IC: …]" note,
        // which is lost when the remark is rebuilt from heat details above.
        const divNoteMatch = typeof c.remarks === 'string' ? c.remarks.match(/\[Material diverted from Source IC:[^\]]*\]/i) : null;
        const divNote = divNoteMatch
          ? divNoteMatch[0]
          : ((c.isDivertedMaterial || c.callCategory === 'DIVERTED_PASSED') && c.sourceIcNo
              ? `[Material diverted from Source IC: ${c.sourceIcNo}]`
              : "");
        if (divNote && !remarkBody.toLowerCase().includes('diverted from source ic')) {
          remarkBody = `${remarkBody} ${divNote}`.trim();
        }

        if (c.ibsCaseNo && c.ibsCaseNo !== '-') {
          return `(IBS Case No: ${c.ibsCaseNo}), ${remarkBody}`.trim();
        }
        return remarkBody;
      })(),
      certificationText: (() => {
        if (c.heatDetails && Array.isArray(c.heatDetails) && c.heatDetails.length > 0) {
          const acceptedCount = c.heatDetails.filter(h => h.status === "ACCEPTED").length;
          const rejectedCount = c.heatDetails.filter(h => h.status === "REJECTED").length;
          if (acceptedCount > 0 && rejectedCount === 0) {
            return "IT IS CERTIFIED THAT THE MATERIAL IS CLEARED FOR THE NEXT STAGE.";
          } else if (acceptedCount === 0 && rejectedCount > 0) {
            return "IT IS CERTIFIED THAT THE MATERIAL IS NOT CLEARED FOR THE NEXT STAGE.";
          } else if (acceptedCount > 0 && rejectedCount > 0) {
            return "IT IS CERTIFIED THAT THE ACCEPTED MATERIAL IS CLEARED FOR THE NEXT STAGE, WHILE THE REJECTED MATERIAL IS NOT CLEARED.";
          }
        }
        return "IT IS CERTIFIED THAT THE MATERIAL IS CLEARED FOR THE NEXT STAGE.";
      })(),
      callDate: c.callDate || c.dateOfCall || "",
      visitsNo: c.noOfVisits || "",
      inspectionDate: c.dateOfInspection || "",
      sealingPattern: c.sealingPattern || "",
      sealFacsimile: c.sealFacsimile || c.facsimile || "",
      inspectingEngineer: c.inspectingEngineer || "",
      workflowId: c.workflowId ?? c.workflow_id,
      callNo: c.call_no || c.callNo || c.requestId || "",
      isDivertedMaterial: Boolean(c.isDivertedMaterial || c.is_diverted_material),
      diversionRequestNo: c.diversionRequestNo || c.diversion_request_no || "",
      diversionNo: c.diversionNo || c.diversion_no || "",
      isPostDiversion: Boolean(c.isPostDiversion || c.isPostDiversionIc || c.isAfterDiversionRequest),
      // Diverted IC tag is ONLY shown on ICs made after an approved Diversion Request (Workflow 4),
      // and NOT for inspection calls raised by Vendor (even when vendor used diverted material).
      isDiverted: Boolean(
        c.isPostDiversion ||
        c.isPostDiversionIc ||
        c.isAfterDiversionRequest ||
        c.workflowId === 4 ||
        c.workflow_id === 4 ||
        String(c.workflowId) === '4' ||
        String(c.workflow_id) === '4' ||
        (typeof c.diversionNo === 'string' && c.diversionNo.trim() !== '') ||
        (typeof (c.call_no || c.callNo || c.requestId) === 'string' && /^(DEF|DEP|DER|DR|DIV)[-_]/i.test(c.call_no || c.callNo || c.requestId)) ||
        (c.diversionRequestNo && (
          c.diversionRequestNo === (c.call_no || c.callNo || c.requestId) ||
          (typeof (c.certificateNo || c.icNo) === 'string' && (c.certificateNo || c.icNo).includes(c.diversionRequestNo))
        ) && c.workflowId !== 1 && c.workflowId !== 2 && c.workflow_id !== 1 && c.workflow_id !== 2)
      ),
      diversionType: c.diversionType || null,
    };
  };

  useEffect(() => {
    const initializeData = async () => {
      if (call && Object.keys(call).length > 0) {
        let initialData = transformCallToIC(call, poDetails);
        const icNumber = initialData.certificateNo || call.icNo || call.call_no;
        if (icNumber) {
          let savedEdit = await getRmIcSaveChanges(icNumber);
          if (!savedEdit) {
            savedEdit = await getRmIcEditData(icNumber);
          }
          const bareIcNo = (String(icNumber).split("/").map((s) => s.trim()).find((s) => /^(ER|EP|EF)-/i.test(s))) || call.ic_number;
          if (!savedEdit && bareIcNo && bareIcNo !== icNumber) {
            savedEdit = (await getRmIcSaveChanges(bareIcNo)) || (await getRmIcEditData(bareIcNo));
          }
          if (savedEdit) {
            initialData = {
              ...initialData,
              bookNo: savedEdit.bookNo || initialData.bookNo,
              setNo: savedEdit.setNo || initialData.setNo,
              offeredInstNo: savedEdit.offeredInstallmentNo || initialData.offeredInstNo,
              passedInstNo: savedEdit.passedInstallmentNo || initialData.passedInstNo,
              drgNo: savedEdit.drawingNo || initialData.drgNo,
              manufacturer: savedEdit.manufacturer || initialData.manufacturer,
              contractorPo: savedEdit.contractorPo || initialData.contractorPo,
              consigneeRailway: savedEdit.consigneeRailway || initialData.consigneeRailway,
              consigneeManufacturer: savedEdit.consigneeManufacturer || initialData.consigneeManufacturer,
              billPayingOfficer: savedEdit.billPayingOfficer || initialData.billPayingOfficer,
              purchasingAuthority: savedEdit.purchasingAuthority || initialData.purchasingAuthority,
              description: savedEdit.description || initialData.description,
              specNo: savedEdit.specNo || initialData.specNo,
              qapNo: savedEdit.qapNo || initialData.qapNo,
              chpClause: savedEdit.chpClause || initialData.chpClause,
              trRecDate: savedEdit.trRecDate || initialData.trRecDate,
              inspectionDate: savedEdit.inspectionDate || initialData.inspectionDate,
              visitsNo: savedEdit.visitsNo || initialData.visitsNo,
              callDate: initialData.callDate || savedEdit.callDate || savedEdit.dateOfCall,
            };
          }
          
          try {
              const region = await reportService.getRegionByCallNo(icNumber);
              if (region && region.responseData) {
                  initialData.region = region.responseData;
              }
          } catch (e) {
              console.error("Failed to fetch region dynamically:", e);
              setNotification({ 
                  open: true, 
                  message: "Could not fetch region details. Defaulting to standard region.", 
                  severity: "warning" 
              });
          }
        }
        setEditableData(initialData);
      }
    };
    initializeData();
  }, [call, poDetails]);

  const handleDataChange = (field, value) => {
    if (field === 'callDate' || field === 'dateOfCall') return;
    setEditableData((prev) => ({ ...prev, [field]: value }));
    if (field === 'bookNo' || field === 'setNo' || field === 'icType') {
      setBookSetValidation({ isValid: null, message: null, isValidating: false });
    }
  };
  const handleArrayDataChange = (arrayField, index, field, value) => {
    setEditableData((prev) => {
      const newArray = [...(prev[arrayField] || [])];
      newArray[index] = { ...newArray[index], [field]: value };
      return { ...prev, [arrayField]: newArray };
    });
  };
  const executeSaveChanges = async () => {
    if (!/^\d{3}$/.test(dataToPass.setNo)) {
      setNotification({ open: true, message: "Set No. must be exactly 3 digits.", severity: 'warning' });
      return;
    }

    try {
      setNotification({ open: true, message: "Saving draft changes...", severity: 'info' });
      const payloadToSave = {
          icNumber: dataToPass.certificateNo || call.icNo || call.call_no || "RawMaterial_IC",
          certificateId: null,
          bookNo: dataToPass.bookNo,
          setNo: dataToPass.setNo,
          offeredInstallmentNo: dataToPass.offeredInstNo,
          passedInstallmentNo: dataToPass.passedInstNo,
          drawingNo: dataToPass.drgNo,
          manufacturer: dataToPass.manufacturer,
          contractorPo: dataToPass.contractorPo,
          consigneeRailway: dataToPass.consigneeRailway,
          consigneeManufacturer: dataToPass.consigneeManufacturer,
          billPayingOfficer: dataToPass.billPayingOfficer,
          purchasingAuthority: dataToPass.purchasingAuthority,
          description: dataToPass.description,
          specNo: dataToPass.specNo,
          qapNo: dataToPass.qapNo,
          chpClause: dataToPass.chpClause,
          visitsNo: dataToPass.visitsNo,
          callDate: dataToPass.callDate,
          dateOfCall: dataToPass.callDate,
          inspectionDate: dataToPass.inspectionDate,
          createdBy: getCurrentUserId()?.toString(),
          updatedBy: getCurrentUserId()?.toString()
      };
      await saveRmIcSaveChanges(payloadToSave);
      // IC inspection photo is stored with Save Changes (required before E SIGN)
      if (pendingPhoto) {
        await saveIcPhoto({
          icNumber: photoIcNo, product: 'ERC', callNo: call.call_no,
          base64Data: pendingPhoto.base64Data, remarks: pendingPhoto.remarks,
          latitude: pendingPhoto.latitude, longitude: pendingPhoto.longitude, capturedAt: pendingPhoto.capturedAt
        });
        setIcPhoto(await getIcPhoto(photoIcNo));
        clearIcPhotoDraft(photoIcNo);
        setPendingPhoto(null);
      }
      setNotification({ open: true, message: "Changes saved successfully as draft!", severity: 'success' });
      setIsEditing(false);
    } catch (error) {
      console.error("Save Changes Error:", error);
      setNotification({ open: true, message: error.message || "Failed to save draft changes.", severity: 'error' });
    }
  };

  const handleSaveChanges = () => {
    if (!dataToPass.bookNo || !dataToPass.setNo) {
      setNotification({ open: true, message: "Please fill in both Book No. and Set No. before saving.", severity: 'warning' });
      return;
    }

    if (!/^\d{3}$/.test(dataToPass.setNo)) {
      setNotification({ open: true, message: "Set No. must be exactly 3 digits.", severity: 'warning' });
      return;
    }

    if (dataToPass.icType === 'new' && !bookSetValidation?.isValid) {
      setNotification({ open: true, message: "Please Verify the Book No. and Set No. before saving changes.", severity: 'warning' });
      return;
    }

    if (dataToPass.bookNo.trim().length < 4) {
      setBookWarningModal({
        show: true,
        onProceed: executeSaveChanges
      });
      return;
    }

    executeSaveChanges();
  };

  const dataToPass = editableData || transformCallToIC(call, poDetails);

  // IC inspection photo: saved one (from server) and the not-yet-saved one picked in the pop-up
  const [icPhoto, setIcPhoto] = useState(null);
  const [pendingPhoto, setPendingPhoto] = useState(null);
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const photoIcNo = dataToPass.certificateNo || call?.icNo || call?.call_no;
  useEffect(() => {
    let alive = true;
    setPendingPhoto(loadIcPhotoDraft(photoIcNo)); // unsaved image survives a refresh until Save Changes
    if (photoIcNo) getIcPhoto(photoIcNo).then(p => { if (alive) setIcPhoto(p); });
    return () => { alive = false; };
  }, [photoIcNo]);
  // Pages of the IC: one per group of up to 5 heats (a saved draft may not carry them, so rebuild from the call)
  const rmIcPages = (() => {
    const pages = dataToPass.clearedQtyPages || transformCallToIC(call, poDetails).clearedQtyPages;
    return Array.isArray(pages) && pages.length > 1 ? pages : [null];
  })();

  const executeVerifyBookSet = async () => {
    if (!/^\d{3}$/.test(dataToPass.setNo)) {
      setNotification({ open: true, message: "Set No. must be exactly 3 digits.", severity: 'warning' });
      return;
    }
    
    setBookSetValidation(prev => ({ ...prev, isValidating: true }));
    try {
      const empNo = getStoredUser()?.employeeCode || "UNKNOWN";
      const result = await validateBookSetNo(empNo, dataToPass.bookNo, dataToPass.setNo, "S", dataToPass.certificateNo || call.icNo || call.call_no);
      
      if (result.resultFlag === 1) {
        setBookSetValidation({ isValid: true, message: null, isValidating: false });
        setNotification({ open: true, message: "Book No. and Set No. are valid.", severity: 'success' });
      } else {
        setBookSetValidation({ isValid: false, message: result.message, isValidating: false });
        setNotification({ open: true, message: result.message || "Invalid Book/Set No.", severity: 'error' });
        // Clear invalid values
        setEditableData(prev => ({ ...prev, bookNo: '', setNo: '' }));
      }
    } catch (error) {
      setBookSetValidation({ isValid: false, message: "Verification failed.", isValidating: false });
      setNotification({ open: true, message: "Error verifying Book/Set No: " + error.message, severity: 'error' });
      // Clear invalid values on error too
      setEditableData(prev => ({ ...prev, bookNo: '', setNo: '' }));
    }
  };

  const handleVerifyBookSet = () => {
    if (!dataToPass.bookNo || !dataToPass.setNo) {
      setNotification({ open: true, message: "Please fill in both Book No. and Set No. before verifying.", severity: 'warning' });
      return;
    }

    if (!/^\d{3}$/.test(dataToPass.setNo)) {
      setNotification({ open: true, message: "Set No. must be exactly 3 digits.", severity: 'warning' });
      return;
    }

    if (dataToPass.bookNo.trim().length < 4) {
      setBookWarningModal({
        show: true,
        onProceed: executeVerifyBookSet
      });
      return;
    }

    executeVerifyBookSet();
  };

  const handleExport = async () => {
    if (!printAreaRef.current) return;
    if (isEditing) {
      setIsEditing(false);
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    const sanitizedFilename = (dataToPass.certificateNo || "RawMaterialIC").replace(/[/\\?%*:|"<>]/g, '-');
    await exportToPdf(printAreaRef.current, `${sanitizedFilename}.pdf`);
  };

  const executeESign = async () => {
    console.log("📝 executeESign triggered");
    try {
      setIsESigning(true);
      
      if (!/^\d{3}$/.test(dataToPass.setNo)) {
          setNotification({ open: true, message: "Set No. must be exactly 3 digits.", severity: 'warning' });
          setIsESigning(false);
          return;
      }
      
      if (dataToPass.icType === 'new' && !bookSetValidation?.isValid) {
          console.warn("⚠️ Validation failed: Book No or Set No has not been verified.");
          setNotification({ open: true, message: "Please Verify the Book No. and Set No. before signing.", severity: 'warning' });
          setIsESigning(false);
          return;
      }

      console.log("✅ Validation passed. Preparing to save edited data...");
      setNotification({ open: true, message: "Saving edited data...", severity: 'info' });
      
      if (isEditing) {
          setIsEditing(false);
          await new Promise(resolve => setTimeout(resolve, 300));
      }

      // 2. Save Edited Data to DB
      const payloadToSave = {
          icNumber: dataToPass.certificateNo || call.icNo || call.call_no || "RawMaterial_IC",
          certificateId: null, // Depending on backend, pass null if not strictly needed
          bookNo: dataToPass.bookNo,
          setNo: dataToPass.setNo,
          offeredInstallmentNo: dataToPass.offeredInstNo,
          passedInstallmentNo: dataToPass.passedInstNo,
          drawingNo: dataToPass.drgNo,
          manufacturer: dataToPass.manufacturer,
          contractorPo: dataToPass.contractorPo,
          consigneeRailway: dataToPass.consigneeRailway,
          consigneeManufacturer: dataToPass.consigneeManufacturer,
          billPayingOfficer: dataToPass.billPayingOfficer,
          purchasingAuthority: dataToPass.purchasingAuthority,
          description: dataToPass.description,
          specNo: dataToPass.specNo,
          qapNo: dataToPass.qapNo,
          chpClause: dataToPass.chpClause,
          visitsNo: dataToPass.visitsNo,
          callDate: dataToPass.callDate,
          dateOfCall: dataToPass.callDate,
          inspectionDate: dataToPass.inspectionDate,
          createdBy: getCurrentUserId()?.toString(),
          updatedBy: getCurrentUserId()?.toString()
      };
      console.log("📤 Sending payload to saveRmIcEditData:", payloadToSave);
      
      await saveRmIcEditData(payloadToSave);
      console.log("✅ saveRmIcEditData completed successfully.");

      // 3. Generate PDF Snapshot from Frontend (Bypasses PE-02 Backend parsing issues)
      const base64Pdf = await generatePdfBase64(printAreaRef.current);

      if (!base64Pdf || !base64Pdf.startsWith("JVBER")) {
          throw new Error("Failed to generate PDF snapshot from UI.");
      }

      // 4. Construct Capricorn XML (STRICT pkiNetworkSign SCHEMA)
      const now = new Date();
      const pad = (n) => n.toString().padStart(2, '0');
      const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}+05:30`;
      const txn = Math.random().toString(16).slice(2, 10).toUpperCase();

      const sigCoords = calculateSignatureCoords(printAreaRef.current, "395,145", "170,36");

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
            <page>${signPagesValue(printAreaRef.current ? printAreaRef.current.querySelectorAll(".certificate-page").length : 1)}</page>
            <cood>${sigCoords.cood}</cood>
            <size>${sigCoords.size}</size>
          </pdf>
          <data>${base64Pdf}</data>
        </request>
      `.replace(/>\s+</g, "><").trim();

      // 5. Trigger Local Bridge
      if (typeof window.abc === 'function') {
          const fileName = (dataToPass.certificateNo || "RawMaterial_IC") + ".pdf";
          window.abc(xmlRequest, dataToPass.certificateNo || call.icNo || call.call_no || "RawMaterial_IC", fileName);
      } else {
          throw new Error("Digital signature bridge (abc.js) not found.");
      }

    } catch (error) {
        console.error("Signing Error:", error);
        setNotification({ open: true, message: error.message || "Failed to sign document.", severity: 'error' });
    } finally {
        setIsESigning(false);
    }
  };

  const handleESign = () => {
    if (!dataToPass.bookNo || !dataToPass.setNo) {
        setNotification({ open: true, message: "Please fill in the 'Book No.' and 'Set No.' before signing.", severity: 'warning' });
        return;
    }

    if (dataToPass.bookNo.trim().length < 4) {
      setBookWarningModal({
        show: true,
        onProceed: executeESign
      });
      return;
    }

    executeESign();
  };

  const handleCancelChanges = async () => {
    const isNewIc = (dataToPass?.icType === 'new' || editableData?.icType === 'new');
    setIsEditing(false);
    setBookSetValidation({ isValid: null, message: null, isValidating: false });

    // When RM IC is cancelled in New IC mode, clear Book No. and Set No. automatically
    if (isNewIc) {
      setEditableData(prev => ({
        ...(prev || {}),
        bookNo: '',
        setNo: '',
        icType: 'old'
      }));
    }

    let initialData = transformCallToIC(call, poDetails);
    const icNumber = initialData.certificateNo || call.icNo || call.call_no;
    if (icNumber) {
      try {
        let savedEdit = await getRmIcSaveChanges(icNumber);
        if (!savedEdit) {
          savedEdit = await getRmIcEditData(icNumber);
        }
        if (savedEdit) {
          initialData = {
            ...initialData,
            bookNo: isNewIc ? '' : (savedEdit.bookNo || initialData.bookNo || ''),
            setNo: isNewIc ? '' : (savedEdit.setNo || initialData.setNo || ''),
            offeredInstNo: savedEdit.offeredInstallmentNo || initialData.offeredInstNo,
            passedInstNo: savedEdit.passedInstallmentNo || initialData.passedInstNo,
            consigneeRailway: savedEdit.consigneeRailway || initialData.consigneeRailway,
            consigneeManufacturer: savedEdit.consigneeManufacturer || initialData.consigneeManufacturer,
            contractRef: savedEdit.contractRef || initialData.contractRef,
            contractorPo: savedEdit.contractorPo || initialData.contractorPo,
            maNumberAndDate: savedEdit.maNumberAndDate || initialData.maNumberAndDate,
            billPayingOfficer: savedEdit.billPayingOfficer || initialData.billPayingOfficer,
            purchasingAuthority: savedEdit.purchasingAuthority || initialData.purchasingAuthority,
            description: savedEdit.description || initialData.description,
            specNo: savedEdit.specNo || initialData.specNo,
            qapNo: savedEdit.qapNo || initialData.qapNo,
            chpClause: savedEdit.chpClause || initialData.chpClause,
            visitsNo: savedEdit.visitsNo || initialData.visitsNo,
            callDate: initialData.callDate || savedEdit.callDate || savedEdit.dateOfCall,
            drgNo: savedEdit.drawingNo || initialData.drgNo,
            manufacturer: savedEdit.manufacturer || initialData.manufacturer,
          };
        }
      } catch (err) {
        console.error("Error fetching saved edits on cancel:", err);
      }
    }

    if (isNewIc) {
      initialData.bookNo = '';
      initialData.setNo = '';
      initialData.icType = 'old';
    }

    if (dataToPass?.region) {
      initialData.region = dataToPass.region;
    }

    setEditableData(initialData);
    setNotification({ open: true, message: "Edited changes cancelled.", severity: 'info' });
  };

  return (
    <Box sx={{ padding: 3 }}>
      <div className="no-print" style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
        <Button
          variant="outlined"
          onClick={onBack}
          sx={{
            backgroundColor: '#ffffff',
            color: '#334155',
            borderColor: '#cbd5e1',
            fontWeight: 700,
            fontSize: '0.8125rem',
            px: 2.5,
            py: 0.75,
            borderRadius: '6px',
            boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
            textTransform: 'none',
            '&:hover': {
              backgroundColor: '#f8fafc',
              borderColor: '#94a3b8',
              color: '#0f172a',
            }
          }}
        >
          ← Back
        </Button>
        <div style={{ display: "flex", gap: 8 }}>
          <Button
            variant="outlined" 
            color="primary" 
            size="small" 
            onClick={isEditing ? handleSaveChanges : () => setIsEditing(true)}
            disabled={isESigning}
          >
            {isEditing ? "Save Changes" : "Edit Certificate"}
          </Button>
          <Button
              variant="outlined"
              color="secondary"
              size="small"
              onClick={() => setShowPhotoModal(true)}
              disabled={isESigning}
              title="One inspection image per IC, printed on the next page; saved with Save Changes"
            >
              📷 {icPhoto || pendingPhoto ? 'Change Image' : 'Upload Image'}
            </Button>
          {isEditing && (
            <Button
              variant="outlined"
              color="error"
              size="small"
              onClick={handleCancelChanges}
              disabled={isESigning}
            >
              Cancel Changes
            </Button>
          )}
          <Button 
            variant="contained" 
            color="success" 
            size="small" 
            onClick={handleESign} 
            disabled={isESigning || isEditing || !icPhoto}
            title={!icPhoto ? 'Upload the inspection image (Edit Certificate → Upload Image → Save Changes) before E-Signing' : ''}
            startIcon={isESigning ? <CircularProgress size={20} color="inherit" /> : null}
          >
            {isESigning ? "SIGNING..." : "✒ E SIGN"}
          </Button>
          <Button 
            variant="contained" 
            color="primary" 
            size="small" 
            onClick={handleExport} 
            disabled={isESigning || isEditing}
          >
            Export PDF
          </Button>
        </div>
      </div>

      <div className="certificate-print-wrapper" ref={printAreaRef}>
        {rmIcPages.map((pageQty, idx) => (
          <div className="certificate-page" key={idx} style={idx > 0 ? { marginTop: '24px' } : undefined}>
            <ErcRmIC
              data={rmIcPages.length > 1
                ? { ...dataToPass, clearedQtyDisplay: pageQty, pageLabel: `Page ${idx + 1} of ${rmIcPages.length}`, continuationSheets: idx }
                : { ...dataToPass, continuationSheets: 0 }}
              // fields are edited once on page 1; other pages show the same values read-only
              isEditing={idx === 0 ? isEditing : false}
              isBusy={isESigning}
              onChange={handleDataChange}
              onArrayChange={handleArrayDataChange}
              onVerifyBookSet={handleVerifyBookSet}
              bookSetValidation={bookSetValidation}
            />
          </div>
        ))}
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

      <Snackbar
        open={notification.open}
        autoHideDuration={6000}
        onClose={handleCloseNotification}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Alert onClose={handleCloseNotification} severity={notification.severity} variant="filled">
          {notification.message}
        </Alert>
      </Snackbar>

      {/* Book Number Warning & Acknowledgment Modal */}
      {bookWarningModal.show && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 100000,
          animation: 'fadeIn 0.2s ease-out'
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '20px',
            padding: '28px 32px',
            maxWidth: '460px',
            width: '90%',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            textAlign: 'center',
            border: '1px solid #fef08a'
          }}>
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              background: '#fefce8',
              border: '2px solid #fef08a',
              color: '#ca8a04',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '28px',
              margin: '0 auto 16px'
            }}>
              ⚠️
            </div>
            
            <h3 style={{ fontSize: '18px', fontWeight: '800', color: '#854d0e', marginBottom: '8px' }}>
              Book Number Notice
            </h3>
            
            <p style={{ fontSize: '14px', color: '#475569', lineHeight: '1.5', marginBottom: '24px', fontWeight: '500' }}>
              Book Number is generally of 4 characters. Please ensure that the correct Book Number has been entered.
            </p>
            
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                onClick={() => setBookWarningModal({ show: false, onProceed: null })}
                style={{
                  flex: 1,
                  padding: '12px 18px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#475569',
                  fontWeight: '700',
                  fontSize: '13.5px',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                Check Again
              </button>
              
              <button
                onClick={() => {
                  const proceedFn = bookWarningModal.onProceed;
                  setBookWarningModal({ show: false, onProceed: null });
                  if (proceedFn) proceedFn();
                }}
                style={{
                  flex: 1,
                  padding: '12px 18px',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#2563eb',
                  color: '#ffffff',
                  fontWeight: '800',
                  fontSize: '13.5px',
                  cursor: 'pointer',
                  boxShadow: '0 4px 10px rgba(37, 99, 235, 0.25)',
                  transition: 'all 0.2s'
                }}
              >
                Acknowledge &amp; Proceed
              </button>
            </div>
          </div>
        </div>
      )}
    </Box>
  );
}
