import { useState, useEffect, useCallback, useMemo, lazy, Suspense } from 'react';
import { formatDate } from '../utils/helpers';
import { MOCK_INSPECTION_CALLS } from '../data/mockData';
import Tabs from '../components/Tabs';
import PendingCallsTab from '../components/PendingCallsTab';
import CompletedCallsTab from '../components/CompletedCallsTab';
import ClosedCallsTab from '../components/ClosedCallsTab';
import IssuanceOfICTab from '../components/IssuanceOfICTab';
import BillingStageTab from '../components/BillingStageTab';
import PerformanceDashboard from '../components/PerformanceDashboard';
import Modal from '../components/Modal';
import Notification from '../components/Notification';
import '../pages/RailwayBoardDashboardProfessional.css';
import { scheduleInspection, rescheduleInspection, getScheduleByCallNo, validateScheduleLimit, MAX_CALLS_PER_DAY } from '../services/scheduleService';
import { raiseBill, updateBillingStatus, approvePayment, BILLING_STATUS } from '../services/billingService';
import { getStoredUser, getAuthHeaders } from '../services/authService';
import { API_BASE_URL } from '../services/apiConfig';
import { getCaseRioMismatch, formatCaseRioError, ensureIeRioStored } from '../utils/caseRioCheck';
import { fetchUserPendingCalls, performTransitionAction, clearWorkflowCache, fetchLatestWorkflowTransition } from '../services/workflowService';
import { markAsScheduled, isCallInitiated, getCallStatusData } from '../services/callStatusService';
import { fetchCompletedCallsForIC, fetchSignedCallsForIC, fetchClosedCallsForIC, getCurrentUserId } from '../services/workflowApiService';

// import { fetchRawMaterialCallsByStatus } from '../services/rawMaterial/rawMaterialApiService';
import ProcessDefectSummaryCard from '../components/ProcessDefectSummaryCard';
import ProcessIeFeedbackModule from './ProcessIeFeedbackModule/ProcessIeFeedbackModule';
import RejectionScrappingCard from '../components/rejection-scrapping/RejectionScrappingCard';
import { useInspection } from '../context/InspectionContext';
const RailwayBoardDashboard = lazy(() => import('./RailwayBoardDashboard')); // Main IE "RB View" — loaded only when opened

const IELandingPage = ({ onStartInspection, onStartMultipleInspections, setSelectedCall, setContextSelectedCalls, setCurrentPage, initialTab = 'pending', setInspectionShift, setInspectionDate, setProcessShift }) => {
  const { completedCallsCache, setCompletedCallsCache } = useInspection();

  // Pure white background only while this page is shown
  useEffect(() => {
    document.body.classList.add('ie-landing-white');
    return () => document.body.classList.remove('ie-landing-white');
  }, []);

  // Ensure IE RIO is loaded into localStorage (backfill from /api/v1/profile if absent)
  const [, setRioVersion] = useState(0);
  useEffect(() => {
    ensureIeRioStored(`${API_BASE_URL}/api/v1/profile`).then((resolvedRio) => {
      if (resolvedRio) setRioVersion((v) => v + 1);
    });
  }, []);

  // Restore active tab from sessionStorage on page load, fallback to initialTab
  const [activeTab, setActiveTab] = useState(() => {
    const savedTab = sessionStorage.getItem('ie_landing_active_tab');
    return savedTab || initialTab;
  });
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  // Main IE "RB View": nav state reported by the embedded Railway Board dashboard
  const [rbNav, setRbNav] = useState({ items: [], activeTab: null, activeReport: null });
  const [rbNavRequest, setRbNavRequest] = useState(null);
  const [rbReportsOpen, setRbReportsOpen] = useState(false);
  const [selectedCallLocal, setSelectedCallLocal] = useState(null);
  const [selectedCalls, setSelectedCalls] = useState([]);
  // Key to signal children to reset selection (increments when schedules/refresh happen)
  const [selectionResetKey, setSelectionResetKey] = useState(0);
  const [scheduleDate, setScheduleDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [isBulkSchedule, setIsBulkSchedule] = useState(false);
  const [isReschedule, setIsReschedule] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [refreshCallback, setRefreshCallback] = useState(null);
  const [previousSchedule, setPreviousSchedule] = useState(null);
  const [notification, setNotification] = useState({ message: '', type: 'error' });

  // State for unscheduled calls popup when trying to start
  const [showUnscheduledPopup, setShowUnscheduledPopup] = useState(false);
  const [unscheduledCallsInfo, setUnscheduledCallsInfo] = useState({ scheduledCalls: [], unscheduledCalls: [], refreshSchedules: null });
  const [, setAllSelectedForStart] = useState([]);

  // State for API-fetched pending calls from Azure workflow API
  const [pendingCalls, setPendingCalls] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // State for completed calls (for IC issuance)
  const [completedCalls, setCompletedCalls] = useState([]);
  
  // State for signed calls count (for Calls Completed tab)
  const [signedCallsCount, setSignedCallsCount] = useState(0);

  // State for closed calls count (for Closed Calls tab)
  const [closedCallsCount, setClosedCallsCount] = useState(0);


  // State for Enter Shift Details modal
  const [showEnterShiftDetailsModal, setShowEnterShiftDetailsModal] = useState(false);
  const [shiftDetailsCall, setShiftDetailsCall] = useState(null);
  const [shiftDetailsShift, setShiftDetailsShift] = useState('');
  const [shiftDetailsDate, setShiftDetailsDate] = useState(new Date().toISOString().split('T')[0]);
  const [shiftDetailsError, setShiftDetailsError] = useState('');
  const [isResumeFromShiftModal, setIsResumeFromShiftModal] = useState(false);

  // Fetch pending workflow transitions for logged-in user from Azure API
  // PERFORMANCE OPTIMIZATION: Returns data immediately, fetches vendor names in background
  const fetchPendingData = useCallback(async (forceRefresh = false) => {
    setIsLoading(true);

    try {
      // Fetch workflow transitions immediately (without waiting for vendor names)
      const apiCalls = await fetchUserPendingCalls(forceRefresh);

      setPendingCalls(apiCalls);
      setIsLoading(false);

      // Vendor names are being fetched in background and cached
      // They will be available on next refresh or when needed

    } catch (error) {
      // console.error('❌ Error fetching pending calls from Azure API:', error);
      setPendingCalls([]);
      setIsLoading(false);
    }
  }, []);

  // Save active tab to sessionStorage whenever it changes
  useEffect(() => {
    sessionStorage.setItem('ie_landing_active_tab', activeTab);
  }, [activeTab]);

  // Fetch completed calls for IC issuance
  const fetchCompletedCalls = useCallback(async () => {
    try {
      const userId = getCurrentUserId();
      if (!userId) {
        // console.warn('⚠️ User ID not found, cannot fetch completed calls');
        setCompletedCalls([]);
        setCompletedCallsCache([]);
        return;
      }

      const calls = await fetchCompletedCallsForIC(userId);
      if (calls && calls.error) {
        setCompletedCalls([]);
        setCompletedCallsCache([]);
      } else {
        const fetched = calls || [];
        setCompletedCalls(fetched);
        setCompletedCallsCache(fetched);
      }
    } catch (error) {
      setCompletedCalls([]);
      setCompletedCallsCache([]);
    }
  }, [setCompletedCallsCache]);


  // Fetch pending data only when the Pending tab is active.
  // This prevents triggering the pending-workflow API when the page loads
  // with the Issuance tab active (e.g. on browser refresh).
  useEffect(() => {
    if (activeTab === 'pending') {
      // Check if a caller requested a forced refresh (e.g., returned from a dashboard)
      const forceRefresh = (() => {
        try {
          return sessionStorage.getItem('ie_landing_force_refresh') === '1';
        } catch (e) {
          return false;
        }
      })();

      if (forceRefresh) {
        // Remove the flag and force-fetch pending data
        try { sessionStorage.removeItem('ie_landing_force_refresh'); } catch (e) { /* ignore */ }
        fetchPendingData(true);
      } else {
        fetchPendingData();
      }
    }
    // We depend on activeTab and fetchPendingData
  }, [activeTab, fetchPendingData]);

  useEffect(() => {
    if (activeTab === 'certificates') {
      // Always fetch fresh on tab open so newly approved diversion calls appear immediately
      fetchCompletedCalls();
    }
  }, [activeTab, fetchCompletedCalls]);

  // Fetch signed & closed calls count silently on mount for the tab badge
  const fetchSignedCount = useCallback(async () => {
    try {
      const userId = getCurrentUserId();
      if (!userId) return;
      const signed = await fetchSignedCallsForIC(userId);
      const validSigned = signed.filter(c => 
        (c.status === 'Completed' || c.status === 'DSC_SIGN_IC' || c.originalStatus === 'DSC_SIGN_IC') &&
        !(c.status || '').toUpperCase().includes('CANCEL') &&
        !(c.originalStatus || '').toUpperCase().includes('CANCEL') &&
        (c.status || '').toUpperCase() !== 'BLOCKED' &&
        (c.originalStatus || '').toUpperCase() !== 'BLOCKED'
      );
      setSignedCallsCount(validSigned.length);
    } catch (error) {
      console.error('Failed to fetch signed calls count:', error);
    }
  }, []);

  const fetchClosedCount = useCallback(async () => {
    try {
      const userId = getCurrentUserId();
      if (!userId) return;
      const closed = await fetchClosedCallsForIC(userId);
      setClosedCallsCount(closed.length);
    } catch (error) {
      console.error('Failed to fetch closed calls count:', error);
    }
  }, []);

  useEffect(() => {
    fetchSignedCount();
    fetchClosedCount();
    fetchCompletedCalls();
  }, [fetchSignedCount, fetchClosedCount, fetchCompletedCalls]);

  // Use pending calls directly from API (includes Raw Material, Process, and Final)
  // No need to combine with mock data anymore
  const combinedPendingCalls = useMemo(() => {
    // Sort pending calls by call_date in descending order (latest on top)
    return [...pendingCalls].sort((a, b) => {
      const parseDate = (d) => {
        if (!d) return 0;
        if (/^\d{2}[-/]\d{2}[-/]\d{4}/.test(d)) {
          const parts = d.split(/[-/]/);
          const val = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`).getTime();
          return isNaN(val) ? 0 : val;
        }
        const val = new Date(d).getTime();
        return isNaN(val) ? 0 : val;
      };
      return parseDate(b.call_date) - parseDate(a.call_date);
    });
  }, [pendingCalls]);

  // Azure API data for pending tab and IC issuance; mock data for other tabs (billing, etc.)
  const pendingCount = combinedPendingCalls.length;
  const completedCount = completedCalls.length; // Use actual completed calls from API
  // eslint-disable-next-line no-unused-vars
  const billingCount = MOCK_INSPECTION_CALLS.filter(call =>
    call.ic_issued === true &&
    call.billing_status &&
    call.billing_status !== BILLING_STATUS.PAYMENT_DONE
  ).length;

  // Check if logged-in user is a Process IE or if there are EP (Process) calls present
  const isProcessIE = useMemo(() => {
    const storedRoleName = localStorage.getItem('roleName');
    return storedRoleName ? storedRoleName.toLowerCase().includes('process') : false;
  }, []);
  // Local development (npm start / localhost): the PASSIVE login check is skipped
  const isLocalDev = process.env.NODE_ENV === 'development' || ['localhost', '127.0.0.1'].includes(window.location.hostname);

  const hasEpCalls = useMemo(() => {
    const allCalls = [
      ...(pendingCalls || []),
      ...(completedCalls || []),
      ...(combinedPendingCalls || [])
    ];
    return allCalls.some(call => {
      const callNo = String(call?.call_no || call?.callNo || '').toUpperCase();
      const prodType = String(call?.product_type || call?.productType || '').toLowerCase();
      return callNo.startsWith('EP') || prodType.includes('process');
    });
  }, [pendingCalls, completedCalls, combinedPendingCalls]);

  const showDefectSummary = isProcessIE || hasEpCalls;

  const tabs = [
    { id: 'pending', label: 'List of Calls Pending', description: `${pendingCount} pending` },
    { id: 'certificates', label: 'Issuance of IC & Annexures', description: `${completedCount} ready for IC` },
    { 
      id: 'completed', 
      label: 'Calls Completed', 
      description: `${signedCallsCount} completed`,
      highlight: signedCallsCount > 0,
      tooltip: signedCallsCount > 0 ? 'Kindly send present calls to IBS' : undefined
    },
    { id: 'closed', label: 'Closed Calls', description: `${closedCallsCount} closed` },
    { id: 'rejection-scrapping', label: 'Rejection & Disposal', description: 'Dispose rejected pieces' },
    ...(showDefectSummary ? [{ id: 'defect-summary', label: 'Process Defect Summary', description: 'Call-wise defect data' }] : []),
    { id: 'feedback-discrepancy', label: 'Process Inspection Feedback module', description: 'Manage discrepancies' },
    ...(!isProcessIE ? [{ id: 'rb-view', label: 'RB View', description: 'Railway Board view' }] : []),
  ];


  const checkCallsRioAllowed = (callsList) => {
    for (const c of callsList || []) {
      const mismatch = getCaseRioMismatch(c);
      if (mismatch) {
        showNotification(formatCaseRioError(mismatch), 'error');
        return false;
      }
    }
    return true;
  };

  // Handle schedule button click (first time scheduling)
  // ── PASSIVE login block ──
  // An IE logged in more than 1500 m from their mapped unit (or whose location can't be verified)
  // cannot start, reschedule or cancel calls. Same rule as the Railway Board Active/Passive pages.
  // Only Process IEs are checked; Main IEs are never blocked.
  const [loginMode, setLoginMode] = useState({ loading: isProcessIE && !isLocalDev, isPassive: false, info: null, error: null });
  const fetchLoginMode = useCallback(() => (!isProcessIE || isLocalDev)
    ? Promise.resolve({ loading: false, isPassive: false, info: null, error: null })
    : fetch(`${API_BASE_URL}/api/active-logins/me`, { headers: getAuthHeaders() })
      .then(async res => {
        if (!res.ok) throw new Error(`Could not check your login location (HTTP ${res.status}).`);
        return res.json();
      })
      .then(info => {
        const next = { loading: false, isPassive: info?.loginMode !== 'ACTIVE', info, error: null };
        setLoginMode(next);
        return next;
      })
      .catch(err => {
        const next = { loading: false, isPassive: true, info: null, error: err.message };
        setLoginMode(next);
        return next;
      }), [isProcessIE, isLocalDev]);
  useEffect(() => { fetchLoginMode(); }, [fetchLoginMode]);

  const passiveLoginMessage = (mode) => {
    const info = mode.info;
    const radius = info?.activeRadiusMeters ?? 1500;
    if (mode.error) return mode.error;
    if (info?.distanceMeters != null) {
      return `PASSIVE login: you are ${info.distanceMeters} m from your mapped unit${info.plantName ? ` (${info.plantName})` : ''}. Calls can be started, rescheduled or cancelled only within ${radius} m of the unit.`;
    }
    return `PASSIVE login: ${info?.modeReason || 'your location could not be verified'}. Calls can be started, rescheduled or cancelled only within ${radius} m of your mapped unit.`;
  };

  /** Re-checks the login mode right before an action (so a stale page can't slip through). */
  const requireActiveLogin = (action) => async (...args) => {
    const mode = await fetchLoginMode();
    if (mode.isPassive) {
      showNotification(passiveLoginMessage(mode), 'error');
      return;
    }
    return action(...args);
  };

  const handleSchedule = (call, refreshFn) => {
    if (!checkCallsRioAllowed([call])) return;
    setSelectedCallLocal(call);
    setSelectedCalls([call]);
    setIsBulkSchedule(false);
    setIsReschedule(false);
    setPreviousSchedule(null);
    setScheduleDate('');
    setRemarks('');
    // Store the refresh function directly (not wrapped in arrow function)
    setRefreshCallback(() => () => refreshFn?.());
    setShowScheduleModal(true);
  };

  // Handle reschedule button click - fetch existing schedule data
  const handleReschedule = async (call, refreshFn) => {
    if (!checkCallsRioAllowed([call])) return;
    setSelectedCallLocal(call);
    setSelectedCalls([call]);
    setIsBulkSchedule(false);
    setIsReschedule(true);
    // Store the refresh function directly (not wrapped in arrow function)
    setRefreshCallback(() => () => refreshFn?.());
    setPreviousSchedule(null);

    // Fetch existing schedule data to prefill the form
    try {
      const existingSchedule = await getScheduleByCallNo(call.call_no);
      if (existingSchedule) {
        // Store previous schedule for display
        setPreviousSchedule(existingSchedule);
        // Prefill schedule date
        if (existingSchedule.scheduleDate) {
          setScheduleDate(existingSchedule.scheduleDate);
        }
        // Prefill reason/remarks
        if (existingSchedule.reason) {
          setRemarks(existingSchedule.reason);
        }
      }
    } catch (error) {
      // console.error('Error fetching existing schedule:', error);
    }

    setShowScheduleModal(true);
  };

  // State for already scheduled calls info (to display in modal)
  const [alreadyScheduledCallsInfo, setAlreadyScheduledCallsInfo] = useState([]);

  // Helper: normalize various date formats to YYYY-MM-DD for comparison
  function normalizeToYMD(dateStr) {
    if (!dateStr) return null;
    if (typeof dateStr === 'string' && dateStr.includes('-')) {
      try {
        return new Date(dateStr).toISOString().split('T')[0];
      } catch (e) {
        return dateStr.split('T')[0];
      }
    }
    if (typeof dateStr === 'string' && dateStr.includes('/')) {
      const parts = dateStr.split('/').map(p => p.trim());
      if (parts.length === 3) {
        const [d, m, y] = parts;
        if (y.length === 4) {
          const dd = d.padStart(2, '0');
          const mm = m.padStart(2, '0');
          return `${y}-${mm}-${dd}`;
        }
      }
    }
    const parsed = new Date(dateStr);
    if (!isNaN(parsed.getTime())) return parsed.toISOString().split('T')[0];
    return null;
  }

  const handleBulkSchedule = (calls, options = {}) => {
    if (!checkCallsRioAllowed(calls)) return;
    const { scheduledCallsWithInfo = [], refreshSchedules } = options;
    setSelectedCalls(calls);
    setAlreadyScheduledCallsInfo(scheduledCallsWithInfo);
    setIsBulkSchedule(true);
    setIsReschedule(false);
    setPreviousSchedule(null);
    setScheduleDate('');
    setRemarks('');
    // Store the refresh callback to call after successful scheduling
    setRefreshCallback(() => () => refreshSchedules?.());
    setShowScheduleModal(true);
  };

  // Helper to show notification
  const showNotification = (message, type = 'error') => {
    setNotification({ message, type });
  };

  // Submit schedule/reschedule to backend API
  const handleScheduleSubmit = async () => {
    if (!scheduleDate) {
      showNotification('Please select a schedule date', 'warning');
      return;
    }

    setIsSubmitting(true);
    const currentUser = getStoredUser();
    const userId = currentUser?.userId || 0;

    try {
      // Validate scheduled date is on or after desired inspection date & enforce RIO match
      const callsToValidate = isBulkSchedule ? selectedCalls : [selectedCallLocal];
      if (!checkCallsRioAllowed(callsToValidate)) {
        setIsSubmitting(false);
        return;
      }
      for (const call of callsToValidate) {
        if (call?.desired_inspection_date) {
          const scheduledDateObj = new Date(scheduleDate);
          const desiredDateObj = new Date(call.desired_inspection_date);
          if (scheduledDateObj < desiredDateObj) {
            showNotification(`Scheduled date cannot be before the Desired Inspection Date (${call.desired_inspection_date}) for call ${call.call_no}. Please select a later date.`, 'error');
            setIsSubmitting(false);
            return;
          }
        }
      }

      // Validate schedule limit (5 calls per day) - only for new schedules, not reschedules
      if (!isReschedule) {
        const callsToSchedule = isBulkSchedule ? selectedCalls.length : 1;
        const validation = await validateScheduleLimit(scheduleDate, callsToSchedule);

        if (!validation.canSchedule) {
          showNotification(`Cannot schedule ${callsToSchedule} call(s) for this date. Maximum ${MAX_CALLS_PER_DAY} calls allowed per day. Currently ${validation.currentCount} call(s) scheduled, ${validation.remaining} slot(s) remaining.`, 'error');
          setIsSubmitting(false);
          return;
        }
      }

      if (isBulkSchedule) {
        // Bulk scheduling
        for (const call of selectedCalls) {
          const scheduleData = {
            callNo: call.call_no,
            scheduleDate: scheduleDate,
            reason: remarks,
            createdBy: userId
          };
          await scheduleInspection(scheduleData);
          // Mark call as scheduled in local storage
          markAsScheduled(call.call_no, scheduleDate);
        }
      } else {
        // Single call scheduling
        const scheduleData = {
          callNo: selectedCallLocal?.call_no,
          scheduleDate: scheduleDate,
          reason: remarks,
          createdBy: userId,
          updatedBy: userId
        };

        if (isReschedule) {
          await rescheduleInspection(scheduleData);
        } else {
          await scheduleInspection(scheduleData);
        }
        // Mark call as scheduled in local storage
        markAsScheduled(selectedCallLocal?.call_no, scheduleDate);
      }

      // Show success notification
      showNotification('Inspection scheduled successfully!', 'success');

      // Clear workflow cache to force fresh data on next fetch
      clearWorkflowCache();

      // Reset modal state immediately for prompt UI response
      setShowScheduleModal(false);
      setScheduleDate('');
      setRemarks('');
      setSelectedCallLocal(null);
      setSelectedCalls([]);
      setIsBulkSchedule(false);
      setIsReschedule(false);

      // Clear selection in landing page and child components (force reset)
      setSelectionResetKey(k => k + 1);

      // Refresh the schedule list
      if (refreshCallback) {
        refreshCallback();
      }

      // Refresh the pending calls list in background (force refresh to bypass cache)
      await fetchPendingData(true);
    } catch (error) {
      showNotification(error.message || 'Failed to schedule inspection', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Start/Resume button - routes immediately, validates in background
  const handleStart = (call, scheduleInfo) => {
    if (!checkCallsRioAllowed([call])) return;
    // console.log('🔍 handleStart called for:', call.call_no);
    // console.log('🔍 Call status:', call.status);

    // Route immediately to inspection initiation page
    // All validations and API calls will happen in the background
    if (call.status === 'VERIFY_PO_DETAILS') {
      // console.log('🔄 VERIFY_PO_DETAILS status - routing immediately to inspection initiation page');
      onStartInspection(call);
      return;
    }

    // For ENTER_SHIFT_DETAILS_AND_START_INSPECTION status (Process Material under inspection)
    // Route directly to dashboard to resume inspection
    if (call.status === 'ENTER_SHIFT_DETAILS_AND_START_INSPECTION') {
      // console.log('🔄 ENTER_SHIFT_DETAILS_AND_START_INSPECTION status - routing directly to dashboard');
      const productType = call.product_type;
      setSelectedCall(call);

      // Try to load shift/date for resume
      let shiftOfInspection = sessionStorage.getItem('inspectionShift');
      let dateOfInspection = sessionStorage.getItem('inspectionDate');

      if (!shiftOfInspection || !dateOfInspection) {
        const initiationData = sessionStorage.getItem(`inspection_initiation_${call.call_no}`);
        if (initiationData) {
          try {
            const data = JSON.parse(initiationData);
            shiftOfInspection = data.shiftOfInspection;
            dateOfInspection = data.dateOfInspection;
          } catch (e) { /* ignore */ }
        }
      }

      if (shiftOfInspection) {
        sessionStorage.setItem('inspectionShift', shiftOfInspection);
        if (typeof setInspectionShift === 'function') setInspectionShift(shiftOfInspection);

        const productTypeLower = productType?.toLowerCase() || '';
        if (productTypeLower.includes('process') || productType === 'ERC-PROCESS MATERIAL') {
          sessionStorage.setItem('processShift', shiftOfInspection);
          if (typeof setProcessShift === 'function') setProcessShift(shiftOfInspection);
        }
      }

      const productTypeLower = productType?.toLowerCase() || '';
      if (productTypeLower.includes('process') || productType === 'ERC-PROCESS MATERIAL') {
        // console.log('➡️ Routing to process-dashboard');
        setCurrentPage('process-dashboard');
      } else if (productTypeLower.includes('final') || productType === 'ERC-FINAL PRODUCT') {
        // console.log('➡️ Routing to final-dashboard');
        setCurrentPage('final-dashboard');
      } else {
        // console.log('➡️ Routing to rm-dashboard');
        setCurrentPage('rm-dashboard');
      }
      return;
    }

    // Check if call is already initiated (has inspection data stored)
    const alreadyInitiated = isCallInitiated(call.call_no);
    // console.log('📊 Already initiated?', alreadyInitiated);

    // If already initiated, navigate directly to dashboard (RESUME flow)
    if (alreadyInitiated) {
      // console.log('✅ RESUME flow - navigating to dashboard');

      // Try to get shift and date from various storage locations
      let shiftOfInspection = sessionStorage.getItem('inspectionShift');
      let dateOfInspection = sessionStorage.getItem('inspectionDate');

      // If not in sessionStorage, try to get from initiation data
      if (!shiftOfInspection || !dateOfInspection) {
        const initiationKey = `inspection_initiation_${call.call_no}`;
        const initiationData = sessionStorage.getItem(initiationKey);
        if (initiationData) {
          try {
            const data = JSON.parse(initiationData);
            shiftOfInspection = data.shiftOfInspection;
            dateOfInspection = data.dateOfInspection;
            // console.log('📝 Found shift/date in initiation data:', { shiftOfInspection, dateOfInspection });
          } catch (e) {
            // console.error('Error parsing initiation data:', e);
          }
        }
      }

      // If not found, try from call status metadata
      if (!shiftOfInspection || !dateOfInspection) {
        const callData = getCallStatusData(call.call_no);
        if (callData?.metadata) {
          shiftOfInspection = callData.metadata.shiftOfInspection;
          dateOfInspection = callData.metadata.dateOfInspection;
          // console.log('📝 Found shift/date in call status metadata:', { shiftOfInspection, dateOfInspection });
        }
      }

      // Store shift and date in sessionStorage for dashboard to use
      if (shiftOfInspection && dateOfInspection) {
        sessionStorage.setItem('inspectionShift', shiftOfInspection);
        sessionStorage.setItem('inspectionDate', dateOfInspection);

        // Update context if possible
        if (typeof setInspectionShift === 'function') setInspectionShift(shiftOfInspection);
        if (typeof setInspectionDate === 'function') setInspectionDate(dateOfInspection);

        // CRITICAL: For Process Dashboard, we must set processShift
        if ((call.product_type?.toLowerCase() || '').includes('process') || call.product_type === 'ERC-PROCESS MATERIAL') {
          sessionStorage.setItem('processShift', shiftOfInspection);
          if (typeof setProcessShift === 'function') setProcessShift(shiftOfInspection);
        }
        // console.log('💾 Stored shift/date in sessionStorage and context');
      }

      // Navigate directly to dashboard based on product type
      const productType = call.product_type;
      // console.log('🚀 Navigating to dashboard for product type:', productType);
      // console.log('📞 Call object:', call);
      // console.log('🔧 setSelectedCall function:', typeof setSelectedCall);
      // console.log('🔧 setCurrentPage function:', typeof setCurrentPage);

      // Set the selected call first
      setSelectedCall(call);
      if (typeof setContextSelectedCalls === 'function') {
        setContextSelectedCalls([call]);
      }
      // console.log('✅ setSelectedCall called');

      // Then navigate based on product type (handle both formats)
      const productTypeLower = productType?.toLowerCase() || '';

      if (productTypeLower.includes('raw') || productType === 'ERC-RAW MATERIAL') {
        // console.log('➡️ Calling setCurrentPage("rm-dashboard")');
        setCurrentPage('rm-dashboard');
        // console.log('✅ setCurrentPage called for rm-dashboard');
      } else if (productTypeLower.includes('process') || productType === 'ERC-PROCESS MATERIAL') {
        // console.log('➡️ Calling setCurrentPage("process-dashboard")');
        setCurrentPage('process-dashboard');
        // console.log('✅ setCurrentPage called for process-dashboard');
      } else if (productTypeLower.includes('final') || productType === 'ERC-FINAL PRODUCT') {
        // console.log('➡️ Calling setCurrentPage("final-dashboard")');
        setCurrentPage('final-dashboard');
        // console.log('✅ setCurrentPage called for final-dashboard');
      } else {
        // console.error('❌ Unknown product type:', productType);
      }
      return;
    }

    // console.log('🆕 START flow - routing immediately to initiation page');

    // Route immediately to inspection initiation page
    // All validations and API calls will happen in the background
    onStartInspection(call);

    // Perform validations and API calls in the background (non-blocking)
    // This ensures the UI routes immediately without waiting for async operations
    if (call.status === 'IE_SCHEDULED') {
      // Run background validation and API call asynchronously
      (async () => {
        try {
          // For Raw Material and Final calls, ensure scheduled date equals today's date before starting
          const productTypeLowerCheck = (call.product_type || '').toString().toLowerCase();
          const requiresScheduleToday = productTypeLowerCheck.includes('raw') || productTypeLowerCheck.includes('final');
          if (requiresScheduleToday) {
            try {
              const existingSchedule = await getScheduleByCallNo(call.call_no);
              const scheduledDate = existingSchedule?.scheduleDate || existingSchedule?.schedule_date || null;
              const today = new Date().toISOString().split('T')[0];
              if (!scheduledDate) {
                showNotification('This call is not scheduled. Please schedule it before starting.', 'error');
                return;
              }
              if (scheduledDate !== today) {
                showNotification(`This call is scheduled for ${scheduledDate}. Start is only allowed on the scheduled date (${today}).`, 'error');
                return;
              }
            } catch (schedErr) {
              console.error('Error fetching schedule for start validation', schedErr);
              // Don't show error notification for background validation
              return;
            }
          }
          const currentUser = getStoredUser();
          const userId = currentUser?.userId || 0;

          const actionData = {
            workflowTransitionId: call.workflowTransitionId || call.id,
            requestId: call.call_no,
            action: 'INITIATE_INSPECTION',
            remarks: 'Starting inspection',
            actionBy: userId,
            pincode: '560001'
          };

          await performTransitionAction(actionData);
          // console.log('✅ Inspection initiated successfully in background');

          // Refresh the pending calls list (force refresh to get updated status)
          fetchPendingData(true);
        } catch (error) {
          // console.error('Background API error:', error);
          // Don't show error notification for background operations
        }
      })();
    }
  };

  // Handle Enter Shift Details button - for PAUSE_INSPECTION_RESUME_NEXT_DAY status
  const handleEnterShiftDetails = (call, isResume = false) => {
    if (!checkCallsRioAllowed([call])) return;
    // console.log('🔍 handleEnterShiftDetails called for:', call.call_no, 'isResume:', isResume);
    // console.log('🔍 Call status:', call.status);

    // Show the shift details modal
    setShiftDetailsCall(call);
    setIsResumeFromShiftModal(isResume);
    setShiftDetailsShift('');
    setShiftDetailsDate(new Date().toISOString().split('T')[0]);
    setShiftDetailsError('');
    setShowEnterShiftDetailsModal(true);
  };

  // Handle Enter Shift Details modal confirm
  const handleEnterShiftDetailsConfirm = async () => {
    if (!shiftDetailsShift) {
      setShiftDetailsError('Please select a shift');
      return;
    }

    if (!shiftDetailsDate) {
      setShiftDetailsError('Please select a date');
      return;
    }

    setIsSubmitting(true);
    try {
      // console.log('✅ Shift details confirmed:', { shift: shiftDetailsShift, date: shiftDetailsDate });

      // Get current user for actionBy field
      const currentUser = getStoredUser();
      const userId = currentUser?.userId || 0;

      // Map action based on whether this is a resume
      if (isResumeFromShiftModal) {
        // console.log('⏭️ Resume flow - skipping workflow API call as requested');
      } else {
        // Fetch the latest workflow transition ID for this call
        let workflowTransitionId = shiftDetailsCall?.id || shiftDetailsCall?.workflowTransitionId || null;

        try {
          const latestTransition = await fetchLatestWorkflowTransition(shiftDetailsCall?.call_no);
          if (latestTransition && latestTransition.workflowTransitionId) {
            workflowTransitionId = latestTransition.workflowTransitionId;
            // console.log(`✅ Using latest workflowTransitionId: ${workflowTransitionId} for ${shiftDetailsCall?.call_no}`);
          }
        } catch (error) {
          // console.warn('⚠️ Failed to fetch latest workflow transition, using call.id:', error);
        }

        // Call workflow API for all product types (Process/Final Product and Raw Material)
        // console.log('🔄 Calling workflow API for enter shift details...');

        // Determine the action based on call status
        // If status is INSPECTION_PAUSED, use INSPECTION_PAUSED action, otherwise use ENTER_SHIFT_DETAILS_AND_START_INSPECTION
        const action = shiftDetailsCall?.status === 'INSPECTION_PAUSED'
          ? 'INSPECTION_PAUSED'
          : 'ENTER_SHIFT_DETAILS_AND_START_INSPECTION';

        const workflowActionData = {
          workflowTransitionId: workflowTransitionId,
          requestId: shiftDetailsCall?.call_no,
          action: action,
          remarks: `Shift details entered - Shift: ${shiftDetailsShift}, Date: ${shiftDetailsDate}`,
          actionBy: userId,
          pincode: shiftDetailsCall?.pincode || '560001',
          materialAvailable: 'YES',
          shiftCode: (shiftDetailsShift || 'A').charAt(0).toUpperCase()
        };

        // console.log('Workflow Action Data:', workflowActionData);

        try {
          await performTransitionAction(workflowActionData);
          // console.log('✅ Workflow transition successful');
        } catch (workflowError) {
          console.error('❌ Workflow API error:', workflowError);
          throw new Error(workflowError.message || 'Failed to enter shift details via workflow');
        }
      }

      // Store shift and date in sessionStorage for dashboard to use
      sessionStorage.setItem('inspectionShift', shiftDetailsShift);
      sessionStorage.setItem('inspectionDate', shiftDetailsDate);

      const productType = shiftDetailsCall?.product_type;

      // CRITICAL: For Process Dashboard, we must set processShift
      if ((productType?.toLowerCase() || '').includes('process') || productType === 'ERC-PROCESS MATERIAL') {
        sessionStorage.setItem('processShift', shiftDetailsShift);
      }

      // Close modal
      setShowEnterShiftDetailsModal(false);

      // Update context if possible
      try {
        if (typeof setInspectionShift === 'function') setInspectionShift(shiftDetailsShift);
        if (typeof setInspectionDate === 'function') setInspectionDate(shiftDetailsDate);
        if (typeof setProcessShift === 'function') setProcessShift(shiftDetailsShift);
      } catch (e) {
        // console.warn('Failed to update context in handleEnterShiftDetailsConfirm:', e);
      }

      // Navigate to dashboard based on product type
      // console.log('🚀 Navigating to dashboard for product type:', productType);

      setSelectedCall(shiftDetailsCall);
      if (typeof setContextSelectedCalls === 'function') {
        setContextSelectedCalls([shiftDetailsCall]);
      }

      const productTypeLower = productType?.toLowerCase() || '';
      if (productTypeLower.includes('raw') || productType === 'ERC-RAW MATERIAL') {
        // console.log('➡️ Routing to rm-dashboard');
        setCurrentPage('rm-dashboard');
      } else if (productTypeLower.includes('process') || productType === 'ERC-PROCESS MATERIAL') {
        // console.log('➡️ Routing to process-dashboard');
        setCurrentPage('process-dashboard');
      } else if (productTypeLower.includes('final') || productType === 'ERC-FINAL PRODUCT') {
        // console.log('➡️ Routing to final-dashboard');
        setCurrentPage('final-dashboard');
      } else {
        // console.log('➡️ Routing to rm-dashboard (default)');
        setCurrentPage('rm-dashboard');
      }
    } catch (error) {
      // console.error('Error entering shift details:', error);
      setShiftDetailsError(error.message || 'Failed to enter shift details. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  /*
  // Get date options for Shift C (today and yesterday)
  const getDateOptions = () => {
    const today = new Date();
    const yesterday = new Date(Date.now() - 86400000);
    return [
      { value: '', label: 'Select Date' },
      { value: today.toISOString().split('T')[0], label: `${formatDate(today.toISOString())} (Today)` },
      { value: yesterday.toISOString().split('T')[0], label: `${formatDate(yesterday.toISOString())} (Yesterday)` }
    ];
  };
  */

  const handleBulkStart = (calls, scheduleInfo) => {
    if (!checkCallsRioAllowed(calls)) return;
    const { unscheduledCalls, scheduledCalls, refreshSchedules } = scheduleInfo || {};

    // If there are unscheduled calls, show the popup
    if (unscheduledCalls && unscheduledCalls.length > 0) {
      setUnscheduledCallsInfo({ scheduledCalls, unscheduledCalls, refreshSchedules });
      setAllSelectedForStart(calls);
      setShowUnscheduledPopup(true);
      return;
    }

    // All calls are scheduled — validate each scheduled call's date for Raw Material & Final
    const validateAndStart = async () => {
      const today = new Date().toISOString().split('T')[0];
      const blocked = [];
      const allowed = [];

      // If no scheduledCalls provided, fall back to calls param
      const toCheck = Array.isArray(scheduledCalls) && scheduledCalls.length > 0 ? scheduledCalls : calls;

      for (const c of toCheck) {
        try {
          const productTypeLower = (c.product_type || '').toString().toLowerCase();
          const requiresScheduleToday = productTypeLower.includes('raw') || productTypeLower.includes('final');
          if (!requiresScheduleToday) {
            // Process and other types may start regardless
            allowed.push(c);
            continue;
          }

          // Prefer schedule info passed from PendingCallsTab (c may include scheduleInfo)
          const existingSchedule = c.scheduleInfo || (await getScheduleByCallNo(c.call_no));
          const scheduledDateRaw = existingSchedule?.scheduleDate || existingSchedule?.schedule_date || null;
          const scheduledDate = normalizeToYMD(scheduledDateRaw);
          if (!scheduledDate) {
            blocked.push({ call: c, reason: 'Not scheduled' });
            continue;
          }

          // Block if scheduled date is after today (future schedule)
          if (new Date(scheduledDate) > new Date(today)) {
            blocked.push({ call: c, reason: `Scheduled for ${scheduledDateRaw || scheduledDate}` });
            continue;
          }

          allowed.push(c);
        } catch (err) {
          // console.error('Error validating schedule for bulk start', c.call_no, err);
          blocked.push({ call: c, reason: 'Schedule verification failed' });
        }
      }

      if (blocked.length > 0) {
        const msgs = blocked.map(b => `${b.call.call_no} (${b.call.product_type || 'Unknown'}): ${b.reason}`);
        showNotification(`Some calls cannot be started:\n${msgs.join('\n')}`, 'error');
      }

      if (allowed.length > 0) {
        onStartMultipleInspections(allowed);
      } else {
        showNotification('No scheduled calls eligible to start. Please check schedules.', 'warning');
      }
    };

    validateAndStart();
  };

  // Handle scheduling from unscheduled popup
  const handleScheduleFromPopup = (callToSchedule) => {
    setSelectedCallLocal(callToSchedule);
    setSelectedCalls([callToSchedule]);
    setIsBulkSchedule(false);
    setIsReschedule(false);
    setPreviousSchedule(null);
    setScheduleDate('');
    setRemarks('');
    setRefreshCallback(() => unscheduledCallsInfo.refreshSchedules);
    setShowScheduleModal(true);
  };

  // Handle scheduling all unscheduled from popup
  const handleScheduleAllFromPopup = () => {
    setSelectedCalls(unscheduledCallsInfo.unscheduledCalls);
    setIsBulkSchedule(true);
    setIsReschedule(false);
    setPreviousSchedule(null);
    setScheduleDate('');
    setRemarks('');
    setRefreshCallback(() => unscheduledCallsInfo.refreshSchedules);
    setShowUnscheduledPopup(false);
    setShowScheduleModal(true);
  };

  // Proceed with all scheduled calls (ignore unscheduled)
  const handleProceedWithScheduledOnly = () => {
    if (unscheduledCallsInfo.scheduledCalls.length > 0) {
      setShowUnscheduledPopup(false);
      onStartMultipleInspections(unscheduledCallsInfo.scheduledCalls);
    } else {
      showNotification('No scheduled calls to start. Please schedule the calls first.', 'error');
    }
  };

  // Billing Stage Handlers
  const handleRaiseBill = async (call) => {
    // TODO: Open modal to collect bill details
    const billNo = `BILL-${Date.now()}`;
    const billDate = new Date().toISOString().split('T')[0];
    const billAmount = call.call_qty * call.rate;

    try {
      await raiseBill({
        callNo: call.call_no,
        billNo,
        billDate,
        billAmount,
        createdBy: getStoredUser()?.userName || 'System'
      });
      showNotification('Bill raised successfully!', 'success');
    } catch (error) {
      showNotification(error.message || 'Failed to raise bill', 'error');
    }
  };

  const handleUpdateBillingStatus = async (call, newStatus) => {
    try {
      await updateBillingStatus({
        callNo: call.call_no,
        billing_status: newStatus,
        updatedBy: getStoredUser()?.userName || 'System'
      });
      showNotification(`Status updated to "${newStatus}"`, 'success');
    } catch (error) {
      showNotification(error.message || 'Failed to update status', 'error');
    }
  };

  const handleApprovePayment = async (call) => {
    try {
      await approvePayment({
        callNo: call.call_no,
        paymentDate: new Date().toISOString().split('T')[0],
        paymentRef: `PAY-${Date.now()}`,
        approvedBy: getStoredUser()?.userName || 'System'
      });
      showNotification('Payment approved! Call moved to Completed.', 'success');
    } catch (error) {
      showNotification(error.message || 'Failed to approve payment', 'error');
    }
  };

  return (
    <div style={{ padding: '20px 40px', background: '#ffffff', minHeight: '100%' }}>
      {/* In-app Notification */}
      <Notification
        message={notification.message}
        type={notification.type}
        autoClose={true}
        autoCloseDelay={5000}
        onClose={() => setNotification({ message: '', type: 'error' })}
      />

      {/* <div className="breadcrumb">
        <div className="breadcrumb-item breadcrumb-active">Landing Page</div>
      </div> */}



      <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

      {/* 1. List of Calls Pending */}
      {activeTab === 'pending' && (
        <PendingCallsTab
          calls={combinedPendingCalls}
          onSchedule={handleSchedule}
          onReschedule={requireActiveLogin(handleReschedule)}
          onStart={requireActiveLogin(handleStart)}
          onBulkSchedule={handleBulkSchedule}
          onBulkStart={requireActiveLogin(handleBulkStart)}
          canStartCalls={!loginMode.loading && !loginMode.isPassive}
          passiveLoginNotice={!loginMode.loading && loginMode.isPassive ? passiveLoginMessage(loginMode) : null}
          onEnterShiftDetails={handleEnterShiftDetails}
          isLoading={isLoading}
          selectionResetKey={selectionResetKey}
        />
      )}

      {/* Process Defect Summary Tab - shown for Process IE or when EP calls exist */}
      {activeTab === 'defect-summary' && showDefectSummary && (
        <ProcessDefectSummaryCard />
      )}

      {activeTab === 'feedback-discrepancy' && (
        <ProcessIeFeedbackModule />
      )}

      {/* 2. Issuance of IC - Second */}
      {activeTab === 'certificates' && (
        <IssuanceOfICTab
          calls={completedCalls}
          setSelectedCall={setSelectedCall}
          setCurrentPage={setCurrentPage}
          isLoaded={completedCallsCache !== null}
        />
      )}

      {/* 3. Billing Stage - Third */}
      {activeTab === 'billing' && (
        <BillingStageTab
          calls={MOCK_INSPECTION_CALLS}
          onRaiseBill={handleRaiseBill}
          onUpdateStatus={handleUpdateBillingStatus}
          onApprovePayment={handleApprovePayment}
        />
      )}

      {/* 4. Calls Completed - Fourth */}
      {activeTab === 'completed' && (
        <CompletedCallsTab
          calls={MOCK_INSPECTION_CALLS}
          setSelectedCall={setSelectedCall}
          setCurrentPage={setCurrentPage}
          onCallSentToIbs={() => {
            fetchSignedCount();
            fetchClosedCount();
            fetchCompletedCalls();
            fetchPendingData(true);
          }}
        />
      )}

      {/* 5. Closed Calls - Fifth */}
      {activeTab === 'closed' && (
        <ClosedCallsTab
          setSelectedCall={setSelectedCall}
          setCurrentPage={setCurrentPage}
        />
      )}

      {/* Rejection & Scrapping */}
      {activeTab === 'rejection-scrapping' && (() => {
        const u = getStoredUser();
        const ieUserId = u?.userId ? parseInt(u.userId) : null;
        const ieType = isProcessIE ? 'PROCESS_IE' : 'MAIN_IE';
        return <RejectionScrappingCard ieUserId={ieUserId} ieType={ieType} />;
      })()}

      {/* RB View (Main IE) — mounted only while this tab is open, so its APIs run only then */}
      {activeTab === 'rb-view' && !isProcessIE && (
        <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start', marginTop: '12px' }}>
          {/* RB View menu — same sections as SBU Head "RB View" */}
          <div style={{ width: '250px', flexShrink: 0, background: '#ecfdf3', borderRadius: '10px', padding: '8px', position: 'sticky', top: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', fontWeight: 700, color: '#fff', background: '#166534', borderRadius: '8px', marginBottom: '6px' }}>
              <i className="fa-solid fa-train"></i><span>RB View</span>
            </div>
            {rbNav.items.map((item) => {
              const itemActive = rbNav.activeTab === item.tab;
              return (
                <div key={item.tab}>
                  <div onClick={() => { setRbNavRequest({ tab: item.tab, seq: Date.now() }); if (item.children) setRbReportsOpen(itemActive ? !rbReportsOpen : true); }}
                    style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', margin: '2px 0', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600, color: itemActive ? '#fff' : '#14532d', background: itemActive ? '#15803d' : 'transparent' }}>
                    <i className={`fa-solid ${item.icon}`} style={{ width: '14px', textAlign: 'center', fontSize: '11px' }}></i>
                    <span style={{ flex: 1, lineHeight: 1.2 }}>{item.label}</span>
                    {item.children && <i className={`fa-solid fa-xs ${rbReportsOpen ? 'fa-chevron-up' : 'fa-chevron-down'}`} style={{ opacity: 0.6 }}></i>}
                  </div>
                  {item.children && rbReportsOpen && item.children.map((ch) => {
                    const chActive = ch.tab ? rbNav.activeTab === ch.tab : (rbNav.activeTab === 'reports' && rbNav.activeReport === ch.report);
                    return (
                      <div key={ch.tab || ch.report} onClick={() => setRbNavRequest({ ...(ch.tab ? { tab: ch.tab } : { report: ch.report }), seq: Date.now() })}
                        style={{ padding: '6px 8px 6px 34px', fontSize: '12px', lineHeight: 1.2, cursor: 'pointer', borderRadius: '6px', color: chActive ? '#15803d' : '#14532d', fontWeight: chActive ? 700 : 500 }}>
                        {ch.label}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
          <Suspense fallback={<div style={{ padding: '24px' }}>Loading Railway Board view...</div>}>
            <RailwayBoardDashboard embedded navRequest={rbNavRequest} onNavStateChange={setRbNav} />
          </Suspense>
          </div>
        </div>
      )}

      {/* 6. Performance */}
      {activeTab === 'performance' && (
        <PerformanceDashboard />
      )}


      <Modal
        isOpen={showScheduleModal}
        onClose={() => !isSubmitting && setShowScheduleModal(false)}
        title={isBulkSchedule
          ? `Schedule ${selectedCalls.length} Inspection Calls`
          : isReschedule
            ? "Reschedule Inspection"
            : "Schedule Inspection"}
        footer={
          <>
            <button
              className="btn btn-secondary"
              onClick={() => setShowScheduleModal(false)}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              className="btn btn-primary"
              onClick={handleScheduleSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Submitting...' : 'Confirm'}
            </button>
          </>
        }
      >
        {isBulkSchedule && (
          <>
            {/* Already Scheduled Calls - Show first for reference */}
            {alreadyScheduledCallsInfo.length > 0 && (
              <div style={{
                marginBottom: 'var(--space-16)',
                padding: 'var(--space-12)',
                background: '#ecfdf5',
                borderRadius: 'var(--radius-base)',
                border: '1px solid #10b981'
              }}>
                <div style={{ fontWeight: '600', marginBottom: 'var(--space-12)', color: '#059669' }}>
                  ✓ Already Scheduled ({alreadyScheduledCallsInfo.length})
                </div>
                {alreadyScheduledCallsInfo.map((call, idx) => (
                  <div
                    key={call.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: 'var(--space-8) 0',
                      borderBottom: idx < alreadyScheduledCallsInfo.length - 1 ? '1px solid #6ee7b7' : 'none'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: '500' }}>{call.call_no}</div>
                      <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                        PO: {call.po_no}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>Scheduled Date</div>
                      <div style={{ fontWeight: '500', color: '#059669' }}>
                        {call.scheduleInfo?.scheduleDate
                          ? formatDate(call.scheduleInfo.scheduleDate)
                          : 'N/A'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Unscheduled Calls - To be scheduled (shown below) */}
            <div style={{
              marginBottom: 'var(--space-16)',
              padding: 'var(--space-12)',
              background: '#fff8e1',
              borderRadius: 'var(--radius-base)',
              border: '1px solid #f59e0b'
            }}>
              <div style={{ fontWeight: '600', marginBottom: 'var(--space-12)', color: '#b45309' }}>
                ⚠️ Scheduling For: {selectedCalls.map(c => c.call_no).join(', ')}
              </div>
              {selectedCalls.map((call, idx) => (
                <div
                  key={call.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: 'var(--space-8) 0',
                    borderBottom: idx < selectedCalls.length - 1 ? '1px solid #fcd34d' : 'none'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: '500' }}>{call.call_no}</div>
                    <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                      PO: {call.po_no}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>Desired Date</div>
                    <div style={{ fontWeight: '500', color: '#f59e0b' }}>
                      {call.desired_inspection_date ? formatDate(call.desired_inspection_date) : 'N/A'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
        {!isBulkSchedule && (
          <div style={{ marginBottom: 'var(--space-16)', padding: 'var(--space-12)', background: 'var(--color-bg-1)', borderRadius: 'var(--radius-base)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: '600' }}>{selectedCallLocal?.call_no}</div>
                <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                  PO: {selectedCallLocal?.po_no}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>Desired Date</div>
                <div style={{ fontWeight: '500', color: '#f59e0b' }}>
                  {selectedCallLocal?.desired_inspection_date ? formatDate(selectedCallLocal.desired_inspection_date) : 'N/A'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Show previous schedule info when rescheduling */}
        {isReschedule && previousSchedule && (
          <div style={{
            marginBottom: 'var(--space-16)',
            padding: 'var(--space-12)',
            background: '#fff8e1',
            borderRadius: 'var(--radius-base)',
            border: '1px solid #ffcc02'
          }}>
            <div style={{ fontWeight: '600', marginBottom: 'var(--space-8)', color: '#b8860b' }}>
              Previous Schedule Details
            </div>
            <div style={{ display: 'flex', gap: 'var(--space-24)', flexWrap: 'wrap' }}>
              <div>
                <span style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-sm)' }}>
                  Scheduled Date:
                </span>
                <div style={{ fontWeight: '500' }}>
                  {previousSchedule.scheduleDate
                    ? formatDate(previousSchedule.scheduleDate)
                    : '-'}
                </div>
              </div>
              <div>
                <span style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-sm)' }}>
                  Previous Remark:
                </span>
                <div style={{ fontWeight: '500' }}>
                  {previousSchedule.reason || '-'}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="form-group">
          <label className="form-label required">
            {isReschedule ? 'New Schedule Date' : 'Schedule Date'}
            {isBulkSchedule && selectedCalls.length > 0 && (
              <span style={{ fontWeight: 'normal', color: '#b45309', marginLeft: '8px' }}>
                for {selectedCalls.map(c => c.call_no).join(', ')}
              </span>
            )}
            {!isBulkSchedule && selectedCallLocal && (
              <span style={{ fontWeight: 'normal', color: '#b45309', marginLeft: '8px' }}>
                for {selectedCallLocal.call_no}
              </span>
            )}
          </label>
          <input
            type="date"
            className="form-control"
            value={scheduleDate}
            onChange={(e) => setScheduleDate(e.target.value)}
            disabled={isSubmitting}
            min={isBulkSchedule
              ? selectedCalls.reduce((maxDate, call) => {
                if (call.desired_inspection_date && call.desired_inspection_date > maxDate) {
                  return call.desired_inspection_date;
                }
                return maxDate;
              }, '')
              : (selectedCallLocal?.desired_inspection_date || '')}
          />
          <small style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-secondary)' }}>
            {isReschedule ? 'Select new date for inspection' : 'Select the date for inspection'}
            {(isBulkSchedule ? selectedCalls[0]?.desired_inspection_date : selectedCallLocal?.desired_inspection_date) && (
              <span style={{ color: '#f59e0b', marginLeft: '8px' }}>
                (Min: {isBulkSchedule
                  ? formatDate(selectedCalls.reduce((maxDate, call) => {
                    if (call.desired_inspection_date && call.desired_inspection_date > maxDate) {
                      return call.desired_inspection_date;
                    }
                    return maxDate;
                  }, selectedCalls[0]?.desired_inspection_date || ''))
                  : formatDate(selectedCallLocal?.desired_inspection_date)})
              </span>
            )}
          </small>
        </div>
        <div className="form-group">
          <label className="form-label">{isReschedule ? 'Reason for Reschedule' : 'Remarks'}</label>
          <textarea
            className="form-control"
            rows="3"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder={isReschedule ? "Enter reason for rescheduling..." : "Enter remarks for scheduling..."}
            disabled={isSubmitting}
          />
        </div>
      </Modal>

      {/* Unscheduled Calls Popup */}
      <Modal
        isOpen={showUnscheduledPopup}
        onClose={() => setShowUnscheduledPopup(false)}
        title="Some Calls Are Not Scheduled"
        footer={
          <div style={{ display: 'flex', gap: 'var(--space-12)', flexWrap: 'wrap' }}>
            <button
              className="btn btn-secondary"
              onClick={() => setShowUnscheduledPopup(false)}
            >
              Cancel
            </button>
            {unscheduledCallsInfo.scheduledCalls.length > 0 && (
              <button
                className="btn btn-outline"
                onClick={handleProceedWithScheduledOnly}
              >
                Start with Scheduled Only ({unscheduledCallsInfo.scheduledCalls.length})
              </button>
            )}
            <button
              className="btn btn-primary"
              onClick={handleScheduleAllFromPopup}
            >
              Schedule All ({unscheduledCallsInfo.unscheduledCalls.length})
            </button>
          </div>
        }
      >
        <div style={{ marginBottom: 'var(--space-16)' }}>
          <p style={{ color: 'var(--color-text-secondary)', marginBottom: 'var(--space-16)' }}>
            The following calls need to be scheduled before starting inspection:
          </p>

          {/* Unscheduled Calls List */}
          <div style={{
            background: '#fff8e1',
            padding: 'var(--space-16)',
            borderRadius: 'var(--radius-base)',
            border: '1px solid #f59e0b',
            marginBottom: 'var(--space-16)'
          }}>
            <div style={{ fontWeight: '600', marginBottom: 'var(--space-12)', color: '#b45309' }}>
              ⚠️ Unscheduled Calls ({unscheduledCallsInfo.unscheduledCalls.length})
            </div>
            {unscheduledCallsInfo.unscheduledCalls.map((call, idx) => (
              <div
                key={call.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: 'var(--space-8) 0',
                  borderBottom: idx < unscheduledCallsInfo.unscheduledCalls.length - 1 ? '1px solid #fcd34d' : 'none'
                }}
              >
                <div>
                  <div style={{ fontWeight: '500' }}>{call.call_no}</div>
                  <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                    PO: {call.po_no} | Desired: {call.desired_inspection_date ? formatDate(call.desired_inspection_date) : 'N/A'}
                  </div>
                </div>
                <button
                  className="btn btn-sm btn-secondary"
                  onClick={() => handleScheduleFromPopup(call)}
                >
                  Schedule
                </button>
              </div>
            ))}
          </div>

          {/* Scheduled Calls List */}
          {unscheduledCallsInfo.scheduledCalls.length > 0 && (
            <div style={{
              background: '#ecfdf5',
              padding: 'var(--space-16)',
              borderRadius: 'var(--radius-base)',
              border: '1px solid #10b981'
            }}>
              <div style={{ fontWeight: '600', marginBottom: 'var(--space-12)', color: '#059669' }}>
                ✓ Scheduled Calls ({unscheduledCallsInfo.scheduledCalls.length})
              </div>
              {unscheduledCallsInfo.scheduledCalls.map((call, idx) => (
                <div
                  key={call.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: 'var(--space-8) 0',
                    borderBottom: idx < unscheduledCallsInfo.scheduledCalls.length - 1 ? '1px solid #6ee7b7' : 'none'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: '500' }}>{call.call_no}</div>
                    <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                      PO: {call.po_no}
                    </div>
                  </div>
                  <span style={{ color: '#059669', fontWeight: '500' }}>Ready</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* Enter Shift Details Modal */}
      <Modal
        isOpen={showEnterShiftDetailsModal}
        onClose={() => !isSubmitting && setShowEnterShiftDetailsModal(false)}
        title={`Enter Shift Details - ${shiftDetailsCall?.call_no}`}
        footer={
          <>
            <button
              className="btn btn-secondary"
              onClick={() => setShowEnterShiftDetailsModal(false)}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              className="btn btn-primary"
              onClick={handleEnterShiftDetailsConfirm}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Confirming...' : 'Confirm'}
            </button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-16)' }}>
          {shiftDetailsError && (
            <div style={{
              padding: 'var(--space-12)',
              backgroundColor: '#fee2e2',
              color: '#991b1b',
              borderRadius: 'var(--radius-base)',
              fontSize: '14px'
            }}>
              {shiftDetailsError}
            </div>
          )}

          <div className="form-group">
            <label className="form-label required">
              Shift of Inspection
            </label>
            <select
              className="form-control"
              value={shiftDetailsShift}
              onChange={(e) => {
                setShiftDetailsShift(e.target.value);
                setShiftDetailsError('');

                // Automatically set date to today for A, B, General - Commented out for manual selection
                /*
                if (e.target.value && e.target.value !== 'C') {
                  setShiftDetailsDate(new Date().toISOString().split('T')[0]);
                }
                */
              }}
            >
              <option value="">Select Shift</option>
              <option value="A">A</option>
              <option value="B">B</option>
              <option value="C">C</option>
              <option value="General">General</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label required">
              Date of Inspection
            </label>
            <input
              type="date"
              className="form-control"
              value={shiftDetailsDate}
              max={new Date().toISOString().split('T')[0]}
              onChange={(e) => {
                setShiftDetailsDate(e.target.value);
                setShiftDetailsError('');
              }}
            />

            {/* Previous shift-based rendering - Commented out for reference as requested */}
            {/*
              {shiftDetailsShift === 'C' ? (
                <select
                  className="form-control"
                  value={shiftDetailsDate}
                  onChange={(e) => {
                    setShiftDetailsDate(e.target.value);
                    setShiftDetailsError('');
                  }}
                >
                  {getDateOptions && getDateOptions().map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  className="form-control"
                  value={shiftDetailsDate ? formatDate(shiftDetailsDate) : ''}
                  disabled
                />
              )}
              */}
            <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)', marginTop: '4px', display: 'block' }}>
              Select the date of inspection
            </span>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default IELandingPage;
