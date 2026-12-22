import React, { useState, useEffect } from 'react';
import { useShift } from '../../context/ShiftContext';
import { getCompanyMappingByUser, getShedsByVendorCode } from '../../services/workflowService';
import { apiService } from '../../services/api';
import DutyMetaInfo from '../../features/duty/components/DutyMetaInfo';
import useLoginMode, { passiveMessage } from '../../hooks/useLoginMode';
import ShiftAnnexureModal from '../../features/shift-annexure/components/ShiftAnnexureModal';
import './MainDashboard.css';

/**
 * MainDashboard – Landing page for Process IE after login.
 * Four action cards + start/resume duty modal.
 */
const DASHBOARD_CARDS = [
    {
        id: 'start-duty',
        iconClass: 'card-icon card-icon--primary',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3" /></svg>,
        title: (hasActive) => hasActive ? 'Resume Duty' : 'Start Duty',
        desc: (hasActive) => hasActive
            ? 'Continue your current active data logging session.'
            : 'Initialize your daily productivity and duty assignment.',
    },
    {
        id: 'batch-report',
        iconClass: 'card-icon card-icon--success',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" /><polyline points="14 2 14 8 20 8" /></svg>,
        title: () => 'Batch-wise Sleeper Report',
        desc: () => 'End-to-end traceability and lifecycle summary of batches.',
        target: 'BatchWiseSleeperReport',
        isUnderDevelopment: true,
    },
    {
        id: 'shift-report',
        iconClass: 'card-icon card-icon--warning',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>,
        title: () => 'Last Shift Report',
        desc: () => 'Immediate snapshot and alerts from the previous shift.',
        target: 'LastShiftReport',
        isUnderDevelopment: true,
    },
    {
        // Opens the shift annexure modal in place, so it has no navigation target
        id: 'annexure-daily-report',
        iconClass: 'card-icon card-icon--primary',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="8" y1="13" x2="16" y2="13" /><line x1="8" y1="17" x2="16" y2="17" /></svg>,
        title: () => 'Annexure Daily Report',
        desc: () => 'Shift-wise process annexures of your mapped plants, with PDF export.',
    },
    {
        id: 'monthly-report',
        iconClass: 'card-icon card-icon--dark',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></svg>,
        title: () => 'Monthly Report',
        desc: () => 'High-level plant-wide monthly KPI dashboard.',
        target: 'MonthlyReport',
        isUnderDevelopment: true,
    },
    {
        id: 'production-verification',
        iconClass: 'card-icon card-icon--primary',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 12l2 2 4-4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /><polyline points="21 8 21 3 16 3" /></svg>,
        title: () => 'Production Verification',
        desc: () => 'Verify and authorize daily production declaration logs.',
        target: 'Sleeper process IE-General',
    },
    {
        id: 'list-of-calls-pending',
        iconClass: 'card-icon card-icon--accent',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" /><path d="M14.05 2a9 9 0 0 1 8 7.94" /><path d="M14.05 6A5 5 0 0 1 18 10" /></svg>,
        title: () => 'List of Calls Pending',
        desc: () => 'Attend, schedule, resume, and inspect active pending calls.',
        target: 'List of Calls Pending',
        tab: 'pending'
    },
    {
        id: 'issuance-of-ic',
        iconClass: 'card-icon card-icon--success',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><path d="M9 15l2 2 4-4" /></svg>,
        title: () => 'Issuance of IC',
        desc: () => 'Issue final Inspection Certificates and generate annexures.',
        target: 'Issuance of IC',
        tab: 'issuance'
    },
    {
        id: 'completed-calls',
        iconClass: 'card-icon card-icon--dark',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>,
        title: (hasActive, count) => 'Completed Calls',
        desc: (hasActive, count) => count > 0 ? `${count} completed calls waiting to send to IBS.` : 'View records of completed sleeper inspection calls.',
        target: 'Completed Calls',
        tab: 'completed'
    },
    {
        id: 'closed-calls',
        iconClass: 'card-icon card-icon--primary',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><polyline points="9 12 11 14 15 10" /></svg>,
        title: () => 'Closed Calls',
        desc: () => 'View records of closed sleeper calls sent to IBS.',
        target: 'Closed Calls',
        tab: 'closed'
    },
    {
        // Shown to both Process IE and Main IE (same as ERC)
        id: 'rejection-disposal',
        iconClass: 'card-icon card-icon--warning',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>,
        title: () => 'Rejection & Disposal',
        desc: () => 'Dispose rejected sleepers — basket, scrap verification & ledger.',
        target: 'Rejection & Disposal',
    },
    {
        id: 'scada-monitor',
        iconClass: 'card-icon card-icon--primary',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="2" /><path d="M16.24 7.76a6 6 0 0 1 0 8.49" /><path d="M7.76 16.24a6 6 0 0 1 0-8.49" /><path d="M19.07 4.93a10 10 0 0 1 0 14.14" /><path d="M4.93 19.07a10 10 0 0 1 0-14.14" /></svg>,
        title: () => 'SCADA Monitor',
        desc: () => 'Live SCADA feed of your mapped plants — line and stage wise.',
        target: 'SCADA Monitor',
    },
    {
        // Main IE only: opens the main-app Railway Board view (its APIs run only when opened)
        id: 'rb-view',
        iconClass: 'card-icon card-icon--primary',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="3" width="16" height="14" rx="2" /><path d="M4 11h16" /><path d="M8 21l2-4" /><path d="M16 21l-2-4" /></svg>,
        title: () => 'RB View',
        desc: () => 'Open the Railway Board view.',
    },
];

const MainDashboard = () => {
    const {
        dutyStarted,
        setDutyStarted,
        activeContainerId,
        setActiveContainerId,
        selectedShift,
        setSelectedShift,
        dutyDate,
        setDutyDate,
        dutyUnit,
        setDutyUnit,
        dutyLocation,
        setDutyLocation,
        containers,
        plantVerificationData,
        vendorCode,
        setVendorCode,
        companyName,
        setCompanyName,
        vendorId,
        setVendorId
    } = useShift();

    const [showDutyForm, setShowDutyForm] = useState(false);
    const [showAnnexure, setShowAnnexure] = useState(false);
    // PASSIVE IEs (logged in > 1500 m from their plant) cannot start duty
    const loginMode = useLoginMode(showDutyForm);
    const [companyNames, setCompanyNames] = useState([]);
    const [availableUnitNames, setAvailableUnitNames] = useState([]);
    const [unitVendorMap, setUnitVendorMap] = useState({});
    const [companyUnitMap, setCompanyUnitMap] = useState({});
    const [completedCallsCount, setCompletedCallsCount] = useState(0);
    const [hoveredCardId, setHoveredCardId] = useState(null);
    const [formData, setFormData] = useState({
        date: new Date().toISOString().split('T')[0],
        shift: '',
        companyName: '',
        unit: '',
    });

    useEffect(() => {
        const fetchCompletedCallsCount = async () => {
            try {
                const userId = localStorage.getItem('userId');
                const completedRes = await apiService.getCompletedFinalCalls(null, userId);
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
                        action === 'COMPLETED' ||
                        action === 'FINISH' ||
                        action === 'IC_ISSUE' ||
                        action === 'ISSUE IC' ||
                        action.includes('CANCEL') ||
                        action.includes('WITHDRAW') ||
                        action.includes('REJECT') ||
                        jobStatus === 'GENERATE_IC' ||
                        jobStatus === 'IC_GENERATION' ||
                        jobStatus === 'GENERATED' ||
                        jobStatus === 'DSC_SIGN_IC' ||
                        jobStatus === 'IC_SIGNED' ||
                        jobStatus === 'COMPLETED' ||
                        jobStatus === 'FINISH' ||
                        jobStatus === 'IC_ISSUE' ||
                        jobStatus === 'ISSUE IC' ||
                        jobStatus.includes('CANCEL') ||
                        jobStatus.includes('WITHDRAW') ||
                        jobStatus.includes('REJECT') ||
                        status === 'GENERATE_IC' ||
                        status === 'IC_GENERATION' ||
                        status === 'GENERATED' ||
                        status === 'DSC_SIGN_IC' ||
                        status === 'IC_SIGNED' ||
                        status === 'COMPLETED' ||
                        status === 'FINISH' ||
                        status === 'IC_ISSUE' ||
                        status === 'ISSUE IC' ||
                        status.includes('CANCEL') ||
                        status.includes('WITHDRAW') ||
                        status.includes('REJECT')
                    );
                };

                const isClosedOrSentToIbs = (c) => {
                    const action = (c.action || '').toUpperCase();
                    const status = (c.status || '').toUpperCase();
                    const jobStatus = (c.jobStatus || '').toUpperCase();
                    return action === 'SEND_CALL_TO_IBS' || action === 'CLOSED' || action === 'SENT_TO_IBS' || action.includes('SEND CALL TO IBS') ||
                           status === 'SEND_CALL_TO_IBS' || status === 'CLOSED' || status === 'SENT_TO_IBS' ||
                           jobStatus === 'SEND_CALL_TO_IBS' || jobStatus === 'CLOSED' || jobStatus === 'SENT_TO_IBS';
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
                const readyToSend = dedupedCompleted.filter(c => isSignedOrArchived(c) && !isClosedOrSentToIbs(c));
                setCompletedCallsCount(readyToSend.length);
            } catch (err) {
                console.warn('Failed to fetch completed calls count for dashboard:', err);
            }
        };

        fetchCompletedCallsCount();
    }, []);

    useEffect(() => {
        const fetchCompanyMapping = async () => {
            const userId = localStorage.getItem('userId');
            if (userId) {
                const response = await getCompanyMappingByUser(userId);
                if (response) {
                    if (Array.isArray(response)) {
                        // Handle new array format
                        const companies = [];
                        const uVMap = {};
                        const cUMap = {};

                        response.forEach(comp => {
                            // Clean up company name: trim whitespace and collapse internal extra spaces/tabs
                            const rawCName = comp.companyName || "";
                            const cName = rawCName.replace(/\s+/g, ' ').trim();

                            if (cName) {
                                companies.push(cName);
                                
                                // Clean up unit names similarly
                                const cleanedUnits = (comp.unitNames || []).map(u => u.replace(/\s+/g, ' ').trim());
                                cUMap[cName] = cleanedUnits;
                                
                                cleanedUnits.forEach(uName => {
                                    uVMap[uName] = {
                                        vendorId: comp.vendorId,
                                        vendorCode: comp.vendorCode
                                    };
                                });
                            }
                        });

                        setCompanyNames(companies);
                        setUnitVendorMap(uVMap);
                        setCompanyUnitMap(cUMap);

                        if (companies.length === 1) {
                            const firstCompName = companies[0];
                            setFormData(prev => ({ ...prev, companyName: firstCompName }));
                            setCompanyName(firstCompName);
                            setAvailableUnitNames(cUMap[firstCompName] || []);
                        }
                    } else {
                        // Legacy object format fallback
                        if (response.vendorCode) {
                            localStorage.setItem('vendorCode', response.vendorCode);
                            setVendorCode(response.vendorCode);
                        }
                        if (response.vendorId) {
                            localStorage.setItem('vendorId', response.vendorId);
                            setVendorId(response.vendorId);
                        }
                        if (response.unitVendorMap) {
                            setUnitVendorMap(response.unitVendorMap);
                        }
                        if (response.unitNames) {
                            setAvailableUnitNames(response.unitNames);
                        }
                        if (response.companyUnitMap) {
                            setCompanyUnitMap(response.companyUnitMap);
                        }
                        if (response.companyNames) {
                            setCompanyNames(response.companyNames);
                            if (response.companyNames.length === 1) {
                                setFormData(prev => ({ ...prev, companyName: response.companyNames[0] }));
                                setCompanyName(response.companyNames[0]);
                            }
                        } else if (response.companyName) {
                            setCompanyNames([response.companyName]);
                            setFormData(prev => ({ ...prev, companyName: response.companyName }));
                            setCompanyName(response.companyName);
                        }
                    }
                }
            }
        };
        fetchCompanyMapping();
    }, []);

    // Effect removed as per user request to remove production location api

    const hasActiveDuty = dutyStarted;

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));

        if (name === 'companyName') {
            setCompanyName(value);
            setAvailableUnitNames(companyUnitMap[value] || []);
            setFormData(prev => ({ ...prev, unit: '' })); // Reset unit when company changes
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (loginMode.loading || loginMode.isPassive) return;

        // Update Context State
        setDutyStarted(true);
        setSelectedShift(formData.shift);
        setDutyDate(formData.date);
        setDutyUnit(formData.unit);

        // Save vendor credentials for API calls
        const mappedVendorData = unitVendorMap[formData.unit];
        if (mappedVendorData) {
            if (typeof mappedVendorData === 'object') {
                localStorage.setItem('vendorId', mappedVendorData.vendorId);
                setVendorId(mappedVendorData.vendorId);
                localStorage.setItem('vendorCode', mappedVendorData.vendorCode);
                setVendorCode(mappedVendorData.vendorCode);
            } else {
                // Legacy fallback if map just contains vendorId string
                localStorage.setItem('vendorId', mappedVendorData);
                setVendorId(mappedVendorData);
            }
        }

        // Find or create container ID based on default
        setActiveContainerId(1); 


        setShowDutyForm(false);
        redirectToDutyDashboard(formData.shift);
    };

    const redirectToDutyDashboard = (shift) => {
        const target = shift === 'General' ? 'Sleeper process IE-General' : 'Sleeper process Duty';
        window.dispatchEvent(new CustomEvent('navigate', { detail: { target } }));
    };

    const navigateTo = (target) => {
        window.dispatchEvent(new CustomEvent('navigate', { detail: { target } }));
    };

    const handleCardClick = (card) => {
        if (card.id === 'start-duty') {
            hasActiveDuty ? redirectToDutyDashboard(selectedShift) : setShowDutyForm(true);
        } else if (card.id === 'production-verification') {
            // Navigate to General portal which has the Production Verification card
            navigateTo('Sleeper process IE-General');
        } else if (card.id === 'rb-view') {
            window.open('/railway-board', '_blank', 'noopener');
        } else if (card.id === 'annexure-daily-report') {
            setShowAnnexure(true);
        } else if (card.target) {
            if (card.tab) {
                sessionStorage.setItem('attendingCallActiveTab', card.tab);
            }
            navigateTo(card.target);
        }
    };


    return (
        <div className="ie-general-container fade-in">
            {/* ── Page Header ── */}
            <header className="ie-modern-header">
                <div className="header-top-line">
                    <button
                        className="home-btn-glass"
                        onClick={() => window.dispatchEvent(new CustomEvent('navigate', { detail: { target: 'Main Dashboard' } }))}
                        title="Back to Dashboard"
                    >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>
                    </button>
                    <div className="header-titles">
                        <h1>Process IE – Portal Home</h1>
                        {hasActiveDuty && <DutyMetaInfo />}
                    </div>
                </div>
            </header>

            <div className="ie-sub-nav-grid">
                {DASHBOARD_CARDS.filter(card => {
                    const userRole = localStorage.getItem('roleName');
                    if (card.id === 'rb-view' && String(userRole || '').toLowerCase().includes('process')) return false;
                    if (userRole === 'Sleeper Process IE' && (card.id === 'list-of-calls-pending' || card.id === 'issuance-of-ic' || card.id === 'completed-calls' || card.id === 'closed-calls')) {
                        return false;
                    }
                    return true;
                }).map(card => {
                    const isRestricted = !dutyStarted && card.id === 'production-verification';
                    const isCompletedCard = card.id === 'completed-calls';
                    const isBlinking = isCompletedCard && completedCallsCount > 0;
                    const showTooltip = isBlinking && hoveredCardId === card.id;

                    return (
                        <div
                            key={card.id}
                            className="ie-sub-nav-card-wrapper"
                            onMouseEnter={() => setHoveredCardId(card.id)}
                            onMouseLeave={() => setHoveredCardId(null)}
                        >
                            <div
                                className={`ie-sub-nav-card ${isRestricted ? 'restricted' : ''} ${card.isUnderDevelopment ? 'under-development' : ''} ${isBlinking ? 'tab-card-blinking card-blinking' : ''}`}
                                onClick={() => !isRestricted && handleCardClick(card)}
                                style={{ width: '100%' }}
                            >
                                <div className="card-icon-wrapper">
                                    <span className="card-icon-symbol-modern">{card.icon}</span>
                                    {isRestricted && <span className="lock-badge">🔒</span>}
                                    {card.isUnderDevelopment && <span className="dev-badge">Under Development</span>}
                                </div>
                                <div className="card-info">
                                    <h3 className="ie-sub-nav-card-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        {card.title(hasActiveDuty, completedCallsCount)}
                                        {isBlinking && <span className="blinking-dot" title="Pending IBS dispatch" />}
                                    </h3>
                                    <p className="ie-sub-nav-card-desc">{card.desc(hasActiveDuty, completedCallsCount)}</p>
                                </div>
                            </div>

                            {/* Custom Styled Tooltip same as ERC */}
                            {isBlinking && (
                                <div className={`custom-tab-tooltip ${showTooltip ? 'visible' : ''}`}>
                                    <span className="tooltip-icon">⚠️</span>
                                    <span>Kindly send present calls to IBS</span>
                                    <div className="tooltip-arrow" />
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* ── Start Duty Modal ── */}
            {showDutyForm && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <div className="modal-header">
                            <h2>Initialize Shift Duty</h2>
                        </div>
                        <div className="modal-body">
                            <form onSubmit={handleSubmit} className="duty-form">

                                <label>
                                    Shift Selection
                                    <select
                                        name="shift"
                                        value={formData.shift}
                                        onChange={handleChange}
                                        required
                                    >
                                        <option value="">Select Shift</option>
                                        <option value="A">Shift A</option>
                                        <option value="B">Shift B</option>
                                        <option value="C">Shift C</option>
                                        <option value="General">General</option>
                                    </select>
                                </label>

                                <label>
                                    Company Name
                                    <select
                                        name="companyName"
                                        value={formData.companyName}
                                        onChange={handleChange}
                                        required
                                        disabled={companyNames.length <= 1}
                                        className={companyNames.length <= 1 ? "read-only-dropdown" : ""}
                                    >
                                        <option value="">Select Company</option>
                                        {companyNames.map((name, idx) => (
                                            <option key={idx} value={name} title={name}>
                                                {name.length > 45 ? `${name.substring(0, 42)}...` : name}
                                            </option>
                                        ))}
                                    </select>
                                </label>

                                <label>
                                    Casting Date
                                    <input
                                        type="date"
                                        name="date"
                                        value={formData.date}
                                        max={new Date().toISOString().split('T')[0]}
                                        onChange={handleChange}
                                        required
                                    />
                                </label>

                                <label>
                                    Production Unit
                                    <select
                                        name="unit"
                                        value={formData.unit}
                                        onChange={handleChange}
                                        required
                                    >
                                        <option value="">Select Unit</option>
                                        {availableUnitNames && availableUnitNames.length > 0 ? (
                                            availableUnitNames.map((unitName, idx) => (
                                                <option key={idx} value={unitName} title={unitName}>
                                                    {unitName.length > 45 ? `${unitName.substring(0, 42)}...` : unitName}
                                                </option>
                                            ))
                                        ) : (
                                            (() => {
                                                const options = [];
                                                if (formData.companyName && companyUnitMap[formData.companyName]) {
                                                    companyUnitMap[formData.companyName].forEach((unitName, idx) => {
                                                        const profile = plantVerificationData?.profiles?.find(p => p.plantName === unitName);
                                                        const statusText = (profile && profile.status !== 'Verified') ? ` (${profile.status})` : '';
                                                        const fullText = `${unitName}${statusText}`;
                                                        options.push(
                                                            <option key={`${unitName}-${idx}`} value={unitName} title={fullText}>
                                                                {fullText.length > 45 ? `${fullText.substring(0, 42)}...` : fullText}
                                                            </option>
                                                        );
                                                    });
                                                }
                                                return options;
                                            })()
                                        )}
                                    </select>
                                </label>

                                {/* Production Location removed as per request */}

                                {!loginMode.loading && loginMode.isPassive && (
                                    <div role="alert" style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '10px', padding: '10px 12px', fontSize: '13px', lineHeight: 1.45, marginTop: '4px' }}>
                                        <strong>PASSIVE login — duty cannot be started.</strong><br />
                                        {loginMode.error || passiveMessage(loginMode.info)}
                                    </div>
                                )}

                                <div className="modal-actions">
                                    <button
                                        type="button"
                                        className="btn-cancel"
                                        onClick={() => setShowDutyForm(false)}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="btn-submit"
                                        disabled={loginMode.loading || loginMode.isPassive}
                                        title={loginMode.isPassive ? 'PASSIVE login: start duty from within 1500 m of your plant' : undefined}
                                        style={loginMode.loading || loginMode.isPassive ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                                    >
                                        {loginMode.loading ? 'Checking location…' : 'Begin Logging'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {showAnnexure && <ShiftAnnexureModal onClose={() => setShowAnnexure(false)} />}
        </div>
    );
};

export default MainDashboard;
