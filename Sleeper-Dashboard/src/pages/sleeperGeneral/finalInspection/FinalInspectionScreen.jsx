import React, { useState, useEffect } from 'react';
import './FinalInspectionScreen.css';
import { apiService } from '../../../services/api';
import { getStoredUser } from '../../../services/authService';
import ModernSearchableSelect from '../../../components/common/ModernSearchableSelect';
import CallCancellationModal from '../../../components/CallCancellationModal';
import ImageCaptureComponent from '../../../components/ImageCaptureComponent';
import CallResultDispatchModal from '../../../components/CallResultDispatchModal';
import PauseInspectionModal from '../../../components/PauseInspectionModal';
import { createPortal } from 'react-dom';
import IECalibrationView from '../../../features/calibration/IECalibrationView';
import { getQtyUomRule, roundQty, parseQty, computeAcceptedQty, sanitizeQtyInput } from '../../../utils/uomQuantity';
import { getCaseRioMismatch, formatCaseRioError, CaseRioBanner } from '../../../utils/caseRioCheck';
import Notification from '../../../components/Notification';
import { photosMissingRemark } from '../../../components/PhotoRemarkInput';

const PoVerificationSkeleton = ({ onBack }) => (
    <div className="verification-modal-page skeleton-screen-wrapper">
        <div className="verification-card-modern skeleton-card-box" style={{ width: '92%', maxWidth: '1200px', margin: '30px auto' }}>
            <div className="verification-header-modern" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid #e2e8f0' }}>
                <div className="skeleton-line" style={{ width: '320px', height: '26px', borderRadius: '6px' }} />
                <div className="skeleton-line" style={{ width: '120px', height: '26px', borderRadius: '20px' }} />
            </div>
            <div style={{ padding: '16px' }}>
                <div className="skeleton-line" style={{ height: '52px', borderRadius: '8px', marginBottom: '16px' }} />
                <div className="skeleton-grid-2col" style={{ marginBottom: '14px' }}>
                    <div className="skeleton-line" style={{ height: '42px', borderRadius: '6px' }} />
                    <div className="skeleton-line" style={{ height: '42px', borderRadius: '6px' }} />
                    <div className="skeleton-line" style={{ height: '42px', borderRadius: '6px' }} />
                    <div className="skeleton-line" style={{ height: '42px', borderRadius: '6px' }} />
                </div>
                <div className="skeleton-line" style={{ height: '52px', borderRadius: '8px', marginBottom: '16px' }} />
            </div>
            <div className="verification-footer sticky" style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 16px', borderTop: '1px solid #e2e8f0' }}>
                <div className="skeleton-line" style={{ width: '180px', height: '40px', borderRadius: '8px' }} />
                <div className="skeleton-line" style={{ width: '180px', height: '40px', borderRadius: '8px' }} />
            </div>
        </div>
    </div>
);

const FinalInspectionSkeleton = ({ onBack }) => (
    <div className="inspection-screen skeleton-screen-wrapper">
        <header className="inspection-header skeleton-header">
            <div className="header-left" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <button className="back-icon-btn" onClick={onBack} title="Back to Dashboard">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="m15 18-6-6 6-6" /></svg>
                </button>
                <div className="skeleton-line" style={{ width: '220px', height: '28px', borderRadius: '8px' }} />
                <div className="skeleton-capsules-row">
                    <div className="skeleton-line" style={{ width: '140px', height: '26px', borderRadius: '20px' }} />
                    <div className="skeleton-line" style={{ width: '100px', height: '26px', borderRadius: '20px' }} />
                    <div className="skeleton-line" style={{ width: '130px', height: '26px', borderRadius: '20px' }} />
                </div>
            </div>
        </header>

        <main className="inspection-content" style={{ padding: '16px' }}>
            {/* Section 1 Skeleton */}
            <section className="section skeleton-card-box">
                <div className="skeleton-line" style={{ width: '280px', height: '24px', marginBottom: '16px', borderRadius: '6px' }} />
                <div className="skeleton-grid-2col">
                    <div className="skeleton-line" style={{ height: '36px', borderRadius: '6px' }} />
                    <div className="skeleton-line" style={{ height: '36px', borderRadius: '6px' }} />
                    <div className="skeleton-line" style={{ height: '36px', borderRadius: '6px' }} />
                    <div className="skeleton-line" style={{ height: '36px', borderRadius: '6px' }} />
                </div>
            </section>

            {/* Section 2 Skeleton */}
            <section className="section skeleton-card-box">
                <div className="skeleton-title-between">
                    <div className="skeleton-line" style={{ width: '320px', height: '24px', borderRadius: '6px' }} />
                    <div className="skeleton-line" style={{ width: '140px', height: '26px', borderRadius: '20px' }} />
                </div>
                <div style={{ marginTop: '16px' }}>
                    <div className="skeleton-line" style={{ height: '42px', borderRadius: '6px', marginBottom: '10px' }} />
                    {[1, 2, 3, 4].map(idx => (
                        <div key={idx} className="skeleton-line" style={{ height: '46px', borderRadius: '6px', marginBottom: '8px' }} />
                    ))}
                </div>
            </section>

            {/* Section 3 Skeleton */}
            <section className="section skeleton-card-box">
                <div className="skeleton-line" style={{ width: '300px', height: '24px', marginBottom: '16px', borderRadius: '6px' }} />
                <div className="skeleton-grid-2col">
                    <div className="skeleton-line" style={{ height: '110px', borderRadius: '12px' }} />
                    <div className="skeleton-line" style={{ height: '110px', borderRadius: '12px' }} />
                </div>
            </section>

            {/* Section 4 Skeleton */}
            <section className="section skeleton-card-box">
                <div className="skeleton-line" style={{ width: '280px', height: '24px', marginBottom: '16px', borderRadius: '6px' }} />
                <div className="skeleton-kpi-grid">
                    {[1, 2, 3, 4, 5].map(idx => (
                        <div key={idx} className="skeleton-line" style={{ height: '75px', borderRadius: '10px' }} />
                    ))}
                </div>
                <div style={{ display: 'flex', gap: '14px', marginTop: '14px' }}>
                    {[1, 2, 3].map(idx => (
                        <div key={idx} className="skeleton-line" style={{ flex: 1, height: '44px', borderRadius: '10px' }} />
                    ))}
                </div>
            </section>
        </main>
    </div>
);

const FinalInspectionScreen = ({ call, onBack }) => {
    const isVerificationMode = call?.jobStatus !== 'PO_VERIFICATION' && call?.jobStatus !== 'INSPECTION';
    const [step, setStep] = useState(isVerificationMode ? 'po-verification' : 'inspection-form');
    const [poVerified, setPoVerified] = useState(false);
    const [isLoadingData, setIsLoadingData] = useState(true);
    const [showCancelModal, setShowCancelModal] = useState(false);
    const [showCallResultModal, setShowCallResultModal] = useState(false);
    const [showPauseModal, setShowPauseModal] = useState(false);
    const [showCalibration, setShowCalibration] = useState(false);

    useEffect(() => {
        // Handle Resuming from Pause or previously initiated steps
        if (call?.jobStatus === 'PAUSED' || call?.jobStatus === 'pause' || call?.jobStatus === 'PO_VERIFICATION') {
            setStep('inspection-form');
            setPoVerified(true);
            setSectionAStatus('approved');
            setSectionBStatus('approved');
        }
    }, [call]);

    // Batch and Sleeper Data
    const [batches, setBatches] = useState([]);
    const [capturedImages, setCapturedImages] = useState([]);
    const [photoRemarkNotice, setPhotoRemarkNotice] = useState(''); // toast when a photo has no remark

    const [expandedBatches, setExpandedBatches] = useState({});
    const [activeAction, setActiveAction] = useState(null); // 'rejection' or 'et'

    const [rejectionEntry, setRejectionEntry] = useState({ batchNo: '', sleeperNo: '', reason: '' });
    const [etEntry, setEtEntry] = useState({ batchNo: '', sleeperNo: '', reason: '' });

    // Set Quantity State for Set/Turnout Sleepers
    const [offeredSetsQty, setOfferedSetsQty] = useState(0);
    const [rejectedSetsQty, setRejectedSetsQty] = useState(0);
    // Raw text of the Rejected input, so a partly typed decimal (e.g. "2.") is not wiped while typing.
    const [rejectedQtyInput, setRejectedQtyInput] = useState('');
    const restoreRejectedQty = (value) => {
        const n = Number(value) || 0;
        setRejectedSetsQty(n);
        setRejectedQtyInput(n === 0 ? '' : String(n));
    };

    // Verification Form State
    const [poForm, setPoForm] = useState({
        poNo: '',
        poDate: '',
        poQty: '',
        vendorName: '',
        maNo: 'N/A',
        maDate: 'N/A',
        purchasingAuthority: '',
        billPayingOfficer: ''
    });

    const [icForm, setIcForm] = useState({
        callNo: call?.requestId || '',
        callDate: '',
        desiredDate: '',
        rlyPoSr: '',
        itemDesc: '',
        productType: 'Sleeper',
        ercType: 'PSC Sleeper',
        poSrQty: '',
        consignee: '',
        origDp: '',
        extDp: '',
        origDpStart: '',
        stage: 'Final',
        callQty: '',
        qtyUnit: 'Nos',
        place: '',
        processIc: '',
        remarks: ''
    });

    const verificationLoadedRef = React.useRef(null);

    const isSetUom = (() => {
        // A UOM configured in QTY_UOM_RULES (e.g. RMT / Mtr) is a measured quantity, never a Set call,
        // even when the sleeper type or description contains a Set/Turnout keyword.
        // summaryData is declared further down (useState below), so it must not be read here.
        if (getQtyUomRule(
            icForm?.qtyUnit,
            call?.uom,
            call?.unit,
            call?.callUnit
        )) {
            return false;
        }

        const uomStr = String(
            icForm?.qtyUnit ||
            summaryData?.uom ||
            summaryData?.unit ||
            call?.uom ||
            call?.unit ||
            call?.callUnit ||
            ''
        ).trim().toLowerCase();

        // The call's own UOM decides: a call raised in Nos is never a Set call, even for a
        // turnout / PnC sleeper type. The type keywords are used only when no UOM is known.
        if (uomStr) return uomStr.includes('set');

        const sleeperTypeStr = String(
            icForm?.ercType ||
            summaryData?.sleeperType ||
            call?.sleeperType ||
            call?.itemDesc ||
            summaryData?.itemDescription ||
            ''
        ).toLowerCase();

        return uomStr.includes('set') ||
               sleeperTypeStr.includes('pnc') ||
               sleeperTypeStr.includes('turnout') ||
               sleeperTypeStr.includes('set') ||
               sleeperTypeStr.includes('rt-8838') ||
               sleeperTypeStr.includes('rt-6068') ||
               sleeperTypeStr.includes('rt-9790') ||
               sleeperTypeStr.includes('rt-4218') ||
               sleeperTypeStr.includes('rt-4865') ||
               sleeperTypeStr.includes('points') ||
               sleeperTypeStr.includes('crossing') ||
               sleeperTypeStr.includes('derail') ||
               sleeperTypeStr.includes('switch');
    })();

    const getEffectiveUom = (sec1, sec2, summary, call) => {
        if (sec1?.uom && String(sec1.uom).trim()) return String(sec1.uom).trim();
        if (sec2?.poSrQtyUnit && String(sec2.poSrQtyUnit).trim()) {
            const parts = String(sec2.poSrQtyUnit).trim().split(/\s+/);
            if (parts.length > 1) return parts.slice(1).join(' ');
        }
        if (summary?.uom && String(summary.uom).trim()) return String(summary.uom).trim();
        if (summary?.unit && String(summary.unit).trim()) return String(summary.unit).trim();
        if (call?.uom && String(call.uom).trim()) return String(call.uom).trim();
        if (call?.unit && String(call.unit).trim()) return String(call.unit).trim();
        return 'Nos';
    };

    useEffect(() => {
        const callReqId = call?.requestId;
        if (!callReqId || verificationLoadedRef.current === callReqId) return;
        verificationLoadedRef.current = callReqId;

        const loadInitialVerificationDetails = async () => {
            try {
                setIsLoadingData(true);
                const [sec1Res, sec2Res, summaryRes] = await Promise.allSettled([
                    apiService.getSection1Details(callReqId),
                    apiService.getSection2Details(callReqId),
                    apiService.getInspectionCallSummary(callReqId)
                ]);

                const sec1 = sec1Res.status === 'fulfilled' ? sec1Res.value?.responseData : null;
                const sec2 = sec2Res.status === 'fulfilled' ? sec2Res.value?.responseData : null;
                const summary = summaryRes.status === 'fulfilled' ? summaryRes.value?.responseData : null;
                const currentUom = getEffectiveUom(sec1, sec2, summary, call);

                if (sec1) {
                    setPoForm({
                        poNo: sec1.rlyPoNo || summary?.poNo || callReqId,
                        poDate: sec1.poDate ? sec1.poDate.split('T')[0] : '',
                        poQty: (sec1.poQty != null && sec1.poQty !== '') ? `${sec1.poQty} ${currentUom}` : (summary?.qtyOfferedNow ? `${summary.qtyOfferedNow} ${currentUom}` : ''),
                        vendorName: sec1.vendorName || call?.vendorCode || '',
                        maNo: sec1.maNo || 'N/A',
                        maDate: sec1.maDate ? sec1.maDate.split('T')[0] : 'N/A',
                        purchasingAuthority: sec1.purchasingAuthority || '',
                        billPayingOfficer: (sec1.billPayingOfficer && sec1.billPayingOfficer !== '-') ? sec1.billPayingOfficer : (summary?.billPayingOfficer || summary?.billPayOffDesc || '')
                    });
                    setSectionAStatus('approved');
                    setIsSectionBVisible(true);
                    setSectionBExpanded(true);
                    setSectionAExpanded(false);
                } else if (summary) {
                    setPoForm(prev => ({
                        ...prev,
                        poNo: summary.poNo || callReqId,
                        poDate: summary.callDate || '',
                        poQty: summary.qtyOfferedNow ? `${summary.qtyOfferedNow} ${currentUom}` : '',
                        vendorName: call?.vendorCode || '',
                        billPayingOfficer: summary.billPayingOfficer || summary.billPayOffDesc || ''
                    }));
                }

                if (sec2) {
                    setIcForm({
                        callNo: sec2.inspectionCallNo || callReqId,
                        callDate: sec2.inspectionCallDate ? sec2.inspectionCallDate.split('T')[0] : '',
                        desiredDate: sec2.inspectionDesiredDate ? sec2.inspectionDesiredDate.split('T')[0] : (summary?.desiredInspectionDate || ''),
                        rlyPoSr: sec2.rlyPoSr || (summary?.rlyPoNo ? `${summary.rlyPoNo}/001` : ''),
                        itemDesc: sec2.itemDesc || (summary?.itemDescription || ''),
                        productType: sec2.productType || 'Sleeper',
                        ercType: sec2.typeOfErc || summary?.sleeperType || 'PSC Sleeper',
                        poSrQty: sec2.poSrQtyUnit || (summary?.poQty ? `${summary.poQty} ${currentUom}` : ''),
                        consignee: sec2.consignee || (summary?.consignee || ''),
                        origDp: sec2.origDp ? sec2.origDp.split('T')[0] : (summary?.deliveryDate ? summary.deliveryDate.split('T')[0] : ''),
                        extDp: sec2.extDp ? sec2.extDp.split('T')[0] : (summary?.extendedDeliveryDate ? summary.extendedDeliveryDate.split('T')[0] : ''),
                        origDpStart: sec2.origDpStart ? sec2.origDpStart.split('T')[0] : '',
                        stage: sec2.stageOfInspection || 'Final',
                        callQty: sec2.callQtyMt ? String(sec2.callQtyMt) : (summary?.qtyOfferedNow ? String(summary.qtyOfferedNow) : ''),
                        qtyUnit: currentUom,
                        place: sec2.placeOfInspection || (summary?.placeOfInspection || ''),
                        processIc: sec2.processIcNumbers || '',
                        remarks: sec2.remarks || ''
                    });
                    setSectionBStatus('approved');
                } else if (summary) {
                    setIcForm(prev => ({
                        ...prev,
                        callNo: callReqId,
                        callDate: summary.callDate ? summary.callDate.split('T')[0] : '',
                        desiredDate: summary.desiredInspectionDate ? summary.desiredInspectionDate.split('T')[0] : '',
                        rlyPoSr: summary.rlyPoNo ? `${summary.rlyPoNo}/001` : '',
                        itemDesc: summary.itemDescription || '',
                        productType: 'Sleeper',
                        ercType: summary.sleeperType || 'PSC Sleeper',
                        poSrQty: summary.poQty ? `${summary.poQty} ${currentUom}` : '',
                        consignee: summary.consignee || '',
                        origDp: summary.deliveryDate ? summary.deliveryDate.split('T')[0] : '',
                        extDp: summary.extendedDeliveryDate ? summary.extendedDeliveryDate.split('T')[0] : '',
                        stage: 'Final',
                        callQty: summary.qtyOfferedNow ? String(summary.qtyOfferedNow) : '',
                        qtyUnit: currentUom,
                        place: summary.placeOfInspection || ''
                    }));
                }
                // For Set UoM the vendor's call total_offered is the offered SETS — it must win over
                // header/summary values (which can hold a stale set count, e.g. 1 instead of 18).
                // The same applies to UOMs in QTY_UOM_RULES (e.g. RMT), whose offered qty can be fractional.
                const loadedQtyRule = isSetUom ? null : getQtyUomRule(sec1?.uom, currentUom, call?.uom, call?.unit, call?.callUnit);
                const isManualQtyCall = isSetUom || !!loadedQtyRule;
                const initialVendorSets = Number(
                    (isManualQtyCall && Number(call?.totalOffered ?? call?.offeredQty) > 0 ? Number(call?.totalOffered ?? call?.offeredQty) : null) ||
                    sec2?.callQtyMt ||
                    summary?.qtyOfferedNow ||
                    call?.totalOffered ||
                    (isSetUom && call?.offeredSetsQuantity ? call.offeredSetsQuantity : null) ||
                    call?.qtyOffered ||
                    call?.offeredQty ||
                    call?.qty ||
                    0
                ) || 0;
                if (initialVendorSets > 0) {
                    setOfferedSetsQty(loadedQtyRule ? roundQty(initialVendorSets, loadedQtyRule.decimals) : initialVendorSets);
                }
            } catch (err) {
                console.error("Error loading verification details:", err);
            } finally {
                setIsLoadingData(false);
            }
        };

        loadInitialVerificationDetails();
    }, [call?.requestId]);

    const [sectionAStatus, setSectionAStatus] = useState(null); // 'approved' or 'rejected'
    const [sectionBStatus, setSectionBStatus] = useState(null); // 'approved' or 'rejected'

    const [sectionAExpanded, setSectionAExpanded] = useState(true);
    const [sectionBExpanded, setSectionBExpanded] = useState(false);

    const [isSectionBVisible, setIsSectionBVisible] = useState(false);
    const [summaryData, setSummaryData] = useState(null);
    const [batchDetails, setBatchDetails] = useState([]);

    // UOMs configured in QTY_UOM_RULES (e.g. RMT): IE enters Rejected manually (fractions allowed),
    // Offered is auto-fetched from the call and Accepted = Offered - Rejected. Set/Turnout keeps its own rule.
    // Declared after summaryData (it reads summaryData).
    const qtyUomRule = isSetUom ? null : getQtyUomRule(
        icForm?.qtyUnit,
        summaryData?.uom,
        summaryData?.unit,
        call?.uom,
        call?.unit,
        call?.callUnit
    );
    const isManualQtyUom = isSetUom || !!qtyUomRule;
    const qtyDecimals = qtyUomRule?.decimals ?? 0;
    const qtyUnitLabel = qtyUomRule?.label ?? 'Sets';
    const acceptedSetsQty = computeAcceptedQty(offeredSetsQty, rejectedSetsQty, qtyDecimals);

    const [isSavingSectionA, setIsSavingSectionA] = useState(false);
    const [isSavingSectionB, setIsSavingSectionB] = useState(false);
    const [isVerifyingPo, setIsVerifyingPo] = useState(false);
    const isVerificationBusy = isSavingSectionA || isSavingSectionB || isVerifyingPo;

    const formatDateISO = (dateStr) => {
        if (!dateStr || dateStr === 'N/A' || dateStr === 'null' || dateStr === 'undefined') return null;
        const datePart = String(dateStr).split('T')[0].trim();
        if (!datePart || datePart === 'null' || datePart === 'undefined' || datePart === 'N/A') return null;
        const parts = datePart.split(/[-/]/);
        if (parts.length === 3) {
            if (parts[0].length === 4) {
                return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
            }
            return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
        return datePart;
    };

    const toDateTimeISO = (dateStr) => {
        const iso = formatDateISO(dateStr);
        return iso ? `${iso}T00:00:00` : null;
    };

    const formatDateDMY = (dateStr) => {
        if (!dateStr || dateStr === 'N/A' || dateStr === 'null' || dateStr === 'undefined') return null;
        const datePart = String(dateStr).split('T')[0].trim();
        if (!datePart || datePart === 'null' || datePart === 'undefined') return null;
        const parts = datePart.split(/[-/]/);
        if (parts.length === 3) {
            if (parts[0].length === 4) {
                return `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[0]}`;
            }
            return `${parts[0].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[2]}`;
        }
        return datePart;
    };

    const handleSectionAOk = async () => {
        if (isVerificationBusy) return;
        setIsSavingSectionA(true);
        try {
            const user = getStoredUser();
            const payload = {
                callNo: call.requestId || icForm.callNo,
                rlyPoNo: poForm.poNo,
                poDate: toDateTimeISO(poForm.poDate),
                poQty: parseQty(poForm.poQty),
                vendorName: poForm.vendorName,
                maNo: (!poForm.maNo || poForm.maNo === 'N/A') ? '' : poForm.maNo,
                maDate: formatDateISO(poForm.maDate),
                purchasingAuthority: poForm.purchasingAuthority,
                billPayingOfficer: poForm.billPayingOfficer,
                plantId: call.plantId || "",
                vendorCode: call.vendorCode || "",
                shift: "A",
                createdBy: Number(user?.userId || 0)
            };

            await apiService.saveSection1(payload);
            setSectionAStatus('approved');
            setIsSectionBVisible(true);
            setSectionBExpanded(true);
            setSectionAExpanded(false);
        } catch (error) {
            console.error("Error saving Section 1:", error);
            alert("Failed to save Section 1: " + error.message);
        } finally {
            setIsSavingSectionA(false);
        }
    };

    const handleSectionBOk = async () => {
        if (isVerificationBusy) return;
        setIsSavingSectionB(true);
        try {
            const user = getStoredUser();
            const payload = {
                callNo: call.requestId || icForm.callNo,
                inspectionCallDate: toDateTimeISO(icForm.callDate),
                inspectionDesiredDate: formatDateISO(icForm.desiredDate),
                rlyPoSr: icForm.rlyPoSr,
                itemDesc: icForm.itemDesc,
                productType: icForm.productType,
                typeOfErc: icForm.ercType,
                poSrQtyUnit: icForm.poSrQty,
                consignee: icForm.consignee,
                origDp: toDateTimeISO(icForm.origDp),
                extDp: toDateTimeISO(icForm.extDp),
                origDpStart: formatDateISO(icForm.origDpStart),
                stageOfInspection: icForm.stage,
                callQtyMt: parseQty(icForm.callQty),
                placeOfInspection: icForm.place,
                processIcNumbers: icForm.processIc,
                remarks: icForm.remarks,
                plantId: call.plantId || "",
                vendorCode: call.vendorCode || "",
                shift: "A",
                createdBy: Number(user?.userId || 0)
            };

            await apiService.saveSection2(payload);
            setSectionBStatus('approved');
        } catch (error) {
            console.error("Error saving Section 2:", error);
            alert("Failed to save Section 2: " + error.message);
        } finally {
            setIsSavingSectionB(false);
        }
    };

    const handlePoVerify = async () => {
        const rioMismatch = getCaseRioMismatch(call);
        if (rioMismatch) {
            alert(formatCaseRioError(rioMismatch));
            return;
        }
        if (isVerificationBusy) return;
        setIsVerifyingPo(true);
        try {
            const user = getStoredUser();
            // Call the workflow API to transition to the next state
            const payload = {
                workflowTransitionId: call.workflowTransitionId,
                moduleId: call.moduleId || 0,
                requestId: call.requestId,
                action: 'PO_VERIFICATION',
                remarks: "PO details verified",
                actionBy: Number(user?.userId || 0)
            };

            await apiService.performTransitionAction(payload);

            setPoVerified(true);
            setStep('inspection-form');
        } catch (error) {
            console.error("Error during PO Verification transition:", error);
            // Even if it fails, we proceed to allow the user to work
            setPoVerified(true);
            setStep('inspection-form');
        } finally {
            setIsVerifyingPo(false);
        }
    };

    const [activeActionLoading, setActiveActionLoading] = useState(null); // 'draft' | 'pause' | 'cancel' | 'finish' | null
    const isProcessing = Boolean(activeActionLoading);
    const hasLoadedRef = React.useRef(false);
    // True once fetchInspectionData has restored the local draft. Until then the auto-save must not run,
    // otherwise it overwrites the saved draft (e.g. the entered Rejected Qty) with the initial empty values.
    const draftRestoredRef = React.useRef(false);

    useEffect(() => {
        const fetchInspectionData = async () => {
            const callNo = call?.requestId || call?.callNo || call?.id;
            if (!callNo || (step !== 'inspection-form' && !poVerified)) return;
            if (hasLoadedRef.current) return; // Prevent duplicate refetches

            console.log(`[Inspection Data] Initializing data for ${callNo}...`);
            hasLoadedRef.current = true;
            setIsLoadingData(true);

            try {
                // Fetch verified Section 1 and Section 2 metadata unconditionally to guarantee PO & Vendor fields are never N/A
                const [sec1Res, sec2Res] = await Promise.allSettled([
                    apiService.getSection1Details(callNo),
                    apiService.getSection2Details(callNo)
                ]);
                const sec1 = sec1Res.status === 'fulfilled' ? sec1Res.value?.responseData : null;
                const sec2 = sec2Res.status === 'fulfilled' ? sec2Res.value?.responseData : null;
                const currentUom = getEffectiveUom(sec1, sec2, summaryData, call);

                if (sec1) {
                    setPoForm(prev => ({
                        ...prev,
                        poNo: sec1.rlyPoNo || prev.poNo || callNo,
                        poDate: sec1.poDate ? sec1.poDate.split('T')[0] : prev.poDate,
                        poQty: (sec1.poQty != null && sec1.poQty !== '') ? `${sec1.poQty} ${currentUom}` : prev.poQty,
                        vendorName: sec1.vendorName || prev.vendorName,
                        maNo: sec1.maNo || prev.maNo || 'N/A',
                        maDate: sec1.maDate ? sec1.maDate.split('T')[0] : (prev.maDate || 'N/A'),
                        purchasingAuthority: sec1.purchasingAuthority || prev.purchasingAuthority,
                        billPayingOfficer: (sec1.billPayingOfficer && sec1.billPayingOfficer !== '-') ? sec1.billPayingOfficer : prev.billPayingOfficer
                    }));
                }

                // 1. Fetch Master Batches from backend
                let masterBatches = [];
                try {
                    const batchResp = await apiService.getBatchWiseDetails(callNo);
                    if (batchResp && batchResp.responseData && Array.isArray(batchResp.responseData)) {
                        const currentType = call?.sleeperType || summaryData?.sleeperType || '';
                        masterBatches = batchResp.responseData.map(b => sanitizeBatchSleepers({
                            batchNo: b.batchNo,
                            dateCasted: b.castingDate,
                            qtyCasted: b.totalSleepersCasted || 0,
                            offeredPrev: 0,
                            offeredNow: b.offeredNow || 0,
                            passed: b.passed || 0,
                            rejected: b.rejected || 0,
                            unoffered: b.unoffered || 0,
                            sleepers: [...(b.acceptedSleepers || []), ...(b.rejectedSleepers || [])].filter(s => Boolean(s) && String(s).trim() !== '0'),
                            acceptedSleepers: (b.acceptedSleepers || []).map(s => typeof s === 'string' ? s : (s?.sleeperCode || '')).filter(s => Boolean(s) && String(s).trim() !== '0'),
                            rejectedSleepers: (b.rejectedSleepers || []).map(s => ({
                                sleeperCode: typeof s === 'string' ? s : (s?.sleeperCode || s?.sleeperNo || ''),
                                reason: (typeof s === 'object' && s?.reason) ? s.reason : 'Rejected',
                                type: (typeof s === 'object' && s?.type) ? s.type : 'Main IE Rejection'
                            })).filter(s => Boolean(s.sleeperCode) && String(s.sleeperCode).trim() !== '0'),
                            etSleepers: (b.etSleepers || []).map(s => ({
                                sleeperCode: typeof s === 'string' ? s : (s?.sleeperCode || s?.sleeperNo || ''),
                                reason: (typeof s === 'object' && s?.reason) ? s.reason : 'Epoxy Treatment'
                            })).filter(s => Boolean(s.sleeperCode) && String(s.sleeperCode).trim() !== '0'),
                            mfTestedSleepers: (b.mfSleepers || b.mfTestedSleepers || []).map(s => typeof s === 'string' ? s : (s?.sleeperCode || '')).filter(s => Boolean(s) && String(s).trim() !== '0')
                        }, currentType));
                    }
                } catch (err) {
                    console.error("Error fetching master batch details:", err);
                }

                // Enrich masterBatches with call letter details (for ET & MF sleepers) if available
                try {
                    const clResp = await apiService.getCallLetterDetails(callNo);
                    const clBatches = clResp?.responseData?.batchesSelected || clResp?.responseData?.heatDetails || [];
                    if (Array.isArray(clBatches) && clBatches.length > 0) {
                        const clMap = new Map();
                        clBatches.forEach(cb => {
                            const bNum = (cb.batchNo || '').replace(/^batch\s*[-_:]*\s*/i, '').trim();
                            if (bNum) {
                                clMap.set(bNum.toLowerCase(), cb);
                                clMap.set((cb.batchNo || '').trim().toLowerCase(), cb);
                            }
                        });
                        masterBatches = masterBatches.map(mb => {
                            const mbNum = (mb.batchNo || '').replace(/^batch\s*[-_:]*\s*/i, '').trim().toLowerCase();
                            const cb = clMap.get(mbNum) || clMap.get((mb.batchNo || '').trim().toLowerCase());
                            if (cb) {
                                let newEt = mb.etSleepers || [];
                                if ((!newEt || newEt.length === 0) && Array.isArray(cb.etSleepers) && cb.etSleepers.length > 0) {
                                    newEt = cb.etSleepers.map(s => ({
                                        sleeperCode: typeof s === 'string' ? s : (s?.sleeperCode || s?.sleeperNo || ''),
                                        reason: 'Epoxy Treatment'
                                    })).filter(s => Boolean(s.sleeperCode) && String(s.sleeperCode).trim() !== '0');
                                }
                                let newMf = mb.mfTestedSleepers || [];
                                if (!newMf || newMf.length === 0) {
                                    if (Array.isArray(cb.mfSleepers) && cb.mfSleepers.length > 0) {
                                        newMf = cb.mfSleepers.map(s => typeof s === 'string' ? s : (s?.sleeperCode || '')).filter(Boolean);
                                    } else if (cb.mfNo && String(cb.mfNo).trim() && String(cb.mfNo).trim() !== '-') {
                                        newMf = String(cb.mfNo).split(',').map(s => s.trim()).filter(Boolean);
                                    }
                                }
                                return {
                                    ...mb,
                                    etSleepers: newEt,
                                    mfTestedSleepers: newMf
                                };
                            }
                            return mb;
                        });
                    }
                } catch (clErr) {
                    console.log("Optional call letter details enrichment:", clErr);
                }

                // 2. Fetch Saved Header & Batches from Backend
                let savedBackendBatches = [];
                try {
                    const savedHeader = await apiService.getSavedMainIeHeader(callNo);
                    if (savedHeader && savedHeader.responseData) {
                        setSummaryData({
                            ...savedHeader.responseData,
                            poNo: sec1?.rlyPoNo || savedHeader.responseData.rlyPoNo || callNo,
                            poDate: sec1?.poDate ? sec1.poDate.split('T')[0] : savedHeader.responseData.poDate,
                            vendorName: sec1?.vendorName || savedHeader.responseData.vendorName,
                            quantityOnOrder: (sec1?.poQty != null && sec1.poQty !== '') ? `${sec1.poQty} ${currentUom}` : (savedHeader.responseData.poQty ? `${savedHeader.responseData.poQty}` : ''),
                            maNo: sec1?.maNo || savedHeader.responseData.maNo || 'N/A',
                            maDate: sec1?.maDate ? sec1.maDate.split('T')[0] : (savedHeader.responseData.maDate || 'N/A'),
                            totalAccepted: savedHeader.responseData.acceptedQty,
                            totalRejected: savedHeader.responseData.rejectedQty,
                            noOfEtSleepers: savedHeader.responseData.etSleepers,
                            callDate: savedHeader.responseData.callDate,
                            billPayingOfficer: sec1?.billPayingOfficer || savedHeader.responseData.billPayingOfficer,
                            placeOfInspection: sec2?.placeOfInspection || sec1?.vendorName
                        });
                    }
                } catch (err) {
                    console.log("No saved header found on backend.");
                }

                try {
                    const savedBatches = await apiService.getSavedMainIeBatches(callNo);
                    if (savedBatches && savedBatches.responseData && Array.isArray(savedBatches.responseData) && savedBatches.responseData.length > 0) {
                        const currentType = call?.sleeperType || summaryData?.sleeperType || '';
                        savedBackendBatches = savedBatches.responseData.map(b => sanitizeBatchSleepers({
                            batchNo: b.batchNo,
                            dateCasted: b.dateCasted,
                            qtyCasted: b.casted || 0,
                            offeredPrev: b.offeredPrev || 0,
                            offeredNow: b.offeredNow || 0,
                            passed: b.passed || 0,
                            rejected: b.rejected || 0,
                            unoffered: b.unoffered || 0,
                            acceptedSleepers: (b.goodSleepers || []).map(s => typeof s === 'string' ? s : (s?.sleeperCode || '')).filter(s => Boolean(s) && String(s).trim() !== '0'),
                            rejectedSleepers: (b.rejectedSleepers || []).map(s => ({
                                sleeperCode: typeof s === 'string' ? s : (s?.sleeperCode || s?.sleeperNo || ''),
                                reason: (typeof s === 'object' && s?.reason) ? s.reason : 'Rejected',
                                type: (typeof s === 'object' && s?.type) ? s.type : 'Main IE Rejection'
                            })).filter(s => Boolean(s.sleeperCode) && String(s.sleeperCode).trim() !== '0'),
                            etSleepers: (b.etSleepers || []).map(s => ({
                                sleeperCode: typeof s === 'string' ? s : (s?.sleeperCode || s?.sleeperNo || ''),
                                reason: (typeof s === 'object' && s?.reason) ? s.reason : 'Epoxy Treatment'
                            })).filter(s => Boolean(s.sleeperCode) && String(s.sleeperCode).trim() !== '0'),
                            mfTestedSleepers: (b.mfSleepers || b.mfTestedSleepers || []).map(s => typeof s === 'string' ? s : (s?.sleeperCode || '')).filter(s => Boolean(s) && String(s).trim() !== '0'),
                            sleepers: [
                                ...(b.goodSleepers || []).map(s => typeof s === 'string' ? s : (s?.sleeperCode || '')).filter(s => Boolean(s) && String(s).trim() !== '0'),
                                ...(b.rejectedSleepers || []).map(s => typeof s === 'string' ? s : (s?.sleeperCode || '')).filter(s => Boolean(s) && String(s).trim() !== '0')
                            ]
                        }, currentType));
                    }
                } catch (err) {
                    console.log("No saved batches found on backend.");
                }

                // 3. Check Local Draft
                let draftBatches = [];
                // The draft is cleared on submit, so a draft Rejected Qty is the IE's latest unsaved entry
                let draftHasRejectedQty = false;
                const savedDraft = localStorage.getItem(`inspection_draft_${callNo}`);
                if (savedDraft) {
                    try {
                        const draft = JSON.parse(savedDraft);
                        if (draft.rejectedSetsQty !== undefined && draft.rejectedSetsQty !== null) {
                            restoreRejectedQty(draft.rejectedSetsQty);
                            draftHasRejectedQty = true;
                        }
                        if (draft && Array.isArray(draft.batches) && draft.batches.length > 0) {
                            const currentType = draft.summaryData?.sleeperType || call?.sleeperType || '';
                            draftBatches = draft.batches.map(b => sanitizeBatchSleepers(b, currentType));
                            if (draft.summaryData) {
                                setSummaryData(prev => ({
                                    ...(prev || {}),
                                    ...draft.summaryData,
                                    poNo: sec1?.rlyPoNo || draft.summaryData.poNo || callNo,
                                    poDate: sec1?.poDate ? sec1.poDate.split('T')[0] : draft.summaryData.poDate,
                                    vendorName: sec1?.vendorName || draft.summaryData.vendorName,
                                    quantityOnOrder: (sec1?.poQty != null && sec1.poQty !== '') ? `${sec1.poQty} ${currentUom}` : draft.summaryData.quantityOnOrder,
                                    maNo: sec1?.maNo || draft.summaryData.maNo || 'N/A',
                                    maDate: sec1?.maDate ? sec1.maDate.split('T')[0] : (draft.summaryData.maDate || 'N/A'),
                                    billPayingOfficer: sec1?.billPayingOfficer || draft.summaryData.billPayingOfficer,
                                    placeOfInspection: sec2?.placeOfInspection || draft.summaryData.placeOfInspection || sec1?.vendorName
                                }));
                            }
                        }
                    } catch (e) {
                        console.error("Error parsing saved draft:", e);
                    }
                }

                // Fetch saved sleeper final result to restore set quantities if available
                try {
                    const finalResResp = await apiService.getSleeperFinalResult(callNo);
                    const finalResData = finalResResp?.responseData || finalResResp;
                    if (finalResData) {
                        // UOMs in QTY_UOM_RULES (e.g. RMT) are saved in the total_* fields, Set in the *_sets_* fields.
                        const savedQtyRule = isSetUom ? null : getQtyUomRule(sec1?.uom, currentUom, call?.uom, call?.unit, call?.callUnit);
                        const savedOffered = savedQtyRule ? finalResData.totalOfferedQuantity : finalResData.offeredSetsQuantity;
                        const savedRejected = savedQtyRule ? finalResData.totalRejected : finalResData.rejectedSetsQuantity;
                        // Offered sets come from the vendor's call; only fall back to the saved value if the call has none.
                        if (!(Number(call?.totalOffered ?? call?.offeredQty) > 0) && savedOffered != null && Number(savedOffered) > 0) {
                            setOfferedSetsQty(Number(savedOffered));
                        }
                        if (savedRejected != null && !draftHasRejectedQty) {
                            restoreRejectedQty(savedRejected);
                        }
                    }
                } catch (err) {
                    // Optional final result record
                }

                // 4. Merge Saved / Draft Overlay on Master Batches so ALL batches are always present
                const overlayMap = new Map();
                // Priority: draftBatches > savedBackendBatches
                // Batch numbers can repeat (same batch cast on different dates), so key by batch + casting date
                const ovKey = (b) => `${(b.batchNo || '').trim()}|${(b.dateCasted || '').toString().trim()}`;
                const draftKeys = new Set();
                savedBackendBatches.forEach(b => { if (b.batchNo) overlayMap.set(ovKey(b), b); });
                draftBatches.forEach(b => { if (b.batchNo) { overlayMap.set(ovKey(b), b); draftKeys.add(ovKey(b)); } });
                const masterBatchCount = {};
                masterBatches.forEach(mb => { const k = (mb.batchNo || '').trim(); masterBatchCount[k] = (masterBatchCount[k] || 0) + 1; });
                const findOverlay = (mb) => {
                    const key = ovKey(mb);
                    if (overlayMap.has(key)) return { overlay: overlayMap.get(key), fromDraft: draftKeys.has(key) };
                    // Fallback to batch-number-only match, only when that batch number is unique
                    if (masterBatchCount[(mb.batchNo || '').trim()] === 1) {
                        const alt = [...draftBatches, ...savedBackendBatches].reverse().find(o => (o.batchNo || '').trim() === (mb.batchNo || '').trim());
                        if (alt) return { overlay: alt, fromDraft: draftBatches.includes(alt) };
                    }
                    return { overlay: null, fromDraft: false };
                };

                let combinedBatches = [];
                if (masterBatches.length > 0) {
                    combinedBatches = masterBatches.map(mb => {
                        const { overlay, fromDraft } = findOverlay(mb);
                        if (overlay) {
                            // A draft is the user's latest edit and wins; a saved overlay must not hide rejections recorded on the master batch
                            const rejList = fromDraft
                                ? (overlay.rejectedSleepers || [])
                                : [...(overlay.rejectedSleepers || [])];
                            if (!fromDraft) {
                                const have = new Set(rejList.map(r => getSCode(r)));
                                (mb.rejectedSleepers || []).forEach(r => { if (!have.has(getSCode(r))) rejList.push(r); });
                            }
                            const rejCodes = new Set(rejList.map(r => getSCode(r)));
                            // Every sleeper offered in the call is either passed or rejected (offered = passed + rejected).
                            // A saved/draft accepted list must not drop an offered sleeper that was never rejected, so
                            // passed = all offered sleepers (the call's accepted + rejected lists) minus the rejected ones.
                            // Turnout batches can hold the same sleeper number more than once (sleepers of two sets),
                            // so offered entries are not de-duplicated by number, and each rejected sleeper removes ONE
                            // offered entry (matched by sleeperId when both have it, else by number).
                            const offeredList = [...(mb.acceptedSleepers || []), ...(mb.rejectedSleepers || [])]
                                .filter(x => getSCode(x) !== '');
                            const baseList = offeredList.length > 0 ? offeredList : (overlay.acceptedSleepers || []);
                            let finalAccepted = removeOnePerRejected(baseList, rejList);
                            const offeredNow = Math.max(mb.offeredNow || 0, mb.acceptedSleepers.length + (mb.rejectedSleepers || []).length);
                            const overlayEt = (overlay.etSleepers || []).filter(s => getSCode(s) !== '' && getSCode(s) !== '0');
                            const mbEt = (mb.etSleepers || []).filter(s => getSCode(s) !== '' && getSCode(s) !== '0');
                            const pickEt = overlayEt.length > 0 ? overlay.etSleepers : mbEt;

                            const overlayMf = (overlay.mfTestedSleepers || []).filter(s => getSCode(s) !== '' && getSCode(s) !== '0');
                            const mbMf = (mb.mfTestedSleepers || []).filter(s => getSCode(s) !== '' && getSCode(s) !== '0');
                            // A saved/draft MF list can be stale or hold samples of another sleeper type that shared the
                            // batch number, so keep only samples that belong to this call's own sleepers.
                            const ownCodes = new Set([
                                ...finalAccepted, ...rejList, ...(mb.acceptedSleepers || []), ...(mb.rejectedSleepers || [])
                            ].map(x => String(getSCode(x)).trim().toUpperCase()).filter(Boolean));
                            // Same for ET: a saved/draft list can carry ET sleepers of another batch sharing the number
                            const finalEt = ownCodes.size > 0
                                ? pickEt.filter(x => ownCodes.has(String(getSCode(x)).trim().toUpperCase()))
                                : pickEt;
                            const pickMf = overlayMf.length > 0 ? overlay.mfTestedSleepers : mbMf;
                            const finalMf = ownCodes.size > 0
                                ? pickMf.filter(x => ownCodes.has(String(getSCode(x)).trim().toUpperCase()))
                                : pickMf;

                            return {
                                ...mb,
                                ...overlay,
                                qtyCasted: mb.qtyCasted || overlay.qtyCasted,
                                dateCasted: mb.dateCasted || overlay.dateCasted,
                                offeredNow: offeredNow,
                                passed: finalAccepted.length,
                                rejected: rejList.length,
                                unoffered: Math.max(0, (mb.qtyCasted || 0) - offeredNow),
                                acceptedSleepers: finalAccepted,
                                rejectedSleepers: rejList,
                                etSleepers: finalEt,
                                mfTestedSleepers: finalMf
                            };
                        }
                        return mb;
                    });
                } else {
                    combinedBatches = draftBatches.length > 0 ? draftBatches : savedBackendBatches;
                }

                setBatches(combinedBatches.map((b, i) => {
                    // A rejected sleeper can never also be counted as passed. Sleeper numbers can repeat in a turnout
                    // batch, so rejected sleepers still inside the accepted list are taken out one-for-one, and only
                    // when the lists overlap (accepted + rejected more than offered).
                    const rej = b.rejectedSleepers || [];
                    let acc = b.acceptedSleepers || [];
                    const offered = Number(b.offeredNow || 0);
                    if (rej.length > 0 && (offered <= 0 || acc.length + rej.length > offered)) {
                        acc = removeOnePerRejected(acc, rej);
                    }
                    return { ...b, rowKey: `${b.batchNo}#${i}`, acceptedSleepers: acc, passed: acc.length, rejected: rej.length };
                }));

                // Fetch inspection call summary if summaryData is still missing
                try {
                    const summaryResp = await apiService.getInspectionCallSummary(callNo);
                    if (summaryResp && summaryResp.responseData) {
                        setSummaryData(prev => ({
                            ...(summaryResp.responseData || {}),
                            ...(prev || {}),
                            poNo: sec1?.rlyPoNo || prev?.poNo || summaryResp.responseData.poNo || callNo,
                            poDate: sec1?.poDate ? sec1.poDate.split('T')[0] : (prev?.poDate || summaryResp.responseData.poDate),
                            vendorName: sec1?.vendorName || prev?.vendorName || summaryResp.responseData.vendorName,
                            quantityOnOrder: (sec1?.poQty != null && sec1.poQty !== '') ? `${sec1.poQty} ${currentUom}` : (prev?.quantityOnOrder || summaryResp.responseData.quantityOnOrder),
                            maNo: sec1?.maNo || prev?.maNo || 'N/A',
                            maDate: sec1?.maDate ? sec1.maDate.split('T')[0] : (prev?.maDate || 'N/A'),
                            billPayingOfficer: sec1?.billPayingOfficer || prev?.billPayingOfficer,
                            placeOfInspection: sec2?.placeOfInspection || prev?.placeOfInspection || sec1?.vendorName
                        }));
                    }
                } catch (err) {
                    console.error("Error fetching inspection summary:", err);
                }
                // 5. Fetch Photo Inspection Images from Backend / Local Draft
                try {
                    const imgRes = await apiService.getInspectionImages(callNo, 'SLEEPER');
                    const backendImgs = Array.isArray(imgRes) ? imgRes : (imgRes?.responseData || []);
                    if (backendImgs.length > 0) {
                        setCapturedImages(backendImgs);
                    } else if (savedDraft) {
                        try {
                            const parsedDraft = JSON.parse(savedDraft);
                            if (Array.isArray(parsedDraft?.capturedImages) && parsedDraft.capturedImages.length > 0) {
                                setCapturedImages(parsedDraft.capturedImages);
                            }
                        } catch (e) {}
                    }
                } catch (imgErr) {
                    console.warn("Could not fetch backend inspection images:", imgErr);
                    if (savedDraft) {
                        try {
                            const parsedDraft = JSON.parse(savedDraft);
                            if (Array.isArray(parsedDraft?.capturedImages) && parsedDraft.capturedImages.length > 0) {
                                setCapturedImages(parsedDraft.capturedImages);
                            }
                        } catch (e) {}
                    }
                }
            } catch (err) {
                console.error("Error initializing inspection data:", err);
            } finally {
                draftRestoredRef.current = true;
                setIsLoadingData(false);
            }
        };

        fetchInspectionData();
    }, [step, poVerified, call?.requestId]);

    // Auto-save local draft whenever batches or images are updated in memory
    useEffect(() => {
        // Wait until the saved draft has been restored, so it is not overwritten with the initial values
        if (!draftRestoredRef.current) return;
        const callNo = call?.requestId || call?.callNo || call?.call_no || call?.id;
        if (callNo && (Array.isArray(batches) && batches.length > 0 || (capturedImages && capturedImages.length > 0) || offeredSetsQty > 0 || rejectedSetsQty > 0)) {
            const draft = {
                batches,
                summaryData,
                capturedImages,
                offeredSetsQty,
                rejectedSetsQty,
                shift: call?.shift || icForm?.shift,
                inspectionDate: summaryData?.callDate || icForm?.callDate || new Date().toISOString(),
                lastUpdated: new Date().toISOString()
            };
            localStorage.setItem(`inspection_draft_${callNo}`, JSON.stringify(draft));
        }
    }, [batches, summaryData, capturedImages, offeredSetsQty, rejectedSetsQty, call?.requestId, call?.shift, icForm?.shift, icForm?.callDate]);

    const getSCode = (s) => {
        if (s === null || s === undefined || s === 0 || s === '0') return '';
        if (typeof s === 'string') return s.trim();
        return (s?.sleeperCode || s?.sleeperNo || s?.code || '').toString().trim();
    };
    const getSReason = (s) => (typeof s === 'string' ? '' : (s?.reason || ''));

    /**
     * Offered sleepers minus rejected ones, one-for-one. A sleeper number can repeat within a turnout batch, so a
     * rejected sleeper removes a single matching entry: by sleeperId when both entries have one, else by number.
     */
    const removeOnePerRejected = (offered, rejected) => {
        const left = [...(offered || [])];
        (rejected || []).forEach(r => {
            const rId = typeof r === 'object' && r !== null ? r.sleeperId : undefined;
            let idx = rId != null
                ? left.findIndex(x => typeof x === 'object' && x !== null && x.sleeperId != null && String(x.sleeperId) === String(rId))
                : -1;
            if (idx < 0) {
                const code = getSCode(r);
                idx = code === '' ? -1 : left.findIndex(x => getSCode(x) === code);
            }
            if (idx >= 0) left.splice(idx, 1);
        });
        return left;
    };

    const TURNOUT_SLEEPER_CONFIG = {
        '1 in 12 PnC: RT-9790': {
            approach: ['60S', '60-4A', '60-3A', '60-2AS', '60-1AS'],
            turnout: Array.from({ length: 83 }, (_, i) => (i + 1).toString()),
            exit: ['1E', '2E', '3E', '4E']
        },
        '1 in 12 PnC: RT-4218': {
            approach: ['60S', '1AS', '2AS', '3A', '4A'],
            turnout: Array.from({ length: 83 }, (_, i) => (i + 1).toString()),
            exit: ['1E', '2E', '3E', '4E']
        },
        '1 in 8.5 PnC: RT-4865': {
            approach: ['60S', '1AS', '2AS', '3A', '4A'],
            turnout: Array.from({ length: 54 }, (_, i) => (i + 1).toString()),
            exit: ['1E', '2E', '3E', '4E']
        },
        '1 in 8.5 PnC: RT-9841': {
            approach: ['90S', '90-4A', '90-3A', '90-2AS'],
            turnout: Array.from({ length: 83 }, (_, i) => (i + 1).toString()),
            exit: ['1E', '2E', '3E', '4E']
        },
        '1 in 8.5 DS: RT-6068': {
            approach: ['60S', '1AS', '2AS', '3A', '4A'],
            turnout: Array.from({ length: 22 }, (_, i) => (i + 1).toString()),
            exit: ['1E', '2E', '3E', '4E']
        },
        '1 in 16 curved: RT-5691': {
            approach: ['60S', '1AS', '2AS', '3A', '4A'],
            turnout: Array.from({ length: 101 }, (_, i) => (i + 1).toString()),
            exit: ['1E', '2E', '3E', '4E']
        },
        '1 in 20 curved: RT-5858': {
            approach: ['120S', '120-4A', '120-3A'],
            turnout: Array.from({ length: 83 }, (_, i) => (i + 1).toString()),
            exit: ['1E', '2E', '3E', '4E']
        },
        '1 in 8.5 SCC: RT-6092': {
            approach: ['130S', '130-4A', '130-3A'],
            turnout: Array.from({ length: 83 }, (_, i) => (i + 1).toString()),
            exit: ['1E', '2E', '3E', '4E']
        },
        '1 in 12 SCC: RT-8109': {
            approach: ['140S', '140-4A', '140-3A', '140-2AS'],
            turnout: Array.from({ length: 83 }, (_, i) => (i + 1).toString()),
            exit: ['1E', '2E', '3E', '4E']
        },
        '1 in 8.5 DCS: RT-6492': {
            approach: ['150S', '150-4A', '150-3A'],
            turnout: Array.from({ length: 83 }, (_, i) => (i + 1).toString()),
            exit: ['1E', '2E', '3E', '4E']
        },
        '1 in 8.5 DCS: RT-6493': {
            approach: ['60S'],
            turnout: Array.from({ length: 54 }, (_, i) => {
                const n = i + 1;
                return (n === 48 || n === 49 || n === 50) ? `${n}D` : String(n);
            }),
            exit: ['1E', '2E', '3E', '4E']
        },
        '1 in 8.5 DCS: RT-6494': {
            approach: ['60S'],
            turnout: Array.from({ length: 54 }, (_, i) => {
                const n = i + 1;
                return (n === 48 || n === 49 || n === 50) ? `${n}D` : String(n);
            }),
            exit: ['1E', '2E', '3E', '4E']
        }
    };

    const getTurnoutSleepers = (sleeperType, maxCount) => {
        const typeStr = sleeperType || summaryData?.sleeperType || icForm?.ercType || call?.sleeperType || '';
        const matchedKey = Object.keys(TURNOUT_SLEEPER_CONFIG).find(k =>
            typeStr && (
                k.toLowerCase().includes(typeStr.toLowerCase()) ||
                typeStr.toLowerCase().includes(k.toLowerCase()) ||
                (typeStr.includes('9790') && k.includes('9790')) ||
                (typeStr.includes('4218') && k.includes('4218')) ||
                (typeStr.includes('4865') && k.includes('4865')) ||
                (typeStr.includes('9841') && k.includes('9841'))
            )
        ) || '1 in 12 PnC: RT-9790';

        const cfg = TURNOUT_SLEEPER_CONFIG[matchedKey];
        const fullList = [...cfg.approach, ...cfg.turnout, ...cfg.exit];
        return typeof maxCount === 'number' && maxCount > 0 ? fullList.slice(0, maxCount) : fullList;
    };

    const naturalSortSleepers = (arr = [], sType = '') => {
        const typeStr = sType || summaryData?.sleeperType || icForm?.ercType || call?.sleeperType || '';
        const isTurnout = typeStr.includes('PnC') || typeStr.includes('RT-9790') || typeStr.includes('RT-4218') || typeStr.includes('RT-4865') || typeStr.includes('Turnout') || (batches?.[0]?.batchNo || '').toUpperCase().startsWith('TO');

        if (isTurnout) {
            const turnoutSeq = getTurnoutSleepers(typeStr);
            const orderMap = new Map(turnoutSeq.map((c, i) => [c, i]));
            return [...arr].sort((a, b) => {
                const codeA = getSCode(a);
                const codeB = getSCode(b);
                const idxA = orderMap.has(codeA) ? orderMap.get(codeA) : 9999;
                const idxB = orderMap.has(codeB) ? orderMap.get(codeB) : 9999;
                if (idxA !== idxB) return idxA - idxB;
                return codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: 'base' });
            });
        }

        return [...arr].sort((a, b) => {
            const codeA = getSCode(a);
            const codeB = getSCode(b);
            const numA = parseInt(codeA.replace(/\D/g, ''), 10);
            const numB = parseInt(codeB.replace(/\D/g, ''), 10);
            if (!isNaN(numA) && !isNaN(numB) && numA !== numB) {
                return numA - numB;
            }
            return codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: 'base' });
        });
    };

    const sanitizeBatchSleepers = (b, sType) => {
        const currentType = sType || summaryData?.sleeperType || icForm?.ercType || call?.sleeperType || '';
        const isTurnout = (currentType && (currentType.includes('PnC') || currentType.includes('RT-9790') || currentType.includes('RT-4218') || currentType.includes('RT-4865') || currentType.includes('Turnout'))) || (b.batchNo && b.batchNo.toUpperCase().startsWith('TO'));

        let accepted = (b.goodSleepers || b.acceptedSleepers || []).map(s => typeof s === 'string' ? s : (s?.sleeperCode || '')).filter(s => Boolean(s) && String(s).trim() !== '0');
        let rejected = (b.rejectedSleepers || []).map(s => ({
            sleeperCode: typeof s === 'string' ? s : (s?.sleeperCode || s?.sleeperNo || ''),
            reason: (typeof s === 'object' && s?.reason) ? s.reason : 'Rejected',
            type: (typeof s === 'object' && s?.type) ? s.type : 'Main IE Rejection'
        })).filter(s => Boolean(s.sleeperCode) && String(s.sleeperCode).trim() !== '0');

        if (isTurnout) {
            const hasWrongLineNumbers = accepted.some(s => /^\d{5,}$/.test(s)) || rejected.some(s => /^\d{5,}$/.test(s.sleeperCode));
            if (hasWrongLineNumbers || accepted.length === 0) {
                const count = b.qtyCasted || b.casted || b.offeredNow || b.totalSleepersCasted || 62;
                const turnoutList = getTurnoutSleepers(currentType, count);

                if (rejected.length > 0) {
                    const validRejected = rejected.map((r, idx) => {
                        const code = getSCode(r);
                        if (turnoutList.includes(code)) return r;
                        const mappedCode = turnoutList[idx] || code;
                        return { ...r, sleeperCode: mappedCode };
                    });
                    const rejectedCodes = new Set(validRejected.map(r => getSCode(r)));
                    accepted = turnoutList.filter(s => !rejectedCodes.has(s));
                    rejected = validRejected;
                } else {
                    accepted = turnoutList;
                }
            }
        }

        return {
            ...b,
            acceptedSleepers: naturalSortSleepers(accepted, currentType),
            rejectedSleepers: naturalSortSleepers(rejected, currentType),
            etSleepers: b.etSleepers || [],
            mfTestedSleepers: b.mfTestedSleepers || [],
            passed: accepted.length,
            rejected: rejected.length
        };
    };

    const saveAllInspectionData = async () => {
        const user = getStoredUser();
        // The call's own plant first (as Sections A/B do), then the IE's duty plant. Never a stale
        // localStorage value, the place-of-inspection text, or a placeholder: a wrong plant would file the
        // batches (and their rejected sleepers) under a plant that does not exist.
        const plantId = String(call?.plantId || call?.plant_id || localStorage.getItem('dutyUnit') || '').trim();
        if (!plantId) {
            throw new Error('The plant of this inspection call is not known, so the inspection cannot be saved. Please reopen the call from the list and try again.');
        }
        const callNo = call?.requestId || call?.callNo || call?.call_no || call?.id;
        const chosenShift = call?.shift || icForm?.shift || 'Shift A';
        const rawInspDate = call?.dateOfInspection || call?.inspectionDate || call?.date || summaryData?.callDate || icForm?.callDate || new Date();
        const inspectionDate = formatDateDMY(rawInspDate);
        const sleeperType = icForm.ercType || summaryData?.sleeperType || 'PSC Sleeper';

        // 1. Save SleeperFinalResult (Dedicated Table & Batch Results Table)
        const effectiveSrNo = String(summaryData?.srNo || call?.srNo || call?.itemSrNo || call?.poSrNo || icForm?.itemSrNo || (icForm?.rlyPoSr ? icForm.rlyPoSr.split('/').pop().trim() : '') || '001').trim();
        let purePo = String(call?.poNo || summaryData?.poNo || poForm?.poNo || '').trim();
        if (purePo.includes('/')) {
            const segments = purePo.split('/').map(s => s.trim()).filter(Boolean);
            const foundNumericPo = segments.find(s => s.length >= 8 && /^\d+$/.test(s));
            if (foundNumericPo) purePo = foundNumericPo;
        }

        if (isManualQtyUom && Number(rejectedSetsQty || 0) > Number(offeredSetsQty || 0)) {
            alert(`❌ Rejected Qty (${rejectedSetsQty} ${qtyUnitLabel}) cannot be more than Offered Qty (${offeredSetsQty} ${qtyUnitLabel}).`);
            throw new Error(`Rejected Qty (${rejectedSetsQty} ${qtyUnitLabel}) cannot be more than Offered Qty (${offeredSetsQty} ${qtyUnitLabel})`);
        }

        // UOMs in QTY_UOM_RULES (e.g. RMT): the call's quantities are in that UOM, so the result totals
        // carry the IE-entered values (fractions allowed). Nos and Set keep their existing totals.
        const ruleOffered = qtyUomRule ? roundQty(offeredSetsQty, qtyDecimals) : null;
        const ruleRejected = qtyUomRule ? roundQty(rejectedSetsQty, qtyDecimals) : null;
        const ruleAccepted = qtyUomRule ? computeAcceptedQty(ruleOffered, ruleRejected, qtyDecimals) : null;

        const finalResultPayload = {
            callNumber: callNo,
            poNo: purePo,
            srNo: effectiveSrNo,
            shift: chosenShift,
            dateOfInspection: inspectionDate,
            sleeperType: sleeperType,
            totalOfferedQuantity: qtyUomRule ? ruleOffered : totalOfferedNow,
            totalAccepted: qtyUomRule ? ruleAccepted : totalAccepted,
            totalRejected: qtyUomRule ? ruleRejected : totalRejected,
            offeredSetsQuantity: isSetUom ? Number(offeredSetsQty || 0) : null,
            acceptedSetsQuantity: isSetUom ? Number(acceptedSetsQty || 0) : null,
            rejectedSetsQuantity: isSetUom ? Number(rejectedSetsQty || 0) : null,
            plantId: plantId,
            createdBy: String(user?.userId || ''),
            updatedBy: String(user?.userId || ''),
            batches: batches.map(batch => ({
                batchNo: batch.batchNo,
                batchOfferedQuantity: batch.offeredNow,
                batchPassedQuantity: batch.passed,
                batchRejectedQuantity: batch.rejected,
                rejectedSleepers: (batch.rejectedSleepers || []).map(s => typeof s === 'string' ? { sleeperCode: s, reason: 'Rejected', type: 'Main IE Rejection' } : { sleeperCode: s.sleeperCode, reason: s.reason || 'Rejected', type: s.type || 'Main IE Rejection' }),
                epoxyTreatedSleepers: (batch.etSleepers || []).map(s => typeof s === 'string' ? { sleeperCode: s, reason: 'Epoxy Treatment' } : { sleeperCode: s.sleeperCode, reason: s.reason || 'Epoxy Treatment' })
            }))
        };

        let savedResultId = null;
        try {
            const sfrRes = await apiService.saveSleeperFinalResult(finalResultPayload);
            if (sfrRes && (sfrRes.id || sfrRes.responseData?.id)) {
                savedResultId = sfrRes.id || sfrRes.responseData?.id;
            }
        } catch (err) {
            console.warn("Error saving to saveSleeperFinalResult:", err);
        }

        const effectiveOfferedSets = Number(offeredSetsQty || 0) > 0 
            ? Number(offeredSetsQty) 
            : Number(summaryData?.qtyOfferedNow || summaryData?.offeredSetsQuantity || call?.totalOffered || call?.qtyOffered || 0);

        const effectiveAcceptedSets = Math.max(0, effectiveOfferedSets - Number(rejectedSetsQty || 0));

        // 2. Save Header Details (Existing final_call_inspection_header table)
        const headerPayload = {
            rlyPoNo: summaryData?.poNo || poForm.poNo,
            poDate: formatDateDMY(summaryData?.poDate || poForm.poDate),
            vendorName: summaryData?.vendorName || poForm.vendorName,
            callNo: callNo,
            poQty: qtyUomRule
                ? parseQty(summaryData?.quantityOnOrder || poForm.poQty)
                : Number(String(summaryData?.quantityOnOrder || poForm.poQty).replace(/\D/g, '')),
            maNo: poForm.maNo === 'N/A' ? '' : poForm.maNo,
            maDate: formatDateDMY(poForm.maDate),
            qtyOfferedNow: qtyUomRule ? ruleOffered : (isSetUom ? effectiveOfferedSets : totalOfferedNow),
            acceptedQty: qtyUomRule ? ruleAccepted : (isSetUom ? effectiveAcceptedSets : totalAccepted),
            rejectedQty: qtyUomRule ? ruleRejected : (isSetUom ? Number(rejectedSetsQty || 0) : totalRejected),
            etSleepers: totalEt,
            callDate: inspectionDate,
            noOfBatches: batches.length,
            shift: chosenShift,
            plantId: plantId,
            vendorCode: call.vendorCode || icForm.vendorCode,
            createdBy: String(user?.userId || ''),
            updatedBy: String(user?.userId || '')
        };

        await apiService.saveMainIeInspectionHeader(headerPayload);

        // 3. Save Batch-wise details with ET reason
        for (const batch of batches) {
            const batchPayload = {
                batchNo: batch.batchNo,
                callNo: callNo,
                dateCasted: formatDateDMY(batch.dateCasted),
                casted: batch.qtyCasted,
                offeredPrev: batch.offeredPrev,
                offeredNow: batch.offeredNow,
                passed: batch.passed,
                rejected: batch.rejected,
                totalOffered: totalOfferedNow,
                totalAccepted: totalAccepted,
                totalRejected: totalRejected,
                shift: chosenShift,
                plantId: plantId,
                vendorCode: call.vendorCode || icForm.vendorCode,
                createdBy: String(user?.userId || ''),
                updatedBy: String(user?.userId || ''),
                goodSleepers: (batch.acceptedSleepers || []).map(s => ({ sleeperCode: typeof s === 'string' ? s : s.sleeperCode })),
                rejectedSleepers: (batch.rejectedSleepers || []).map(s => ({
                    sleeperCode: typeof s === 'string' ? s : s.sleeperCode,
                    reason: (typeof s === 'object' && s.reason) ? s.reason : 'Rejected',
                    type: (typeof s === 'object' && s.type) ? s.type : 'Main IE Rejection',
                    sleeperFinalResultId: savedResultId
                })),
                etSleepers: (batch.etSleepers || []).map(s => ({
                    sleeperCode: typeof s === 'string' ? s : s.sleeperCode,
                    reason: (typeof s === 'object' && s.reason) ? s.reason : 'Epoxy Treatment',
                    sleeperFinalResultId: savedResultId
                })),
                mfSleepers: (batch.mfTestedSleepers || []).map(s => ({ sleeperCode: typeof s === 'string' ? s : s.sleeperCode })),
                finalRejections: (batch.rejectedSleepers || []).map(s => ({
                    sleeperCode: typeof s === 'string' ? s : s.sleeperCode,
                    reason: (typeof s === 'object' && s.reason) ? s.reason : 'Final Rejection',
                    type: 'Final',
                    sleeperFinalResultId: savedResultId
                }))
            };
            await apiService.saveMainIeInspectionBatch(batchPayload);
        }

        // 4. Save Inspection Images to Backend
        if (capturedImages && capturedImages.length > 0) {
            try {
                await apiService.saveInspectionImages(callNo, {
                    callNo: callNo,
                    typeOfCall: 'SLEEPER',
                    shift: chosenShift,
                    dateOfInspection: inspectionDate,
                    userId: String(user?.userId || ''),
                    capturedImages: capturedImages
                });
            } catch (imgSaveErr) {
                console.warn("Failed to save inspection images:", imgSaveErr);
            }
        }

        // 5. Save local draft
        const draftData = {
            batches,
            summaryData,
            capturedImages,
            offeredSetsQty,
            rejectedSetsQty,
            shift: chosenShift,
            inspectionDate,
            lastSaved: new Date().toISOString()
        };
        localStorage.setItem(`inspection_draft_${callNo}`, JSON.stringify(draftData));
    };

    const handleSaveDraft = async () => {
        if (isProcessing) return;
        try {
            setActiveActionLoading('draft');
            await saveAllInspectionData();
            alert("Inspection draft saved successfully!");
        } catch (error) {
            console.error("Error saving draft:", error);
            alert("Failed to save draft: " + (error.response?.data?.message || error.message));
        } finally {
            setActiveActionLoading(null);
        }
    };

    const getCalculatedSleeperSystemStatus = () => {
        // ruleOffered / ruleRejected live inside saveAllInspectionData, so compute them here from the same inputs
        const ruleOffered = qtyUomRule ? roundQty(offeredSetsQty, qtyDecimals) : null;
        const ruleRejected = qtyUomRule ? roundQty(rejectedSetsQty, qtyDecimals) : null;
        const rej = qtyUomRule ? (ruleRejected || 0) : (isSetUom ? Number(rejectedSetsQty || 0) : Number(totalRejected || 0));
        const acc = qtyUomRule ? (computeAcceptedQty(ruleOffered, ruleRejected, qtyDecimals) || 0) : (isSetUom ? Number(acceptedSetsQty || 0) : Number(totalAccepted || 0));
        if (rej === 0) return 'ACCEPTED';
        if (acc === 0 && rej > 0) return 'REJECTED';
        return 'ACCEPTED';
    };

    const handleWorkflowAction = async (actionName, { callResult, systemStatus, pauseReason, remarks: actionRemarks } = {}) => {
        const rioMismatch = getCaseRioMismatch(call);
        if (rioMismatch) {
            alert(formatCaseRioError(rioMismatch));
            return;
        }
        if (isProcessing) return;
        try {
            if (actionName === 'PAUSE') setActiveActionLoading('pause');
            else if (actionName === 'CANCEL') setActiveActionLoading('cancel');
            else if (actionName === 'FINISH') setActiveActionLoading('finish');

            const user = getStoredUser();
            const callNo = call.requestId || call.callNo || call.call_no || call.id;

            if (actionName === 'CANCEL') {
                const confirmed = window.confirm("Are you sure you want to cancel this inspection call?");
                if (!confirmed) {
                    setActiveActionLoading(null);
                    return;
                }
            }

            // Enforce minimum 5 inspection photos on FINISH
            if (actionName === 'FINISH') {
                if (!capturedImages || capturedImages.length < 5) {
                    alert(`❌ At least 5 inspection photos are required to finish the inspection (Currently: ${capturedImages?.length || 0})`);
                    setActiveActionLoading(null);
                    return;
                }
                // Every inspection photo needs an IE remark (printed under it in the case-letter photo PDF)
                const photosWithoutRemark = photosMissingRemark(capturedImages);
                if (photosWithoutRemark.length) {
                    setPhotoRemarkNotice(`Enter a remark for inspection photo #${photosWithoutRemark.join(', #')}.`);
                    setActiveActionLoading(null);
                    return;
                }
            }

            // 1. Save all inspection data
            await saveAllInspectionData();

            // 2. Perform Workflow Transition
            let remarks = "Inspection performed from inspection screen";
            if (actionName === 'PAUSE') {
                remarks = pauseReason ? `[${pauseReason}] ${actionRemarks || 'Inspection paused'}` : "Inspection paused";
            } else if (actionName === 'CANCEL') {
                remarks = "Inspection cancelled";
            } else if (actionName === 'FINISH') {
                remarks = actionRemarks ? `[Result: ${callResult || 'ACCEPTED'}] ${actionRemarks}` : `[Result: ${callResult || 'ACCEPTED'}] Inspection completed`;
            }

            const transitionPayload = {
                workflowTransitionId: call.workflowTransitionId || call.id,
                moduleId: call.moduleId || 0,
                requestId: callNo,
                action: actionName,
                callResult: callResult,
                resultStatus: callResult,
                systemStatus: systemStatus,
                pauseReason: pauseReason,
                remarks: remarks,
                actionBy: Number(user?.userId || 0)
            };
            await apiService.performTransitionAction(transitionPayload);

            if (actionName === 'FINISH' && callResult === 'REJECTED') {
                alert("⚠️ Inspection REJECTED: Result dispatched to IBS and vendor flagged.");
            }

            // 3. Clear draft only on finish or cancel
            if (actionName === 'FINISH' || actionName === 'CANCEL') {
                localStorage.removeItem(`inspection_draft_${callNo}`);
            }

            onBack();
        } catch (error) {
            console.error(`Error performing action ${actionName}:`, error);
            alert(`Failed to perform ${actionName}: ` + (error.response?.data?.message || error.message));
        } finally {
            setActiveActionLoading(null);
        }
    };

    const toggleBatchExpand = (batchNo) => {
        setExpandedBatches(prev => ({ ...prev, [batchNo]: !prev[batchNo] }));
    };

    // Derived Section 1 Header Stats
    const totalOfferedNow = batches.reduce((sum, b) => sum + (b.offeredNow || 0), 0);
    const totalRejected = batches.reduce((sum, b) => sum + b.rejectedSleepers.length, 0);
    const totalEt = batches.reduce((sum, b) => sum + b.etSleepers.length, 0);
    const totalAccepted = totalOfferedNow - totalRejected; // ET sleepers are already included in (Offered - Rejected)

    const handleImagesChange = async (newImages) => {
        setCapturedImages(newImages);
        const callNo = call?.requestId || call?.callNo || call?.call_no || call?.id;
        const chosenShift = call?.shift || icForm?.shift || 'Shift A';
        const rawInspDate = call?.dateOfInspection || call?.inspectionDate || call?.date || summaryData?.callDate || icForm?.callDate || new Date();
        const inspectionDate = formatDateDMY(rawInspDate);
        const user = getStoredUser();

        if (callNo && Array.isArray(newImages)) {
            try {
                await apiService.saveInspectionImages(callNo, {
                    callNo: callNo,
                    typeOfCall: 'SLEEPER',
                    shift: chosenShift,
                    dateOfInspection: inspectionDate,
                    userId: String(user?.userId || ''),
                    capturedImages: newImages
                });
            } catch (err) {
                console.warn("Background saving inspection images:", err);
            }
        }
    };

    const handleAddRejection = () => {
        if (!rejectionEntry.batchNo || !rejectionEntry.sleeperNo || !rejectionEntry.reason) return;

        setBatches(prev => prev.map(batch => {
            if (batch.rowKey === rejectionEntry.batchNo) {
                // Only a sleeper still among the passed ones can be rejected; a number can repeat in a turnout batch,
                // so exactly one passed sleeper with that number moves to Rejected
                if (!batch.acceptedSleepers.some(s => getSCode(s) === rejectionEntry.sleeperNo)) return batch;
                const newAccepted = naturalSortSleepers(removeOnePerRejected(batch.acceptedSleepers, [rejectionEntry.sleeperNo]));
                const newRejected = naturalSortSleepers([...batch.rejectedSleepers, {
                    sleeperCode: rejectionEntry.sleeperNo,
                    reason: rejectionEntry.reason,
                    type: 'Main IE Rejection'
                }]);
                return {
                    ...batch,
                    acceptedSleepers: newAccepted,
                    rejectedSleepers: newRejected,
                    passed: newAccepted.length,
                    rejected: newRejected.length
                };
            }
            return batch;
        }));
        setExpandedBatches(prev => ({ ...prev, [rejectionEntry.batchNo]: true }));
        setRejectionEntry({ batchNo: '', sleeperNo: '', reason: '' });
    };

    const handleAddEt = () => {
        if (!etEntry.batchNo || !etEntry.sleeperNo || !etEntry.reason) return;

        setBatches(prev => prev.map(batch => {
            if (batch.rowKey === etEntry.batchNo) {
                if (!batch.acceptedSleepers.some(s => getSCode(s) === etEntry.sleeperNo)) return batch;

                const newAccepted = naturalSortSleepers(removeOnePerRejected(batch.acceptedSleepers, [etEntry.sleeperNo]));
                const newEt = naturalSortSleepers([...batch.etSleepers, {
                    sleeperCode: etEntry.sleeperNo,
                    reason: etEntry.reason
                }]);
                return {
                    ...batch,
                    acceptedSleepers: newAccepted,
                    etSleepers: newEt
                };
            }
            return batch;
        }));
        setExpandedBatches(prev => ({ ...prev, [etEntry.batchNo]: true }));
        setEtEntry({ batchNo: '', sleeperNo: '', reason: '' });
    };

    const removeRejection = (batchNo, sleeperNo) => {
        setBatches(prev => prev.map(batch => {
            if (batch.rowKey === batchNo) {
                const newRejected = naturalSortSleepers(batch.rejectedSleepers.filter(s => getSCode(s) !== sleeperNo));
                const newAccepted = naturalSortSleepers([...batch.acceptedSleepers, sleeperNo]);
                return {
                    ...batch,
                    acceptedSleepers: newAccepted,
                    rejectedSleepers: newRejected,
                    passed: newAccepted.length,
                    rejected: newRejected.length
                };
            }
            return batch;
        }));
    };

    const removeEt = (batchNo, sleeperNo) => {
        setBatches(prev => prev.map(batch => {
            if (batch.rowKey === batchNo) {
                const newEt = naturalSortSleepers(batch.etSleepers.filter(s => getSCode(s) !== sleeperNo));
                const newAccepted = naturalSortSleepers([...batch.acceptedSleepers, sleeperNo]);
                return {
                    ...batch,
                    acceptedSleepers: newAccepted,
                    etSleepers: newEt
                };
            }
            return batch;
        }));
    };

    if (isLoadingData) {
        if (step === 'po-verification') {
            return <PoVerificationSkeleton onBack={onBack} />;
        }
        return <FinalInspectionSkeleton onBack={onBack} />;
    }

    const renderTildeFormatted = (text, type = 'vendor') => {
        if (!text || text === '-' || text === 'N/A') return <span style={{ color: '#94a3b8' }}>-</span>;
        const textStr = String(text);
        if (!textStr.includes('~')) {
            return <div className="tilde-primary-title">{textStr}</div>;
        }
        const parts = textStr.split('~').map(p => p.trim()).filter(Boolean);
        return (
            <div className="tilde-formatted-block">
                <div className={`tilde-primary-title ${type}-title`}>{parts[0]}</div>
                {parts.slice(1).length > 0 && (
                    <div className="tilde-sub-details">
                        {parts.slice(1).map((part, idx) => (
                            <span key={idx} className={`tilde-sub-pill pill-${type}`}>{part}</span>
                        ))}
                    </div>
                )}
            </div>
        );
    };

    if (step === 'po-verification') {
        const currentDateFormatted = new Date().toLocaleString('en-US', {
            month: '2-digit', day: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
        });

        return (
            <div className="inspection-screen verification-mode">
                <div className="verification-card-modern scrollable">
                    {/* TOP HEADER */}
                    <div className="verification-card-header sticky">
                        <div className="header-titles-left">
                            <div className="header-badge-title-row">
                                <div className="initiation-icon-box">🛡️</div>
                                <div>
                                    <h2>Inspection Initiation for <span className="call-no-highlight">{icForm.callNo || call.requestId}</span></h2>
                                    <div className="header-meta-tags">
                                        <span className="meta-tag-pill po-tag">PO: {poForm.poNo || 'N/A'}</span>
                                        <span className="meta-tag-pill time-tag">🕒 {currentDateFormatted}</span>
                                        <span className="meta-tag-pill vendor-tag">🏢 {poForm.vendorName ? (poForm.vendorName.split('~')[0] || poForm.vendorName.substring(0, 30)) : 'Vendor'}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="header-progress-indicator">
                            <span className="step-badge active">Step 1 of 2: PO Verification</span>
                        </div>
                    </div>

                    <div className="verification-content-wrapper">
                        <CaseRioBanner mismatch={getCaseRioMismatch(call)} />
                        {/* SECTION A */}
                        <div className={`verification-collapsible-card ${sectionAStatus === 'approved' ? 'card-verified' : ''}`}>
                            <div className="card-header-toggle" onClick={() => setSectionAExpanded(!sectionAExpanded)}>
                                <div className="toggle-title-left">
                                    <span className="section-dot dot-a"></span>
                                    <h3>SECTION A: Main PO Information <span className="section-po-sub">— {poForm.poNo}</span></h3>
                                </div>
                                <div className="toggle-header-right">
                                    {sectionAStatus === 'approved' && (
                                        <span className="status-chip chip-approved">✓ Section A Verified</span>
                                    )}
                                    {sectionAStatus === 'rejected' && (
                                        <span className="status-chip chip-rejected">✕ Marked Not OK</span>
                                    )}
                                    {!sectionAStatus && (
                                        <span className="status-chip chip-pending">Pending Review</span>
                                    )}
                                    <button className="accordion-toggle-btn" aria-label="Toggle Section A">
                                        {sectionAExpanded ? '▲' : '▼'}
                                    </button>
                                </div>
                            </div>

                            {sectionAExpanded && (
                                <div className="verification-form-body-modern">
                                    <div className="form-grid-modern-4col">
                                        <div className="form-group-modern">
                                            <label>🔖 RLY + PO_NO</label>
                                            <div className="input-field-mock po-number-field">{poForm.poNo || '-'}</div>
                                        </div>
                                        <div className="form-group-modern">
                                            <label>📅 PO DATE</label>
                                            <div className="input-field-mock">{poForm.poDate || '-'}</div>
                                            <span className="date-check-label">✓ PO Date ≤ Today</span>
                                        </div>
                                        <div className="form-group-modern">
                                            <label>🔢 PO_QTY</label>
                                            <div className="input-field-mock qty-field">{poForm.poQty || '-'}</div>
                                        </div>
                                        <div className="form-group-modern span-2">
                                            <label className="highlight-label-vendor">🏢 VENDOR_NAME</label>
                                            <div className="input-field-mock highlight-vendor-field">
                                                {renderTildeFormatted(poForm.vendorName, 'vendor')}
                                            </div>
                                        </div>
                                        <div className="form-group-modern">
                                            <label>MA_NO</label>
                                            <div className="input-field-mock">{poForm.maNo || 'N/A'}</div>
                                        </div>
                                        <div className="form-group-modern">
                                            <label>MA_DATE</label>
                                            <div className="input-field-mock">{poForm.maDate || 'N/A'}</div>
                                        </div>
                                        <div className="form-group-modern span-2">
                                            <label className="highlight-label-authority">🏛️ PURCHASING AUTHORITY</label>
                                            <div className="input-field-mock highlight-authority-field">
                                                {renderTildeFormatted(poForm.purchasingAuthority, 'authority')}
                                            </div>
                                        </div>
                                        <div className="form-group-modern span-2">
                                            <label className="highlight-label-billpay">💳 BILL PAYING OFFICER</label>
                                            <div className="input-field-mock highlight-billpay-field">
                                                {renderTildeFormatted(poForm.billPayingOfficer, 'billpay')}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="section-status-actions">
                                        {sectionAStatus === 'approved' ? (
                                            <div className="section-verified-confirmation-row">
                                                <div className="section-verified-notice">
                                                    <span className="verified-check-icon">✓</span>
                                                    <span className="verified-check-text">Section A Information Verified & Saved</span>
                                                </div>
                                                <button
                                                    type="button"
                                                    className="btn-status-reverify"
                                                    disabled={isVerificationBusy}
                                                    onClick={() => setSectionAStatus(null)}
                                                >
                                                    ✏️ Re-verify Section A
                                                </button>
                                            </div>
                                        ) : (
                                            <>
                                                <button
                                                    type="button"
                                                    className={`btn-status-not-ok ${sectionAStatus === 'rejected' ? 'active' : ''}`}
                                                    disabled={isVerificationBusy}
                                                    onClick={() => setSectionAStatus('rejected')}
                                                >
                                                    ✕ Not OK
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn-status-ok"
                                                    disabled={isVerificationBusy}
                                                    onClick={handleSectionAOk}
                                                >
                                                    {isSavingSectionA ? (
                                                        <span className="btn-loading-content">
                                                            <span className="spinner-mini"></span> Saving Section A...
                                                        </span>
                                                    ) : (
                                                        '✓ OK & Verify Section A'
                                                    )}
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* SECTION B */}
                        {isSectionBVisible && (
                            <div className={`verification-collapsible-card ${sectionBStatus === 'approved' ? 'card-verified' : ''}`}>
                                <div className="card-header-toggle" onClick={() => setSectionBExpanded(!sectionBExpanded)}>
                                    <div className="toggle-title-left">
                                        <span className="section-dot dot-b"></span>
                                        <h3>SECTION B: Inspection Call Details <span className="section-po-sub">— {poForm.poNo}</span></h3>
                                    </div>
                                    <div className="toggle-header-right">
                                        {sectionBStatus === 'approved' && (
                                            <span className="status-chip chip-approved">✓ Section B Verified</span>
                                        )}
                                        {sectionBStatus === 'rejected' && (
                                            <span className="status-chip chip-rejected">✕ Marked Not OK</span>
                                        )}
                                        {!sectionBStatus && (
                                            <span className="status-chip chip-pending">Pending Review</span>
                                        )}
                                        <button className="accordion-toggle-btn" aria-label="Toggle Section B">
                                            {sectionBExpanded ? '▲' : '▼'}
                                        </button>
                                    </div>
                                </div>

                                {sectionBExpanded && (
                                    <div className="verification-form-body-modern">
                                        <div className="form-grid-modern-4col">
                                            <div className="form-group-modern">
                                                <label>INSPECTION CALL NO.</label>
                                                <div className="input-field-mock call-no-field">{icForm.callNo || '-'}</div>
                                            </div>
                                            <div className="form-group-modern">
                                                <label>INSPECTION CALL DATE</label>
                                                <div className="input-field-mock">{icForm.callDate || '-'}</div>
                                            </div>
                                            <div className="form-group-modern">
                                                <label>INSPECTION DESIRED DATE</label>
                                                <div className="input-field-mock desired-date-field">{icForm.desiredDate || '-'}</div>
                                            </div>
                                            <div className="form-group-modern">
                                                <label>RLY + PO_NO + PO_SR</label>
                                                <div className="input-field-mock">{icForm.rlyPoSr || '-'}</div>
                                            </div>
                                            <div className="form-group-modern full-width">
                                                <label className="highlight-label-itemdesc">📑 ITEM DESC</label>
                                                <div className="input-field-mock highlight-itemdesc-field text-wrap">{icForm.itemDesc || '-'}</div>
                                            </div>
                                            <div className="form-group-modern">
                                                <label>PRODUCT TYPE</label>
                                                <div className="input-field-mock product-pill">{icForm.productType || 'Sleeper'}</div>
                                            </div>
                                            <div className="form-group-modern">
                                                <label>Type of Sleeper <span className="req-star">*</span></label>
                                                <select
                                                    className="input-field-mock modern-select"
                                                    value={icForm.ercType}
                                                    disabled={isVerificationBusy}
                                                    onChange={(e) => setIcForm({ ...icForm, ercType: e.target.value })}
                                                >
                                                    <option value="PSC Sleeper">PSC Sleeper</option>
                                                    <option value="Normal Sleeper">Normal Sleeper</option>
                                                    <option value="Wide Gauge Sleeper">Wide Gauge Sleeper</option>
                                                    <option value="Bridge Sleeper">Bridge Sleeper</option>
                                                </select>
                                            </div>
                                            <div className="form-group-modern">
                                                <label>PO_SR_QTY + UNIT</label>
                                                <div className="input-field-mock">{icForm.poSrQty || '-'}</div>
                                            </div>
                                            <div className="form-group-modern span-2">
                                                <label className="highlight-label-consignee">📦 CONSIGNEE</label>
                                                <div className="input-field-mock highlight-consignee-field">
                                                    {renderTildeFormatted(icForm.consignee, 'consignee')}
                                                </div>
                                            </div>
                                            <div className="form-group-modern">
                                                <label>ORIG_DP</label>
                                                <div className="input-field-mock">{icForm.origDp || '-'}</div>
                                            </div>
                                            <div className="form-group-modern">
                                                <label>EXT_DP</label>
                                                <div className="input-field-mock">{icForm.extDp || '-'}</div>
                                            </div>
                                            <div className="form-group-modern">
                                                <label>ORIG_DP_START</label>
                                                <div className="input-field-mock">{icForm.origDpStart || '-'}</div>
                                            </div>
                                            <div className="form-group-modern">
                                                <label>STAGE OF INSPECTION</label>
                                                <div className="input-field-mock">{icForm.stage || 'Final'}</div>
                                            </div>
                                            <div className="form-group-modern">
                                                <label>CALL QTY</label>
                                                <div className="input-field-mock qty-field">
                                                    {icForm.callQty ? `${icForm.callQty} ${icForm.qtyUnit || 'Nos'}` : '-'}
                                                </div>
                                            </div>
                                            <div className="form-group-modern span-2">
                                                <label className="highlight-label-place">📍 PLACE OF INSPECTION</label>
                                                <div className="input-field-mock highlight-place-field">
                                                    {renderTildeFormatted(icForm.place, 'place')}
                                                </div>
                                            </div>

                                            <div className="form-group-modern full-width">
                                                <label>REMARKS</label>
                                                <div className="input-field-mock text-wrap text-sm">{icForm.remarks || '-'}</div>
                                            </div>
                                        </div>

                                        <div className="section-status-actions">
                                            {sectionBStatus === 'approved' ? (
                                                <div className="section-verified-confirmation-row">
                                                    <div className="section-verified-notice">
                                                        <span className="verified-check-icon">✓</span>
                                                        <span className="verified-check-text">Section B Information Verified & Saved</span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className="btn-status-reverify"
                                                        disabled={isVerificationBusy}
                                                        onClick={() => setSectionBStatus(null)}
                                                    >
                                                        ✏️ Re-verify Section B
                                                    </button>
                                                </div>
                                            ) : (
                                                <>
                                                    <button
                                                        type="button"
                                                        className={`btn-status-not-ok ${sectionBStatus === 'rejected' ? 'active' : ''}`}
                                                        disabled={isVerificationBusy}
                                                        onClick={() => setSectionBStatus('rejected')}
                                                    >
                                                        ✕ Not OK
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn-status-ok"
                                                        disabled={isVerificationBusy}
                                                        onClick={handleSectionBOk}
                                                    >
                                                        {isSavingSectionB ? (
                                                            <span className="btn-loading-content">
                                                                <span className="spinner-mini"></span> Saving Section B...
                                                            </span>
                                                        ) : (
                                                            '✓ OK & Verify Section B'
                                                        )}
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* FOOTER */}
                    <div className="verification-footer sticky">
                        <div className="footer-actions-left">
                            <button
                                className="back-landing-btn-modern"
                                disabled={isVerificationBusy}
                                onClick={onBack}
                            >
                                ← Back to Calls Dashboard
                            </button>
                        </div>
                        <div className="footer-actions-right">
                            <button
                                className="open-verify-btn-modern"
                                disabled={sectionBStatus !== 'approved' || isVerificationBusy}
                                onClick={handlePoVerify}
                            >
                                {isVerifyingPo ? (
                                    <span className="btn-loading-content">
                                        <span className="spinner-mini"></span> Opening & Verifying Form...
                                    </span>
                                ) : (
                                    'Open & Verify Form →'
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="inspection-screen">
            <Notification message={photoRemarkNotice} type="error" autoClose onClose={() => setPhotoRemarkNotice('')} />
            <header className="inspection-header">
                <div className="header-left">
                    <button className="back-icon-btn" onClick={onBack} title="Back to Dashboard">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="m15 18-6-6 6-6" /></svg>
                    </button>
                    <div className="header-call-meta">
                        <div className="title-row">
                            <h1>Final Inspection</h1>
                            <span className="pill-badge call-badge">
                                Call No: {call?.requestId || call?.callNo || call?.call_no || call?.id || 'N/A'}
                            </span>
                            <span className="pill-badge shift-badge">
                                Shift: {call?.shift || icForm?.shift || 'Shift A'}
                            </span>
                            <span className="pill-badge date-badge">
                                Date: {summaryData?.callDate ? new Date(summaryData.callDate).toLocaleDateString('en-GB') : (call.date || icForm.callDate || new Date().toLocaleDateString('en-GB'))}
                            </span>
                            <button
                                type="button"
                                onClick={() => setShowCalibration(true)}
                                title="View plant calibration register & certificates"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', borderRadius: '999px', border: '1px solid #0369a1', background: '#e0f2fe', color: '#0369a1', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
                            >
                                ⚖ Calibration
                            </button>
                        </div>
                    </div>
                </div>
                <div className="header-status">
                    <span className="status-indicator live">● INSPECTION IN PROGRESS</span>
                    <span className="timer">00:45:12</span>
                </div>
            </header>

            {showCalibration && createPortal(
                <div
                    onClick={() => setShowCalibration(false)}
                    style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}
                >
                    <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: '1400px', maxHeight: '92vh', overflowY: 'auto', background: '#f8fafc', borderRadius: '16px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)' }}>
                        <div style={{ position: 'sticky', top: 0, zIndex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', background: '#fff', borderBottom: '1px solid #e2e8f0' }}>
                            <strong style={{ fontSize: '16px', color: '#13343b' }}>⚖ Plant Calibration — Documents, Instruments &amp; Gauges</strong>
                            <button onClick={() => setShowCalibration(false)} style={{ border: 'none', background: '#f1f5f9', borderRadius: '8px', padding: '6px 12px', cursor: 'pointer', fontSize: '13px', color: '#475569' }}>✕ Close</button>
                        </div>
                        <div style={{ padding: '16px' }}>
                            <IECalibrationView plantId={call?.plantId} />
                        </div>
                    </div>
                </div>,
                document.body
            )}

            <main className="inspection-layout">
                <CaseRioBanner mismatch={getCaseRioMismatch(call)} />
                {/* Section 1: PO & Vendor Details */}
                <section className="section summary-header-modern">
                    <div className="section-title-bar">
                        <div className="title-left">
                            <span className="section-step-num">01</span>
                            <h3>Section 1: PO & Vendor Details</h3>
                        </div>
                        <div className="title-right">
                            <span className="plant-tag">Plant: {call.placeOfInspection || summaryData?.placeOfInspection || poForm.vendorName || 'Plant-1'}</span>
                        </div>
                    </div>

                    <div className="header-cards-container single-card-layout">
                        {/* Purchase Order & Vendor Details Card */}
                        <div className="header-info-card po-meta-card full-width-card">
                            <div className="card-fields-grid-po">
                                <div className="meta-field">
                                    <span className="label">RLY + PO Number</span>
                                    <span className="value po-val">{summaryData?.poNo || poForm.poNo || 'N/A'}</span>
                                </div>
                                <div className="meta-field">
                                    <span className="label">PO Date</span>
                                    <span className="value">{summaryData?.poDate || poForm.poDate || 'N/A'}</span>
                                </div>
                                <div className="meta-field">
                                    <span className="label">PO Quantity</span>
                                    <span className="value">{summaryData?.quantityOnOrder || poForm.poQty || 'N/A'}</span>
                                </div>
                                <div className="meta-field">
                                    <span className="label">MA No / Date</span>
                                    <span className="value">{poForm.maNo && poForm.maNo !== 'N/A' ? `${poForm.maNo} (${poForm.maDate})` : 'N/A'}</span>
                                </div>
                                <div className="meta-field full-row">
                                    <span className="label">Vendor Name & Address</span>
                                    <span className="value vendor-val">{summaryData?.vendorName || poForm.vendorName || 'N/A'}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                <div className="main-working-area">
                    {/* Section 2: Batch Details */}
                    <section className="section batch-details">
                        <div className="section-title-bar">
                            <div className="title-left">
                                <span className="section-step-num">02</span>
                                <h3>Section 2: Batch-Wise Summary</h3>
                            </div>
                            <div className="title-right">
                                <span className="sleeper-type-tag">
                                    Sleeper Type: <strong>{icForm.ercType || summaryData?.sleeperType || 'PSC Sleeper (RT-8746)'}</strong>
                                </span>
                            </div>
                        </div>
                        <div className="batch-table-container">
                            <table className="batch-table">
                                <thead>
                                    <tr>
                                        <th></th>
                                        <th>Batch No.</th>
                                        <th>Date Casted</th>
                                        <th>Casted</th>
                                        <th>Offered Prev</th>
                                        <th>Offered Now</th>
                                        <th>Passed</th>
                                        <th>Rejected</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {batches.map(batch => (
                                        <React.Fragment key={batch.rowKey || batch.batchNo}>
                                            <tr className="batch-row" onClick={() => toggleBatchExpand(batch.rowKey || batch.batchNo)}>
                                                <td>{expandedBatches[batch.rowKey || batch.batchNo] ? '▼' : '▶'}</td>
                                                <td>{batch.batchNo}</td>
                                                <td>{batch.dateCasted}</td>
                                                <td>{batch.qtyCasted}</td>
                                                <td>{batch.offeredPrev}</td>
                                                <td>{batch.offeredNow}</td>
                                                <td className="text-success">{batch.passed}</td>
                                                <td className="text-danger">{batch.rejectedSleepers.length}</td>
                                            </tr>
                                            {expandedBatches[batch.rowKey || batch.batchNo] && (
                                                <tr className="expand-content">
                                                    <td colSpan="8">
                                                        <div className="expanded-details">
                                                            <div className="detail-list">
                                                                <h6>Rejected Sleepers ({batch.rejectedSleepers.filter(s => getSCode(s) !== '' && getSCode(s) !== '0').length})</h6>
                                                                <div className="tag-container">
                                                                    {batch.rejectedSleepers.filter(s => getSCode(s) !== '' && getSCode(s) !== '0').map(s => {
                                                                        const sCode = getSCode(s);
                                                                        const sReason = getSReason(s);
                                                                        return (
                                                                            <span key={sCode} className="tag rejected">
                                                                                <strong>{sCode}</strong>
                                                                                {sReason && <span className="tag-reason"> ({sReason})</span>}
                                                                                <i onClick={() => removeRejection(batch.rowKey, sCode)}>×</i>
                                                                            </span>
                                                                        );
                                                                    })}
                                                                    {batch.rejectedSleepers.filter(s => getSCode(s) !== '' && getSCode(s) !== '0').length === 0 && <span className="empty">None</span>}
                                                                </div>
                                                            </div>
                                                            <div className="detail-list">
                                                                <h6>Epoxy Treated (ET) ({batch.etSleepers.filter(s => getSCode(s) !== '' && getSCode(s) !== '0').length})</h6>
                                                                <div className="tag-container">
                                                                    {batch.etSleepers.filter(s => getSCode(s) !== '' && getSCode(s) !== '0').map(s => {
                                                                        const sCode = getSCode(s);
                                                                        const sReason = getSReason(s);
                                                                        return (
                                                                            <span key={sCode} className="tag et">
                                                                                <strong>{sCode}</strong>
                                                                                {sReason && <span className="tag-reason"> ({sReason})</span>}
                                                                                <i onClick={() => removeEt(batch.rowKey, sCode)}>×</i>
                                                                            </span>
                                                                        );
                                                                    })}
                                                                    {batch.etSleepers.filter(s => getSCode(s) !== '' && getSCode(s) !== '0').length === 0 && <span className="empty">None</span>}
                                                                </div>
                                                            </div>
                                                            <div className="detail-list">
                                                                <h6>MF Tested ({batch.mfTestedSleepers.filter(s => getSCode(s) !== '' && getSCode(s) !== '0').length})</h6>
                                                                <div className="tag-container">
                                                                    {batch.mfTestedSleepers.filter(s => getSCode(s) !== '' && getSCode(s) !== '0').map(s => {
                                                                        const sCode = getSCode(s);
                                                                        return (
                                                                            <span key={sCode} className="tag mf">{sCode}</span>
                                                                        );
                                                                    })}
                                                                    {batch.mfTestedSleepers.filter(s => getSCode(s) !== '' && getSCode(s) !== '0').length === 0 && <span className="empty">None</span>}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {/* Section: Visual Photo Inspection Capture */}
                    <ImageCaptureComponent
                        images={capturedImages}
                        onImagesChange={handleImagesChange}
                        minImages={5}
                        maxImages={10}
                        required={true}
                    />

                    {/* Section 3: Final Verdict Data Entry */}
                    <section className="section verdict-entry-modern">
                        <div className="section-title-bar">
                            <div className="title-left">
                                <span className="section-step-num">03</span>
                                <h3>Section 3: Final Verdict (Data Entry)</h3>
                            </div>
                            <div className="title-right">
                                <span className="verdict-hint-tag">Log Rejections & Epoxy Treatments (ET)</span>
                            </div>
                        </div>

                        <div className="verdict-cards-grid">
                            {/* Card 1: Add Rejection */}
                            <div className={`verdict-interactive-card card-rejection ${activeAction === 'rejection' ? 'expanded' : ''}`}>
                                <div
                                    className="verdict-card-header"
                                    onClick={() => setActiveAction(activeAction === 'rejection' ? null : 'rejection')}
                                >
                                    <div className="header-left-group">
                                        <span className="action-icon-badge icon-rejection">✕</span>
                                        <div>
                                            <h4 className="card-title-red">Log Sleeper Rejection</h4>
                                            <p className="card-subtitle">Record defective or rejected sleepers by batch</p>
                                        </div>
                                    </div>
                                    <div className="header-right-group">
                                        <span className="status-pill-toggle red-toggle">
                                            {activeAction === 'rejection' ? 'Collapse ▲' : '+ Add Rejection ▼'}
                                        </span>
                                    </div>
                                </div>

                                {activeAction === 'rejection' && (
                                    <div className="verdict-form-body">
                                        <div className="form-row-2col">
                                            <div className="form-input-group">
                                                <label>Batch Number <span className="req">*</span></label>
                                                <ModernSearchableSelect
                                                    value={rejectionEntry.batchNo}
                                                    onChange={(val) => setRejectionEntry({ ...rejectionEntry, batchNo: val, sleeperNo: '' })}
                                                    options={batches.map(b => ({ value: b.rowKey, label: `Batch ${b.batchNo}${b.dateCasted ? ` (${b.dateCasted})` : ''}` }))}
                                                    placeholder="Search or Select Batch"
                                                    theme="red"
                                                />
                                            </div>
                                            <div className="form-input-group">
                                                <label>Sleeper Number <span className="req">*</span></label>
                                                <ModernSearchableSelect
                                                    value={rejectionEntry.sleeperNo}
                                                    onChange={(val) => setRejectionEntry({ ...rejectionEntry, sleeperNo: val })}
                                                    options={naturalSortSleepers(batches.find(b => b.rowKey === rejectionEntry.batchNo)?.acceptedSleepers || [])
                                                        .map(s => {
                                                            const code = getSCode(s);
                                                            return { value: code, label: code };
                                                        })
                                                        .filter(opt => Boolean(opt.value) && opt.value !== '0')}
                                                    placeholder={rejectionEntry.batchNo ? "Search or Select Sleeper" : "Select Batch first"}
                                                    disabled={!rejectionEntry.batchNo}
                                                    theme="red"
                                                />
                                            </div>
                                        </div>
                                        <div className="form-input-group full-width-input">
                                            <label>Reason for Rejection <span className="req">*</span></label>
                                            <select
                                                value={rejectionEntry.reason}
                                                onChange={(e) => setRejectionEntry({ ...rejectionEntry, reason: e.target.value })}
                                            >
                                                <option value="">Select Reason for Rejection</option>
                                                <option value="Surface Crack">Surface Crack</option>
                                                <option value="Dimensional Variation">Dimensional Variation</option>
                                                <option value="Honeycombing">Honeycombing</option>
                                                <option value="Broken Edge">Broken Edge</option>
                                                <option value="END DAMAGE">END DAMAGE</option>
                                                <option value="Insert Misalignment">Insert Misalignment</option>
                                                <option value="Rail seat slope">Rail seat slope</option>
                                            </select>
                                        </div>
                                        <button className="btn-submit-verdict btn-red" onClick={handleAddRejection}>
                                            <span>✕</span> Log Rejection Record
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* Card 2: Add ET */}
                            <div className={`verdict-interactive-card card-et ${activeAction === 'et' ? 'expanded' : ''}`}>
                                <div
                                    className="verdict-card-header"
                                    onClick={() => setActiveAction(activeAction === 'et' ? null : 'et')}
                                >
                                    <div className="header-left-group">
                                        <span className="action-icon-badge icon-et">🧪</span>
                                        <div>
                                            <h4 className="card-title-blue">Log Epoxy Treatment (ET)</h4>
                                            <p className="card-subtitle">Record epoxy-treated sleepers with defect reasons</p>
                                        </div>
                                    </div>
                                    <div className="header-right-group">
                                        <span className="status-pill-toggle blue-toggle">
                                            {activeAction === 'et' ? 'Collapse ▲' : '+ Add ET ▼'}
                                        </span>
                                    </div>
                                </div>

                                {activeAction === 'et' && (
                                    <div className="verdict-form-body">
                                        <div className="form-row-2col">
                                            <div className="form-input-group">
                                                <label>Batch Number <span className="req">*</span></label>
                                                <ModernSearchableSelect
                                                    value={etEntry.batchNo}
                                                    onChange={(val) => setEtEntry({ ...etEntry, batchNo: val, sleeperNo: '' })}
                                                    options={batches.map(b => ({ value: b.rowKey, label: `Batch ${b.batchNo}${b.dateCasted ? ` (${b.dateCasted})` : ''}` }))}
                                                    placeholder="Search or Select Batch"
                                                    theme="blue"
                                                />
                                            </div>
                                            <div className="form-input-group">
                                                <label>Sleeper Number <span className="req">*</span></label>
                                                <ModernSearchableSelect
                                                    value={etEntry.sleeperNo}
                                                    onChange={(val) => setEtEntry({ ...etEntry, sleeperNo: val })}
                                                    options={naturalSortSleepers(batches.find(b => b.rowKey === etEntry.batchNo)?.acceptedSleepers || [])
                                                        .map(s => {
                                                            const code = getSCode(s);
                                                            return { value: code, label: code };
                                                        })
                                                        .filter(opt => Boolean(opt.value) && opt.value !== '0')}
                                                    placeholder={etEntry.batchNo ? "Search or Select Sleeper" : "Select Batch first"}
                                                    disabled={!etEntry.batchNo}
                                                    theme="blue"
                                                />
                                            </div>
                                        </div>
                                        <div className="form-input-group full-width-input">
                                            <label>Reason for Epoxy Treatment <span className="req">*</span></label>
                                            <select
                                                value={etEntry.reason}
                                                onChange={(e) => setEtEntry({ ...etEntry, reason: e.target.value })}
                                            >
                                                <option value="">Select Reason for ET</option>
                                                <option value="Surface Crack">Surface Crack</option>
                                                <option value="Dimensional Variation">Dimensional Variation</option>
                                                <option value="Honeycombing">Honeycombing</option>
                                                <option value="Broken Edge">Broken Edge</option>
                                                <option value="END DAMAGE">END DAMAGE</option>
                                                <option value="Minor Pitting">Minor Pitting</option>
                                            </select>
                                        </div>
                                        <button className="btn-submit-verdict btn-blue" onClick={handleAddEt}>
                                            <span>🧪</span> Log Epoxy Treatment Record
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </section>
                </div>

                {/* Section 4: Final Inspection Result */}
                <section className="section final-result-section">
                    <div className="section-title-bar">
                        <div className="title-left">
                            <span className="section-step-num">04</span>
                            <h3>Section 4: Final Inspection Result</h3>
                        </div>
                    </div>

                    <div className="final-result-card-body">
                        {/* If Call UOM is SET/Turnout or a UOM in QTY_UOM_RULES (e.g. RMT), show Offered (auto), Rejected (manual) & Accepted (auto) Qty */}
                        {isManualQtyUom && (
                            <div className="set-metrics-container">
                                <div className="set-metrics-header">
                                    <span className="set-metrics-title">
                                        <span>📦</span> {qtyUomRule ? `${qtyUnitLabel} Inspection Quantities` : 'Set Inspection Quantities (Turnout Sets)'}
                                    </span>
                                    <span style={{ fontSize: '12px', color: '#0369a1', fontWeight: 600 }}>
                                        {qtyUomRule ? 'Accepted Qty = Offered Qty - Rejected Qty' : 'Accepted Sets = Offered Sets - Rejected Sets'}
                                    </span>
                                </div>
                                <div className="set-metrics-grid">
                                    <div className="set-kpi-card offered">
                                        <span className="set-kpi-label">{qtyUomRule ? 'Offered Qty' : 'Offered Sets Qty'}</span>
                                        <div className="set-kpi-value">
                                            {offeredSetsQty} <span className="set-kpi-sub">{qtyUnitLabel}</span>
                                        </div>
                                    </div>
                                    <div className="set-kpi-card rejected">
                                        <label className="set-kpi-label" htmlFor="rejectedSetsInput">
                                            {qtyUomRule ? 'Rejected Qty' : 'Rejected Set Qty'} <span style={{ color: '#ef4444' }}>*</span>
                                        </label>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <input
                                                id="rejectedSetsInput"
                                                type={qtyDecimals > 0 ? 'text' : 'number'}
                                                inputMode={qtyDecimals > 0 ? 'decimal' : 'numeric'}
                                                min="0"
                                                max={offeredSetsQty || 0}
                                                step={qtyDecimals > 0 ? 1 / (10 ** qtyDecimals) : 1}
                                                className="set-input-control"
                                                value={rejectedQtyInput}
                                                placeholder="0"
                                                onChange={(e) => {
                                                    const result = sanitizeQtyInput(e.target.value, qtyDecimals, offeredSetsQty);
                                                    if (!result) return;
                                                    setRejectedQtyInput(result.text);
                                                    setRejectedSetsQty(result.value);
                                                }}
                                            />
                                            <span className="set-kpi-sub" style={{ fontWeight: 700, color: '#64748b' }}>{qtyUnitLabel}</span>
                                        </div>
                                    </div>
                                    <div className="set-kpi-card accepted">
                                        <span className="set-kpi-label">{qtyUomRule ? 'Accepted Qty' : 'Accepted Sets Qty'}</span>
                                        <div className="set-kpi-value" style={{ color: '#15803d' }}>
                                            {acceptedSetsQty} <span className="set-kpi-sub">{qtyUnitLabel}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Inspection Quantities Metric Cards */}
                        <div className="kpi-metrics-grid-modern">
                            <div className="kpi-box kpi-offered">
                                <span className="kpi-num">{totalOfferedNow}</span>
                                <span className="kpi-title">Offered Now</span>
                            </div>
                            <div className="kpi-box kpi-accepted">
                                <span className="kpi-num">{totalAccepted}</span>
                                <span className="kpi-title">Accepted</span>
                            </div>
                            <div className="kpi-box kpi-rejected">
                                <span className="kpi-num">{totalRejected}</span>
                                <span className="kpi-title">Rejected</span>
                            </div>
                            <div className="kpi-box kpi-et">
                                <span className="kpi-num">{totalEt}</span>
                                <span className="kpi-title">ET Sleepers</span>
                            </div>
                            <div className="kpi-box kpi-batches">
                                <span className="kpi-num">{batches.length}</span>
                                <span className="kpi-title">Total Batches</span>
                            </div>
                        </div>

                        {/* Action Buttons Row with Concurrency Lockout */}
                        <div className="final-action-buttons-row">
                            <button
                                className="btn-action-custom btn-save-draft"
                                onClick={handleSaveDraft}
                                disabled={isProcessing}
                                style={{ opacity: isProcessing ? 0.6 : 1, cursor: isProcessing ? 'not-allowed' : 'pointer' }}
                            >
                                {activeActionLoading === 'draft' ? '⏳ Saving Draft...' : '💾 SAVE DRAFT'}
                            </button>
                            <button
                                className="btn-action-custom btn-pause-inspection"
                                onClick={() => setShowPauseModal(true)}
                                disabled={isProcessing}
                                style={{ opacity: isProcessing ? 0.6 : 1, cursor: isProcessing ? 'not-allowed' : 'pointer' }}
                            >
                                {activeActionLoading === 'pause' ? '⏳ Pausing...' : '⏸️ PAUSE INSPECTION'}
                            </button>
                            <button
                                type="button"
                                className="btn-action-custom btn-cancel-inspection"
                                onClick={() => setShowCancelModal(true)}
                                disabled={isProcessing}
                                style={{ opacity: isProcessing ? 0.6 : 1, cursor: isProcessing ? 'not-allowed' : 'pointer' }}
                            >
                                🚫 CANCEL
                            </button>
                            <button
                                className="btn-action-custom btn-finish-inspection"
                                onClick={() => {
                                    if (!capturedImages || capturedImages.length < 5) {
                                        alert(`❌ At least 5 inspection photos are required to finish the inspection (Currently: ${capturedImages?.length || 0})`);
                                        return;
                                    }
                                    const photosWithoutRemark = photosMissingRemark(capturedImages);
                                    if (photosWithoutRemark.length) {
                                        setPhotoRemarkNotice(`Enter a remark for inspection photo #${photosWithoutRemark.join(', #')}.`);
                                        return;
                                    }
                                    setShowCallResultModal(true);
                                }}
                                disabled={isProcessing}
                                style={{ opacity: isProcessing ? 0.6 : 1, cursor: isProcessing ? 'not-allowed' : 'pointer' }}
                            >
                                {activeActionLoading === 'finish' ? '⏳ Completing...' : '✅ FINISH INSPECTION'}
                            </button>
                        </div>
                    </div>
                </section>
            </main>

            <CallCancellationModal
                isOpen={showCancelModal}
                onClose={() => setShowCancelModal(false)}
                call={call}
                onSuccess={() => {
                    const callNo = call?.requestId || call?.callNo || call?.call_no || call?.id;
                    if (callNo) {
                        localStorage.removeItem(`inspection_draft_${callNo}`);
                    }
                    setShowCancelModal(false);
                    if (onBack) onBack();
                }}
            />

            <PauseInspectionModal
                isOpen={showPauseModal}
                onClose={() => setShowPauseModal(false)}
                onConfirm={({ reason, remarks }) => {
                    setShowPauseModal(false);
                    handleWorkflowAction('PAUSE', { pauseReason: reason, remarks });
                }}
                callNo={call?.requestId || call?.callNo || call?.call_no || call?.callNumber || icForm?.callNo || summaryData?.callNo || call?.id}
                productType="Concrete Sleeper Inspection"
                isSubmitting={activeActionLoading === 'pause'}
            />

            <CallResultDispatchModal
                isOpen={showCallResultModal}
                onClose={() => setShowCallResultModal(false)}
                systemStatus={getCalculatedSleeperSystemStatus()}
                allowPartiallyAccepted={false}
                callNo={call?.requestId || call?.callNo || call?.call_no || call?.callNumber || icForm?.callNo || summaryData?.callNo || call?.id}
                productType="Concrete Sleeper Inspection"
                testChargeProduct="SLEEPER"
                isSubmitting={activeActionLoading === 'finish'}
                onConfirm={({ callResult, remarks: finishRemarks }) => {
                    setShowCallResultModal(false);
                    handleWorkflowAction('FINISH', { callResult, systemStatus: getCalculatedSleeperSystemStatus(), remarks: finishRemarks });
                }}
            />
        </div>
    );
};

export default FinalInspectionScreen;
