import React, { useState, useEffect } from 'react';
import ShiftDutyForm from './ShiftDutyForm';
import PlantDeclarationDashboard from './PlantDeclaration/PlantDeclarationDashboard';
import PlantCalibrationView from './PlantCalibration/PlantCalibrationView';
import AttendingCallsDashboard from './AttendingCallsDashboard';
import RejectionBasket from './RejectionBasket/RejectionBasket';
import RailpadProcessAnnexureA, { RailpadProcessAnnexureAModal } from './ProcessInspection/RailpadProcessAnnexureA';
import { 
  fetchPendingWorkflowTransitions, 
  fetchCompletedCalls, 
  fetchMappedPlantIds, 
  isPlantIdMatching 
} from '../services/workflowService';

/* ─── Locked Card Overlay ─────────────────────────────────────────── */
const LockedCardOverlay = ({ visible }) => {
  if (!visible) return null;
  return (
    <div style={{
      position: 'absolute',
      inset: 0,
      borderRadius: '12px',
      background: 'rgba(255, 255, 255, 0.9)',
      backdropFilter: 'blur(4px)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '6px',
      zIndex: 10,
      animation: 'overlayFadeIn 0.2s ease-out'
    }}>
      <div style={{
        width: '32px',
        height: '32px',
        background: '#fef3c7',
        border: '1px solid #fde68a',
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#d97706'
      }}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
          <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
        </svg>
      </div>
      <p style={{ margin: 0, fontSize: '11px', fontWeight: '700', color: '#92400e' }}>
        Start Duty Required
      </p>
      <p style={{ margin: 0, fontSize: '10px', color: '#b45309', fontWeight: '500' }}>
        Click <strong>Start Duty</strong> to unlock
      </p>
    </div>
  );
};

/* ─── Main Component ──────────────────────────────────────────────── */
const PortalHome = ({ 
  user, 
  onModuleSelect, 
  onStart, 
  onResume, 
  onIssueIc, 
  isShiftActive, 
  currentShift, 
  defaultShowPlantDeclaration, 
  onClosePlantDeclaration 
}) => {
  const [isMainIeMapped, setIsMainIeMapped] = useState(false);
  const [isProcessIeMapped, setIsProcessIeMapped] = useState(false);
  const [mappedPlants, setMappedPlants] = useState([]);
  const [mainCounts, setMainCounts] = useState({ pending: 0, certificates: 0, completed: 0, closed: 0, plantPending: 0 });
  const [loadingCounts, setLoadingCounts] = useState(false);
  const [selectedMainTab, setSelectedMainTab] = useState(() => {
    return sessionStorage.getItem('railpad_portal_active_tab') || 'pending';
  }); // 'pending' | 'certificates' | 'completed' | 'closed' | 'plant' | 'rejection'
  // Process-only IEs: Rejection Basket opens below the Duty Management cards
  const [showRejectionBasket, setShowRejectionBasket] = useState(false);

  // Persist active tab so refresh and post-action returns land on the same tab
  useEffect(() => {
    sessionStorage.setItem('railpad_portal_active_tab', selectedMainTab);
  }, [selectedMainTab]);

  const roleInput = user?.roleName || localStorage.getItem('roleName') || '';
  const roleLower = (Array.isArray(roleInput) ? roleInput.join(' ') : String(roleInput)).toLowerCase();

  // The login role (user_role_master) decides access. IE mappings are only a fallback
  // for users whose role does not say Main or Process (e.g. a generic "Railpad IE").
  const roleHasProcess = roleLower.includes('process ie');
  const roleHasMain = roleLower.includes('main ie');
  const roleIsSpecific = roleHasProcess || roleHasMain;
  const hasProcessAccess = roleHasProcess || roleLower === 'railpad ie' || (!roleIsSpecific && isProcessIeMapped);
  const hasMainAccess = roleHasMain || roleLower === 'railpad ie' || (!roleIsSpecific && isMainIeMapped);

  // Process-only IE has no Plant Setup tab — fall back to Pending if it was remembered
  useEffect(() => {
    if (!hasMainAccess && selectedMainTab === 'plant') setSelectedMainTab('pending');
  }, [hasMainAccess, selectedMainTab]);

  const dutyPlantId = hasMainAccess ? null : (currentShift?.unit || null);
  const [showShiftForm, setShowShiftForm] = useState(false);
  const [showPlantDeclaration, setShowPlantDeclaration] = useState(false);
  const [hoveredLocked, setHoveredLocked] = useState(null); // 'calls' | 'plant' | null
  const [showDailyReportModal, setShowDailyReportModal] = useState(false);
  const [selectedDailyReportPlant, setSelectedDailyReportPlant] = useState('');

  useEffect(() => {
    if (defaultShowPlantDeclaration) {
      if (hasMainAccess) {
        setSelectedMainTab('plant');
      } else {
        setShowPlantDeclaration(true);
      }
    }
  }, [defaultShowPlantDeclaration, hasMainAccess]);

  const deduplicateByLatestCall = (list) => {
    const map = new Map();
    (list || []).forEach(item => {
      const key = String(item.requestId || item.callNo || item.id || '').trim();
      if (key) {
        if (!map.has(key) || (item.workflowTransitionId && item.workflowTransitionId > (map.get(key).workflowTransitionId || 0))) {
          map.set(key, item);
        }
      }
    });
    return Array.from(map.values());
  };

  const isCallSignedAndCompleted = (c) => {
    const action = (c.action || c.latestAction || '').toUpperCase();
    const status = (c.status || c.workflowStatus || '').toUpperCase();
    const jobStatus = (c.jobStatus || '').toUpperCase();
    return c.isIcGenerated === true ||
           action === 'GENERATE_IC' ||
           action === 'DSC_SIGN_IC' ||
           action === 'IC_GENERATION' ||
           action === 'IC_ISSUE' ||
           action === 'ISSUE_IC' ||
           status === 'GENERATE_IC' ||
           status === 'IC_GENERATION' ||
           status === 'DSC_SIGN_IC' ||
           status === 'GENERATED' ||
           status === 'IC_SIGNED' ||
           status === 'IC_ISSUE' ||
           jobStatus === 'GENERATE_IC' ||
           jobStatus === 'DSC_SIGN_IC' ||
           jobStatus === 'IC_GENERATION' ||
           jobStatus === 'GENERATED' ||
           jobStatus === 'IC_SIGNED' ||
           jobStatus === 'IC_ISSUE' ||
           status.includes('CANCEL') ||
           jobStatus.includes('CANCEL') ||
           action.includes('CANCEL');
  };

  // Check mappings for user
  useEffect(() => {
    const checkMappingsAndCounts = async () => {
      const uId = user?.userId || localStorage.getItem('userId');
      if (!uId) return;

      try {
        const [mainPlants, processPlants, allPlantsRes] = await Promise.all([
          fetchMappedPlantIds(uId, 'Main IE').catch(() => []),
          fetchMappedPlantIds(uId, 'Process IE').catch(() => []),
          fetchMappedPlantIds(uId, 'ALL').catch(() => [])
        ]);
        const allPlants = Array.from(new Set([
          ...(allPlantsRes || []),
          ...(mainPlants || []),
          ...(processPlants || [])
        ]));
        if (allPlants && allPlants.length > 0) {
          setMappedPlants(allPlants);
        }
        // Main IE only from a real MAIN_IE mapping; a Process IE mapping must not unlock the Main IE portal
        const hasMainMapping = !!(mainPlants && mainPlants.length > 0);
        setIsMainIeMapped(hasMainMapping);
        setIsProcessIeMapped(!!(processPlants && processPlants.length > 0));

        // Fetch plant declaration pending count (Module 1) filtered by the Main IE plants
        if (roleLower.includes('main ie') || roleLower.includes('rail main ie') || hasMainMapping) {
          setLoadingCounts(true);
          try {
            const plantPendingRes = await fetchPendingWorkflowTransitions('Rail Main IE', '', 1).catch(() => []);
            let rpPlantPending = (plantPendingRes || []).filter(c => c.requestId);

            const targetPlants = hasMainMapping ? mainPlants : (allPlants || []);
            if (targetPlants && targetPlants.length > 0) {
              rpPlantPending = rpPlantPending.filter(c => c.plantId && targetPlants.some(p => isPlantIdMatching(c.plantId, p)));
            }

            const uniquePlantPending = deduplicateByLatestCall(rpPlantPending);

            setMainCounts(prev => ({
              ...prev,
              plantPending: uniquePlantPending.length
            }));
          } finally {
            setLoadingCounts(false);
          }
        }
      } catch (err) {
        console.error('Error checking IE mappings & counts:', err);
        setLoadingCounts(false);
      }
    };
    checkMappingsAndCounts();
  }, [user?.userId, roleLower]);

  const handleStartDutyClick = () => {
    if (isShiftActive) {
      if (hasProcessAccess) {
        onModuleSelect('IE');
      }
    } else {
      setShowShiftForm(true);
    }
  };

  const handleShiftSubmit = (shiftData) => {
    setShowShiftForm(false);
    onModuleSelect('IE', shiftData);
  };

  const isClickableStartCard = !isShiftActive || hasProcessAccess;

  return (
    <div className="ph-root">
      <style>{`
        @keyframes overlayFadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(10px); }
          to   { opacity: 1; transform: translateY(0); }
        }

        .ph-root {
          padding: 0 0 20px 0;
          background: #ffffff;
          min-height: 100vh;
          width: 100%;
          box-sizing: border-box;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
        }

        /* ── Modern Sleek Header ── */
        .ph-header-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
          padding-bottom: 14px;
          margin-bottom: 18px;
          border-bottom: 1px solid #f1f5f9;
        }

        .ph-header-tag {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 11px;
          font-weight: 700;
          color: #0284c7;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          margin-bottom: 4px;
        }

        .ph-header-title {
          font-size: 22px;
          font-weight: 700;
          color: #1e293b;
          letter-spacing: -0.02em;
          margin: 0 0 4px 0;
        }

        .ph-header-sub {
          margin: 0;
          color: #64748b;
          font-size: 13px;
          font-weight: 400;
        }

        .ph-mapped-pill {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 6px 14px;
          border-radius: 8px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          font-size: 12px;
          font-weight: 600;
          color: #475569;
        }

        .ph-pulse-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #10b981;
          box-shadow: 0 0 0 2.5px rgba(16, 185, 129, 0.25);
        }

        /* ── Grid & Cards ── */
        .ph-cards-container {
          margin-bottom: 24px;
        }

        .ph-cards-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
          gap: 16px;
        }

        .ph-card {
          position: relative;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          padding: 16px 18px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          min-height: 90px;
          box-sizing: border-box;
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.03);
          transition: all 0.2s ease;
          overflow: visible;
          cursor: pointer;
          user-select: none;
        }

        .ph-card:hover {
          transform: translateY(-2px);
          border-color: #cbd5e1;
          box-shadow: 0 6px 16px -4px rgba(15, 23, 42, 0.08);
        }

        /* ── Active Selection Card Styles ── */
        .ph-card--active-pending {
          border-color: #3b82f6 !important;
          background: #f8faff !important;
          box-shadow: 0 4px 14px rgba(59, 130, 246, 0.12) !important;
        }
        .ph-card--active-pending::before {
          content: '';
          position: absolute;
          top: 0; left: 0; right: 0;
          height: 3px;
          background: #2563eb;
          border-radius: 12px 12px 0 0;
        }

        .ph-card--active-certificates {
          border-color: #0d9488 !important;
          background: #f0fdfa !important;
          box-shadow: 0 4px 14px rgba(13, 148, 136, 0.12) !important;
        }
        .ph-card--active-certificates::before {
          content: '';
          position: absolute;
          top: 0; left: 0; right: 0;
          height: 3px;
          background: #0d9488;
          border-radius: 12px 12px 0 0;
        }

        .ph-card--active-completed {
          border-color: #10b981 !important;
          background: #f0fdf4 !important;
          box-shadow: 0 4px 14px rgba(16, 185, 129, 0.12) !important;
        }
        .ph-card--active-completed::before {
          content: '';
          position: absolute;
          top: 0; left: 0; right: 0;
          height: 3px;
          background: #10b981;
          border-radius: 12px 12px 0 0;
        }

        .ph-card--active-closed {
          border-color: #6366f1 !important;
          background: #eef2ff !important;
          box-shadow: 0 4px 14px rgba(99, 102, 241, 0.12) !important;
        }
        .ph-card--active-closed::before {
          content: '';
          position: absolute;
          top: 0; left: 0; right: 0;
          height: 3px;
          background: #6366f1;
          border-radius: 12px 12px 0 0;
        }

        .ph-card--active-plant {
          border-color: #8b5cf6 !important;
          background: #faf5ff !important;
          box-shadow: 0 4px 14px rgba(139, 92, 246, 0.12) !important;
        }
        .ph-card--active-plant::before {
          content: '';
          position: absolute;
          top: 0; left: 0; right: 0;
          height: 3px;
          background: #8b5cf6;
          border-radius: 12px 12px 0 0;
        }

        /* ── Blinking Animation & Custom Tooltip ── */
        @keyframes pulseCompletedCard {
          0% {
            box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.45);
            border-color: #f87171;
          }
          70% {
            box-shadow: 0 0 0 8px rgba(239, 68, 68, 0);
            border-color: #ef4444;
          }
          100% {
            box-shadow: 0 0 0 0 rgba(239, 68, 68, 0);
            border-color: #f87171;
          }
        }

        @keyframes pulseBlinkDot {
          0% { transform: scale(0.95); opacity: 0.8; }
          50% { transform: scale(1.3); opacity: 1; }
          100% { transform: scale(0.95); opacity: 0.8; }
        }

        .tab-card-blinking {
          animation: pulseCompletedCard 2s infinite ease-in-out !important;
          border-color: #ef4444 !important;
        }

        .blinking-dot {
          display: inline-block;
          width: 8px;
          height: 8px;
          background-color: #ef4444;
          border-radius: 50%;
          animation: pulseBlinkDot 1.2s infinite ease-in-out;
          flex-shrink: 0;
        }

        .custom-tab-tooltip {
          position: absolute;
          bottom: calc(100% + 8px);
          left: 50%;
          transform: translateX(-50%);
          background: #0f172a;
          color: #ffffff;
          padding: 6px 12px;
          border-radius: 6px;
          font-size: 11.5px;
          font-weight: 600;
          white-space: nowrap;
          pointer-events: none;
          opacity: 0;
          visibility: hidden;
          transition: opacity 0.2s ease, transform 0.2s ease;
          box-shadow: 0 4px 14px rgba(0,0,0,0.3);
          z-index: 1000;
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .custom-tab-tooltip::after {
          content: '';
          position: absolute;
          top: 100%;
          left: 50%;
          transform: translateX(-50%);
          border-width: 5px;
          border-style: solid;
          border-color: #0f172a transparent transparent transparent;
        }

        .ph-card:hover .custom-tab-tooltip {
          opacity: 1 !important;
          visibility: visible !important;
          transform: translateX(-50%) translateY(-3px) !important;
        }

        .ph-card-text {
          display: flex;
          flex-direction: column;
          gap: 3px;
          flex: 1;
          min-width: 0;
        }
        .ph-card-title-row {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .ph-card-title {
          font-weight: 700;
          font-size: 13.5px;
          color: #1e293b;
          line-height: 1.25;
        }
        .ph-card-sub {
          font-size: 11.5px;
          color: #64748b;
          font-weight: 400;
          line-height: 1.3;
        }

        /* ── Modern Badges ── */
        .ph-badge {
          display: inline-flex;
          align-items: center;
          padding: 2px 8px;
          border-radius: 9999px;
          font-size: 11px;
          font-weight: 700;
        }
        .ph-badge--blue {
          background: #eff6ff;
          color: #1d4ed8;
          border: 1px solid #dbeafe;
        }
        .ph-badge--teal {
          background: #f0fdfa;
          color: #0f766e;
          border: 1px solid #ccfbf1;
        }
        .ph-badge--green {
          background: #f0fdf4;
          color: #15803d;
          border: 1px solid #dcfce7;
        }
        .ph-badge--indigo {
          background: #eef2ff;
          color: #4338ca;
          border: 1px solid #c7d2fe;
        }
        .ph-badge--purple {
          background: #faf5ff;
          color: #7e22ce;
          border: 1px solid #f3e8ff;
        }

        /* ── Icon Boxes ── */
        .ph-card-icon-wrap {
          display: flex;
          align-items: center;
          justify-content: center;
          margin-left: 12px;
          flex-shrink: 0;
        }
        .ph-card-icon {
          width: 40px;
          height: 40px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform 0.2s ease;
        }
        .ph-card:hover .ph-card-icon {
          transform: scale(1.05);
        }

        .ph-card-icon--blue {
          background: #eff6ff;
          color: #2563eb;
          border: 1px solid #dbeafe;
        }
        .ph-card-icon--teal {
          background: #f0fdfa;
          color: #0d9488;
          border: 1px solid #ccfbf1;
        }
        .ph-card-icon--green {
          background: #f0fdf4;
          color: #16a34a;
          border: 1px solid #dcfce7;
        }
        .ph-card-icon--indigo {
          background: #eef2ff;
          color: #4f46e5;
          border: 1px solid #c7d2fe;
        }
        .ph-card-icon--purple {
          background: #faf5ff;
          color: #8b5cf6;
          border: 1px solid #ede9fe;
        }

        /* ── Embedded Bottom Panel ── */
        .ph-main-embedded-panel {
          background: #ffffff;
          border-radius: 12px;
          border: 1px solid #e2e8f0;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);
          overflow: hidden;
          animation: fadeInUp 0.2s ease-out;
        }

        .ph-plant-panel {
          background: #ffffff;
          border-radius: 12px;
          padding: 20px;
          border: 1px solid #e2e8f0;
          animation: fadeInUp 0.2s ease-out;
        }

        /* ── Mobile Responsive ── */
        @media (max-width: 768px) {
          .ph-root { padding: 16px; }
          .ph-header-title { font-size: 18px; }
          .ph-cards-grid { grid-template-columns: 1fr; gap: 10px; }
        }
      `}</style>

      {showShiftForm && (
        <ShiftDutyForm
          onSubmit={handleShiftSubmit}
          onCancel={() => setShowShiftForm(false)}
        />
      )}

      {/* ── Top Header Bar ── */}
      <header className="ph-header-bar">
        <div>
          <div className="ph-header-tag">
            <span>⚡ Quality Assurance</span>
            <span>•</span>
            <span>Operations Dashboard</span>
          </div>
          <h1 className="ph-header-title" style={{ margin: 0 }}>
            {hasMainAccess && hasProcessAccess 
              ? 'Railpad Main & Process IE – Operations Portal' 
              : (hasMainAccess 
                  ? 'Railpad Main IE – Operations Portal' 
                  : (hasProcessAccess ? 'Railpad Process IE – Operations Portal' : 'Railpad IE – Portal Home'))}
          </h1>
        </div>

        {hasMainAccess && mappedPlants.length > 0 && (
          <div className="ph-mapped-pill">
            <span className="ph-pulse-dot"></span>
            <span style={{ color: '#64748b' }}>Assigned Units:</span>
            <span style={{ color: '#0284c7', fontWeight: '700' }}>{mappedPlants.join(', ')}</span>
          </div>
        )}
      </header>

      {/* ============================================================ */}
      {/* CASE 1: MAIN IE & DUAL-ROLE (Direct 4 Operational Selection Cards + Table) */}
      {/* ============================================================ */}
      {(hasMainAccess || hasProcessAccess) ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* Dual-Role Process Duty Status Banner */}
          {hasProcessAccess && (
            <div style={{
              background: isShiftActive ? '#f0fdf4' : '#f8fafc',
              border: `1px solid ${isShiftActive ? '#bbf7d0' : '#e2e8f0'}`,
              borderRadius: '12px',
              padding: '12px 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: isShiftActive ? '#dcfce7' : '#e2e8f0',
                  color: isShiftActive ? '#15803d' : '#64748b',
                  fontSize: '15px'
                }}>
                  {isShiftActive ? '🟢' : '⚪'}
                </span>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#1e293b' }}>
                    Process IE Shift Duty: <span style={{ color: isShiftActive ? '#16a34a' : '#64748b' }}>{isShiftActive ? `Active (${currentShift?.unit || 'Assigned Unit'} • Shift ${currentShift?.shift || 'A'})` : 'Inactive / Not Started'}</span>
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>
                    {isShiftActive ? 'Your Process IE shift is running. In-process verification modules are active in sidebar.' : 'Click to start your daily shift duty for in-process inspection verification.'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  onClick={() => setShowDailyReportModal(true)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '8px',
                    border: '1.5px solid #0d9488',
                    background: '#f0fdfa',
                    color: '#0f766e',
                    fontWeight: '700',
                    fontSize: '12px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 1px 2px rgba(13, 148, 136, 0.08)',
                    transition: 'all 0.2s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = '#ccfbf1';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = '#f0fdfa';
                    e.currentTarget.style.transform = 'translateY(0)';
                  }}
                  title="View Process Inspection Activity Report (Annexure-A, IRS-T-55-2025)"
                >
                  <span>📊</span> Daily Report (Annexure-A)
                </button>

                <button
                  onClick={handleStartDutyClick}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '8px',
                    border: 'none',
                    background: isShiftActive ? '#16a34a' : '#0284c7',
                    color: '#ffffff',
                    fontWeight: '700',
                    fontSize: '12px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    transition: 'all 0.2s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                  }}
                >
                  {isShiftActive ? '▶ Resume Duty' : '+ Start Shift Duty'}
                </button>
              </div>
            </div>
          )}

          {/* Top 4 Navigation/Selector Cards */}
          <div className="ph-cards-container">
            <div className="ph-cards-grid">
              
              {/* Card 1: List of Pending Calls */}
              <div
                className={`ph-card ${selectedMainTab === 'pending' ? 'ph-card--active-pending' : ''}`}
                onClick={() => setSelectedMainTab('pending')}
              >
                <div className="ph-card-text">
                  <div className="ph-card-title-row">
                    <span className="ph-card-title">List of Pending Calls</span>
                    <span className="ph-badge ph-badge--blue">
                      {loadingCounts ? '...' : `${mainCounts.pending} Pending`}
                    </span>
                  </div>
                  <span className="ph-card-sub">Review &amp; initiate inspection calls</span>
                </div>
                <div className="ph-card-icon-wrap">
                  <div className="ph-card-icon ph-card-icon--blue">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>
                      <rect x="8" y="2" width="8" height="4" rx="1" ry="1"/>
                      <line x1="9" y1="12" x2="15" y2="12"/>
                      <line x1="9" y1="16" x2="13" y2="16"/>
                    </svg>
                  </div>
                </div>
              </div>

              {/* Card 2: Issuance of IC & Annexure */}
              <div
                className={`ph-card ${selectedMainTab === 'certificates' ? 'ph-card--active-certificates' : ''}`}
                onClick={() => setSelectedMainTab('certificates')}
              >
                <div className="ph-card-text">
                  <div className="ph-card-title-row">
                    <span className="ph-card-title">Issuance of IC &amp; Annexure</span>
                    <span className="ph-badge ph-badge--teal">
                      {loadingCounts ? '...' : `${mainCounts.certificates} Ready`}
                    </span>
                  </div>
                  <span className="ph-card-sub">Review test annexures &amp; issue IC</span>
                </div>
                <div className="ph-card-icon-wrap">
                  <div className="ph-card-icon ph-card-icon--teal">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                      <polyline points="14 2 14 8 20 8"/>
                      <line x1="16" y1="13" x2="8" y2="13"/>
                      <line x1="16" y1="17" x2="8" y2="17"/>
                      <polyline points="10 9 9 9 8 9"/>
                    </svg>
                  </div>
                </div>
              </div>

              {/* Card 3: Completed Calls */}
              <div
                className={`ph-card ${selectedMainTab === 'completed' ? 'ph-card--active-completed' : ''} ${mainCounts.completed > 0 ? 'tab-card-blinking' : ''}`}
                onClick={() => setSelectedMainTab('completed')}
                style={{ position: 'relative' }}
              >
                {mainCounts.completed > 0 && (
                  <div className="custom-tab-tooltip">
                    <span style={{ fontSize: '13px' }}>⚠️</span>
                    <span>Kindly send present calls to IBS</span>
                  </div>
                )}
                <div className="ph-card-text">
                  <div className="ph-card-title-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span className="ph-card-title">Completed Calls</span>
                      {mainCounts.completed > 0 && <span className="blinking-dot" title="Action required: Send to IBS"></span>}
                    </div>
                    <span className="ph-badge ph-badge--green">
                      {loadingCounts ? '...' : `${mainCounts.completed} Issued`}
                    </span>
                  </div>
                  <span className="ph-card-sub">Archive of signed ICs &amp; reports</span>
                </div>
                <div className="ph-card-icon-wrap">
                  <div className="ph-card-icon ph-card-icon--green">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                      <polyline points="22 4 12 14.01 9 11.01"/>
                    </svg>
                  </div>
                </div>
              </div>

              {/* Card 4: Closed Calls */}
              <div
                className={`ph-card ${selectedMainTab === 'closed' ? 'ph-card--active-closed' : ''}`}
                onClick={() => setSelectedMainTab('closed')}
              >
                <div className="ph-card-text">
                  <div className="ph-card-title-row">
                    <span className="ph-card-title">Closed Calls</span>
                    <span className="ph-badge ph-badge--indigo">
                      {loadingCounts ? '...' : `${mainCounts.closed || 0} Closed`}
                    </span>
                  </div>
                  <span className="ph-card-sub">View calls sent to IBS &amp; status</span>
                </div>
                <div className="ph-card-icon-wrap">
                  <div className="ph-card-icon ph-card-icon--indigo">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                      <polyline points="9 12 11 14 15 10"/>
                    </svg>
                  </div>
                </div>
              </div>

              {/* Card 5: Plant Setup & Declaration (Main IE only) */}
              {hasMainAccess && (
              <div
                className={`ph-card ${selectedMainTab === 'plant' ? 'ph-card--active-plant' : ''}`}
                onClick={() => setSelectedMainTab('plant')}
              >
                <div className="ph-card-text">
                  <div className="ph-card-title-row">
                    <span className="ph-card-title">Plant Setup &amp; Declaration</span>
                  </div>
                  <span className="ph-card-sub">Verify setups, recipes &amp; QAP limits</span>
                </div>
                <div className="ph-card-icon-wrap">
                  <div className="ph-card-icon ph-card-icon--purple">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                      <line x1="9" y1="9" x2="15" y2="9"/>
                      <line x1="9" y1="13" x2="15" y2="13"/>
                      <line x1="9" y1="17" x2="15" y2="17"/>
                    </svg>
                  </div>
                </div>
              </div>
              )}

              {/* Card 6: Rejection & Disposal */}
              <div
                className={`ph-card ${selectedMainTab === 'rejection' ? 'ph-card--active-plant' : ''}`}
                onClick={() => setSelectedMainTab('rejection')}
              >
                <div className="ph-card-text">
                  <div className="ph-card-title-row">
                    <span className="ph-card-title">Rejection &amp; Disposal</span>
                  </div>
                  <span className="ph-card-sub">Dispose rejected pieces</span>
                </div>
                <div className="ph-card-icon-wrap">
                  <div className="ph-card-icon ph-card-icon--purple" style={{ fontSize: '18px' }}>🗑️</div>
                </div>
              </div>

              {/* Card 7: RB View (Main IE only) — opens the main-app Railway Board view; its APIs run only when opened */}
              {hasMainAccess && (
              <div
                className="ph-card"
                onClick={() => window.open('/railway-board', '_blank', 'noopener')}
              >
                <div className="ph-card-text">
                  <div className="ph-card-title-row">
                    <span className="ph-card-title">RB View</span>
                  </div>
                  <span className="ph-card-sub">Open the Railway Board view</span>
                </div>
                <div className="ph-card-icon-wrap">
                  <div className="ph-card-icon ph-card-icon--purple" style={{ fontSize: '18px' }}>🚆</div>
                </div>
              </div>
              )}

            </div>
          </div>

          {/* Embedded Content Table Directly Beneath the Cards */}
          {selectedMainTab === 'rejection' ? (
            <div style={{ marginTop: '16px' }}>
              <RejectionBasket dutyPlantId={dutyPlantId} />
            </div>
          ) : (
            <div className="ph-main-embedded-panel">
              {selectedMainTab === 'plant' && hasMainAccess ? (
                <div style={{ padding: '24px' }}>
                  <PlantDeclarationDashboard dutyPlantId={dutyPlantId} />
                  <PlantCalibrationView plantIds={mappedPlants || []} />
                </div>
              ) : (
                <AttendingCallsDashboard
                  controlledTab={selectedMainTab}
                  hideTopHeader={true}
                  hideTopTabs={true}
                  dutyPlantId={dutyPlantId}
                  mappedPlants={mappedPlants}
                  user={user}
                  onStart={onStart}
                  onResume={onResume}
                  onIssueIc={onIssueIc}
                  onCountsChange={(newCounts) => {
                    if (newCounts) {
                      setMainCounts(prev => ({
                        ...prev,
                        ...newCounts
                      }));
                    }
                  }}
                />
              )}
            </div>
          )}
        </div>
      ) : (
        /* ============================================================ */
        /* CASE 2: PURE PROCESS IE (Shift Duty Only)                     */
        /* ============================================================ */
        <>
          <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '24px' }}>
            <p style={{ fontSize: '11px', fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', margin: '0 0 16px 0' }}>
              Duty Management
            </p>

            <div className="ph-cards-grid">
              {/* Start Duty Card */}
              <div
                className={`ph-card ${isClickableStartCard ? 'ph-card--clickable' : ''}`}
                onClick={isClickableStartCard ? handleStartDutyClick : undefined}
              >
                <div className="ph-card-text">
                  <span className="ph-card-title">
                    {isShiftActive ? 'Resume Duty' : 'Start Duty'}
                  </span>
                  <span className="ph-card-sub">
                    {isShiftActive
                      ? 'Your shift is active. Click to resume operations.'
                      : 'Initialize your daily productivity and duty assignment.'}
                  </span>
                </div>
                <div className="ph-card-icon-wrap">
                  <div className="ph-card-icon" style={{
                    background: '#f0fdfa',
                    color: '#0d9488',
                    border: '1px solid #ccfbf1'
                  }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M7 4.5c0-.828.672-1.5 1.5-1.5.263 0 .52.07.747.202l11 6.5c.468.277.753.774.753 1.298s-.285 1.021-.753 1.298l-11 6.5c-.227.133-.484.202-.747.202-.828 0-1.5-.672-1.5-1.5v-13z" />
                    </svg>
                  </div>
                </div>
              </div>

              {/* Daily Report Card — always visible */}
              <div
                className="ph-card ph-card--clickable"
                onClick={() => setShowDailyReportModal(true)}
              >
                <div className="ph-card-text">
                  <div className="ph-card-title-row">
                    <span className="ph-card-title">Daily Report</span>
                    <span className="ph-badge ph-badge--teal">Annexure-A</span>
                  </div>
                  <span className="ph-card-sub">
                    Process Inspection Order (IRS-T-55-2025) activity report
                  </span>
                </div>
                <div className="ph-card-icon-wrap">
                  <div className="ph-card-icon" style={{
                    background: '#f0fdfa',
                    color: '#0d9488',
                    border: '1px solid #ccfbf1',
                    fontSize: '18px'
                  }}>
                    📊
                  </div>
                </div>
              </div>

              {/* Rejection & Disposal */}
              <div
                className="ph-card ph-card--clickable"
                onClick={() => setShowRejectionBasket(v => !v)}
              >
                <div className="ph-card-text">
                  <div className="ph-card-title-row">
                    <span className="ph-card-title">Rejection &amp; Disposal</span>
                  </div>
                  <span className="ph-card-sub">
                    Dispose rejected pieces
                  </span>
                </div>
                <div className="ph-card-icon-wrap">
                  <div className="ph-card-icon" style={{
                    background: '#faf5ff',
                    color: '#7c3aed',
                    border: '1px solid #ede9fe',
                    fontSize: '18px'
                  }}>
                    🗑️
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Rejection & Disposal rendered cleanly outside the duty box */}
          {showRejectionBasket && (
            <div style={{ marginTop: '16px' }}>
              <RejectionBasket dutyPlantId={dutyPlantId} />
            </div>
          )}
        </>
      )}

      {showPlantDeclaration && !hasMainAccess && (
        <div className="ph-plant-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
              🏭 Plant Setup &amp; Baseline Declaration Review
            </h4>
            <button
              onClick={() => {
                setShowPlantDeclaration(false);
                if (onClosePlantDeclaration) onClosePlantDeclaration();
              }}
              style={{
                background: '#f1f5f9',
                border: 'none',
                borderRadius: '8px',
                padding: '6px 14px',
                fontSize: '12px',
                fontWeight: '700',
                color: '#475569',
                cursor: 'pointer'
              }}
            >
              Close Panel ×
            </button>
          </div>
          <PlantDeclarationDashboard dutyPlantId={dutyPlantId} />
          <PlantCalibrationView plantIds={[dutyPlantId || currentShift?.unit]} />
        </div>
      )}

      {/* Daily Report (Annexure-A) Modal for Process IE */}
      <RailpadProcessAnnexureAModal
        isOpen={showDailyReportModal}
        onClose={() => setShowDailyReportModal(false)}
        call={{
          plantId: currentShift?.unit || dutyPlantId || mappedPlants?.[0],
          unit: currentShift?.unit || dutyPlantId || mappedPlants?.[0],
          mappedPlants: mappedPlants,
          vendorName: currentShift?.company || 'Authorized Vendor',
          vendorCode: currentShift?.company,
          placeOfInspection: currentShift
            ? `${currentShift.company || ''} - ${currentShift.unit || ''}`
            : (dutyPlantId || 'Works / Plant'),
          shift: currentShift?.shift,
          inspectionDate: currentShift?.date,
          callNo: 'N/A'
        }}
        currentShift={currentShift}
      />
    </div>
  );
};

export default PortalHome;
