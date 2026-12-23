import React, { useState, useEffect } from 'react';
import FinalInspectionScreen from './FinalInspectionScreen';
import PendingCallDetailsModal from '../../../components/PendingCallDetailsModal';
import ResumeCallModal from '../../../components/ResumeCallModal';
import Notification from '../../../components/Notification';
import CorrectionSlipModal from '../../../components/CorrectionSlipModal';
import CorrectionSlipListModal from '../../../components/CorrectionSlipListModal';
import AnnexureUploadModal from '../../../components/AnnexureUploadModal';
import AnnexuresModal from '../../../components/AnnexuresModal';
import GenerateCaseLetterModal from '../../../components/GenerateCaseLetterModal';
import './AttendingCallDashboard.css';
import { apiService, API_BASE_URL } from '../../../services/api';
import { getStoredUser } from '../../../services/authService';
import { viewSignedCertificate, getAnnexureDocuments } from '../../../services/certificateService';
import { useShift } from '../../../context/ShiftContext';
import { generateCallLetterPDF } from '../../../utils/generateCallLetterPDF';
import {
    fetchCorrectionSlipDocument,
    fetchCorrectionSlipDocuments,
    fetchCorrectionSlip,
    viewCorrectionSlipPdf,
    downloadAllCorrectionSlips,
    downloadMergedIcAndCorrectionSlip
} from '../../../services/correctionSlipService';
import { downloadOrNotifyCaseLetter, fetchSavedCaseLetterInfo, viewSavedCaseLetterPdf } from '../../../services/caseLetterService';
import { getQtyUomRule, roundQty } from '../../../utils/uomQuantity';
import { getCaseRioMismatch, formatCaseRioError, ensureIeRioStored, CaseRioLockedAction } from '../../../utils/caseRioCheck';

const resolveSleeperCaseNo = (rawCaseNo, rio) => {
    if (!rawCaseNo || !String(rawCaseNo).trim()) return '-';
    const parts = String(rawCaseNo).split(',').map(s => s.trim()).filter(Boolean);
    const effectiveRio = rio || (typeof localStorage !== 'undefined' ? localStorage.getItem('plantRio') : '');
    if (effectiveRio && String(effectiveRio).trim()) {
        const firstLetter = String(effectiveRio).trim().charAt(0).toUpperCase();
        const matched = parts.find(p => p.toUpperCase().startsWith(firstLetter));
        if (matched) return matched;
    }
    return parts[0] || '-';
};

const isSetOrTurnout = (sleeperType, uom) => {
    const u = String(uom || '').toUpperCase();
    if (u.includes('SET')) return true;
    const st = String(sleeperType || '').toUpperCase();
    return st.includes('SET') || st.includes('PNC') || st.includes('TURNOUT') || st.includes('4865') || st.includes('9790') || st.includes('4218') || st.includes('4732') || st.includes('DERAIL');
};

const getEffectiveUom = (call) => {
    if (!call) return 'Nos.';
    const rawUom = call.uom || call.unit || call.callUnit;
    // Measured UOMs configured in QTY_UOM_RULES (e.g. RMT / Mtr) keep the PO's own UOM, never Set
    if (rawUom && getQtyUomRule(rawUom)) return rawUom;
    if (rawUom && rawUom.toUpperCase().includes('SET')) return 'Set';
    const type = call.sleeperType || call.productType || call.product_type;
    if (isSetOrTurnout(type, rawUom)) return 'Set';
    return rawUom || 'Nos.';
};

const AttendingCallDashboard = ({ mode }) => {
    const { dutyUnit } = useShift();
    const [internalActiveTab, setInternalActiveTab] = useState(() => {
        return sessionStorage.getItem('attendingCallActiveTab') || 'pending';
    });

    const activeTab = mode || internalActiveTab;

    const handleTabChange = (tab) => {
        setInternalActiveTab(tab);
        sessionStorage.setItem('attendingCallActiveTab', tab);
    };

    useEffect(() => {
        if (mode) {
            setInternalActiveTab(mode);
            sessionStorage.setItem('attendingCallActiveTab', mode);
        }
    }, [mode]);

    useEffect(() => {
        const handleTabEvent = (e) => {
            if (e.detail && e.detail.tab) {
                setInternalActiveTab(e.detail.tab);
            }
        };
        window.addEventListener('attendingTabChange', handleTabEvent);
        return () => window.removeEventListener('attendingTabChange', handleTabEvent);
    }, []);
    const [selectedCall, setSelectedCall] = useState(() => {
        const saved = sessionStorage.getItem('activeInspectionCall');
        try {
            return saved ? JSON.parse(saved) : null;
        } catch (e) {
            return null;
        }
    });
    const [isInspecting, setIsInspecting] = useState(() => {
        return sessionStorage.getItem('isInspectingCall') === 'true';
    });
    const [showDetailsPopup, setShowDetailsPopup] = useState(false);
    const [popupCall, setPopupCall] = useState(null);

    const [showDetailsModal, setShowDetailsModal] = useState(false);
    const [selectedCallForView, setSelectedCallForView] = useState(null);
    const [selectedCallActions, setSelectedCallActions] = useState([]);

    const [showShiftModal, setShowShiftModal] = useState(false);
    const [selectedCallForShift, setSelectedCallForShift] = useState(null);
    const [isResumeShift, setIsResumeShift] = useState(true);

    const [pendingCalls, setPendingCalls] = useState([]);
    const [, setRioVersion] = useState(0);
    const [searchTerm, setSearchTerm] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [showSchedulePopup, setShowSchedulePopup] = useState(false);
    const [selectedCallForSchedule, setSelectedCallForSchedule] = useState(null);
    const [downloadingIcId, setDownloadingIcId] = useState(null);
    const [confirmDialog, setConfirmDialog] = useState({
        isOpen: false,
        title: '',
        callNo: '',
        message: '',
        details: '',
        confirmText: 'Confirm',
        cancelText: 'Cancel',
        type: 'warning',
        onConfirm: null
    });

    const getModuleName = (id) => {
        const modules = {
            1: 'Plant Profile',
            2: 'Stress Bench Master',
            3: 'Raw Material Source',
            4: 'Mix Design',
            5: 'Production Declaration',
            6: 'Cement',
            7: 'Admixture',
            8: 'Aggregates',
            9: 'SGCI Insert',
            10: 'Dowel',
            11: 'Epoxy Treated'
        };
        return modules[id] || `Module ${id}`;
    };

    const [issuanceCalls, setIssuanceCalls] = useState([]);
    const [completedCalls, setCompletedCalls] = useState([]);
    const [closedCalls, setClosedCalls] = useState([]);
    const [selectedIbsDetail, setSelectedIbsDetail] = useState(null);
    const [correctionSlipRow, setCorrectionSlipRow] = useState(null);
    const [slipListModalCall, setSlipListModalCall] = useState(null);
    const [isCorrectionSlipViewOnly, setIsCorrectionSlipViewOnly] = useState(false);
    const [slipStatusMap, setSlipStatusMap] = useState({});
    const [slipDocsMap, setSlipDocsMap] = useState({});
    const [slipDownloadState, setSlipDownloadState] = useState({});
    const [mergedDownloadState, setMergedDownloadState] = useState({});
    const [sendIbsCallRow, setSendIbsCallRow] = useState(null);
    const [selectedActionCall, setSelectedActionCall] = useState(null);
    const [pdfLoading, setPdfLoading] = useState(false);
    const [isSendingIbs, setIsSendingIbs] = useState(false);
    const [expandedActions, setExpandedActions] = useState({});
    const [notification, setNotification] = useState({ message: '', type: 'info' });
    const [uploadAnnexureModal, setUploadAnnexureModal] = useState({ isOpen: false, call: null });
    const [annexuresModal, setAnnexuresModal] = useState({ isOpen: false, call: null });
    const [generateCaseLetterModalCall, setGenerateCaseLetterModalCall] = useState(null);
    const [downloadingCaseLetterCall, setDownloadingCaseLetterCall] = useState(null);
    const [hasUploadedDocs, setHasUploadedDocs] = useState(false);
    const [checkingDocs, setCheckingDocs] = useState(false);

    // Check correction slip existence when a closed call action modal is opened
    useEffect(() => {
        if (selectedActionCall) {
            const isClosed = selectedActionCall.isClosed || activeTab === 'closed';
            const callNo = selectedActionCall.requestId || selectedActionCall.call_no || selectedActionCall.callNo || selectedActionCall.id;
            if (isClosed && callNo && slipDocsMap[callNo] === undefined) {
                fetchCorrectionSlipDocuments(callNo).then(docs => {
                    const list = Array.isArray(docs) ? docs : [];
                    setSlipDocsMap(prev => ({ ...prev, [callNo]: list }));
                    setSlipStatusMap(prev => ({ ...prev, [callNo]: list.length > 0 }));
                }).catch(() => {});
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedActionCall, activeTab]);

    useEffect(() => {
        let isMounted = true;
        const targetCall = selectedActionCall || sendIbsCallRow;
        if (targetCall) {
            const callNo = targetCall.requestId || targetCall.call_no || targetCall.callNo || targetCall.id;
            if (callNo) {
                setCheckingDocs(true);
                fetchSavedCaseLetterInfo(callNo)
                    .then(res => {
                        if (isMounted) {
                            setHasUploadedDocs(Boolean(res && res.exists));
                        }
                    })
                    .catch(err => {
                        if (isMounted) {
                            console.warn("Could not check case letter for call:", err);
                            setHasUploadedDocs(false);
                        }
                    })
                    .finally(() => {
                        if (isMounted) {
                            setCheckingDocs(false);
                        }
                    });
            } else {
                setHasUploadedDocs(false);
                setCheckingDocs(false);
            }
        }
        return () => {
            isMounted = false;
        };
    }, [selectedActionCall, sendIbsCallRow]);

    const showNotification = (message, type = 'info') => {
        setNotification({ message, type });
    };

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
        const callNo = call?.requestId || call?.call_no || call?.callNo || call?.id || '';
        if (!callNo) {
            showNotification('Call number not found.', 'error');
            return;
        }

        const docs = slipDocsMap[callNo];
        if (docs !== undefined && (!docs || docs.length === 0)) {
            showNotification('No correction slip has been found this call', 'info');
            return;
        }

        setMergedDownloadState(prev => ({ ...prev, [callNo]: true }));
        try {
            const res = await downloadMergedIcAndCorrectionSlip(callNo, {
                onNotFound: (msg) => {
                    showNotification(msg || 'No correction slip has been found this call', 'info');
                }
            });
            if (res) {
                showNotification('Merged IC & Correction Slip downloaded successfully!', 'success');
            }
        } catch (err) {
            const msg = err.message || '';
            if (msg.toLowerCase().includes('no correction slip')) {
                showNotification('No correction slip has been found this call', 'info');
            } else {
                showNotification('Failed to download merged IC & Correction Slip: ' + msg, 'error');
            }
        } finally {
            setMergedDownloadState(prev => ({ ...prev, [callNo]: false }));
        }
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
                        padding: '4px 10px',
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
                            fontSize: '14px',
                            padding: '0 2px',
                            color: '#0284c7'
                        }}
                    >
                        ℹ️
                    </button>
                )}
            </div>
        );
    };

    const handleConfirmSendToIbs = async () => {
        if (!sendIbsCallRow) return;
        const resolvedCase = (sendIbsCallRow?.rio || sendIbsCallRow?.plantRio)
            ? resolveSleeperCaseNo(sendIbsCallRow.caseNo || sendIbsCallRow.ibsCaseNo, sendIbsCallRow.rio || sendIbsCallRow.plantRio)
            : null;
        const rioMismatch = getCaseRioMismatch(sendIbsCallRow, resolvedCase);
        if (rioMismatch) {
            showNotification(formatCaseRioError(rioMismatch), 'error');
            return;
        }
        setIsSendingIbs(true);
        try {
            const callNo = sendIbsCallRow.requestId || sendIbsCallRow.callNo || sendIbsCallRow.call_no || sendIbsCallRow.id;
            
            // Perform real-time validation for uploaded documents
            let isDocAttached = hasUploadedDocs;
            if (!isDocAttached && callNo) {
                try {
                    const res = await getAnnexureDocuments(callNo, 'SLEEPER');
                    const docs = (res && res.success && Array.isArray(res.data)) ? res.data : [];
                    isDocAttached = docs.length > 0;
                    if (isDocAttached) {
                        setHasUploadedDocs(true);
                    }
                } catch (e) {
                    console.warn("Error checking documents before send to IBS:", e);
                }
            }

            if (!isDocAttached) {
                showNotification('Document upload is mandatory before sending call to IBS. Please upload required documents first.', 'warning');
                setIsSendingIbs(false);
                return;
            }

            const user = getStoredUser();
            const userId = user?.userId || localStorage.getItem('userId');
            const payload = {
                workflowTransitionId: sendIbsCallRow.workflowTransitionId || sendIbsCallRow.id,
                moduleId: sendIbsCallRow.moduleId || 2,
                requestId: sendIbsCallRow.requestId || sendIbsCallRow.callNo,
                action: 'SEND_CALL_TO_IBS',
                remarks: 'Send call to IBS confirmed by IE',
                actionBy: Number(userId || 0)
            };

            await apiService.performTransitionAction(payload);
            showNotification(`Call ${payload.requestId} has been successfully sent to IBS!`, 'success');
            setCompletedCalls(prev => prev.filter(c => (c.requestId || c.callNo) !== payload.requestId && c.id !== sendIbsCallRow.id));
            setSendIbsCallRow(null);
            fetchClosedCalls();
        } catch (err) {
            console.error('Error sending call to IBS:', err);
            showNotification(err.message || 'Failed to send call to IBS. Please try again.', 'error');
        } finally {
            setIsSendingIbs(false);
        }
    };

    const loadCalls = async (tabToLoad = activeTab) => {
        setIsLoading(true);
        try {
            const user = getStoredUser();
            const userId = user?.userId || localStorage.getItem('userId');
            const activeDutyUnit = dutyUnit || localStorage.getItem('dutyUnit') || localStorage.getItem('plantId');

            // All four tabs (Pending, Issuance of IC, Completed, Closed) are fetched by the IE assigned in the
            // workflow transaction (userId) and, when a duty plant is selected, that plant (activeDutyUnit).
            // No POI/plant-mapping filter: a call assigned to this IE is shown even for an unmapped plant.

            const isNonPendingActionOrStatus = (c) => {
                const action = (c.action || '').toUpperCase();
                const status = (c.status || '').toUpperCase();
                const jobStatus = (c.jobStatus || '').toUpperCase();
                return (
                    action === 'FINISH' ||
                    action === 'COMPLETED' ||
                    action === 'IC_ISSUE' ||
                    action === 'ISSUE IC' ||
                    action === 'IC_GENERATION' ||
                    action === 'GENERATE_IC' ||
                    action === 'DSC_SIGN_IC' ||
                    action.includes('CANCEL') ||
                    action.includes('WITHDRAW') ||
                    action.includes('SEND_CALL_TO_IBS') ||
                    action.includes('CLOSED') ||
                    jobStatus === 'COMPLETED' ||
                    jobStatus === 'FINISH' ||
                    jobStatus === 'IC_ISSUE' ||
                    jobStatus === 'ISSUE IC' ||
                    jobStatus === 'IC_GENERATION' ||
                    jobStatus === 'GENERATED' ||
                    jobStatus === 'IC_SIGNED' ||
                    jobStatus.includes('CANCEL') ||
                    jobStatus.includes('WITHDRAW') ||
                    jobStatus.includes('SEND_CALL_TO_IBS') ||
                    jobStatus.includes('CLOSED') ||
                    status === 'COMPLETED' ||
                    status === 'IC_ISSUE' ||
                    status === 'IC_GENERATION' ||
                    status === 'GENERATED' ||
                    status === 'IC_SIGNED' ||
                    status.includes('CANCEL') ||
                    status.includes('WITHDRAW') ||
                    status.includes('SEND_CALL_TO_IBS') ||
                    status.includes('CLOSED')
                );
            };

            const isClosedOrSentToIbs = (c) => {
                const action = (c.action || '').toUpperCase();
                const status = (c.status || '').toUpperCase();
                const jobStatus = (c.jobStatus || '').toUpperCase();
                return action.includes('SEND_CALL_TO_IBS') || action.includes('SENT_TO_IBS') || action.includes('CLOSED') ||
                       status.includes('SEND_CALL_TO_IBS') || status.includes('SENT_TO_IBS') || status.includes('CLOSED') ||
                       jobStatus.includes('SEND_CALL_TO_IBS') || jobStatus.includes('SENT_TO_IBS') || jobStatus.includes('CLOSED') ||
                       action.includes('CANCEL') || status.includes('CANCEL') || jobStatus.includes('CANCEL') ||
                       action === 'BLOCKED' || status === 'BLOCKED' || jobStatus === 'BLOCKED';
            };

            // Vendor-withdrawn calls are listed under Completed Calls (same as RailPad / ERC)
            const isWithdrawn = (c) => {
                const action = (c.action || '').toUpperCase();
                const status = (c.status || '').toUpperCase();
                const jobStatus = (c.jobStatus || '').toUpperCase();
                return action.includes('WITHDRAW') || status.includes('WITHDRAW') || jobStatus.includes('WITHDRAW');
            };

            if (tabToLoad === 'closed') {
                const closedRes = await apiService.getClosedFinalCalls(activeDutyUnit, userId);
                const closedData = (closedRes && closedRes.responseData) ? closedRes.responseData : (Array.isArray(closedRes) ? closedRes : []);
                const mappedClosed = closedData.map(item => {
                    const action = (item.action || '').toUpperCase();
                    const status = (item.status || '').toUpperCase();
                    const jobStatus = (item.jobStatus || '').toUpperCase();
                    let displayStatus = 'Closed - Sent to IBS';
                    if (action.includes('CANCEL') || status.includes('CANCEL') || jobStatus.includes('CANCEL')) {
                        displayStatus = 'Cancelled';
                    } else if (action.includes('WITHDRAW') || status.includes('WITHDRAW') || jobStatus.includes('WITHDRAW')) {
                        displayStatus = 'Withdrawn';
                    } else if (action === 'BLOCKED' || status === 'BLOCKED' || jobStatus === 'BLOCKED') {
                        displayStatus = 'Blocked';
                    }
                    return {
                        ...item,
                        id: item.workflowTransitionId || item.id,
                        requestId: item.requestId || item.callNo,
                        status: displayStatus,
                        checked: false
                    };
                });
                setClosedCalls(mappedClosed);
            } else if (tabToLoad === 'pending') {
                // 1. List of Calls Pending: ONLY trigger pending workflow transitions
                const res = await apiService.getAllPendingWorkflowTransitions('Main IE', userId, activeDutyUnit);
                const pendingData = (res && res.responseData) ? res.responseData : [];

                // Pending calls come from the workflow transaction's assigned_to_user (assignedTo=userId, plus
                // plantId when a duty unit is selected), so no extra POI/plant-mapping filter: a call assigned
                // to this IE is shown even if the IE is not mapped to that plant's POI.
                const pendingList = pendingData.filter(item => !isNonPendingActionOrStatus(item)).map(item => {
                    let displayStatus = item.jobStatus;
                    if (!displayStatus || displayStatus === 'PENDING') {
                        if (item.scheduleDate || item.scheduledDate || item.action === 'MAIN_IE_SCHEDULE_CALL') {
                            displayStatus = 'SCHEDULED';
                        } else if (item.status === 'RIO_VERIFIED' || item.action === 'VERIFY') {
                            displayStatus = 'RIO_VERIFIED';
                        } else {
                            displayStatus = item.status || 'RIO_VERIFIED';
                        }
                    }
                    return {
                        ...item,
                        id: item.workflowTransitionId,
                        status: displayStatus,
                        jobStatus: displayStatus,
                        checked: false
                    };
                });

                setPendingCalls(pendingList);
            } else if (tabToLoad === 'completed') {
                // 2. Completed Calls tab: ONLY call getCompletedFinalCalls
                const completedRes = await apiService.getCompletedFinalCalls(activeDutyUnit, userId);
                const completedDataAll = (completedRes && completedRes.responseData) ? completedRes.responseData : (Array.isArray(completedRes) ? completedRes : []);

                const isSignedOrArchived = (c) => {
                    const action = (c.action || '').toUpperCase();
                    const status = (c.status || '').toUpperCase();
                    const jobStatus = (c.jobStatus || '').toUpperCase();
                    return (
                        action === 'GENERATE_IC' ||
                        action === 'IC_GENERATION' ||
                        action === 'DSC_SIGN_IC' ||
                        action === 'IC_SIGNED' ||
                        jobStatus === 'GENERATE_IC' ||
                        jobStatus === 'IC_GENERATION' ||
                        jobStatus === 'GENERATED' ||
                        jobStatus === 'DSC_SIGN_IC' ||
                        jobStatus === 'IC_SIGNED' ||
                        status === 'GENERATE_IC' ||
                        status === 'IC_GENERATION' ||
                        status === 'GENERATED' ||
                        status === 'DSC_SIGN_IC' ||
                        status === 'IC_SIGNED'
                    );
                };

                const uniqueCompletedMap = new Map();
                completedDataAll.forEach(item => {
                    const reqId = item.requestId || item.callNo;
                    if (reqId) {
                        if (!uniqueCompletedMap.has(reqId) || (item.workflowTransitionId > uniqueCompletedMap.get(reqId).workflowTransitionId)) {
                            uniqueCompletedMap.set(reqId, item);
                        }
                    }
                });
                const dedupedCompleted = Array.from(uniqueCompletedMap.values());

                const finalCompletedCalls = dedupedCompleted.filter(c => {
                    return (isSignedOrArchived(c) || isWithdrawn(c)) && !isClosedOrSentToIbs(c);
                }).map(item => {
                    const action = (item.action || '').toUpperCase();
                    const jobStatus = (item.jobStatus || '').toUpperCase();
                    const status = (item.status || '').toUpperCase();
                    let displayStatus = 'Completed - E-Signed';
                    if (action.includes('CANCEL') || jobStatus.includes('CANCEL') || status.includes('CANCEL')) {
                        displayStatus = 'Cancelled';
                    } else if (action.includes('WITHDRAW') || jobStatus.includes('WITHDRAW') || status.includes('WITHDRAW')) {
                        displayStatus = 'Withdrawn';
                    }
                    return {
                        ...item,
                        id: item.workflowTransitionId,
                        status: displayStatus,
                        jobStatus: 'COMPLETED',
                        isWithdrawn: isWithdrawn(item),
                        checked: false
                    };
                });

                setCompletedCalls(finalCompletedCalls);
            } else {
                // 3. Issuance of IC tab: call getCompletedFinalCalls
                const completedRes = await apiService.getCompletedFinalCalls(activeDutyUnit, userId);
                const completedDataAll = (completedRes && completedRes.responseData) ? completedRes.responseData : (Array.isArray(completedRes) ? completedRes : []);

                const isSignedOrArchived = (c) => {
                    const action = (c.action || '').toUpperCase();
                    const status = (c.status || '').toUpperCase();
                    const jobStatus = (c.jobStatus || '').toUpperCase();
                    return (
                        action === 'GENERATE_IC' ||
                        action === 'IC_GENERATION' ||
                        action === 'DSC_SIGN_IC' ||
                        action === 'IC_SIGNED' ||
                        action.includes('CANCEL') ||
                        action.includes('WITHDRAW') ||
                        jobStatus === 'GENERATE_IC' ||
                        jobStatus === 'IC_GENERATION' ||
                        jobStatus === 'GENERATED' ||
                        jobStatus === 'DSC_SIGN_IC' ||
                        jobStatus === 'IC_SIGNED' ||
                        jobStatus.includes('CANCEL') ||
                        jobStatus.includes('WITHDRAW') ||
                        status === 'GENERATE_IC' ||
                        status === 'IC_GENERATION' ||
                        status === 'GENERATED' ||
                        status === 'DSC_SIGN_IC' ||
                        status === 'IC_SIGNED' ||
                        status.includes('CANCEL') ||
                        status.includes('WITHDRAW')
                    );
                };

                const uniqueCompletedMap = new Map();
                completedDataAll.forEach(item => {
                    const reqId = item.requestId || item.callNo;
                    if (reqId) {
                        if (!uniqueCompletedMap.has(reqId) || (item.workflowTransitionId > uniqueCompletedMap.get(reqId).workflowTransitionId)) {
                            uniqueCompletedMap.set(reqId, item);
                        }
                    }
                });
                const dedupedCompleted = Array.from(uniqueCompletedMap.values());

                const certCalls = dedupedCompleted.filter(c => {
                    return !isSignedOrArchived(c) && !isClosedOrSentToIbs(c);
                }).map(item => ({
                    ...item,
                    id: item.workflowTransitionId,
                    status: item.jobStatus || item.status || 'COMPLETED',
                    jobStatus: item.jobStatus || item.status || 'COMPLETED',
                    checked: false
                }));

                setIssuanceCalls(certCalls);
            }
        } catch (error) {
            console.error("Error loading calls:", error);
        } finally {
            setIsLoading(false);
        }
    };

    const fetchPendingCalls = () => loadCalls('pending');
    const fetchIssuanceCalls = () => loadCalls('issuance');
    const fetchCompletedCalls = () => loadCalls('completed');
    const fetchClosedCalls = () => loadCalls('closed');

    useEffect(() => {
        ensureIeRioStored(`${API_BASE_URL}/v1/profile`).then((resolvedRio) => {
            if (resolvedRio) setRioVersion((v) => v + 1);
        });
        loadCalls(activeTab);
    }, [activeTab, dutyUnit]); // Track which call has actions shown

    const toggleCheck = (id) => {
        setPendingCalls(prev => prev.map(call => 
            call.id === id ? { ...call, checked: !call.checked } : call
        ));
    };

    const toggleActions = (id) => {
        setExpandedActions(prev => ({
            ...prev,
            [id]: !prev[id]
        }));
    };

    const handleWorkflowAction = async (call, actionName) => {
        const resolvedCase = (call?.rio || call?.plantRio)
            ? resolveSleeperCaseNo(call.caseNo || call.ibsCaseNo, call.rio || call.plantRio)
            : null;
        const rioMismatch = getCaseRioMismatch(call, resolvedCase);
        if (rioMismatch) {
            showNotification(formatCaseRioError(rioMismatch), 'error');
            return;
        }
        try {
            const user = getStoredUser();
            const payload = {
                workflowTransitionId: call.workflowTransitionId || call.id,
                moduleId: call.moduleId || 0,
                requestId: call.requestId,
                action: actionName,
                remarks: "Action performed from dashboard",
                actionBy: Number(user?.userId || 0)
            };
            
            const response = await apiService.performTransitionAction(payload);
            
            let updatedCall = call;
            if (response && response.responseData) {
                updatedCall = {
                    ...call,
                    ...response.responseData,
                    id: response.responseData.workflowTransitionId
                };
            }
            
            handleInitiate(updatedCall);
        } catch (error) {
            console.error(`Error performing ${actionName}:`, error);
            handleInitiate(call);
        }
    };

    const handleShiftDetailsConfirm = async ({ shift, date, remarks }) => {
        try {
            const user = getStoredUser();
            const call = selectedCallForShift;
            if (!call) return;
            const resolvedCase = (call?.rio || call?.plantRio)
                ? resolveSleeperCaseNo(call.caseNo || call.ibsCaseNo, call.rio || call.plantRio)
                : null;
            const rioMismatch = getCaseRioMismatch(call, resolvedCase);
            if (rioMismatch) {
                showNotification(formatCaseRioError(rioMismatch), 'error');
                return;
            }

            let updatedCall = {
                ...call,
                shift: shift,
                dateOfInspection: date,
                inspectionDate: date,
                date: date
            };

            if (!isResumeShift) {
                try {
                    const payload = {
                        workflowTransitionId: call.id || call.workflowTransitionId,
                        moduleId: call.moduleId || 0,
                        requestId: call.requestId || call.call_no || call.callNumber,
                        action: 'INITIATE_CALL',
                        remarks: remarks || "Initiated inspection with shift details",
                        actionBy: Number(user?.userId || 0)
                    };
                    const response = await apiService.performTransitionAction(payload);
                    if (response && response.responseData) {
                        updatedCall = {
                            ...updatedCall,
                            ...response.responseData,
                            shift: shift,
                            dateOfInspection: date,
                            inspectionDate: date,
                            date: date,
                            id: response.responseData.workflowTransitionId || updatedCall.id
                        };
                    }
                } catch (err) {
                    console.warn("Transition action warning (proceeding to inspection):", err);
                }
            }

            setShowShiftModal(false);
            setSelectedCallForShift(null);
            handleInitiate(updatedCall);
        } catch (error) {
            console.error("Error confirming shift details:", error);
            showNotification("Failed to proceed: " + error.message, 'error');
        }
    };

    const handleInitiate = (call) => {
        setSelectedCall(call);
        setIsInspecting(true);
        sessionStorage.setItem('activeInspectionCall', JSON.stringify(call));
        sessionStorage.setItem('isInspectingCall', 'true');
    };

    const handleOpenViewActions = (call) => {
        // Case number of another RIO: no actions for this IE (button and status badge both land here)
        if (getCaseRioMismatch(call)) return;
        const availableActions = [];
        const jst = (call.jobStatus || call.status || '').toUpperCase();
        if (jst === 'RIO_VERIFIED') {
            availableActions.push('schedule');
        } else if (jst === 'SCHEDULED') {
            availableActions.push('reschedule');
            availableActions.push('start');
        } else if (jst === 'INITIATED' || jst === 'PO_VERIFICATION' || jst === 'RESUME') {
            availableActions.push('resume');
        } else if (jst === 'PAUSED') {
            availableActions.push('enterShiftDetails');
        }
        setSelectedCallForView(call);
        setSelectedCallActions(availableActions);
        setShowDetailsModal(true);
    };

    const handleIssueIC = async (call) => {
        const resolvedCase = (call?.rio || call?.plantRio)
            ? resolveSleeperCaseNo(call.caseNo || call.ibsCaseNo, call.rio || call.plantRio)
            : null;
        const rioMismatch = getCaseRioMismatch(call, resolvedCase);
        if (rioMismatch) {
            showNotification(formatCaseRioError(rioMismatch), 'error');
            return;
        }
        try {
            const currentStatus = (call.jobStatus || call.status || call.action || '').toUpperCase();
            let updatedCall = { ...call };
            
            // Only trigger performTransitionAction if status is not already IC_ISSUE
            if (currentStatus !== 'IC_ISSUE') {
                const user = getStoredUser();
                const effectiveUserId = Number(user?.userId || localStorage.getItem('userId') || call.assignedToUser || 1);
                const rawTransitionId = call.workflowTransitionId || call.transitionId || (call.id && Number(call.id) > 100 ? call.id : 0);
                const payload = {
                    workflowTransitionId: rawTransitionId ? Number(rawTransitionId) : 0,
                    moduleId: Number(call.moduleId || 0),
                    requestId: call.requestId || call.callNo || call.call_no,
                    action: 'IC_ISSUE',
                    remarks: 'System updated status to IC_ISSUE',
                    actionBy: effectiveUserId
                };
                
                try {
                    const res = await apiService.performTransitionAction(payload);
                    if (res && res.responseData) {
                        updatedCall = {
                            ...call,
                            ...res.responseData,
                            id: res.responseData.workflowTransitionId || call.id,
                            workflowTransitionId: res.responseData.workflowTransitionId || call.workflowTransitionId || call.id
                        };
                    }
                } catch (e) {
                    console.warn('Transition to IC_ISSUE warning:', e);
                }
            }

            localStorage.setItem('selectedICCall', JSON.stringify(updatedCall));
            const event = new CustomEvent('navigate', { detail: { target: 'Sleeper Final IC' } });
            window.dispatchEvent(event);
        } catch (error) {
            console.error('Error in handleIssueIC:', error);
            showNotification('Failed to open IC', 'error');
        }
    };

    const handleViewDetails = async (call) => {
        try {
            const summaryRes = await apiService.getInspectionCallSummary(call.requestId || call.callNo || call.id);
            if (summaryRes && summaryRes.responseData) {
                const s = summaryRes.responseData;
                setSelectedActionCall({
                    ...call,
                    poNo: s.poNo || call.poNo || call.requestId,
                    rlyPoSrNo: call.rlyPoSrNo || s.poNo || call.poNo,
                    sleeperType: s.sleeperType || call.sleeperType || call.productType || 'Sleeper',
                    qty: s.qtyOfferedNow ?? call.offeredQty ?? call.totalOffered ?? 0,
                    accepted: s.totalAccepted ?? 0,
                    rejected: s.totalRejected ?? 0,
                    isIssuance: true
                });
            } else {
                setSelectedActionCall({ ...call, isIssuance: true });
            }
        } catch (e) {
            console.error("Error fetching popup call details:", e);
            setSelectedActionCall({ ...call, isIssuance: true });
        }
    };

    const handleDownloadSignedIC = async (call) => {
        if (!call) return;
        const icNumber = call.certificateNo || call.icNumber || call.icNo || call.requestId || call.callNo || call.id;
        if (!icNumber) {
            showNotification('Call / IC number not found.', 'error');
            return;
        }

        const callKey = call.id || call.requestId || icNumber;
        try {
            setDownloadingIcId(callKey);
            const response = await viewSignedCertificate(icNumber);
            const signedData = response?.signedData || response?.responseData?.signedData;
            const fileName = response?.fileName || `${String(icNumber).replace(/[/\\?%*:|"<>]/g, '_')}_signed_IC.pdf`;

            // Sanity check: Ensure returned certificate actually belongs to the requested call/IC
            const reqCallToken = String(call.requestId || call.call_no || call.callNo || icNumber)
                .replace(/[/\\_]/g, '-')
                .split('-')
                .filter(t => t.length >= 6 && /\d/.test(t))[0];
            const respIc = String(response?.icNumber || response?.fileName || '').replace(/[/\\_]/g, '-');
            if (reqCallToken && respIc && !respIc.includes(reqCallToken)) {
                console.warn(`[handleDownloadSignedIC] Mismatched certificate: requested ${reqCallToken}, received ${respIc}`);
                throw new Error('No signed certificate found for this call.');
            }

            if (signedData) {
                const byteCharacters = atob(signedData);
                const byteNumbers = new Array(byteCharacters.length);
                for (let i = 0; i < byteCharacters.length; i++) {
                    byteNumbers[i] = byteCharacters.charCodeAt(i);
                }
                const byteArray = new Uint8Array(byteNumbers);
                const blob = new Blob([byteArray], { type: 'application/pdf' });
                const blobUrl = URL.createObjectURL(blob);

                // Open in a new tab for preview
                window.open(blobUrl, '_blank');

                // Trigger file download
                const link = document.createElement('a');
                link.href = blobUrl;
                link.download = fileName;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                return;
            }

            throw new Error('No signed PDF data found in storage response.');
        } catch (err) {
            console.warn('Error fetching signed certificate:', err);
            const errMsg = err?.message || '';
            if (errMsg.includes('download') || errMsg.includes('Azure') || errMsg.includes('fetch')) {
                showNotification('The signed Inspection Certificate is temporarily unavailable. Please try again in a few moments.', 'error');
            } else if (errMsg.includes('No signed certificate found')) {
                showNotification('The signed Inspection Certificate is not yet available for this call.', 'error');
            } else {
                showNotification(errMsg || 'Unable to retrieve the signed Inspection Certificate.', 'error');
            }
        } finally {
            setDownloadingIcId(null);
        }
    };

    const handleDownloadAnnexures = async (call) => {
        if (!call) return;
        const callNo = call.requestId || call.call_no || call.callNo || call.id;
        if (!callNo) {
            showNotification('Call number not found for this record.', 'error');
            return;
        }

        try {
            // 1. Check Saved Case Letter
            try {
                const caseLetterInfo = await fetchSavedCaseLetterInfo(callNo);
                if (caseLetterInfo && caseLetterInfo.exists && caseLetterInfo.data) {
                    const blob = await viewSavedCaseLetterPdf(callNo);
                    const fileUrl = window.URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
                    window.open(fileUrl, '_blank');
                    showNotification('Case letter opened successfully.', 'success');
                    return;
                }
            } catch (caseErr) {
                console.warn('[Annexures] No case letter found or error checking case letter:', caseErr);
            }

            // 2. Check Uploaded Annexures
            try {
                const annexRes = await getAnnexureDocuments(callNo, 'SLEEPER');
                if (annexRes && annexRes.success && Array.isArray(annexRes.data) && annexRes.data.length > 0) {
                    setUploadAnnexureModal({
                        isOpen: true,
                        call: call,
                        mode: 'view'
                    });
                    return;
                }
            } catch (annexErr) {
                console.warn('[Annexures] Error checking uploaded annexures:', annexErr);
            }

            // 3. Fetch & Generate Call Letter
            try {
                await handleDownloadLetter(call);
                return;
            } catch (callLetterErr) {
                console.warn('[Annexures] Error generating call letter:', callLetterErr);
            }

            // 4. Fallback: Not Found
            showNotification(`No Case Letter, Annexures, or Call Letter found for Call No: ${callNo}`, 'warning');
        } catch (err) {
            console.error('[Annexures] Error in handleDownloadAnnexures:', err);
            showNotification(`Failed to retrieve documents for Call No: ${callNo}`, 'error');
        }
    };

    const handleBackToInspection = (call) => {
        const callNo = call?.requestId || call?.call_no || call?.callNo || call?.id;
        if (!callNo) return;
        
        setConfirmDialog({
            isOpen: true,
            title: 'Revert to Inspection Stage',
            callNo: callNo,
            message: `Are you sure you want to revert call "${callNo}" back to Inspection stage?`,
            details: 'This will delete the IC Issue / Finish transitions and reset the inspection state, allowing you to update inspection values again.',
            confirmText: 'Yes, Revert to Inspection',
            cancelText: 'Cancel',
            type: 'warning',
            onConfirm: async () => {
                try {
                    setIsLoading(true);
                    const user = getStoredUser();
                    const userId = user?.userId || user?.id || 0;
                    await apiService.revertToInspection(callNo, userId);
                    sessionStorage.setItem('attendingCallActiveTab', 'pending');
                    sessionStorage.removeItem('activeInspectionCall');
                    sessionStorage.removeItem('isInspectingCall');
                    showNotification(`Call ${callNo} reverted back to Inspection stage successfully. Refreshing...`, 'success');
                    setTimeout(() => {
                        window.location.reload();
                    }, 500);
                } catch (err) {
                    console.error('Failed to revert to inspection:', err);
                    showNotification(`Failed to revert call: ${err.message || 'Server error'}`, 'error');
                    setIsLoading(false);
                    setConfirmDialog(prev => ({ ...prev, isOpen: false }));
                }
            }
        });
    };

    const handleBackToIcIssuance = (call) => {
        const callNo = call?.requestId || call?.call_no || call?.callNo || call?.id;
        if (!callNo) return;
        
        setConfirmDialog({
            isOpen: true,
            title: 'Revert to IC Issuance',
            callNo: callNo,
            message: `Are you sure you want to revert call "${callNo}" back to IC Issuance stage?`,
            details: 'This will delete the Generate IC / DSC Signed transition and certificate storage, allowing you to edit and re-issue the IC.',
            confirmText: 'Yes, Revert to Issuance',
            cancelText: 'Cancel',
            type: 'warning',
            onConfirm: async () => {
                try {
                    setIsLoading(true);
                    const user = getStoredUser();
                    const userId = user?.userId || user?.id || 0;
                    await apiService.revertToIcIssuance(callNo, userId);
                    setSelectedActionCall(null);
                    sessionStorage.setItem('attendingCallActiveTab', 'issuance');
                    sessionStorage.removeItem('activeInspectionCall');
                    sessionStorage.removeItem('isInspectingCall');
                    showNotification(`Call ${callNo} reverted back to IC Issuance stage successfully. Refreshing...`, 'success');
                    setTimeout(() => {
                        window.location.reload();
                    }, 500);
                } catch (err) {
                    console.error('Failed to revert to IC issuance:', err);
                    showNotification(`Failed to revert call: ${err.message || 'Server error'}`, 'error');
                    setIsLoading(false);
                    setConfirmDialog(prev => ({ ...prev, isOpen: false }));
                }
            }
        });
    };

    const handleDownloadLetter = async (call) => {
        if (!call) return;
        const callNumber = call.requestId || call.callNo || call.callNumber || call.id;
        if (!callNumber) {
            showNotification('Call ID not found. Cannot generate PDF.', 'error');
            return;
        }
        setPdfLoading(true);
        try {
            let details = null;
            try {
                const res = await apiService.getCallLetterDetails(callNumber);
                const dataObj = res?.data || res;
                if (dataObj && (dataObj.responseData || dataObj.data)) {
                    details = dataObj.responseData || dataObj.data;
                } else if (dataObj && typeof dataObj === 'object') {
                    details = dataObj;
                }
            } catch (fetchErr) {
                console.warn('Could not fetch online call letter details, generating from call cache:', fetchErr);
            }

            const user = getStoredUser();
            const enrichedCall = {
                ...call,
                ...(details || {}),
                callNumber: callNumber,
                poNumber: details?.poNo || call.rlyPoSrNo || call.po_no || call.poNumber || call.poNo,
                vendorName: details?.vendorName || call.vendorName || call.vendor_name || call.vendorCode,
                rio: details?.rio || call.rio || call.plantRio || user?.rio
            };
            
            generateCallLetterPDF(enrichedCall);
            showNotification('Call letter downloaded successfully.', 'success');
        } catch (err) {
            console.error('Failed to generate Call Letter PDF:', err);
            showNotification('Failed to generate Call Letter PDF.', 'error');
        } finally {
            setPdfLoading(false);
        }
    };

    const downloadPoDoc = async (call) => {
        if (!call) return;
        let rawPoNo = call.rlyPoSrNo || call.po_no || call.poNumber || call.poNo || call.rawPoNo;
        if (!rawPoNo) {
            showNotification('No PO number available for this call.', 'error');
            return;
        }

        let barePoNo = String(rawPoNo).trim();
        if (barePoNo.includes('/')) {
            const parts = barePoNo.split('/').map((p) => p.trim()).filter(Boolean);
            const numericPart = parts.find((p) => p.length >= 6 && !isNaN(Number(p.replace(/[^0-9]/g, ''))));
            if (numericPart) {
                barePoNo = numericPart;
            } else {
                barePoNo = parts[0];
            }
        }

        try {
            const token = localStorage.getItem('authToken');
            const cleanBase = (API_BASE_URL || 'http://localhost:8080/sarthi-backend/api').replace(/\/api\/?$/, '');
            const response = await fetch(`${cleanBase}/api/vendor/po-pdf-path?rawPoNo=${encodeURIComponent(barePoNo)}`, {
                headers: {
                    'Content-Type': 'application/json',
                    ...(token && { 'Authorization': `Bearer ${token}` })
                }
            });
            if (!response.ok) {
                throw new Error(`Server returned HTTP ${response.status}`);
            }
            const data = await response.json();
            const pdfPath = data?.responseData;
            if (!pdfPath) {
                showNotification(`No PO document found for PO ${barePoNo}.`, 'info');
                return;
            }

            if (pdfPath.startsWith('http') || pdfPath.includes('ireps.gov.in')) {
                const proxyUrl = `${cleanBase}/api/vendor/proxy-pdf?url=${encodeURIComponent(pdfPath)}`;
                const a = document.createElement('a');
                a.href = proxyUrl;
                a.download = `PO_${barePoNo}.pdf`;
                a.target = '_blank';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            } else {
                window.open(pdfPath, '_blank');
            }
            showNotification(`PO & MA document for ${barePoNo} downloaded.`, 'success');
        } catch (err) {
            console.error('Error downloading PO document:', err);
            showNotification('Failed to download PO document.', 'error');
        }
    };

    const downloadTCDoc = async (call) => {
        showNotification('TC document download is being prepared.', 'info');
    };

    if (isInspecting && selectedCall) {
        return <FinalInspectionScreen call={selectedCall} onBack={() => {
            setIsInspecting(false);
            setSelectedCall(null);
            sessionStorage.removeItem('activeInspectionCall');
            sessionStorage.removeItem('isInspectingCall');
            loadCalls();
        }} />;
    }

    return (
        <div className="attending-call-container">
            {/* UI Toast Notification */}
            <Notification
                message={notification.message}
                type={notification.type}
                autoClose={true}
                autoCloseDelay={4500}
                onClose={() => setNotification({ message: '', type: 'info' })}
            />
            <header className="ie-modern-header" style={{ marginBottom: '16px' }}>
                <div className="header-top-line" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <button
                        className="home-btn-glass"
                        onClick={() => window.dispatchEvent(new CustomEvent('navigate', { detail: { target: 'Main Dashboard' } }))}
                        title="Back to Dashboard"
                    >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                            <polyline points="9 22 9 12 15 12 15 22" />
                        </svg>
                    </button>
                    <div className="header-titles">
                        <h1 style={{ fontSize: '22px', fontWeight: '800', color: '#1e293b', margin: 0 }}>
                            {activeTab === 'issuance' ? 'Issuance of IC' :
                             activeTab === 'completed' ? 'Completed Calls' :
                             activeTab === 'closed' ? 'Closed Calls' : 'List of Calls Pending'}
                        </h1>
                    </div>
                </div>
            </header>

            <div className="tab-content">
                {activeTab === 'pending' && (
                    <div className="table-container-modern">
                        <div className="table-search-header">
                            <input 
                                type="text" 
                                placeholder="Search..." 
                                className="search-input-modern" 
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <div className="calls-table-wrapper-modern">
                            <table className="calls-table-modern">
                                <thead>
                                    <tr>
                                        <th>CALL NO. & DATE</th>
                                        <th>VENDOR NAME</th>
                                        <th>PO NO.</th>
                                        <th>IBS CASE NUMBER</th>
                                        <th>CALL DETAILS</th>
                                        <th>QUANTITY OFFERED</th>
                                        <th>CALL DETAILS</th>
                                        <th>DESIRED DATE OF INSPECTION / SCHEDULED DATE</th>
                                        <th>PLANT ID</th>
                                        <th>STATUS</th>
                                        <th>ACTIONS</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {isLoading ? (
                                        <tr>
                                            <td colSpan="11" style={{ textAlign: 'center', padding: '14px' }}>Loading pending calls...</td>
                                        </tr>
                                    ) : pendingCalls.filter(c => {
                                        const q = (searchTerm || '').toLowerCase();
                                        return (c.requestId?.toLowerCase() || '').includes(q) ||
                                               (c.vendorName?.toLowerCase() || '').includes(q) ||
                                               (c.vendorCode?.toLowerCase() || '').includes(q) ||
                                               (c.plantId?.toLowerCase() || '').includes(q) ||
                                               (c.poNo?.toLowerCase() || '').includes(q) ||
                                               (c.caseNo?.toLowerCase() || '').includes(q) ||
                                               (c.sleeperType?.toLowerCase() || '').includes(q) ||
                                               (c.rlyPoSrNo?.toLowerCase() || '').includes(q);
                                    }).length === 0 ? (
                                        <tr>
                                            <td colSpan="11" style={{ textAlign: 'center', padding: '14px' }}>No pending calls found.</td>
                                        </tr>
                                    ) : (
                                        pendingCalls.filter(c => {
                                            const q = (searchTerm || '').toLowerCase();
                                            return (c.requestId?.toLowerCase() || '').includes(q) ||
                                                   (c.vendorName?.toLowerCase() || '').includes(q) ||
                                                   (c.vendorCode?.toLowerCase() || '').includes(q) ||
                                                   (c.plantId?.toLowerCase() || '').includes(q) ||
                                                   (c.poNo?.toLowerCase() || '').includes(q) ||
                                                   (c.caseNo?.toLowerCase() || '').includes(q) ||
                                                   (c.sleeperType?.toLowerCase() || '').includes(q) ||
                                                   (c.rlyPoSrNo?.toLowerCase() || '').includes(q);
                                        }).map(call => (
                                            <tr key={call.id}>
                                                <td style={{ fontWeight: '700', color: '#0f172a', whiteSpace: 'nowrap' }}>
                                                    <div>{call.requestId || call.callNo || '-'}</div>
                                                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px', whiteSpace: 'nowrap' }}>{call.callDate ? new Date(call.callDate).toLocaleDateString('en-GB') : (call.createdDate ? new Date(call.createdDate).toLocaleDateString('en-GB') : '-')}</div>
                                                </td>
                                                <td title={call.vendorName || call.vendorCode || ''} style={{ maxWidth: '200px' }}>
                                                    <div style={{ fontWeight: '600', color: '#0f172a', lineHeight: '1.25' }}>
                                                        {(call.vendorName || call.vendorCode || '-').split('~')[0]}
                                                    </div>
                                                    {(call.vendorName || '').includes('~') && (
                                                        <div style={{ fontSize: '9.5px', color: '#64748b', marginTop: '2px', lineHeight: '1.2' }}>
                                                            {(call.vendorName || '').split('~').slice(1).filter(Boolean).join(', ')}
                                                        </div>
                                                    )}
                                                </td>
                                                <td style={{ whiteSpace: 'nowrap', fontWeight: '600', color: '#1e293b' }}>{call.rlyPoSrNo || (call.poNo ? `${call.poNo}${call.poSr ? ' / ' + call.poSr : ''}` : '-')}</td>
                                                <td style={{ whiteSpace: 'nowrap', fontWeight: '600', color: '#475569' }}>{resolveSleeperCaseNo(call.caseNo || call.ibsCaseNo, call.rio || call.plantRio)}</td>
                                                <td style={{ fontWeight: '600', color: '#0369a1', whiteSpace: 'nowrap' }}>{call.sleeperType || call.productType || '-'}</td>
                                                <td style={{ fontWeight: '600', whiteSpace: 'nowrap' }}>
                                                    {call.offeredQty ?? call.totalOffered ?? '-'} {call.offeredQty || call.totalOffered ? getEffectiveUom(call) : ''}
                                                </td>
                                                <td style={{ whiteSpace: 'nowrap', color: '#475569' }}>-</td>
                                                <td style={{ whiteSpace: 'nowrap' }}>
                                                    <div style={{ color: '#ea580c', fontWeight: '600' }}>{call.desiredInspectionDate ? new Date(call.desiredInspectionDate).toLocaleDateString('en-GB') : '-'}</div>
                                                    <div style={{ color: '#2563eb', fontWeight: '600', marginTop: '2px' }}>
                                                    {call.scheduleDate ? new Date(call.scheduleDate).toLocaleDateString('en-GB') : (call.scheduledDate ? new Date(call.scheduledDate).toLocaleDateString('en-GB') : '-')}
                                                    </div>
                                                </td>
                                                <td style={{ whiteSpace: 'nowrap', color: '#334155' }}>{(call.plantId || '-').replace(/^:+/, '')}</td>
                                                <td>
                                                    <span 
                                                        className={`status-action-pill ${(call.jobStatus || call.status || '').toLowerCase().replace(/[\s_]+/g, '-')}`}
                                                        onClick={() => handleOpenViewActions(call)}
                                                        style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}
                                                    >
                                                        {call.jobStatus || call.status}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div className="table-actions-modern">
                                                        {getCaseRioMismatch(call) ? (
                                                            <CaseRioLockedAction mismatch={getCaseRioMismatch(call)} />
                                                        ) : (
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleOpenViewActions(call);
                                                            }}
                                                            style={{
                                                                padding: '6px 12px',
                                                                borderRadius: '6px',
                                                                border: 'none',
                                                                background: '#2563eb',
                                                                color: '#ffffff',
                                                                fontSize: '11px',
                                                                fontWeight: '700',
                                                                cursor: 'pointer',
                                                                boxShadow: '0 1px 2px rgba(37, 99, 235, 0.2)',
                                                                whiteSpace: 'nowrap'
                                                            }}
                                                        >
                                                            VIEW ACTIONS
                                                        </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {activeTab === 'issuance' && (
                    <div className="table-container-modern">
                        <div className="table-search-header">
                            <input 
                                type="text" 
                                placeholder="Search..." 
                                className="search-input-modern" 
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <div className="calls-table-wrapper-modern">
                            <table className="calls-table-modern">
                                <thead>
                                    <tr>
                                        <th>CALL NO</th>
                                        <th>VENDOR NAME</th>
                                        <th>PLANT ID</th>
                                        <th>CREATED DATE</th>
                                        <th>STATUS</th>
                                        <th>ACTIONS</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {isLoading ? (
                                        <tr>
                                            <td colSpan="6" style={{ textAlign: 'center', padding: '14px' }}>Loading issuance calls...</td>
                                        </tr>
                                    ) : issuanceCalls.filter(c => {
                                        const q = (searchTerm || '').toLowerCase();
                                        return (c.requestId?.toLowerCase() || '').includes(q) ||
                                               (c.vendorName?.toLowerCase() || '').includes(q) ||
                                               (c.vendorCode?.toLowerCase() || '').includes(q) ||
                                               (c.plantId?.toLowerCase() || '').includes(q);
                                    }).length === 0 ? (
                                        <tr>
                                            <td colSpan="6" style={{ textAlign: 'center', padding: '14px' }}>No calls for IC issuance found</td>
                                        </tr>
                                    ) : (
                                        issuanceCalls.filter(c => {
                                            const q = (searchTerm || '').toLowerCase();
                                            return (c.requestId?.toLowerCase() || '').includes(q) ||
                                                   (c.vendorName?.toLowerCase() || '').includes(q) ||
                                                   (c.vendorCode?.toLowerCase() || '').includes(q) ||
                                                   (c.plantId?.toLowerCase() || '').includes(q);
                                        }).map(call => (
                                            <tr key={call.id}>
                                                <td className="req-id-cell" style={{ fontWeight: '700', color: '#0f172a' }}>{call.requestId}</td>
                                                <td>{call.vendorName || call.vendorCode || '-'}</td>
                                                <td>{call.plantId || '-'}</td>
                                                <td>{call.createdDate ? new Date(call.createdDate).toLocaleDateString('en-GB') : 'N/A'}</td>
                                                <td>
                                                    <span 
                                                        className={`status-pill ${call.jobStatus?.toLowerCase() || 'pending'}`}
                                                    >
                                                        {call.jobStatus || call.status}
                                                    </span>
                                                </td>
                                                <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                        {getCaseRioMismatch(call) ? (
                                                            <CaseRioLockedAction mismatch={getCaseRioMismatch(call)} label="View Actions" />
                                                        ) : (
                                                        <button 
                                                            style={{ 
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '6px',
                                                                padding: '6px 14px',
                                                                fontWeight: '700',
                                                                fontSize: '12px',
                                                                borderRadius: '8px',
                                                                background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                                                                color: '#ffffff',
                                                                border: 'none',
                                                                cursor: 'pointer',
                                                                boxShadow: '0 2px 6px rgba(2, 132, 199, 0.25)',
                                                                whiteSpace: 'nowrap',
                                                                transition: 'all 0.15s ease'
                                                            }}
                                                            onClick={() => handleViewDetails(call)}
                                                            title="View Call Actions"
                                                        >
                                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                                                                <circle cx="12" cy="12" r="3"></circle>
                                                            </svg>
                                                            View Actions
                                                        </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {activeTab === 'completed' && (
                    <div className="table-container-modern">
                        <div className="table-search-header">
                            <input 
                                type="text" 
                                placeholder="Search..." 
                                className="search-input-modern" 
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <div className="calls-table-wrapper-modern">
                            <table className="calls-table-modern">
                                <thead>
                                    <tr>
                                        <th style={{ width: '135px', whiteSpace: 'nowrap' }}>CALL NO.</th>
                                        <th style={{ width: '180px', whiteSpace: 'nowrap' }}>PO NO.</th>
                                        <th style={{ width: '140px', whiteSpace: 'nowrap' }}>IBS CASE NUMBER</th>
                                        <th style={{ minWidth: '220px' }}>VENDOR NAME</th>
                                        <th style={{ width: '110px', whiteSpace: 'nowrap' }}>PRODUCT TYPE</th>
                                        <th style={{ width: '100px', whiteSpace: 'nowrap' }}>DATE</th>
                                        <th style={{ width: '150px', textAlign: 'center', whiteSpace: 'nowrap' }}>STATUS</th>
                                        <th style={{ width: '135px', textAlign: 'center', whiteSpace: 'nowrap' }}>ACTIONS</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {isLoading ? (
                                        <tr>
                                            <td colSpan="8" style={{ textAlign: 'center', padding: '16px', color: '#64748b' }}>Loading completed calls...</td>
                                        </tr>
                                    ) : completedCalls.filter(c => {
                                        const q = (searchTerm || '').toLowerCase();
                                        return (c.requestId?.toLowerCase() || '').includes(q) ||
                                               (c.vendorName?.toLowerCase() || '').includes(q) ||
                                               (c.vendorCode?.toLowerCase() || '').includes(q) ||
                                               (c.plantId?.toLowerCase() || '').includes(q) ||
                                               (c.poNo?.toLowerCase() || '').includes(q);
                                    }).length === 0 ? (
                                        <tr>
                                            <td colSpan="8" style={{ textAlign: 'center', padding: '16px', color: '#64748b' }}>No completed calls found</td>
                                        </tr>
                                    ) : (
                                        completedCalls.filter(c => {
                                            const q = (searchTerm || '').toLowerCase();
                                            return (c.requestId?.toLowerCase() || '').includes(q) ||
                                                   (c.vendorName?.toLowerCase() || '').includes(q) ||
                                                   (c.vendorCode?.toLowerCase() || '').includes(q) ||
                                                   (c.plantId?.toLowerCase() || '').includes(q) ||
                                                   (c.poNo?.toLowerCase() || '').includes(q);
                                        }).map(call => (
                                            <tr key={call.id}>
                                                <td className="req-id-cell" style={{ fontWeight: '700', color: '#0f172a', whiteSpace: 'nowrap' }}>{call.requestId || call.callNo || '-'}</td>
                                                <td style={{ color: '#1e293b', fontWeight: '600', whiteSpace: 'nowrap' }}>{call.rlyPoSrNo || (call.poNo ? `${call.poNo}${call.poSr ? ' / ' + call.poSr : ''}` : '-')}</td>
                                                <td style={{ color: '#475569', fontWeight: '600', whiteSpace: 'nowrap' }}>{resolveSleeperCaseNo(call.caseNo || call.ibsCaseNo, call.rio || call.plantRio)}</td>
                                                <td title={call.vendorName || call.vendorCode || ''}>
                                                    <div style={{ fontWeight: '600', color: '#0f172a', lineHeight: '1.3' }}>
                                                        {(call.vendorName || call.vendorCode || '-').split('~')[0]}
                                                    </div>
                                                    {(call.vendorName || '').includes('~') && (
                                                        <div style={{ fontSize: '10.5px', color: '#64748b', marginTop: '2px', lineHeight: '1.2' }}>
                                                            {(call.vendorName || '').split('~').slice(1).filter(Boolean).join(', ')}
                                                        </div>
                                                    )}
                                                </td>
                                                <td style={{ whiteSpace: 'nowrap', color: '#0369a1', fontWeight: '600' }}>{call.productType || call.sleeperType || 'Sleeper'}</td>
                                                <td style={{ whiteSpace: 'nowrap', color: '#64748b' }}>{call.createdDate ? new Date(call.createdDate).toLocaleDateString('en-GB') : (call.callDate ? new Date(call.callDate).toLocaleDateString('en-GB') : 'N/A')}</td>
                                                <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                    {call.isWithdrawn ? (
                                                        <span className="status-pill" style={{ padding: '4px 10px', borderRadius: '6px', fontWeight: 600, background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca' }}>{call.status}</span>
                                                    ) : (
                                                        <span className="status-pill completed" style={{ padding: '4px 10px', borderRadius: '6px', fontWeight: 600 }}>Completed - E-Signed</span>
                                                    )}
                                                </td>
                                                <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                        {getCaseRioMismatch(call) ? (
                                                            <CaseRioLockedAction mismatch={getCaseRioMismatch(call)} label="View Actions" />
                                                        ) : (
                                                        <button 
                                                            style={{ 
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '6px',
                                                                padding: '6px 14px',
                                                                fontWeight: '700',
                                                                fontSize: '12px',
                                                                borderRadius: '8px',
                                                                background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                                                                color: '#ffffff',
                                                                border: 'none',
                                                                cursor: 'pointer',
                                                                boxShadow: '0 2px 6px rgba(2, 132, 199, 0.25)',
                                                                whiteSpace: 'nowrap',
                                                                transition: 'all 0.15s ease'
                                                            }}
                                                            onClick={() => setSelectedActionCall(call)}
                                                            title="View Call Actions"
                                                        >
                                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                                                                <circle cx="12" cy="12" r="3"></circle>
                                                            </svg>
                                                            View Actions
                                                        </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {activeTab === 'closed' && (
                    <div className="table-container-modern">
                        <div className="table-search-header">
                            <input 
                                type="text" 
                                placeholder="Search closed calls by call no, vendor, PO, plant..." 
                                className="search-input-modern" 
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <div className="calls-table-wrapper-modern">
                            <table className="calls-table-modern">
                                <thead>
                                    <tr>
                                        <th style={{ width: '135px', whiteSpace: 'nowrap' }}>CALL NO.</th>
                                        <th style={{ width: '180px', whiteSpace: 'nowrap' }}>PO NO.</th>
                                        <th style={{ width: '140px', whiteSpace: 'nowrap' }}>IBS CASE NUMBER</th>
                                        <th style={{ minWidth: '220px' }}>VENDOR NAME</th>
                                        <th style={{ width: '110px', whiteSpace: 'nowrap' }}>PRODUCT TYPE</th>
                                        <th style={{ width: '100px', whiteSpace: 'nowrap' }}>DATE</th>
                                        <th style={{ width: '100px', textAlign: 'center', whiteSpace: 'nowrap' }}>STATUS</th>
                                        <th style={{ width: '120px', textAlign: 'center', whiteSpace: 'nowrap' }}>IBS STATUS</th>
                                        <th style={{ width: '135px', textAlign: 'center', whiteSpace: 'nowrap' }}>ACTIONS</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {isLoading ? (
                                        <tr>
                                            <td colSpan="9" style={{ textAlign: 'center', padding: '16px', color: '#64748b' }}>Loading closed calls...</td>
                                        </tr>
                                    ) : closedCalls.filter(c => {
                                        const q = (searchTerm || '').toLowerCase();
                                        return (c.requestId?.toLowerCase() || '').includes(q) ||
                                               (c.vendorName?.toLowerCase() || '').includes(q) ||
                                               (c.vendorCode?.toLowerCase() || '').includes(q) ||
                                               (c.plantId?.toLowerCase() || '').includes(q) ||
                                               (c.poNo?.toLowerCase() || '').includes(q);
                                    }).length === 0 ? (
                                        <tr>
                                            <td colSpan="9" style={{ textAlign: 'center', padding: '16px', color: '#64748b' }}>No closed calls found</td>
                                        </tr>
                                    ) : (
                                        closedCalls.filter(c => {
                                            const q = (searchTerm || '').toLowerCase();
                                            return (c.requestId?.toLowerCase() || '').includes(q) ||
                                                   (c.vendorName?.toLowerCase() || '').includes(q) ||
                                                   (c.vendorCode?.toLowerCase() || '').includes(q) ||
                                                   (c.plantId?.toLowerCase() || '').includes(q) ||
                                                   (c.poNo?.toLowerCase() || '').includes(q);
                                        }).map(call => (
                                            <tr key={call.id}>
                                                <td className="req-id-cell" style={{ fontWeight: '700', color: '#0f172a', whiteSpace: 'nowrap' }}>{call.requestId || call.callNo || '-'}</td>
                                                <td style={{ color: '#1e293b', fontWeight: '600', whiteSpace: 'nowrap' }}>{call.rlyPoSrNo || (call.poNo ? `${call.poNo}${call.poSr ? ' / ' + call.poSr : ''}` : '-')}</td>
                                                <td style={{ color: '#475569', fontWeight: '600', whiteSpace: 'nowrap' }}>{resolveSleeperCaseNo(call.caseNo || call.ibsCaseNo, call.rio || call.plantRio)}</td>
                                                <td title={call.vendorName || call.vendorCode || ''}>
                                                    <div style={{ fontWeight: '600', color: '#0f172a', lineHeight: '1.3' }}>
                                                        {(call.vendorName || call.vendorCode || '-').split('~')[0]}
                                                    </div>
                                                    {(call.vendorName || '').includes('~') && (
                                                        <div style={{ fontSize: '10.5px', color: '#64748b', marginTop: '2px', lineHeight: '1.2' }}>
                                                            {(call.vendorName || '').split('~').slice(1).filter(Boolean).join(', ')}
                                                        </div>
                                                    )}
                                                </td>
                                                <td style={{ whiteSpace: 'nowrap', color: '#0369a1', fontWeight: '600' }}>{call.productType || call.sleeperType || 'Sleeper'}</td>
                                                <td style={{ whiteSpace: 'nowrap', color: '#64748b' }}>{call.createdDate ? new Date(call.createdDate).toLocaleDateString('en-GB') : (call.callDate ? new Date(call.callDate).toLocaleDateString('en-GB') : 'N/A')}</td>
                                                <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                    <span className="status-pill" style={{ backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', fontWeight: 600, padding: '4px 10px', borderRadius: '6px' }}>
                                                        CLOSED
                                                    </span>
                                                </td>
                                                <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                    {renderIbsStatusBadge(call)}
                                                </td>
                                                <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                        {getCaseRioMismatch(call) ? (
                                                            <CaseRioLockedAction mismatch={getCaseRioMismatch(call)} label="View Actions" />
                                                        ) : (
                                                        <button 
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '6px',
                                                                padding: '6px 14px',
                                                                borderRadius: '8px',
                                                                border: 'none',
                                                                background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                                                                color: '#ffffff',
                                                                fontSize: '12px',
                                                                fontWeight: '700',
                                                                cursor: 'pointer',
                                                                boxShadow: '0 2px 6px rgba(2, 132, 199, 0.25)',
                                                                whiteSpace: 'nowrap',
                                                                transition: 'all 0.15s ease'
                                                            }}
                                                            onClick={() => setSelectedActionCall({ ...call, isClosed: true })}
                                                            title="View Call Actions"
                                                        >
                                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                                                                <circle cx="12" cy="12" r="3"></circle>
                                                            </svg>
                                                            View Actions
                                                        </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* Legacy details popup disabled */}
            {false && (
                <div className="modal-overlay" onClick={() => setShowDetailsPopup(false)}>
                    <div className="modal-content" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>Inspection Details - {popupCall?.id}</h3>
                            <button className="modal-close-x" onClick={() => setShowDetailsPopup(false)}>×</button>
                        </div>
                        <div className="details-summary">
                            <div className="summary-item">
                                <label>PO Number</label>
                                <span>{popupCall?.po}</span>
                            </div>
                            <div className="summary-item">
                                <label>Sleeper Type</label>
                                <span>{popupCall?.sleeperType}</span>
                            </div>
                            <div className="summary-item">
                                <label>Total Offered</label>
                                <span>{popupCall?.qty}</span>
                            </div>
                            <div className="summary-item">
                                <label>Accepted</label>
                                <span className="text-success">{popupCall?.accepted}</span>
                            </div>
                            <div className="summary-item">
                                <label>Rejected</label>
                                <span className="text-danger">{popupCall?.rejected}</span>
                            </div>
                        </div>
                        <div className="modal-actions-horizontal">
                            {activeTab === 'issuance' ? (
                                <>
                                    <button className="issue-ic-btn" onClick={() => { setShowDetailsPopup(false); handleIssueIC(popupCall); }}>
                                        {(popupCall?.jobStatus === 'IC_ISSUE' || popupCall?.status === 'IC_ISSUE') ? 'View IC' : 'Issue IC'}
                                    </button>
                                    <button 
                                        className="download-btn"
                                        style={{ background: '#f0fdf4', color: '#166534', border: '1px solid #86efac', fontWeight: '700' }}
                                        onClick={() => { setShowDetailsPopup(false); setUploadAnnexureModal({ isOpen: true, call: popupCall }); }}
                                    >
                                        📁 Upload Annexures / Docs
                                    </button>
                                    <button 
                                        className="download-btn"
                                        style={{ background: '#fff7ed', color: '#c2410c', border: '1.5px solid #ffedd5', fontWeight: '700' }}
                                        onClick={() => { setShowDetailsPopup(false); handleBackToInspection(popupCall); }}
                                    >
                                        Back to Inspection
                                    </button>
                                    <button className="download-btn">Download Annexures</button>
                                </>
                            ) : (
                                <>
                                    <button 
                                        className="download-btn"
                                        onClick={() => handleDownloadSignedIC(popupCall)}
                                        disabled={downloadingIcId === (popupCall?.id || popupCall?.requestId)}
                                    >
                                        {downloadingIcId === (popupCall?.id || popupCall?.requestId) ? 'Downloading...' : 'Download IC'}
                                    </button>
                                    <button 
                                        className="download-btn"
                                        onClick={() => handleDownloadAnnexures(popupCall)}
                                    >
                                        Download Annexures
                                    </button>
                                </>
                            )}
                        </div>
                        <button className="modal-footer-close" onClick={() => setShowDetailsPopup(false)}>Close</button>
                    </div>
                </div>
            )}
            {showSchedulePopup && (
                <RescheduleModal 
                    call={selectedCallForSchedule} 
                    onClose={() => setShowSchedulePopup(false)} 
                    onConfirm={async (data) => {
                        const resolvedCase = (selectedCallForSchedule?.rio || selectedCallForSchedule?.plantRio)
                            ? resolveSleeperCaseNo(selectedCallForSchedule.caseNo || selectedCallForSchedule.ibsCaseNo, selectedCallForSchedule.rio || selectedCallForSchedule.plantRio)
                            : null;
                        const rioMismatch = getCaseRioMismatch(selectedCallForSchedule, resolvedCase);
                        if (rioMismatch) {
                            showNotification(formatCaseRioError(rioMismatch), 'error');
                            return;
                        }
                        try {
                            const user = getStoredUser();
                            const isReschedule = data.isReschedule ?? (
                                selectedCallForSchedule.jobStatus === 'SCHEDULED' || 
                                selectedCallForSchedule.jobStatus === 'scheduled' || 
                                !!selectedCallForSchedule.scheduleDate
                            );
                            
                            const payload = {
                                callNo: selectedCallForSchedule.requestId,
                                workflowTransitionId: selectedCallForSchedule.workflowTransitionId,
                                scheduleDate: data.newDate,
                                reason: data.reason,
                                plantId: selectedCallForSchedule.plantId,
                                vendorCode: selectedCallForSchedule.vendorCode,
                                shift: "A", // Default shift
                                createdBy: Number(user?.userId || 0),
                                ...(isReschedule ? { updatedBy: Number(user?.userId || 0) } : {})
                            };

                            let response;
                            if (isReschedule) {
                                response = await apiService.updateScheduleCall(payload);
                            } else {
                                try {
                                    response = await apiService.scheduleCall(payload);
                                } catch (err) {
                                    if (err.message && err.message.toLowerCase().includes('already exists')) {
                                        payload.updatedBy = Number(user?.userId || 0);
                                        response = await apiService.updateScheduleCall(payload);
                                    } else {
                                        throw err;
                                    }
                                }
                            }
                            
                            if (response) {
                                showNotification(isReschedule ? "Call rescheduled successfully!" : "Call scheduled successfully!", 'success');
                                setShowSchedulePopup(false);
                                fetchPendingCalls(); // Refresh the list
                            }
                        } catch (error) {
                            console.error("Error scheduling call:", error);
                            showNotification(error.message || "Failed to schedule call. Please try again.", 'error');
                        }
                    }}
                />
            )}

            {showDetailsModal && selectedCallForView && (
                <PendingCallDetailsModal
                    isOpen={showDetailsModal}
                    showNotification={showNotification}
                    onClose={() => {
                        setShowDetailsModal(false);
                        setSelectedCallForView(null);
                        setSelectedCallActions([]);
                    }}
                    call={selectedCallForView}
                    availableActions={selectedCallActions}
                    onSchedule={() => {
                        setSelectedCallForSchedule(selectedCallForView);
                        setShowSchedulePopup(true);
                        setShowDetailsModal(false);
                    }}
                    onReschedule={() => {
                        setSelectedCallForSchedule(selectedCallForView);
                        setShowSchedulePopup(true);
                        setShowDetailsModal(false);
                    }}
                    onStart={() => {
                        setSelectedCallForShift(selectedCallForView);
                        setIsResumeShift(false);
                        setShowShiftModal(true);
                        setShowDetailsModal(false);
                    }}
                    onResume={() => {
                        setSelectedCallForShift(selectedCallForView);
                        setIsResumeShift(true);
                        setShowShiftModal(true);
                        setShowDetailsModal(false);
                    }}
                    onEnterShiftDetails={() => {
                        setSelectedCallForShift(selectedCallForView);
                        setIsResumeShift(true);
                        setShowShiftModal(true);
                        setShowDetailsModal(false);
                    }}
                    onDone={() => {
                        fetchPendingCalls();
                    }}
                />
            )}

            {showShiftModal && selectedCallForShift && (
                <ResumeCallModal
                    isOpen={showShiftModal}
                    onClose={() => {
                        setShowShiftModal(false);
                        setSelectedCallForShift(null);
                    }}
                    call={selectedCallForShift}
                    isResume={isResumeShift}
                    onConfirm={handleShiftDetailsConfirm}
                />
            )}

            {/* Inspection Call Details & Actions Modal (Same as ERC) */}
            {selectedActionCall && (
                <div 
                    className="modal-overlay" 
                    onClick={() => setSelectedActionCall(null)} 
                    style={{ 
                        position: 'fixed',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        zIndex: 9999, 
                        backgroundColor: 'rgba(15, 23, 42, 0.6)', 
                        backdropFilter: 'blur(4px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        animation: 'fadeIn 0.2s ease-out'
                    }}
                >
                    <div
                        className="modal-content"
                        onClick={(e) => e.stopPropagation()}
                        style={{ 
                            maxWidth: '1080px', 
                            width: '95%', 
                            borderRadius: '16px', 
                            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                            overflow: 'hidden',
                            backgroundColor: '#ffffff'
                        }}
                    >
                        <div className="modal-header" style={{
                            padding: '14px 24px',
                            background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
                            borderBottom: '1px solid #e2e8f0',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                        }}>
                            <h2 className="modal-title" style={{ margin: 0, fontSize: '1.2rem', fontWeight: '700', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ color: '#0ea5e9' }}>📋</span> Inspection Call Details - <span style={{ color: '#334155' }}>{selectedActionCall.requestId || selectedActionCall.call_no || selectedActionCall.callNo}</span>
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
                            >✕</button>
                        </div>

                        <div className="modal-body" style={{ maxHeight: '82vh', overflowY: 'auto', padding: '18px 24px 24px 24px' }}>
                            {/* Top Summary Section */}
                            <div style={{ 
                                background: 'linear-gradient(to right, #ffffff, #f8fafc)', 
                                padding: '14px 18px', 
                                borderRadius: '12px', 
                                border: '1px solid #e2e8f0',
                                borderLeft: '4px solid #0ea5e9', 
                                marginBottom: '18px',
                                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)'
                            }}>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px 20px' }}>
                                    <div>
                                        <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '2px', display: 'block' }}>Call Number</label>
                                        <div style={{ fontWeight: '600', fontSize: '15px', color: '#0f172a' }}>{selectedActionCall.requestId || selectedActionCall.call_no || selectedActionCall.callNo || '-'}</div>
                                    </div>
                                    <div>
                                        <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '2px', display: 'block' }}>Vendor Name</label>
                                        <div style={{ fontWeight: '600', fontSize: '15px', color: '#0f172a' }}>{selectedActionCall.vendorName || selectedActionCall.vendor_name || selectedActionCall.vendorCode || '-'}</div>
                                    </div>
                                    <div>
                                        <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '2px', display: 'block' }}>PO Number</label>
                                        <div style={{ fontWeight: '600', fontSize: '15px', color: '#0f172a' }}>{selectedActionCall.rlyPoSrNo || selectedActionCall.po_no || selectedActionCall.poNo || '-'}</div>
                                    </div>
                                    <div>
                                        <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '2px', display: 'block' }}>Product Type</label>
                                        <div style={{ display: 'inline-block', background: '#e0f2fe', color: '#0284c7', padding: '3px 10px', borderRadius: '20px', fontSize: '13px', fontWeight: '600' }}>
                                            {selectedActionCall.sleeperType || selectedActionCall.productType || 'Sleeper'}
                                        </div>
                                    </div>
                                    <div>
                                        <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '2px', display: 'block' }}>Status</label>
                                        <div style={{ display: 'inline-block', background: '#f1f5f9', color: '#475569', padding: '3px 10px', borderRadius: '20px', fontSize: '13px', fontWeight: '600' }}>
                                            {selectedActionCall.isWithdrawn ? selectedActionCall.status : selectedActionCall.jobStatus || selectedActionCall.status || (selectedActionCall.isClosed ? 'Closed' : (selectedActionCall.isIssuance ? 'IC Issue' : 'Completed'))}
                                        </div>
                                    </div>
                                    {(selectedActionCall.qty !== undefined || selectedActionCall.offeredQty !== undefined || selectedActionCall.totalOffered !== undefined) && (
                                        <div>
                                            <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '2px', display: 'block' }}>Total Offered</label>
                                            <div style={{ fontWeight: '700', fontSize: '15px', color: '#0f172a' }}>
                                                {(() => {
                                                    // Issuance popup: accepted/rejected are sleeper counts (sleeper_final_result), while qty is
                                                    // call.total_offered (good-only for Nos, set count for Set UOM) — show offered = accepted + rejected.
                                                    const acceptedNos = Number(selectedActionCall.accepted);
                                                    const rejectedNos = Number(selectedActionCall.rejected);
                                                    if (selectedActionCall.isIssuance && Number.isFinite(acceptedNos) && Number.isFinite(rejectedNos) && (acceptedNos + rejectedNos) > 0) {
                                                        // UOMs in QTY_UOM_RULES (e.g. RMT) hold fractional quantities in that UOM.
                                                        const qtyRule = getQtyUomRule(selectedActionCall.uom, selectedActionCall.unit, selectedActionCall.callUnit);
                                                        if (qtyRule) {
                                                            return `${roundQty(acceptedNos + rejectedNos, qtyRule.decimals)} ${getEffectiveUom(selectedActionCall)}`;
                                                        }
                                                        return `${acceptedNos + rejectedNos} ${getEffectiveUom(null)}`;
                                                    }
                                                    return `${selectedActionCall.qty ?? selectedActionCall.offeredQty ?? selectedActionCall.totalOffered ?? '-'} ${getEffectiveUom(selectedActionCall)}`;
                                                })()}
                                            </div>
                                        </div>
                                    )}
                                    {(selectedActionCall.accepted !== undefined || selectedActionCall.totalAccepted !== undefined) && (
                                        <div>
                                            <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '2px', display: 'block' }}>Accepted</label>
                                            <div style={{ fontWeight: '700', fontSize: '15px', color: '#16a34a' }}>{selectedActionCall.accepted ?? selectedActionCall.totalAccepted ?? '-'}</div>
                                        </div>
                                    )}
                                    {(selectedActionCall.rejected !== undefined || selectedActionCall.totalRejected !== undefined) && (
                                        <div>
                                            <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '2px', display: 'block' }}>Rejected</label>
                                            <div style={{ fontWeight: '700', fontSize: '15px', color: '#dc2626' }}>{selectedActionCall.rejected ?? selectedActionCall.totalRejected ?? '-'}</div>
                                        </div>
                                    )}
                                    {!selectedActionCall.isIssuance && activeTab !== 'issuance' && (
                                        <div>
                                            <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '2px', display: 'block' }}>IBS Status</label>
                                            <div>
                                                {renderIbsStatusBadge(selectedActionCall)}
                                            </div>
                                        </div>
                                    )}
                                    {(selectedActionCall.caseNo || selectedActionCall.ibsCaseNo) && (
                                        <div>
                                            <label style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700', marginBottom: '2px', display: 'block' }}>IBS Case Number</label>
                                            <div style={{ fontWeight: '600', fontSize: '15px', color: '#0f172a' }}>
                                                {resolveSleeperCaseNo(selectedActionCall.caseNo || selectedActionCall.ibsCaseNo, selectedActionCall.rio || selectedActionCall.plantRio)}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <h3 style={{ fontSize: '16px', fontWeight: '700', marginBottom: '14px', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ color: '#f59e0b' }}>⚡</span> Actions & Documents
                            </h3>

                            {/* Correction Slips Download Status Banner */}
                            {(() => {
                                const callNo = selectedActionCall?.requestId || selectedActionCall?.call_no || selectedActionCall?.callNo || selectedActionCall?.id;
                                const callDownload = slipDownloadState[callNo];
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
                                                        All {callDownload.total} correction slip(s) for {callNo} have been downloaded.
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
                            
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '14px' }}>
                                {selectedActionCall.isWithdrawn ? (
                                    <div style={{ gridColumn: '1 / -1', background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: '12px', padding: '14px 16px', fontSize: '13px', fontWeight: 600 }}>
                                        This call has been withdrawn by the vendor. IC and Annexures are not generated, and the call cannot be sent to IBS.
                                    </div>
                                ) : (selectedActionCall.isIssuance || activeTab === 'issuance') ? (
                                    <>
                                        {/* 1. Issue IC / View IC */}
                                        <button
                                            onClick={() => {
                                                const row = selectedActionCall;
                                                setSelectedActionCall(null);
                                                handleIssueIC(row);
                                            }}
                                            style={{
                                                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                                padding: '16px 12px', background: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)',
                                                border: '1px solid #a7f3d0', borderRadius: '14px',
                                                cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                                color: '#059669', width: '100%',
                                                boxShadow: '0 4px 6px -1px rgba(5, 150, 105, 0.1), 0 2px 4px -1px rgba(5, 150, 105, 0.06)'
                                            }}
                                            onMouseEnter={(e) => { 
                                                e.currentTarget.style.transform = 'translateY(-3px)';
                                                e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(5, 150, 105, 0.2), 0 4px 6px -2px rgba(5, 150, 105, 0.1)'; 
                                            }}
                                            onMouseLeave={(e) => { 
                                                e.currentTarget.style.transform = 'translateY(0)';
                                                e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(5, 150, 105, 0.1), 0 2px 4px -1px rgba(5, 150, 105, 0.06)'; 
                                            }}
                                        >
                                            <div style={{ width: '42px', height: '42px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                                            </div>
                                            <span style={{ fontWeight: '700', fontSize: '14px' }}>
                                                {(selectedActionCall.jobStatus === 'IC_ISSUE' || selectedActionCall.status === 'IC_ISSUE') ? 'View IC' : 'Issue IC'}
                                            </span>
                                        </button>

                                        {/* 2. Back to Inspection */}
                                        <button
                                            onClick={() => {
                                                const call = selectedActionCall;
                                                setSelectedActionCall(null);
                                                handleBackToInspection(call);
                                            }}
                                            style={{
                                                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                                padding: '16px 12px', background: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)',
                                                border: '1px solid #fed7aa', borderRadius: '14px',
                                                cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                                color: '#c2410c', width: '100%',
                                                boxShadow: '0 4px 6px -1px rgba(194, 65, 12, 0.1), 0 2px 4px -1px rgba(194, 65, 12, 0.06)'
                                            }}
                                            onMouseEnter={(e) => { 
                                                e.currentTarget.style.transform = 'translateY(-3px)';
                                                e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(194, 65, 12, 0.2), 0 4px 6px -2px rgba(194, 65, 12, 0.1)'; 
                                            }}
                                            onMouseLeave={(e) => { 
                                                e.currentTarget.style.transform = 'translateY(0)';
                                                e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(194, 65, 12, 0.1), 0 2px 4px -1px rgba(194, 65, 12, 0.06)'; 
                                            }}
                                            title="Revert call back to Inspection stage"
                                        >
                                            <div style={{ width: '42px', height: '42px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#c2410c" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>
                                            </div>
                                            <span style={{ fontWeight: '700', fontSize: '14px' }}>Back to Inspection</span>
                                        </button>

                                        {/* 4. Call Letter */}
                                        <button
                                            onClick={() => handleDownloadLetter(selectedActionCall)}
                                            disabled={pdfLoading}
                                            style={{
                                                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                                padding: '16px 12px', background: 'linear-gradient(135deg, #ecfeff 0%, #cffafe 100%)',
                                                border: '1px solid #a5f3fc', borderRadius: '14px',
                                                cursor: pdfLoading ? 'not-allowed' : 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                                color: '#0891b2', width: '100%',
                                                boxShadow: '0 4px 6px -1px rgba(8, 145, 178, 0.1), 0 2px 4px -1px rgba(8, 145, 178, 0.06)'
                                            }}
                                            onMouseEnter={(e) => { 
                                                if(!pdfLoading) { 
                                                     e.currentTarget.style.transform = 'translateY(-3px)';
                                                     e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(8, 145, 178, 0.2), 0 4px 6px -2px rgba(8, 145, 178, 0.1)'; 
                                                }
                                            }}
                                            onMouseLeave={(e) => { 
                                                if(!pdfLoading) { 
                                                     e.currentTarget.style.transform = 'translateY(0)';
                                                     e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(8, 145, 178, 0.1), 0 2px 4px -1px rgba(8, 145, 178, 0.06)'; 
                                                }
                                            }}
                                        >
                                            <div style={{ width: '42px', height: '42px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0891b2" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                                            </div>
                                            <span style={{ fontWeight: '700', fontSize: '14px' }}>{pdfLoading ? 'Generating...' : 'Call Letter'}</span>
                                        </button>

                                        {/* 5. PO & MA */}
                                        <button
                                            onClick={() => downloadPoDoc(selectedActionCall)}
                                            style={{
                                                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                                padding: '16px 12px', background: 'linear-gradient(135deg, #f3e8ff 0%, #e9d5ff 100%)',
                                                border: '1px solid #d8b4fe', borderRadius: '14px',
                                                cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                                color: '#7e22ce', width: '100%',
                                                boxShadow: '0 4px 6px -1px rgba(126, 34, 206, 0.1), 0 2px 4px -1px rgba(126, 34, 206, 0.06)'
                                            }}
                                            onMouseEnter={(e) => { 
                                                e.currentTarget.style.transform = 'translateY(-3px)';
                                                e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(126, 34, 206, 0.2), 0 4px 6px -2px rgba(126, 34, 206, 0.1)'; 
                                            }}
                                            onMouseLeave={(e) => { 
                                                e.currentTarget.style.transform = 'translateY(0)';
                                                e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(126, 34, 206, 0.1), 0 2px 4px -1px rgba(126, 34, 206, 0.06)'; 
                                            }}
                                        >
                                            <div style={{ width: '42px', height: '42px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#7e22ce" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                                            </div>
                                            <span style={{ fontWeight: '700', fontSize: '14px' }}>PO & MA</span>
                                        </button>

                                        {/* 6. Download Annexures */}
                                        <button
                                            onClick={() => handleDownloadAnnexures(selectedActionCall)}
                                            style={{
                                                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                                padding: '16px 12px', background: 'linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%)',
                                                border: '1px solid #bae6fd', borderRadius: '14px',
                                                cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                                color: '#0284c7', width: '100%',
                                                boxShadow: '0 4px 6px -1px rgba(2, 132, 199, 0.1), 0 2px 4px -1px rgba(2, 132, 199, 0.06)'
                                            }}
                                            onMouseEnter={(e) => { 
                                                e.currentTarget.style.transform = 'translateY(-3px)';
                                                e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(2, 132, 199, 0.2), 0 4px 6px -2px rgba(2, 132, 199, 0.1)'; 
                                            }}
                                            onMouseLeave={(e) => { 
                                                e.currentTarget.style.transform = 'translateY(0)';
                                                e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(2, 132, 199, 0.1), 0 2px 4px -1px rgba(2, 132, 199, 0.06)'; 
                                            }}
                                        >
                                            <div style={{ width: '42px', height: '42px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                                            </div>
                                            <span style={{ fontWeight: '700', fontSize: '14px' }}>Download Annexures</span>
                                        </button>
                                    </>
                                ) : (
                                    <>
                                {/* 1. View IC */}
                                <button
                                    onClick={() => {
                                        const row = selectedActionCall;
                                        handleDownloadSignedIC(row);
                                    }}
                                    style={{
                                        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                        padding: '16px 12px', background: 'linear-gradient(135deg, #ecfeff 0%, #cffafe 100%)',
                                        border: '1px solid #a5f3fc', borderRadius: '14px',
                                        cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                        color: '#0891b2', width: '100%',
                                        boxShadow: '0 4px 6px -1px rgba(8, 145, 178, 0.1), 0 2px 4px -1px rgba(8, 145, 178, 0.06)'
                                    }}
                                    onMouseEnter={(e) => { 
                                        e.currentTarget.style.transform = 'translateY(-3px)';
                                        e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(8, 145, 178, 0.2), 0 4px 6px -2px rgba(8, 145, 178, 0.1)'; 
                                    }}
                                    onMouseLeave={(e) => { 
                                        e.currentTarget.style.transform = 'translateY(0)';
                                        e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(8, 145, 178, 0.1), 0 2px 4px -1px rgba(8, 145, 178, 0.06)'; 
                                    }}
                                >
                                    <div style={{ width: '42px', height: '42px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0891b2" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                                    </div>
                                    <span style={{ fontWeight: '700', fontSize: '14px' }}>View IC</span>
                                </button>

                                {/* 2. Annexures */}
                                <button
                                    onClick={() => {
                                        const call = selectedActionCall;
                                        setAnnexuresModal({ isOpen: true, call });
                                    }}
                                    style={{
                                        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                        padding: '16px 12px', background: 'linear-gradient(135deg, #f3e8ff 0%, #e9d5ff 100%)',
                                        border: '1px solid #d8b4fe', borderRadius: '14px',
                                        cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                        color: '#7e22ce', width: '100%',
                                        boxShadow: '0 4px 6px -1px rgba(126, 34, 206, 0.1), 0 2px 4px -1px rgba(126, 34, 206, 0.06)'
                                    }}
                                    onMouseEnter={(e) => { 
                                        e.currentTarget.style.transform = 'translateY(-3px)';
                                        e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(126, 34, 206, 0.2), 0 4px 6px -2px rgba(126, 34, 206, 0.1)'; 
                                    }}
                                    onMouseLeave={(e) => { 
                                        e.currentTarget.style.transform = 'translateY(0)';
                                        e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(126, 34, 206, 0.1), 0 2px 4px -1px rgba(126, 34, 206, 0.06)'; 
                                    }}
                                    title="View Annexures"
                                >
                                    <div style={{ width: '42px', height: '42px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#7e22ce" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                                            <polyline points="14 2 14 8 20 8"></polyline>
                                            <line x1="16" y1="13" x2="8" y2="13"></line>
                                            <line x1="16" y1="17" x2="8" y2="17"></line>
                                            <polyline points="10 9 9 9 8 9"></polyline>
                                        </svg>
                                    </div>
                                    <span style={{ fontWeight: '700', fontSize: '14px' }}>Annexures</span>
                                </button>

                                {/* 3. Send call to IBS (Completed Calls only) */}
                                {!selectedActionCall.isClosed && activeTab !== 'closed' && (
                                    <button
                                        onClick={() => {
                                            if (!hasUploadedDocs || checkingDocs) return;
                                            const row = selectedActionCall;
                                            setSelectedActionCall(null);
                                            setSendIbsCallRow(row);
                                        }}
                                        disabled={!hasUploadedDocs || checkingDocs}
                                        style={{
                                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '6px',
                                            padding: '16px 12px', 
                                            background: (!hasUploadedDocs || checkingDocs) 
                                                ? '#f8fafc' 
                                                : 'linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%)',
                                            border: (!hasUploadedDocs || checkingDocs) ? '1.5px dashed #cbd5e1' : '1px solid #86efac', 
                                            borderRadius: '14px',
                                            cursor: (!hasUploadedDocs || checkingDocs) ? 'not-allowed' : 'pointer', 
                                            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                            color: (!hasUploadedDocs || checkingDocs) ? '#94a3b8' : '#15803d', 
                                            width: '100%',
                                            opacity: (!hasUploadedDocs || checkingDocs) ? 0.7 : 1,
                                            boxShadow: (!hasUploadedDocs || checkingDocs) ? 'none' : '0 4px 6px -1px rgba(21, 128, 61, 0.1), 0 2px 4px -1px rgba(21, 128, 61, 0.06)'
                                        }}
                                        onMouseEnter={(e) => { 
                                            if (hasUploadedDocs && !checkingDocs) {
                                                e.currentTarget.style.transform = 'translateY(-3px)';
                                                e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(21, 128, 61, 0.2), 0 4px 6px -2px rgba(21, 128, 61, 0.1)'; 
                                            }
                                        }}
                                        onMouseLeave={(e) => { 
                                            if (hasUploadedDocs && !checkingDocs) {
                                                e.currentTarget.style.transform = 'translateY(0)';
                                                e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(21, 128, 61, 0.1), 0 2px 4px -1px rgba(21, 128, 61, 0.06)'; 
                                            }
                                        }}
                                        title={checkingDocs ? "Checking Case Letter..." : (!hasUploadedDocs ? "Case Letter is mandatory before sending call to IBS" : "Send call to IBS")}
                                    >
                                        <div style={{ 
                                            width: '42px', height: '42px', 
                                            background: (!hasUploadedDocs || checkingDocs) ? '#f1f5f9' : '#ffffff', 
                                            borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', 
                                            boxShadow: '0 2px 4px rgba(0,0,0,0.05)' 
                                        }}>
                                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={(!hasUploadedDocs || checkingDocs) ? '#94a3b8' : '#15803d'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                                        </div>
                                        <span style={{ fontWeight: '700', fontSize: '14px' }}>Send call to IBS</span>
                                        {(!hasUploadedDocs && !checkingDocs) && (
                                            <span style={{ fontSize: '9.5px', color: '#dc2626', fontWeight: '800', marginTop: '-2px', background: '#fee2e2', padding: '2px 6px', borderRadius: '4px' }}>
                                                Case Letter Required
                                            </span>
                                        )}
                                        {checkingDocs && (
                                            <span style={{ fontSize: '9.5px', color: '#64748b', fontWeight: '600', marginTop: '-2px' }}>
                                                Checking Case Letter...
                                            </span>
                                        )}
                                    </button>
                                )}

                                {/* Correction Slip Actions: 0 -> Issue, 1 -> Issue New + View, >1 -> Issue New + View All Modal */}
                                {(selectedActionCall.isClosed || activeTab === 'closed') && (() => {
                                    const callNo = selectedActionCall.requestId || selectedActionCall.call_no || selectedActionCall.callNo || selectedActionCall.id;
                                    const docs = slipDocsMap[callNo] || [];
                                    const hasCorrectionSlip = docs.length > 0;

                                    if (!hasCorrectionSlip) {
                                        return (
                                            <button
                                                onClick={() => {
                                                    const row = selectedActionCall;
                                                    setSelectedActionCall(null);
                                                    setCorrectionSlipRow(row);
                                                    setIsCorrectionSlipViewOnly(false);
                                                }}
                                                style={{
                                                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                                    padding: '16px 12px',
                                                    background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
                                                    border: '1px solid #fcd34d',
                                                    borderRadius: '14px',
                                                    cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                                    color: '#b45309',
                                                    width: '100%',
                                                    boxShadow: '0 4px 6px -1px rgba(180, 83, 9, 0.1), 0 2px 4px -1px rgba(180, 83, 9, 0.06)'
                                                }}
                                                onMouseEnter={(e) => { 
                                                    e.currentTarget.style.transform = 'translateY(-3px)';
                                                    e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(180, 83, 9, 0.2), 0 4px 6px -2px rgba(180, 83, 9, 0.1)'; 
                                                }}
                                                onMouseLeave={(e) => { 
                                                    e.currentTarget.style.transform = 'translateY(0)';
                                                    e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(180, 83, 9, 0.1), 0 2px 4px -1px rgba(180, 83, 9, 0.06)'
                                                }}
                                                title="Issue or View Correction Slip"
                                            >
                                                <div style={{ width: '42px', height: '42px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#b45309" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                                    </svg>
                                                </div>
                                                <span style={{ fontWeight: '700', fontSize: '14px', textAlign: 'center', lineHeight: '1.2' }}>
                                                    Issue or View Correction Slip
                                                </span>
                                            </button>
                                        );
                                    }

                                    return (
                                        <React.Fragment>
                                            {/* Issue New Correction Slip */}
                                            <button
                                                onClick={() => {
                                                    const row = selectedActionCall;
                                                    setSelectedActionCall(null);
                                                    setCorrectionSlipRow(row);
                                                    setIsCorrectionSlipViewOnly(false);
                                                }}
                                                style={{
                                                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                                    padding: '16px 12px',
                                                    background: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)',
                                                    border: '1px solid #fed7aa',
                                                    borderRadius: '14px',
                                                    cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                                    color: '#ea580c',
                                                    width: '100%',
                                                    boxShadow: '0 4px 6px -1px rgba(234, 88, 12, 0.1), 0 2px 4px -1px rgba(234, 88, 12, 0.06)'
                                                }}
                                                onMouseEnter={(e) => { 
                                                    e.currentTarget.style.transform = 'translateY(-3px)';
                                                    e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(234, 88, 12, 0.2), 0 4px 6px -2px rgba(234, 88, 12, 0.1)'; 
                                                }}
                                                onMouseLeave={(e) => { 
                                                    e.currentTarget.style.transform = 'translateY(0)';
                                                    e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(234, 88, 12, 0.1), 0 2px 4px -1px rgba(234, 88, 12, 0.06)'
                                                }}
                                                title="Issue New Correction Slip"
                                            >
                                                <div style={{ width: '42px', height: '42px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ea580c" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                                    </svg>
                                                </div>
                                                <span style={{ fontWeight: '700', fontSize: '14px', textAlign: 'center', lineHeight: '1.2' }}>
                                                    Issue New Correction Slip
                                                </span>
                                            </button>

                                            {/* View Slip(s) */}
                                            {(() => {
                                                const callDownload = slipDownloadState[callNo];
                                                const isDownloading = callDownload?.status === 'downloading';
                                                const isCompleted = callDownload?.status === 'completed';

                                                return (
                                                    <button
                                                        type="button"
                                                        disabled={isDownloading}
                                                        onClick={() => {
                                                            const row = selectedActionCall;
                                                            const currentCall = callNo || row?.call_no || row?.callNo || row?.requestId;
                                                            handleDownloadCorrectionSlips(currentCall, docs);
                                                        }}
                                                        style={{
                                                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                                            padding: '16px 12px',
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
                                                            borderRadius: '14px',
                                                            cursor: isDownloading ? 'wait' : 'pointer',
                                                            opacity: isDownloading ? 0.85 : 1,
                                                            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                                            color: '#166534',
                                                            width: '100%',
                                                            boxShadow: '0 4px 6px -1px rgba(22, 101, 52, 0.1), 0 2px 4px -1px rgba(22, 101, 52, 0.06)'
                                                        }}
                                                        onMouseEnter={(e) => { 
                                                            if (!isDownloading) {
                                                                e.currentTarget.style.transform = 'translateY(-3px)';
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
                                                            width: '42px', height: '42px',
                                                            background: isCompleted ? '#22c55e' : '#ffffff',
                                                            borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                            boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
                                                        }}>
                                                            {isDownloading ? (
                                                                <svg style={{ animation: 'spin 0.8s linear infinite' }} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#166534" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                                    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                                                                </svg>
                                                            ) : isCompleted ? (
                                                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                                                                    <polyline points="20 6 9 17 4 12" />
                                                                </svg>
                                                            ) : (
                                                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#166534" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                                                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                                                    <circle cx="12" cy="12" r="3" />
                                                                </svg>
                                                            )}
                                                        </div>
                                                        <span style={{ fontWeight: '700', fontSize: isDownloading ? '12.5px' : '14px', textAlign: 'center', lineHeight: '1.2' }}>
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

                                {/* Merged IC & Correction Slip Button (for Completed & Closed Calls) */}
                                {(
                                    selectedActionCall.isClosed || 
                                    activeTab === 'closed' || 
                                    activeTab === 'completed' || 
                                    String(selectedActionCall.status || '').toUpperCase().includes('IBS') || 
                                    String(selectedActionCall.latestAction || '').toUpperCase().includes('IBS') || 
                                    String(selectedActionCall.action || '').toUpperCase().includes('IBS') ||
                                    String(selectedActionCall.jobStatus || '').toUpperCase().includes('IBS') ||
                                    String(selectedActionCall.status || '').toUpperCase().includes('COMPLET') ||
                                    String(selectedActionCall.status || '').toUpperCase().includes('IC')
                                ) && (() => {
                                    const callNo = selectedActionCall.requestId || selectedActionCall.call_no || selectedActionCall.callNo || selectedActionCall.id || '';
                                    const isDownloading = !!mergedDownloadState[callNo];

                                    return (
                                        <button
                                            type="button"
                                            disabled={isDownloading}
                                            onClick={() => handleDownloadMerged(selectedActionCall)}
                                            style={{
                                                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                                padding: '16px 12px',
                                                background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)',
                                                border: '1px solid #bfdbfe',
                                                borderRadius: '14px',
                                                cursor: isDownloading ? 'wait' : 'pointer',
                                                opacity: isDownloading ? 0.85 : 1,
                                                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                                color: '#1d4ed8',
                                                width: '100%',
                                                boxShadow: '0 4px 6px -1px rgba(29, 78, 216, 0.1), 0 2px 4px -1px rgba(29, 78, 216, 0.06)'
                                            }}
                                            onMouseEnter={(e) => { 
                                                if (!isDownloading) {
                                                    e.currentTarget.style.transform = 'translateY(-3px)';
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
                                                width: '42px', height: '42px',
                                                background: '#ffffff',
                                                borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
                                            }}>
                                                {isDownloading ? (
                                                    <svg style={{ animation: 'spin 0.8s linear infinite' }} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1d4ed8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                                                    </svg>
                                                ) : (
                                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1d4ed8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                                        <polyline points="14 2 14 8 20 8" />
                                                        <line x1="16" y1="13" x2="8" y2="13" />
                                                        <line x1="16" y1="17" x2="8" y2="17" />
                                                        <polyline points="10 9 9 9 8 9" />
                                                    </svg>
                                                )}
                                            </div>
                                            <span style={{ fontWeight: '700', fontSize: isDownloading ? '12px' : '14px', textAlign: 'center', lineHeight: '1.2' }}>
                                                {isDownloading ? 'Merging...' : 'IC & Correction Slip'}
                                            </span>
                                        </button>
                                    );
                                })()}

                                {/* 3. Call Letter */}
                                <button
                                    onClick={() => handleDownloadLetter(selectedActionCall)}
                                    disabled={pdfLoading}
                                    style={{
                                        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                        padding: '16px 12px', background: 'linear-gradient(135deg, #ecfeff 0%, #cffafe 100%)',
                                        border: '1px solid #a5f3fc', borderRadius: '14px',
                                        cursor: pdfLoading ? 'not-allowed' : 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                        color: '#0891b2', width: '100%',
                                        boxShadow: '0 4px 6px -1px rgba(8, 145, 178, 0.1), 0 2px 4px -1px rgba(8, 145, 178, 0.06)'
                                    }}
                                    onMouseEnter={(e) => { 
                                        if(!pdfLoading) { 
                                             e.currentTarget.style.transform = 'translateY(-3px)';
                                             e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(8, 145, 178, 0.2), 0 4px 6px -2px rgba(8, 145, 178, 0.1)'; 
                                        }
                                    }}
                                    onMouseLeave={(e) => { 
                                        if(!pdfLoading) { 
                                             e.currentTarget.style.transform = 'translateY(0)';
                                             e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(8, 145, 178, 0.1), 0 2px 4px -1px rgba(8, 145, 178, 0.06)'; 
                                        }
                                    }}
                                >
                                    <div style={{ width: '42px', height: '42px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0891b2" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                                    </div>
                                    <span style={{ fontWeight: '700', fontSize: '14px' }}>{pdfLoading ? 'Generating...' : 'Call Letter'}</span>
                                </button>

                                {/* 4. PO & MA */}
                                <button
                                    onClick={() => downloadPoDoc(selectedActionCall)}
                                    style={{
                                        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                        padding: '16px 12px', background: 'linear-gradient(135deg, #f3e8ff 0%, #e9d5ff 100%)',
                                        border: '1px solid #d8b4fe', borderRadius: '14px',
                                        cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                        color: '#7e22ce', width: '100%',
                                        boxShadow: '0 4px 6px -1px rgba(126, 34, 206, 0.1), 0 2px 4px -1px rgba(126, 34, 206, 0.06)'
                                    }}
                                    onMouseEnter={(e) => { 
                                        e.currentTarget.style.transform = 'translateY(-3px)';
                                        e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(126, 34, 206, 0.2), 0 4px 6px -2px rgba(126, 34, 206, 0.1)'; 
                                    }}
                                    onMouseLeave={(e) => { 
                                        e.currentTarget.style.transform = 'translateY(0)';
                                        e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(126, 34, 206, 0.1), 0 2px 4px -1px rgba(126, 34, 206, 0.06)'; 
                                    }}
                                >
                                    <div style={{ width: '42px', height: '42px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#7e22ce" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                                    </div>
                                    <span style={{ fontWeight: '700', fontSize: '14px' }}>PO & MA</span>
                                </button>

                                {/* 5. Case Letter (Generate / View) */}
                                <button
                                    disabled={Boolean(downloadingCaseLetterCall)}
                                    onClick={async () => {
                                        const row = selectedActionCall;
                                        const isClosedCall = row?.isClosed || activeTab === 'closed';
                                        if (isClosedCall) {
                                            const callNo = row?.requestId || row?.call_no || row?.callNo || row?.id;
                                            if (downloadingCaseLetterCall) return;
                                            setDownloadingCaseLetterCall(callNo);
                                            setNotification({ message: `Fetching and downloading Case Letter for ${callNo}... Please wait.`, type: 'info' });
                                            try {
                                                const res = await downloadOrNotifyCaseLetter(callNo, {
                                                    onNotFound: () => {
                                                        setSelectedActionCall(null);
                                                        setNotification({ message: 'Case letter not found for this call. Showing uploaded annexures & docs.', type: 'info' });
                                                        setUploadAnnexureModal({ isOpen: true, call: row, mode: 'view' });
                                                    },
                                                    onError: () => {
                                                        setSelectedActionCall(null);
                                                        setNotification({ message: 'Case letter not found for this call. Showing uploaded annexures & docs.', type: 'info' });
                                                        setUploadAnnexureModal({ isOpen: true, call: row, mode: 'view' });
                                                    }
                                                });
                                                if (res && res.success) {
                                                    setSelectedActionCall(null);
                                                    setNotification({ message: 'Case letter downloaded successfully!', type: 'success' });
                                                }
                                            } finally {
                                                setDownloadingCaseLetterCall(null);
                                            }
                                        } else {
                                            setSelectedActionCall(null);
                                            setGenerateCaseLetterModalCall(row);
                                        }
                                    }}
                                    style={{
                                        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                        padding: '16px 12px', background: 'linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%)',
                                        border: '1px solid #c7d2fe', borderRadius: '14px',
                                        cursor: downloadingCaseLetterCall ? 'not-allowed' : 'pointer',
                                        opacity: downloadingCaseLetterCall ? 0.75 : 1,
                                        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                        color: '#4338ca', width: '100%',
                                        boxShadow: '0 4px 6px -1px rgba(67, 56, 202, 0.1), 0 2px 4px -1px rgba(67, 56, 202, 0.06)'
                                    }}
                                    onMouseEnter={(e) => { 
                                        if (!downloadingCaseLetterCall) {
                                            e.currentTarget.style.transform = 'translateY(-3px)';
                                            e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(67, 56, 202, 0.2), 0 4px 6px -2px rgba(67, 56, 202, 0.1)'; 
                                        }
                                    }}
                                    onMouseLeave={(e) => { 
                                        if (!downloadingCaseLetterCall) {
                                            e.currentTarget.style.transform = 'translateY(0)';
                                            e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(67, 56, 202, 0.1), 0 2px 4px -1px rgba(67, 56, 202, 0.06)'; 
                                        }
                                    }}
                                    title={(selectedActionCall.isClosed || activeTab === 'closed') ? "Directly download stored Inspection Call Documents for this call" : "Upload / Generate Inspection Call Documents for this call"}
                                >
                                    <div style={{ width: '42px', height: '42px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                                        {downloadingCaseLetterCall ? (
                                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" strokeWidth="2.5" style={{ animation: 'spin 1s linear infinite' }}>
                                                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="31.4" strokeDashoffset="10" fill="none" opacity="0.25"/>
                                                <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
                                            </svg>
                                        ) : (
                                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                                                <polyline points="14 2 14 8 20 8"></polyline>
                                                <line x1="16" y1="13" x2="8" y2="13"></line>
                                                <line x1="16" y1="17" x2="8" y2="17"></line>
                                                <polyline points="10 9 9 9 8 9"></polyline>
                                            </svg>
                                        )}
                                    </div>
                                    <span style={{ fontWeight: '700', fontSize: '13.5px', textAlign: 'center', lineHeight: '1.2' }}>
                                        {downloadingCaseLetterCall 
                                            ? "Downloading..." 
                                            : ((selectedActionCall.isClosed || activeTab === 'closed') ? "View Uploaded Inspection Call Documents" : "Upload/ Generate Inspection Call Documents")}
                                    </span>
                                </button>

                                {/* 7. Back to Issuance of IC */}
                                {!selectedActionCall.isClosed && activeTab !== 'closed' && (
                                    <button
                                        onClick={() => handleBackToIcIssuance(selectedActionCall)}
                                        style={{
                                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                            padding: '16px 12px', background: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)',
                                            border: '1px solid #fed7aa', borderRadius: '14px',
                                            cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                            color: '#c2410c', width: '100%',
                                            boxShadow: '0 4px 6px -1px rgba(194, 65, 12, 0.1), 0 2px 4px -1px rgba(194, 65, 12, 0.06)'
                                        }}
                                        onMouseEnter={(e) => { 
                                            e.currentTarget.style.transform = 'translateY(-3px)';
                                            e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(194, 65, 12, 0.2), 0 4px 6px -2px rgba(194, 65, 12, 0.1)'; 
                                        }}
                                        onMouseLeave={(e) => { 
                                            e.currentTarget.style.transform = 'translateY(0)';
                                            e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(194, 65, 12, 0.1), 0 2px 4px -1px rgba(194, 65, 12, 0.06)'; 
                                        }}
                                        title="Revert call back to IC Issuance stage"
                                    >
                                        <div style={{ width: '42px', height: '42px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#c2410c" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>
                                        </div>
                                        <span style={{ fontWeight: '700', fontSize: '14px' }}>Back to Issuance of IC</span>
                                    </button>
                                )}
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Send to IBS Confirmation Modal */}
            {sendIbsCallRow && (
                <div 
                    className="modal-overlay" 
                    onClick={() => !isSendingIbs && setSendIbsCallRow(null)}
                    style={{
                        background: 'rgba(15, 23, 42, 0.6)',
                        backdropFilter: 'blur(8px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 20000,
                        animation: 'fadeIn 0.2s ease-out'
                    }}
                >
                    <div 
                        className="modal-content" 
                        onClick={e => e.stopPropagation()} 
                        style={{ 
                            maxWidth: '520px',
                            width: '92%',
                            borderRadius: '20px',
                            background: '#ffffff',
                            padding: '18px',
                            boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25), 0 0 0 1px rgba(226, 232, 240, 0.9)',
                            border: 'none',
                            position: 'relative'
                        }}
                    >
                        {/* Header */}
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                                <div style={{
                                    width: '44px',
                                    height: '44px',
                                    borderRadius: '12px',
                                    background: 'linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%)',
                                    border: '1px solid #7dd3fc',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#0284c7',
                                    boxShadow: '0 4px 10px rgba(2, 132, 199, 0.15)'
                                }}>
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                                        <line x1="22" y1="2" x2="11" y2="13"></line>
                                        <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                                    </svg>
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: '19px', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.3px' }}>
                                        Send Call to IBS
                                    </h3>
                                    <p style={{ margin: '3px 0 0 0', fontSize: '12.5px', color: '#64748b', fontWeight: '500' }}>
                                        Finalize & submit inspection records to IBS portal
                                    </p>
                                </div>
                            </div>
                            <button 
                                disabled={isSendingIbs} 
                                onClick={() => setSendIbsCallRow(null)}
                                style={{
                                    width: '32px',
                                    height: '32px',
                                    borderRadius: '8px',
                                    border: '1px solid #e2e8f0',
                                    background: '#f8fafc',
                                    color: '#64748b',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '16px',
                                    fontWeight: '600',
                                    transition: 'all 0.15s'
                                }}
                            >
                                ✕
                            </button>
                        </div>

                        {/* Informational Alert Box */}
                        <div style={{
                            background: 'linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%)',
                            border: '1px solid #bae6fd',
                            borderLeft: '4px solid #0284c7',
                            padding: '12px 14px',
                            borderRadius: '10px',
                            marginBottom: '18px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px'
                        }}>
                            <span style={{ fontSize: '16px' }}>ℹ️</span>
                            <span style={{ fontSize: '13px', color: '#0369a1', lineHeight: 1.45, fontWeight: '500' }}>
                                Once submitted, this call will be recorded in IBS and archived under the <strong>Closed Calls</strong> tab.
                            </span>
                        </div>

                        {/* Call Details Card Grid */}
                        <div style={{
                            background: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            borderRadius: '14px',
                            padding: '16px',
                            marginBottom: '16px'
                        }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                                <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '10px', border: '1px solid #edf2f7' }}>
                                    <div style={{ fontSize: '10.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
                                        Call Number
                                    </div>
                                    <div style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                                        {sendIbsCallRow.requestId || sendIbsCallRow.callNo}
                                    </div>
                                </div>

                                <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '10px', border: '1px solid #edf2f7' }}>
                                    <div style={{ fontSize: '10.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
                                        IBS Case Number
                                    </div>
                                    <div style={{ fontSize: '14px', fontWeight: '700', color: '#0369a1' }}>
                                        {resolveSleeperCaseNo(sendIbsCallRow.caseNo || sendIbsCallRow.ibsCaseNo, sendIbsCallRow.rio || sendIbsCallRow.plantRio)}
                                    </div>
                                </div>
                            </div>

                            <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '10px', border: '1px solid #edf2f7', marginBottom: '14px' }}>
                                <div style={{ fontSize: '10.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
                                    PO & SR Number
                                </div>
                                <div style={{ fontSize: '13.5px', fontWeight: '600', color: '#1e293b' }}>
                                    {sendIbsCallRow.rlyPoSrNo || sendIbsCallRow.poNo || '-'}
                                </div>
                            </div>

                            <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '10px', border: '1px solid #edf2f7', marginBottom: '14px' }}>
                                <div style={{ fontSize: '10.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
                                    Vendor
                                </div>
                                <div style={{ fontSize: '13px', fontWeight: '600', color: '#334155', lineHeight: 1.4 }}>
                                    {sendIbsCallRow.vendorName || sendIbsCallRow.vendorCode || '-'}
                                </div>
                            </div>

                            <div style={{ 
                                background: hasUploadedDocs ? '#f0fdf4' : '#fffbeb', 
                                padding: '10px 14px', 
                                borderRadius: '10px', 
                                border: hasUploadedDocs ? '1px solid #86efac' : '1px solid #fde68a',
                                display: 'flex', 
                                alignItems: 'center', 
                                justifyContent: 'space-between',
                                gap: '10px'
                            }}>
                                <div>
                                    <div style={{ fontSize: '10.5px', fontWeight: '700', color: hasUploadedDocs ? '#166534' : '#92400e', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '2px' }}>
                                        Case Letter Status
                                    </div>
                                    <div style={{ fontSize: '13px', fontWeight: '700', color: hasUploadedDocs ? '#15803d' : '#b45309', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        {checkingDocs ? (
                                            <span style={{ color: '#64748b', fontWeight: '600' }}>Checking Case Letter...</span>
                                        ) : hasUploadedDocs ? (
                                            <>✓ Case Letter Generated & Verified</>
                                        ) : (
                                            <>⚠️ Case Letter Not Generated</>
                                        )}
                                    </div>
                                </div>
                                {!hasUploadedDocs && !checkingDocs && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const call = sendIbsCallRow;
                                            setSendIbsCallRow(null);
                                            setGenerateCaseLetterModalCall(call);
                                        }}
                                        style={{
                                            padding: '6px 12px',
                                            borderRadius: '6px',
                                            border: '1px solid #4f46e5',
                                            background: '#4f46e5',
                                            color: '#ffffff',
                                            fontWeight: '700',
                                            fontSize: '12px',
                                            cursor: 'pointer',
                                            whiteSpace: 'nowrap'
                                        }}
                                    >
                                        Generate Case Letter
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Action Buttons */}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                            <button 
                                disabled={isSendingIbs} 
                                onClick={() => setSendIbsCallRow(null)}
                                style={{
                                    padding: '10px 20px',
                                    borderRadius: '10px',
                                    border: '1.5px solid #cbd5e1',
                                    background: '#ffffff',
                                    color: '#475569',
                                    fontWeight: '700',
                                    fontSize: '13.5px',
                                    cursor: isSendingIbs ? 'not-allowed' : 'pointer',
                                    transition: 'all 0.15s'
                                }}
                            >
                                Cancel
                            </button>
                            <button 
                                disabled={isSendingIbs} 
                                onClick={handleConfirmSendToIbs}
                                style={{
                                    padding: '10px 22px',
                                    borderRadius: '10px',
                                    border: 'none',
                                    background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                                    color: '#ffffff',
                                    fontWeight: '700',
                                    fontSize: '13.5px',
                                    cursor: isSendingIbs ? 'not-allowed' : 'pointer',
                                    boxShadow: '0 4px 14px rgba(2, 132, 199, 0.35)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    transition: 'all 0.15s'
                                }}
                            >
                                {isSendingIbs ? (
                                    <>
                                        <span style={{ display: 'inline-block', width: '14px', height: '14px', border: '2px solid #ffffff', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }}></span>
                                        Sending to IBS...
                                    </>
                                ) : (
                                    <>
                                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                            <line x1="22" y1="2" x2="11" y2="13"></line>
                                            <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                                        </svg>
                                        Confirm Send to IBS
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* IBS Details Modal */}
            {selectedIbsDetail && (
                <div 
                    className="modal-overlay" 
                    onClick={() => setSelectedIbsDetail(null)}
                    style={{
                        background: 'rgba(15, 23, 42, 0.6)',
                        backdropFilter: 'blur(8px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 20000
                    }}
                >
                    <div 
                        className="modal-content" 
                        onClick={e => e.stopPropagation()} 
                        style={{ 
                            maxWidth: '500px',
                            width: '92%',
                            borderRadius: '20px',
                            background: '#ffffff',
                            padding: '18px',
                            boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25), 0 0 0 1px rgba(226, 232, 240, 0.9)',
                            border: 'none'
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <div style={{
                                    width: '38px',
                                    height: '38px',
                                    borderRadius: '10px',
                                    background: '#f1f5f9',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '18px'
                                }}>
                                    📋
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                                        IBS Status Details
                                    </h3>
                                    <span style={{ fontSize: '12.5px', color: '#64748b', fontWeight: '600' }}>
                                        {selectedIbsDetail.requestId || selectedIbsDetail.callNo}
                                    </span>
                                </div>
                            </div>
                            <button 
                                onClick={() => setSelectedIbsDetail(null)}
                                style={{
                                    width: '32px',
                                    height: '32px',
                                    borderRadius: '8px',
                                    border: '1px solid #e2e8f0',
                                    background: '#f8fafc',
                                    color: '#64748b',
                                    cursor: 'pointer',
                                    fontSize: '16px',
                                    fontWeight: '600'
                                }}
                            >
                                ✕
                            </button>
                        </div>

                        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px', marginBottom: '14px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', paddingBottom: '12px', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ fontSize: '13px', color: '#64748b', fontWeight: '600' }}>IBS Status:</span>
                                <span style={{ 
                                    padding: '4px 10px',
                                    borderRadius: '12px',
                                    fontSize: '12px',
                                    fontWeight: '800',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.5px',
                                    backgroundColor: (selectedIbsDetail.ibsStatus || '').toUpperCase().includes('SUCCESS') ? '#dcfce7' : 
                                                     (selectedIbsDetail.ibsStatus || '').toUpperCase().includes('FAIL') ? '#fee2e2' : '#fef3c7',
                                    color: (selectedIbsDetail.ibsStatus || '').toUpperCase().includes('SUCCESS') ? '#15803d' : 
                                           (selectedIbsDetail.ibsStatus || '').toUpperCase().includes('FAIL') ? '#b91c1c' : '#b45309'
                                }}>
                                    {selectedIbsDetail.ibsStatus || 'PENDING'}
                                </span>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: selectedIbsDetail.ibsReason ? '12px' : '0' }}>
                                <span style={{ fontSize: '13px', color: '#64748b', fontWeight: '600' }}>IBS Case Number:</span>
                                <span style={{ fontSize: '13.5px', fontWeight: '700', color: '#0f172a' }}>
                                    {resolveSleeperCaseNo(selectedIbsDetail.caseNo || selectedIbsDetail.ibsCaseNo, selectedIbsDetail.rio || selectedIbsDetail.plantRio)}
                                </span>
                            </div>

                            {selectedIbsDetail.ibsReason && (
                                <div style={{
                                    background: '#ffffff',
                                    padding: '12px',
                                    borderRadius: '8px',
                                    border: '1px solid #e2e8f0',
                                    marginTop: '12px'
                                }}>
                                    <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
                                        Response / Reason
                                    </div>
                                    <p style={{ margin: 0, fontSize: '13px', color: '#334155', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                                        {selectedIbsDetail.ibsReason}
                                    </p>
                                </div>
                            )}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                            <button 
                                onClick={() => setSelectedIbsDetail(null)}
                                style={{
                                    padding: '9px 20px',
                                    borderRadius: '8px',
                                    border: '1.5px solid #cbd5e1',
                                    background: '#ffffff',
                                    color: '#475569',
                                    fontWeight: '700',
                                    fontSize: '13.5px',
                                    cursor: 'pointer'
                                }}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Correction Slip Modal (Create / Edit) */}
            {correctionSlipRow && (
                <CorrectionSlipModal
                    row={correctionSlipRow}
                    onClose={() => {
                        const callNo = correctionSlipRow.requestId || correctionSlipRow.call_no || correctionSlipRow.callNo || correctionSlipRow.id;
                        setCorrectionSlipRow(null);
                        if (callNo) {
                            fetchCorrectionSlipDocuments(callNo).then(docs => {
                                const list = Array.isArray(docs) ? docs : [];
                                setSlipDocsMap(prev => ({ ...prev, [callNo]: list }));
                                setSlipStatusMap(prev => ({ ...prev, [callNo]: list.length > 0 }));
                            }).catch(() => {});
                        }
                    }}
                    viewOnly={isCorrectionSlipViewOnly}
                />
            )}

            {/* Correction Slip Selection Modal (When > 1 slip exists) */}
            {slipListModalCall && (
                <CorrectionSlipListModal
                    isOpen={Boolean(slipListModalCall)}
                    onClose={() => setSlipListModalCall(null)}
                    callNo={slipListModalCall.requestId || slipListModalCall.call_no || slipListModalCall.callNo || slipListModalCall.id}
                    icNumber={slipListModalCall.ic_number || slipListModalCall.icNo || ''}
                    documents={slipDocsMap[slipListModalCall.requestId || slipListModalCall.call_no || slipListModalCall.callNo || slipListModalCall.id] || []}
                    onIssueNew={() => {
                        const call = slipListModalCall;
                        setSlipListModalCall(null);
                        setCorrectionSlipRow(call);
                        setIsCorrectionSlipViewOnly(false);
                    }}
                />
            )}

            {/* UI Confirmation Modal for Revert Actions */}
            {confirmDialog.isOpen && (
                <div 
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 99999,
                        backgroundColor: 'rgba(15, 23, 42, 0.65)',
                        backdropFilter: 'blur(6px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '16px',
                        animation: 'fadeIn 0.15s ease'
                    }}
                    onClick={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
                >
                    <div 
                        style={{
                            background: '#ffffff',
                            borderRadius: '16px',
                            width: '100%',
                            maxWidth: '490px',
                            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                            overflow: 'hidden',
                            border: '1px solid #e2e8f0',
                            display: 'flex',
                            flexDirection: 'column'
                        }}
                        onClick={e => e.stopPropagation()}
                    >
                        <div style={{
                            padding: '24px 24px 16px',
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '16px'
                        }}>
                            <div style={{
                                width: '46px',
                                height: '46px',
                                borderRadius: '12px',
                                backgroundColor: confirmDialog.type === 'danger' ? '#fef2f2' : '#fffbeb',
                                border: confirmDialog.type === 'danger' ? '1px solid #fee2e2' : '1px solid #fef3c7',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                            }}>
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={confirmDialog.type === 'danger' ? '#dc2626' : '#d97706'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                                    <line x1="12" y1="9" x2="12" y2="13" />
                                    <line x1="12" y1="17" x2="12.01" y2="17" />
                                </svg>
                            </div>
                            <div style={{ flex: 1 }}>
                                <h3 style={{ margin: '0 0 8px', fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                                    {confirmDialog.title}
                                </h3>
                                {confirmDialog.callNo && (
                                    <div style={{ marginBottom: '10px' }}>
                                        <span style={{
                                            display: 'inline-block',
                                            padding: '3px 10px',
                                            background: '#f0f9ff',
                                            color: '#0369a1',
                                            border: '1px solid #bae6fd',
                                            borderRadius: '6px',
                                            fontSize: '12px',
                                            fontWeight: '700'
                                        }}>
                                            Call No: {confirmDialog.callNo}
                                        </span>
                                    </div>
                                )}
                                <p style={{ margin: '0 0 12px', fontSize: '13.5px', color: '#334155', lineHeight: '1.5', fontWeight: '500' }}>
                                    {confirmDialog.message}
                                </p>
                                {confirmDialog.details && (
                                    <div style={{
                                        padding: '10px 14px',
                                        background: '#f8fafc',
                                        border: '1px solid #e2e8f0',
                                        borderRadius: '8px',
                                        fontSize: '12px',
                                        color: '#64748b',
                                        lineHeight: '1.45'
                                    }}>
                                        {confirmDialog.details}
                                    </div>
                                )}
                            </div>
                        </div>
                        <div style={{
                            padding: '12px 16px',
                            background: '#f8fafc',
                            borderTop: '1px solid #f1f5f9',
                            display: 'flex',
                            justifyContent: 'flex-end',
                            gap: '10px'
                        }}>
                            <button
                                type="button"
                                onClick={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
                                style={{
                                    padding: '9px 18px',
                                    borderRadius: '8px',
                                    border: '1px solid #cbd5e1',
                                    background: '#ffffff',
                                    color: '#475569',
                                    fontWeight: '600',
                                    fontSize: '13px',
                                    cursor: 'pointer',
                                    transition: 'all 0.15s'
                                }}
                            >
                                {confirmDialog.cancelText || 'Cancel'}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    if (typeof confirmDialog.onConfirm === 'function') {
                                        confirmDialog.onConfirm();
                                    }
                                }}
                                style={{
                                    padding: '9px 20px',
                                    borderRadius: '8px',
                                    border: 'none',
                                    background: confirmDialog.type === 'danger' 
                                        ? 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)' 
                                        : 'linear-gradient(135deg, #ea580c 0%, #c2410c 100%)',
                                    color: '#ffffff',
                                    fontWeight: '700',
                                    fontSize: '13px',
                                    cursor: 'pointer',
                                    boxShadow: '0 2px 6px rgba(234, 88, 12, 0.3)',
                                    transition: 'all 0.15s'
                                }}
                            >
                                {confirmDialog.confirmText || 'Confirm'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* Annexure & Document Upload Modal */}
            {uploadAnnexureModal.isOpen && uploadAnnexureModal.call && (
                <AnnexureUploadModal
                    isOpen={uploadAnnexureModal.isOpen}
                    onClose={() => {
                        const currentCall = uploadAnnexureModal.call;
                        setUploadAnnexureModal({ isOpen: false, call: null });
                        if (currentCall) {
                            setSelectedActionCall(currentCall);
                        }
                    }}
                    onUploadSuccess={() => {
                        setHasUploadedDocs(true);
                    }}
                    callNo={uploadAnnexureModal.call.requestId || uploadAnnexureModal.call.callNo || uploadAnnexureModal.call.call_no}
                    icNumber={uploadAnnexureModal.call.icNumber || uploadAnnexureModal.call.icNo || ""}
                    moduleType="SLEEPER"
                    uploadedBy={getStoredUser()?.name || "Inspecting Engineer"}
                    mode={uploadAnnexureModal.mode || "upload"}
                />
            )}

            {/* Annexures Modal (Annexure 1 to IC) */}
            {annexuresModal.isOpen && annexuresModal.call && (
                <AnnexuresModal
                    isOpen={annexuresModal.isOpen}
                    onClose={() => setAnnexuresModal({ isOpen: false, call: null })}
                    call={annexuresModal.call}
                    showNotification={showNotification}
                />
            )}

            {/* Generate Case Letter Modal */}
            {generateCaseLetterModalCall && (
                <GenerateCaseLetterModal
                    isOpen={Boolean(generateCaseLetterModalCall)}
                    onClose={() => {
                        const currentCall = generateCaseLetterModalCall;
                        setGenerateCaseLetterModalCall(null);
                        if (currentCall) setSelectedActionCall(currentCall);
                    }}
                    call={generateCaseLetterModalCall}
                    onCaseLetterSaved={() => {
                        setHasUploadedDocs(true);
                        setNotification({
                            message: `Case Letter generated and archived for call ${generateCaseLetterModalCall.requestId || generateCaseLetterModalCall.callNo || ''} successfully!`,
                            type: 'success'
                        });
                    }}
                />
            )}

            {/* Notification Message */}
            <Notification
                message={notification.message}
                type={notification.type}
                autoClose={notification.type !== 'info'}
                autoCloseDelay={5000}
                onClose={() => setNotification({ ...notification, message: '' })}
            />
        </div>
    );
};

const RescheduleModal = ({ call, onClose, onConfirm }) => {
    const [loadingDetails, setLoadingDetails] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [callDetails, setCallDetails] = useState({
        poNo: '',
        desiredDate: '',
        scheduledDate: '',
        previousRemark: ''
    });
    const [newDate, setNewDate] = useState('');
    const [reason, setReason] = useState('');

    useEffect(() => {
        let isMounted = true;
        const fetchDetails = async () => {
            if (!call?.requestId) return;
            setLoadingDetails(true);
            try {
                const [summaryRes, scheduleRes, sec1Res, sec2Res] = await Promise.allSettled([
                    apiService.getInspectionCallSummary(call.requestId),
                    apiService.getSchedule(call.requestId),
                    apiService.getSection1Details(call.requestId),
                    apiService.getSection2Details(call.requestId)
                ]);

                const summary = summaryRes.status === 'fulfilled' ? summaryRes.value?.responseData : null;
                const schedule = scheduleRes.status === 'fulfilled' ? scheduleRes.value?.responseData : null;
                const sec1 = sec1Res.status === 'fulfilled' ? sec1Res.value?.responseData : null;
                const sec2 = sec2Res.status === 'fulfilled' ? sec2Res.value?.responseData : null;

                const po = sec1?.rlyPoNo || summary?.poNo || (call.poNo ? call.poNo : call.requestId);
                const desired = sec2?.inspectionDesiredDate || summary?.desiredInspectionDate || (call.createdDate ? new Date(call.createdDate).toISOString().split('T')[0] : '');
                const schedDate = schedule?.scheduleDate || call.scheduleDate || '';
                const remark = schedule?.reason || call.remarks || '-';

                const todayISO = new Date().toISOString().split('T')[0];
                const initialDate = schedDate || desired || todayISO;

                if (isMounted) {
                    setCallDetails({
                        poNo: po || 'N/A',
                        desiredDate: desired || 'N/A',
                        scheduledDate: schedDate ? (schedDate.includes('-') ? schedDate.split('-').reverse().join('/') : schedDate) : 'Not Scheduled',
                        previousRemark: remark
                    });
                    setNewDate(initialDate);
                }
            } catch (err) {
                console.error("Error fetching reschedule modal details:", err);
            } finally {
                if (isMounted) setLoadingDetails(false);
            }
        };

        fetchDetails();
        return () => { isMounted = false; };
    }, [call]);

    const isReschedule = (call.jobStatus === 'SCHEDULED' || 
                         call.jobStatus === 'scheduled' || 
                         call.status === 'SCHEDULED' || 
                         call.status === 'scheduled') && 
                         (callDetails.scheduledDate && callDetails.scheduledDate !== 'Not Scheduled' && callDetails.scheduledDate !== '-');

    const handleConfirm = async () => {
        if (isSubmitting) return;
        setIsSubmitting(true);
        try {
            await onConfirm({ newDate, reason, isReschedule });
        } catch (err) {
            console.error("Error confirming schedule:", err);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="modal-overlay">
            <div className="reschedule-modal">
                <div className="reschedule-header">
                    <h3>{isReschedule ? 'Reschedule Inspection' : 'Schedule Inspection'}</h3>
                    <button className="close-btn-blue" disabled={isSubmitting} onClick={onClose}>×</button>
                </div>
                
                {loadingDetails ? (
                    <div style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>
                        Loading call details...
                    </div>
                ) : (
                    <>
                        <div className="reschedule-info-card">
                            <div className="info-main">
                                <div className="req-id">{call.requestId}</div>
                                <div className="po-info">PO: {callDetails.poNo}</div>
                            </div>
                            <div className="desired-date-section">
                                <label>Desired Date</label>
                                <span className="date-val-orange">{callDetails.desiredDate}</span>
                            </div>
                        </div>

                        {/* Previous Schedule info only shown when rescheduling */}
                        {isReschedule && callDetails.scheduledDate && callDetails.scheduledDate !== 'Not Scheduled' && (
                            <div className="previous-details-card">
                                <h4>Previous Schedule Details</h4>
                                <div className="prev-grid">
                                    <div className="prev-item">
                                        <label>Scheduled Date:</label>
                                        <span>{callDetails.scheduledDate}</span>
                                    </div>
                                    <div className="prev-item">
                                        <label>Previous Remark:</label>
                                        <span>{callDetails.previousRemark}</span>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="form-group">
                            <label className="input-label">
                                {isReschedule ? 'New Schedule Date' : 'Schedule Date'}{' '}
                                <span className="req-star">for {call.requestId} *</span>
                            </label>
                            <div className="date-input-wrapper">
                                <input 
                                    type="date" 
                                    className="reschedule-date-input" 
                                    value={newDate}
                                    min={callDetails.desiredDate !== 'N/A' && callDetails.desiredDate.includes('-') ? callDetails.desiredDate : ''}
                                    onChange={(e) => setNewDate(e.target.value)}
                                    disabled={isSubmitting}
                                />
                            </div>
                            <p className="input-hint">
                                {isReschedule ? 'Select new date for inspection' : 'Select the date for inspection'}{' '}
                                {callDetails.desiredDate !== 'N/A' && <span className="min-hint">(Min: {callDetails.desiredDate})</span>}
                            </p>
                        </div>

                        <div className="form-group">
                            <label className="input-label">{isReschedule ? 'Reason for Reschedule' : 'Remarks'}</label>
                            <textarea 
                                className="reschedule-textarea" 
                                placeholder={isReschedule ? "Enter reason for rescheduling..." : "Enter remarks for scheduling..."}
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                disabled={isSubmitting}
                            ></textarea>
                        </div>

                        <div className="reschedule-footer">
                            <button className="btn-cancel-grey" disabled={isSubmitting} onClick={onClose}>Cancel</button>
                            <button 
                                className="btn-confirm-blue" 
                                disabled={isSubmitting || loadingDetails} 
                                onClick={handleConfirm}
                                style={{
                                    opacity: isSubmitting ? 0.65 : 1,
                                    cursor: (isSubmitting || loadingDetails) ? 'not-allowed' : 'pointer'
                                }}
                            >
                                {isSubmitting ? 'Confirming...' : 'Confirm'}
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default AttendingCallDashboard;
