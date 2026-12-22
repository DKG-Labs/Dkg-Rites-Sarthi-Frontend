import React, { useState, useEffect, Suspense, lazy } from 'react';
import CMDashboardPage from './cm/CMDashboardPage';

import reportService from '../services/reportService';
import useReportData, { clearGlobalReportCache } from '../hooks/useReportData';
import './RailwayBoardDashboard.css';
import './RailwayBoardDashboardProfessional.css'; // New professional styles
import './RailwayBoardGlass.css';

// Components
import { Level1Row } from '../components/railway-board/LevelRows';
import Pagination from '../components/Pagination';
import { SearchableDropdown } from '../components/railway-board/SharedComponents';
import './RailwayBoardFilterBar.css';
import DashboardGraph from '../components/railway-board/DashboardGraph';
import ProfessionalCardSection from '../components/railway-board/ProfessionalCardSection';
import UdmRejectionDashboard from '../components/railway-board/UdmRejectionDashboard';
import ActiveLoginDashboard from '../components/railway-board/ActiveLoginDashboard';
import ManageIcDatesForm from '../components/admin-dashboard/ManageIcDatesForm';
import RailwayBoardRejectionScrap from '../components/railway-board/RailwayBoardRejectionScrap';
import OrgStructureViewer, { getOrgStructurePdf } from '../components/railway-board/OrgStructureViewer';
import { exportDashboardScreenToPdf } from '../utils/dashboardPdfExport';
import { extractVendorName } from '../utils/helpers';

// Monthly reports load only when the Monthly Report tab is opened
const ErcMonthlyReport = lazy(() => import('../components/ercMonthlyReport/ErcMonthlyReport'));
const SleeperMonthlyReport = lazy(() => import('../components/railway-board/sleeper-board/SleeperMonthlyReport'));
const RailPadMonthlyReport = lazy(() => import('../components/railway-board/railpad-board/RailPadMonthlyReport'));

// Menu items hidden from the Railway Board / RITES Management menu. The screens stay in the code:
// remove a tab from this set to show it again.
const HIDDEN_RB_TABS = new Set(['production-status', 'rejection-scrap', 'udm', 'active-login']);
const ProductionStatusReport = lazy(() => import('../components/productionStatus/ProductionStatusReport'));


const pad2 = (n) => String(n).padStart(2, '0');
/** yyyy-mm-dd of today in local time (toISOString would give the UTC date). */
const todayLocal = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
/** yyyy-mm-dd of the 1st of the current month in local time. */
const monthStartLocal = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`; };

// Optional props (all default off → standalone page unchanged):
//   embedded         – hide this page's own sidebar (host renders the menu, e.g. SBU Head "RB View")
//   navRequest       – { tab } or { report } plus a changing `seq`, sent by the host on menu click
//   onNavStateChange – receives { items, activeTab, activeReport } so the host can draw the menu
const RailwayBoardDashboard = ({ embedded = false, navRequest = null, onNavStateChange = null } = {}) => {

    const roleName = localStorage.getItem('roleName') || '';
    const isRitesAdmin = roleName === 'Rites Admin' || roleName === 'Rites ADMin' || roleName.includes('Rites Admin') || roleName.includes('Rites ADMin');
    const isRailwayBoard = roleName === 'RAILWAY_BOARD' || roleName === 'Railway Board' || roleName.includes('Railway Board');

    // State for Drill-down (Accordion Style) with Persistence
    const [expandedPo, setExpandedPo] = useState(() => JSON.parse(localStorage.getItem('dash_expandedPo')) || null);
    const [expandedSerial, setExpandedSerial] = useState(() => JSON.parse(localStorage.getItem('dash_expandedSerial')) || null);
    const [expandedCall, setExpandedCall] = useState(() => JSON.parse(localStorage.getItem('dash_expandedCall')) || null);

    // Save to LocalStorage on change
    React.useEffect(() => { localStorage.setItem('dash_expandedPo', JSON.stringify(expandedPo)); }, [expandedPo]);
    React.useEffect(() => { localStorage.setItem('dash_expandedSerial', JSON.stringify(expandedSerial)); }, [expandedSerial]);
    React.useEffect(() => { localStorage.setItem('dash_expandedCall', JSON.stringify(expandedCall)); }, [expandedCall]);

    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(5);

    // Track active tab to defer non-essential API calls
    const [activeMainCard, setActiveMainCard] = useState(
        () => sessionStorage.getItem('rb_activeTab') || 'summary'
    );
    const [reportSubmenuOpen, setReportSubmenuOpen] = useState(activeMainCard === 'reports');
    const [activeReport, setActiveReport] = useState(() => {
        try { return sessionStorage.getItem('rb_activeReport') || 'mpr'; } catch { return 'mpr'; }
    });

    // Keep the current tab + report across a browser refresh
    React.useEffect(() => {
        try { sessionStorage.setItem('rb_activeTab', activeMainCard); } catch { /* storage unavailable */ }
    }, [activeMainCard]);
    React.useEffect(() => {
        try { sessionStorage.setItem('rb_activeReport', activeReport); } catch { /* storage unavailable */ }
    }, [activeReport]);

    // CM Module state
    const [isCmDropdownOpen, setIsCmDropdownOpen] = useState(false);
    const [isRbViewOpen, setIsRbViewOpen] = useState(false); // RITES Management: RB View submenu inside Controlling Manager
    const [cmActiveTab, setCmActiveTab] = useState('Dashboard');
    const [cmReportsMenuOpen, setCmReportsMenuOpen] = useState(false);
    const [cmCallMenuOpen, setCmCallMenuOpen] = useState(false);
    const [cmIeMenuOpen, setCmIeMenuOpen] = useState(false);
    const [cmActiveCallFilter, setCmActiveCallFilter] = useState('all');



    const isMobileView = () => typeof window !== 'undefined' && window.innerWidth <= 768;
    // On phones "collapsed" means the drawer is hidden, so start hidden there
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(isMobileView);

    const handleSidebarNavClick = (e) => {
        if (!isMobileView()) return;
        const link = e.target.closest('.report-link, .nav-item');
        if (!link) return;
        // Items with a chevron only open a submenu; keep the drawer open for those
        if (link.querySelector('.fa-chevron-up, .fa-chevron-down')) return;
        setIsSidebarCollapsed(true);
    };
    const [isRailwayNavOpen, setIsRailwayNavOpen] = useState(true);
    const [poSearch, setPoSearch] = useState('');
    const [poSort, setPoSort] = useState({ key: 'poNo', direction: 'asc' });

    // Default dates: the current calendar month, 1st -> today (local date, so IST mornings don't fall back a day)
    const [fromDate, setFromDate] = useState(monthStartLocal);
    const [toDate, setToDate] = useState(todayLocal);

    // Filters
    const [selectedProduct, setSelectedProduct] = useState(() => {
        const val = localStorage.getItem('dash_selectedProduct');
        return (val === 'All' || !val || val === 'all') ? 'ERC' : val;
    });
    const [selectedZone, setSelectedZone] = useState(() => {
        const val = localStorage.getItem('dash_selectedZone');
        if (!val || val === 'All' || val === 'All Zones' || val === 'all' || val.includes(',')) return 'all';
        return val;
    });
    const [selectedRio, setSelectedRio] = useState(() => {
        const val = localStorage.getItem('dash_selectedRio');
        if (!val || val.toLowerCase() === 'all' || val === 'All RIOs') return 'all';
        return val;
    });
    const [selectedVendor] = useState(() => {
        const val = localStorage.getItem('dash_selectedVendor');
        return (val === 'All' || val === 'All Vendors' || !val) ? 'all' : val;
    });


    // Top-bar filters are drafts until Apply is clicked; only then do they reach the reports (and their APIs)
    const [draftFromDate, setDraftFromDate] = useState(fromDate);
    const [draftToDate, setDraftToDate] = useState(toDate);
    const [draftZone, setDraftZone] = useState(selectedZone);
    const [draftRio, setDraftRio] = useState(selectedRio);
    React.useEffect(() => { setDraftFromDate(fromDate); }, [fromDate]);
    React.useEffect(() => { setDraftToDate(toDate); }, [toDate]);
    React.useEffect(() => { setDraftZone(selectedZone); }, [selectedZone]);
    React.useEffect(() => { setDraftRio(selectedRio); }, [selectedRio]);

    // Save Filters
    React.useEffect(() => { localStorage.setItem('dash_selectedProduct', selectedProduct); }, [selectedProduct]);
    React.useEffect(() => {
        if (selectedProduct !== 'Sleeper' && activeMainCard === 'sleeper-anomaly') {
            setActiveMainCard('summary');
        }
    }, [selectedProduct, activeMainCard]);
    React.useEffect(() => { localStorage.setItem('dash_selectedZone', selectedZone); }, [selectedZone]);
    React.useEffect(() => { localStorage.setItem('dash_selectedRio', selectedRio); }, [selectedRio]);
    React.useEffect(() => { localStorage.setItem('dash_selectedVendor', selectedVendor); }, [selectedVendor]);


    const [refreshTick, setRefreshTick] = useState(0);
    const [isExportingPdf, setIsExportingPdf] = useState(false);

    const handleDataRefresh = () => {
        clearGlobalReportCache();
        setRefreshTick(prev => prev + 1);
    };

    const handleDownloadDashboardPdf = async () => {
        if (isExportingPdf) return;
        if (activeMainCard === 'org-structure') {
            const doc = getOrgStructurePdf(selectedProduct);
            const fileName = 'SARTHI_Contact_Details-' + doc.title.replace(/\s+/g, '_') + '.pdf';
            const link = document.createElement('a');
            link.href = doc.url;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            return;
        }
        setIsExportingPdf(true);
        try {
            const captureArea = document.getElementById('dashboard-capture-area') || document.getElementById('prof-content-area');
            if (!captureArea) {
                alert('Dashboard content element not found for export.');
                return;
            }
            await exportDashboardScreenToPdf(captureArea, {
                product: selectedProduct,
                activeMainCard,
                activeReport,
                fromDate: debouncedFromDate,
                toDate: debouncedToDate,
                zone: selectedZone,
                rio: selectedRio
            });
        } catch (error) {
            console.error('Failed to export dashboard PDF:', error);
            alert('Failed to export dashboard as PDF. Please try again.');
        } finally {
            setIsExportingPdf(false);
        }
    };

    // Debounce filters to avoid rapid API calls
    const [debouncedFromDate, setDebouncedFromDate] = useState(fromDate);
    const [debouncedToDate, setDebouncedToDate] = useState(toDate);
    useEffect(() => {
        const t = setTimeout(() => {
            setDebouncedFromDate(fromDate);
            setDebouncedToDate(toDate);
        }, 300);
        return () => clearTimeout(t);
    }, [fromDate, toDate]);

    // Common Filters for Dashboards (now includes refreshTick to bust cache on demand)
    const dashboardFilters = React.useMemo(() => ({
        product: selectedProduct,
        zone: (!selectedZone || selectedZone === 'all') ? '' : selectedZone,
        startDate: debouncedFromDate,
        endDate: debouncedToDate,
        _refresh: refreshTick
    }), [selectedProduct, selectedZone, debouncedFromDate, debouncedToDate, refreshTick]);

    const trendParams = React.useMemo(() => ({
        startDate: debouncedFromDate, endDate: debouncedToDate, product: selectedProduct, _refresh: refreshTick
    }), [debouncedFromDate, debouncedToDate, selectedProduct, refreshTick]);
    // Prefetch Level 1 PO Data on mount so it's ready in local storage immediately
    useEffect(() => {
        const cached = localStorage.getItem('cache_level1ReportPoData');
        if (!cached) {
            reportService.getLevel1Report({ _refresh: true }).catch(console.error);
        }
    }, []);

    // Data Fetching
    const { data: reportData = [] } = useReportData(reportService.getLevel1Report, (activeMainCard === 'lifecycle' && selectedProduct !== 'Sleeper') ? dashboardFilters : undefined);
    // NOTE: summaryData, inspectionCallStatusData, inspectionDetailsData are fetched locally inside ProfessionalCardSection — no duplicate calls here
    const { data: qualityRejectionData } = useReportData(reportService.getQualityRejection, (activeMainCard === 'quality' && selectedProduct === 'ERC') ? dashboardFilters : undefined);
    const { data: manufacturerRejectionData } = useReportData(reportService.getManufacturerRejection, (activeMainCard === 'quality' && selectedProduct === 'ERC') ? dashboardFilters : undefined);
    const { data: stepWiseRejectionData } = useReportData(reportService.getManufacturingStepWiseRejection, (activeMainCard === 'quality' && selectedProduct === 'ERC') ? dashboardFilters : undefined);
    const { data: processPerformanceData } = useReportData(reportService.getProcessPerformance, (activeMainCard === 'quality' && selectedProduct === 'ERC') ? dashboardFilters : undefined);
    const { data: paretoAnalysisData } = useReportData(reportService.getParetoAnalysis, (activeMainCard === 'quality' && selectedProduct !== 'Sleeper') ? dashboardFilters : undefined);
    const { data: monthlyRejectionTrendData } = useReportData(reportService.getMonthlyRejectionTrend, (activeMainCard === 'quality' && selectedProduct !== 'Sleeper') ? trendParams : undefined);

    const [perfPage, setPerfPage] = useState(0);
    const [perfRowsPerPage, setPerfRowsPerPage] = useState(10);

    const perfParams = React.useMemo(() => {
        const { zone, ...restFilters } = dashboardFilters;
        return { page: 0, size: 10000, ...restFilters };
    }, [dashboardFilters]);

    // Performance Matrix — only fires when Performance tab is active (NOT on initial dashboard load)
    const { data: perfData, pagination: perfPagination, loading: perfLoading, error: perfError } = useReportData(
        reportService.getPerformanceMatrix,
        activeMainCard === 'performance' ? perfParams : undefined
    );

    const [mprPage, setMprPage] = useState(0);
    const [mprRowsPerPage, setMprRowsPerPage] = useState(10);
    const mprParams = React.useMemo(() => ({
        page: 0, size: 10000, ...dashboardFilters
    }), [dashboardFilters]);

    const { data: mprData, pagination: mprPagination, loading: mprLoading } = useReportData(
        selectedProduct === 'Sleeper' ? reportService.getSleeperMonthlyProgressReport :
            selectedProduct === 'Rail Pad' ? reportService.getRailPadMonthlyProgressReport :
                reportService.getMonthlyProgressReport,
        (activeReport === 'mpr' && activeMainCard === 'reports') ? mprParams : undefined
    );

    const [mauPage, setMauPage] = useState(0);
    const [mauRowsPerPage, setMauRowsPerPage] = useState(10);
    const mauParams = React.useMemo(() => {
        const { zone, ...restFilters } = dashboardFilters;
        return { page: 0, size: 10000, ...restFilters }; // Do not send zone to API for MAU so we can extract all RIOs
    }, [dashboardFilters]);

    const { data: mauData, pagination: mauPagination, loading: mauLoading } = useReportData(
        selectedProduct === 'Sleeper'
            ? reportService.getSleeperMonthlyAnalysis
            : selectedProduct === 'Rail Pad'
                ? reportService.getRailPadMonthlyAnalysisOfUnits
                : reportService.getMonthlyAnalysisOfUnits,
        (activeReport === 'mau' && activeMainCard === 'reports') ? mauParams : undefined
    );

    const [mpiaPage, setMpiaPage] = useState(0);
    const [pwmrZones, setPwmrZones] = useState([]);
    const [mpiaRowsPerPage, setMpiaRowsPerPage] = useState(10);
    const mpiaParams = React.useMemo(() => ({
        page: 0, size: 10000, ...dashboardFilters
    }), [dashboardFilters]);

    const { data: mpiaData, pagination: mpiaPagination, loading: mpiaLoading } = useReportData(
        reportService.getManufactureProcessAnalysis, activeReport === 'mpia' && activeMainCard === 'reports' ? mpiaParams : undefined
    );

    // Reset all pages when global filters change
    useEffect(() => {
        setPage(0);
        setPerfPage(0);
        setMprPage(0);
        setMauPage(0);
        setMpiaPage(0);
        setExpandedPo(null);
        setExpandedSerial(null);
        setExpandedCall(null);
    }, [dashboardFilters]);

    const [lwclCallNo, setLwclCallNo] = useState('');
    const [lwclLotNo, setLwclLotNo] = useState('');
    const [lwclRequestIds, setLwclRequestIds] = useState([]);
    const [lwclLotNumbers, setLwclLotNumbers] = useState([]);
    const [lwclManufacturer, setLwclManufacturer] = useState('');
    const [lwclManufacturersList, setLwclManufacturersList] = useState([]);
    const [lwclPoNo, setLwclPoNo] = useState('');
    const [lwclPoNumbersList, setLwclPoNumbersList] = useState([]);

    useEffect(() => {
        // Only fetch companies list when Reports tab is active (for Lot-wise Closed Loop)
        if (activeMainCard !== 'reports') return;
        const fetchCompanies = async () => {
            try {
                const response = await reportService.getAllCompanies();
                const data = response.responseData || response;
                if (data && Array.isArray(data)) setLwclManufacturersList(data);
            } catch (error) { console.error("Error fetching companies:", error); }
        };
        fetchCompanies();
    }, [activeMainCard]);

    useEffect(() => {
        const fetchPoNumbers = async () => {
            if (!lwclManufacturer) {
                setLwclPoNumbersList([]);
                setLwclPoNo('');
                return;
            }
            try {
                const response = await reportService.getPoNumbersByManufacturer(lwclManufacturer);
                const data = response.responseData || response;
                if (data && Array.isArray(data)) setLwclPoNumbersList(data);
            } catch (error) { console.error("Error fetching PO numbers:", error); }
        };
        fetchPoNumbers();
    }, [lwclManufacturer]);

    useEffect(() => {
        const fetchCallNumbers = async () => {
            if (!lwclPoNo || !lwclManufacturer) {
                setLwclRequestIds([]);
                setLwclCallNo('');
                return;
            }
            try {
                const response = await reportService.getCallNumbersByPoAndManufacturer(lwclPoNo, lwclManufacturer);
                const data = response.responseData || response;
                if (data && Array.isArray(data)) {
                    const filteredData = data.filter(id => id && typeof id === 'string' && id.startsWith('EP-'));
                    setLwclRequestIds(filteredData);
                }
            } catch (error) { console.error("Error fetching call numbers:", error); }
        };
        fetchCallNumbers();
    }, [lwclPoNo, lwclManufacturer]);

    useEffect(() => {
        const fetchLots = async () => {
            if (!lwclCallNo) { setLwclLotNumbers([]); setLwclLotNo(''); return; }
            try {
                const response = await reportService.getLotNumbers(lwclCallNo);
                const data = response.responseData || response;
                if (data && Array.isArray(data)) setLwclLotNumbers(data);
            } catch (error) { console.error("Error fetching lot numbers:", error); }
        };
        fetchLots();
    }, [lwclCallNo]);

    const lwclParams = React.useMemo(() => ({ callNo: lwclCallNo, lotNo: lwclLotNo }), [lwclCallNo, lwclLotNo]);
    const fetchLwclData = React.useCallback(async (params) => {
        if (!params || !params.callNo || !params.lotNo) return { responseStatus: { statusCode: 0 }, responseData: [] };
        return reportService.getLotClosedLoop(params);
    }, []);
    const { data: lwclData, loading: lwclLoading } = useReportData(fetchLwclData, lwclParams);

    const [level4Data, setLevel4Data] = useState([]);
    const [level4Loading, setLevel4Loading] = useState(false);

    useEffect(() => {
        const fetchLevel4Report = async () => {
            if (!lwclCallNo) { setLevel4Data([]); return; }
            try {
                setLevel4Loading(true);
                const response = await reportService.getLevel4Report(lwclCallNo);
                const data = response.responseData || response;
                if (data && Array.isArray(data)) setLevel4Data(data); else setLevel4Data([]);
            } catch (error) { console.error("Error fetching 4th Level Report:", error); setLevel4Data([]); } finally { setLevel4Loading(false); }
        };
        if (activeMainCard === 'reports') fetchLevel4Report();
    }, [lwclCallNo, activeMainCard]);

    const togglePo = (poNo) => {
        if (expandedPo === poNo) { setExpandedPo(null); setExpandedSerial(null); setExpandedCall(null); }
        else { setExpandedPo(poNo); setExpandedSerial(null); }
    };

    const toggleSerial = (poNo, serialId) => {
        const compositeId = `${poNo}_${serialId}`;
        if (expandedSerial === compositeId) { setExpandedSerial(null); setExpandedCall(null); }
        else { setExpandedSerial(compositeId); setExpandedCall(null); }
    };

    const toggleCall = (callId) => {
        if (expandedCall === callId) setExpandedCall(null); else setExpandedCall(callId);
    };

    const handleChangePage = (newPage) => setPage(newPage);
    const handleChangeRowsPerPage = (newRows) => setRowsPerPage(newRows);

    // Reset page to 0 when search changes
    useEffect(() => {
        setPage(0);
    }, [poSearch]);

    const isZoneFiltered = selectedZone && selectedZone !== 'all';

    // Extract unique zones dynamically based on active report's data
    const uniqueZones = React.useMemo(() => {
        let zones = new Set();
        let dataset = [];

        if (activeMainCard === 'lifecycle') {
            dataset = reportData;
        } else if (activeMainCard === 'reports') {
            if (activeReport === 'mpr') dataset = mprData;
            else if (activeReport === 'mpia' || activeReport === 'vwpqr') dataset = mpiaData;
            else if (activeReport === 'lwcl') dataset = lwclData;
            else if ((activeReport === 'pwmr' || activeReport === 'sqr') && pwmrZones && pwmrZones.length > 0) {
                zones = new Set(pwmrZones);
            }
        } else if (activeMainCard === 'performance') {
            dataset = perfData;
        }

        if (dataset && Array.isArray(dataset)) {
            dataset.forEach(po => {
                const zoneVal = po.railway || po.rly || po.Rly || po.zonalRailway || po.zone || po.plantName;
                if (zoneVal && typeof zoneVal === 'string' && zoneVal.trim() !== '') {
                    zones.add(zoneVal.trim());
                }
            });
        }

        // Fallback if empty to ensure dropdown isn't blank
        if (zones.size === 0 && reportData) {
            let result = [...(reportData || [])];
            result = getFilteredRecordsByProduct(result, selectedProduct);
            result.forEach(po => {
                if (po.railway && po.railway.trim() !== '') {
                    zones.add(po.railway.trim());
                }
            });
        }

        let finalZones = Array.from(zones).sort();
        if (selectedZone && selectedZone !== 'all' && !finalZones.includes(selectedZone)) {
            finalZones.push(selectedZone);
            finalZones.sort();
        }
        return finalZones;
    }, [reportData, selectedProduct, activeMainCard, activeReport, mprData, mpiaData, lwclData, perfData, pwmrZones, selectedZone]);

    // Extract unique RIOs dynamically based on rio column in mauData and perfData
    const uniqueRios = React.useMemo(() => {
        const rios = new Set();
        if (mauData) {
            mauData.forEach(row => {
                if (row.rio && row.rio.trim() !== '' && row.rio.toLowerCase() !== 'string') {
                    rios.add(row.rio.trim());
                }
            });
        }
        if (perfData) {
            perfData.forEach(row => {
                if (row.rio && row.rio.trim() !== '' && row.rio.toLowerCase() !== 'string') {
                    rios.add(row.rio.trim());
                }
            });
        }
        return Array.from(rios).sort();
    }, [mauData, perfData]);

    // Filtered & Sorted PO Data (Client-side)
    const displayPoData = React.useMemo(() => {
        let result = [...(reportData || [])];
        result = getFilteredRecordsByProduct(result, selectedProduct);
        if (isZoneFiltered) {
            result = result.filter(po => po.railway === selectedZone);
        }

        // Search filter
        if (poSearch) {
            const query = poSearch.toLowerCase();
            result = result.filter(po =>
                (po.railway || '').toLowerCase().includes(query) ||
                (po.poNo || '').toLowerCase().includes(query) ||
                (po.vendor || '').toLowerCase().includes(query) ||
                extractVendorName(po.vendor || '').toLowerCase().includes(query) ||
                (po.inspectionRegion || '').toLowerCase().includes(query)
            );
        }

        // Sorting
        if (poSort.key) {
            result.sort((a, b) => {
                let aVal = a[poSort.key];
                let bVal = b[poSort.key];

                if (poSort.key === 'vendor') {
                    aVal = extractVendorName(aVal);
                    bVal = extractVendorName(bVal);
                }

                // Handle numbers
                const numA = parseFloat(aVal);
                const numB = parseFloat(bVal);
                if (!isNaN(numA) && !isNaN(numB)) {
                    return poSort.direction === 'asc' ? numA - numB : numB - numA;
                }

                // Handle strings
                aVal = (aVal || '').toString().toLowerCase();
                bVal = (bVal || '').toString().toLowerCase();
                if (aVal < bVal) return poSort.direction === 'asc' ? -1 : 1;
                if (aVal > bVal) return poSort.direction === 'asc' ? 1 : -1;
                return 0;
            });
        }
        return result;
    }, [reportData, poSearch, poSort, selectedProduct, isZoneFiltered, selectedZone]);

    const count = displayPoData.length;
    const paginatedData = displayPoData.slice(page * rowsPerPage, (page + 1) * rowsPerPage);

    const handlePoSort = (key) => {
        setPoSort(prev => ({
            key,
            direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
        }));
    };

    const renderSortIcon = (key) => {
        if (poSort.key !== key) return <span style={{ opacity: 0.3, marginLeft: '5px', fontSize: '11px' }}>↕</span>;
        return <span style={{ marginLeft: '5px', color: '#10b981', fontSize: '11px' }}>{poSort.direction === 'asc' ? '▲' : '▼'}</span>;
    };

    const handleSwitchTab = (tab) => {
        setActiveMainCard(tab);
        sessionStorage.setItem('rb_activeTab', tab);
        if (tab === 'reports' || tab === 'performance') setReportSubmenuOpen(true); else setReportSubmenuOpen(false);
    };

    const handleReportLink = (reportType) => {
        setActiveMainCard('reports');
        setActiveReport(reportType);
        setReportSubmenuOpen(true);
    };

    const poTable = (
        <div className="content-card-integrated">
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '15px' }}>
                <div className="prof-search-wrapper" style={{ position: 'relative', width: '300px' }}>
                    <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: '13px' }}></i>
                    <input
                        type="text"
                        placeholder="Search POs, Vendors..."
                        className="prof-search"
                        style={{ width: '100%', paddingLeft: '35px' }}
                        value={poSearch}
                        onChange={(e) => setPoSearch(e.target.value)}
                    />
                </div>
            </div>
            <div className="table-responsive">
                <table className="prof-table main-table level-1-table">
                    <thead>
                        <tr className="sortable-header">
                            <th style={{ width: '40px' }}></th>
                            <th onClick={() => handlePoSort('railway')} style={{ cursor: 'pointer' }}>Rly {renderSortIcon('railway')}</th>
                            <th onClick={() => handlePoSort('poNo')} style={{ cursor: 'pointer' }}>PO No. {renderSortIcon('poNo')}</th>
                            <th onClick={() => handlePoSort('poDate')} style={{ cursor: 'pointer' }}>PO Date {renderSortIcon('poDate')}</th>
                            <th onClick={() => handlePoSort('vendor')} style={{ cursor: 'pointer' }} className="col-vendor">Vendor {renderSortIcon('vendor')}</th>
                            <th onClick={() => handlePoSort('inspectionRegion')} style={{ cursor: 'pointer' }}>Region {renderSortIcon('inspectionRegion')}</th>
                            <th className="text-right" onClick={() => handlePoSort('poQty')} style={{ cursor: 'pointer' }}>PO Qty {renderSortIcon('poQty')}</th>
                            <th className="text-right" onClick={() => handlePoSort('finalQuantityAcceptedByRites')} style={{ cursor: 'pointer' }}>Acc Qty {renderSortIcon('finalQuantityAcceptedByRites')}</th>
                            <th className="text-right" onClick={() => handlePoSort('balancePoQty')} style={{ cursor: 'pointer' }}>Bal Qty {renderSortIcon('balancePoQty')}</th>
                            <th className="text-right" onClick={() => handlePoSort('rawMaterialRejectionPercentage')} style={{ cursor: 'pointer' }}>RM % {renderSortIcon('rawMaterialRejectionPercentage')}</th>
                            <th className="text-right" onClick={() => handlePoSort('processInspectionRejectionPercentage')} style={{ cursor: 'pointer' }}>Proc % {renderSortIcon('processInspectionRejectionPercentage')}</th>
                            <th className="text-right" onClick={() => handlePoSort('finalInspectionRejectionPercentage')} style={{ cursor: 'pointer' }}>Final % {renderSortIcon('finalInspectionRejectionPercentage')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {paginatedData.map((po, index) => (
                            <Level1Row
                                key={po.poNo || po.id}
                                po={po}
                                index={(page * rowsPerPage) + index}
                                expandedPo={expandedPo} togglePo={togglePo}
                                expandedSerial={expandedSerial} toggleSerial={toggleSerial}
                                expandedCall={expandedCall} toggleCall={toggleCall}
                            />
                        ))}
                    </tbody>
                </table>
            </div>
            <Pagination
                currentPage={page} totalPages={Math.ceil(count / rowsPerPage)}
                start={page * rowsPerPage} end={Math.min((page + 1) * rowsPerPage, count)}
                totalCount={count} onPageChange={handleChangePage}
                rows={rowsPerPage} onRowsChange={handleChangeRowsPerPage}
            />
        </div>
    );

    const poGraph = <DashboardGraph liveData={reportData} />;
    const kpiGrid = null;

    // Helper to filter data by single zone
    const filterDataByZone = React.useCallback((data, keyFallback = ['rly', 'Rly', 'railway']) => {
        if (!data || !isZoneFiltered) return data;
        return data.filter(item => {
            const zoneVal = keyFallback.map(k => item[k]).find(v => !!v);
            return zoneVal === selectedZone;
        });
    }, [isZoneFiltered, selectedZone]);

    const filteredMprData = React.useMemo(() => filterDataByZone(mprData), [mprData, filterDataByZone]);
    
    // MAU Data filtered by RIO instead of Zone
    const filteredMauData = React.useMemo(() => {
        if (!mauData) return [];
        if (selectedRio && selectedRio.toLowerCase() !== 'all') {
            return mauData.filter(item => item.rio === selectedRio);
        }
        return mauData;
    }, [mauData, selectedRio]);

    const filteredMpiaData = React.useMemo(() => filterDataByZone(mpiaData, ['rly', 'railway', 'plantName', 'zone']), [mpiaData, filterDataByZone]);
    const filteredLwclData = React.useMemo(() => filterDataByZone(lwclData), [lwclData, filterDataByZone]);
    
    // Performance Data filtered by RIO instead of Zone
    const filteredPerfData = React.useMemo(() => {
        if (!perfData) return [];
        if (selectedRio && selectedRio.toLowerCase() !== 'all') {
            return perfData.filter(item => item.rio === selectedRio);
        }
        return perfData;
    }, [perfData, selectedRio]);

    // Sidebar items for non-Rites-Admin roles (Railway Board, Zonal Railway, SBU Head "RB View").
    // `children` = Reports submenu: entries with `report` open a report, entries with `tab` switch tab.
    const rbNavItems = [
        { tab: 'summary', icon: 'fa-chart-pie', label: 'Dashboard' },
        { tab: 'quality', icon: 'fa-shield-halved', label: selectedProduct === 'ERC' ? 'Process Inspection Quality Dashboard' : 'Quality' },
        { tab: 'lifecycle', icon: 'fa-file-contract', label: 'PO Lifecycle' },
        {
            tab: 'reports', icon: 'fa-file-lines', label: 'Reports',
            children: [
                { report: 'mpr', label: 'PO Wise Monthly Progress Report' },
                { report: 'mau', label: 'Monthly Analysis of Units - Final Inspection' },
                selectedProduct === 'Sleeper' && { report: 'mau_process', label: 'Monthly Analysis of Units - Process Inspection' },
                selectedProduct === 'Rail Pad' && { report: 'mau_process', label: 'Monthly Analysis of Process Inspection' },
                { report: 'lwcl', label: 'Lot Wise Closed Loop' },
                !isRailwayBoard && { report: 'swp', label: 'Shift Wise Production Report' },
                selectedProduct === 'Rail Pad' && { report: 'qrp', label: 'Quality of Rubber Pad Report' },
                (selectedProduct === 'ERC' || selectedProduct === 'Rail Pad') && { report: selectedProduct === 'ERC' ? 'mpia' : 'vwpqr', label: 'Vendor Wise Process Quality Report' },
                selectedProduct === 'ERC' && { report: 'pwmr', label: 'PO Wise Quality Report' },
                selectedProduct === 'ERC' && { report: 'rmstatus', label: 'Raw Material Status Report' },
                selectedProduct === 'Sleeper' && { report: 'sqr', label: 'Quality of PSC Sleepers Report' },
                selectedProduct === 'Sleeper' && { report: 'vdb', label: 'Vendor wise Monthly Defect Breakup' },
                { tab: 'performance', label: 'Performance' },
                { report: 'ic_annexures', label: 'Download IC & Annexures' },
            ].filter(Boolean),
        },
        { tab: 'monthly-report', icon: 'fa-calendar-days', label: 'Monthly Report' },
        { tab: 'production-status', icon: 'fa-industry', label: 'Production Status' },
        selectedProduct === 'ERC' && { tab: 'sqc', icon: 'fa-chart-line', label: 'SQC Analysis' },
        { tab: 'scada', icon: 'fa-desktop', label: 'Scada Monitor' },
        { tab: 'feedback', icon: 'fa-comment-dots', label: 'Feedback' },
        { tab: 'rejection-scrap', icon: 'fa-trash-can-arrow-up', label: 'Rejection & Disposal' },
        { tab: 'org-structure', icon: 'fa-address-book', label: 'Contact Details' },
        { tab: 'udm', icon: 'fa-triangle-exclamation', label: 'UDM Rejections' },
        { tab: 'active-login', icon: 'fa-id-card', label: 'Active Login' },
        { tab: 'passive-login', icon: 'fa-user-clock', label: 'Passive Login' },
        selectedProduct === 'Sleeper' && { tab: 'sleeper-anomaly', icon: 'fa-microchip', label: 'AI Engine' },
    ].filter(Boolean).filter(item => !HIDDEN_RB_TABS.has(item.tab));

    // Embedded mode (SBU Head "RB View"): the host page renders this menu in its own sidebar.
    // Report the live menu + current selection to the host, and apply menu clicks sent from it.
    const rbNavKey = JSON.stringify(rbNavItems);
    useEffect(() => {
        if (embedded && typeof onNavStateChange === 'function') {
            onNavStateChange({ items: JSON.parse(rbNavKey), activeTab: activeMainCard, activeReport });
        }
    }, [embedded, onNavStateChange, rbNavKey, activeMainCard, activeReport]);
    useEffect(() => {
        if (!embedded || !navRequest) return;
        if (navRequest.report) handleReportLink(navRequest.report);
        else if (navRequest.tab) handleSwitchTab(navRequest.tab);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per request (seq), not on handler identity
    }, [embedded, navRequest]);

    return (
        <div className={`prof-dashboard-wrapper ${isSidebarCollapsed ? 'sidebar-collapsed' : ''} ${embedded ? 'rb-embedded' : ''}`}>
            <div className="prof-layout-container">
                {!embedded && (<>
                {!isSidebarCollapsed && (
                    <div className="rb-mobile-backdrop" onClick={() => setIsSidebarCollapsed(true)} />
                )}
                <button
                    className="rb-mobile-menu-btn"
                    onClick={() => setIsSidebarCollapsed(false)}
                    aria-label="Open menu"
                >
                    <i className="fa-solid fa-bars"></i>
                </button>
                {/* SIDEBAR */}
                <nav id="prof-sidebar" className={isSidebarCollapsed ? 'collapsed' : ''} onClick={handleSidebarNavClick}>
                    <div className="sidebar-top-action" style={{ padding: '30px 14px 10px', display: 'flex', justifyContent: isSidebarCollapsed ? 'center' : 'flex-end' }}>
                        <button className="sidebar-toggle-btn-small" onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}>
                            <i className={`fa-solid ${isSidebarCollapsed ? 'fa-bars' : 'fa-bars-staggered'}`}></i>
                        </button>
                    </div>
                    <div style={{ padding: '0 0 20px', flex: 1, overflowY: 'auto' }}>
                        {isRitesAdmin ? (
                            <>
                                <div className={`nav-item ${['summary', 'quality', 'lifecycle', 'performance', 'reports', 'monthly-report', 'production-status', 'sqc', 'scada', 'feedback', 'udm', 'active-login', 'passive-login', 'rejection-scrap', 'org-structure'].includes(activeMainCard) ? 'active' : ''}`} onClick={() => {
                                    setIsRailwayNavOpen(!isRailwayNavOpen);
                                    if (!isRailwayNavOpen) setIsCmDropdownOpen(false);
                                }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                                        <div><i className="fa-solid fa-train"></i> {!isSidebarCollapsed && <span>Railway Dashboard</span>}</div>
                                        {!isSidebarCollapsed && <i className={`fa-solid fa-chevron-${isRailwayNavOpen ? 'up' : 'down'}`} style={{ fontSize: '12px' }}></i>}
                                    </div>
                                </div>

                                {isRailwayNavOpen && !isSidebarCollapsed && (
                                    <div className="report-submenu open">
                                        <div className={`report-link ${activeMainCard === 'summary' ? 'active' : ''}`} onClick={() => handleSwitchTab('summary')} style={{ fontSize: '15px' }}>
                                            <i className="fa-solid fa-chart-pie" style={{ marginRight: '8px' }}></i>Dashboard
                                        </div>
                                        <div className={`report-link ${activeMainCard === 'quality' ? 'active' : ''}`} onClick={() => handleSwitchTab('quality')} style={{ fontSize: '15px' }}>
                                            <i className="fa-solid fa-shield-halved" style={{ marginRight: '8px' }}></i>{selectedProduct === 'ERC' ? 'Process Inspection Quality Dashboard' : 'Quality'}
                                        </div>
                                        <div className={`report-link ${activeMainCard === 'lifecycle' ? 'active' : ''}`} onClick={() => handleSwitchTab('lifecycle')} style={{ fontSize: '15px' }}>
                                            <i className="fa-solid fa-file-contract" style={{ marginRight: '8px' }}></i>PO Lifecycle
                                        </div>

                                        <div className={`report-link ${activeMainCard === 'reports' ? 'active' : ''}`} onClick={() => handleSwitchTab('reports')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '15px' }}>
                                            <div><i className="fa-solid fa-file-lines" style={{ marginRight: '8px' }}></i>Reports</div>
                                            <i className={`fa-solid fa-chevron-${reportSubmenuOpen ? 'up' : 'down'}`} style={{ fontSize: '10px', opacity: 0.6 }}></i>
                                        </div>

                                        {reportSubmenuOpen && (
                                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                <div className={`report-link ${activeReport === 'mpr' && activeMainCard === 'reports' ? 'active' : ''}`} onClick={() => handleReportLink('mpr')} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}>PO Wise Monthly Progress Report</div>
                                                <div className={`report-link ${activeReport === 'mau' && activeMainCard === 'reports' ? 'active' : ''}`} onClick={() => handleReportLink('mau')} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}>Monthly Analysis of Units - Final Inspection</div>
                                                {(selectedProduct === 'Sleeper' || selectedProduct === 'Rail Pad') && (
                                                    <div className={`report-link ${activeReport === 'mau_process' && activeMainCard === 'reports' ? 'active' : ''}`} onClick={() => handleReportLink('mau_process')} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}>{selectedProduct === 'Rail Pad' ? 'Monthly Analysis of Process Inspection' : 'Monthly Analysis of Units - Process Inspection'}</div>
                                                )}
                                                <div className={`report-link ${activeReport === 'lwcl' && activeMainCard === 'reports' ? 'active' : ''}`} onClick={() => handleReportLink('lwcl')} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}>Lot Wise Closed Loop</div>
                                                <div className={`report-link ${activeReport === 'swp' && activeMainCard === 'reports' ? 'active' : ''}`} onClick={() => handleReportLink('swp')} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}>Shift Wise Production Report</div>
                                                {selectedProduct === 'Rail Pad' && (
                                                    <div className={`report-link ${activeReport === 'qrp' && activeMainCard === 'reports' ? 'active' : ''}`} onClick={() => handleReportLink('qrp')} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}>Quality of Rubber Pad Report</div>
                                                )}
                                                {(selectedProduct === 'ERC' || selectedProduct === 'Rail Pad') && (
                                                    <div className={`report-link ${activeReport === (selectedProduct === 'ERC' ? 'mpia' : 'vwpqr') && activeMainCard === 'reports' ? 'active' : ''}`} onClick={() => handleReportLink(selectedProduct === 'ERC' ? 'mpia' : 'vwpqr')} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}>Vendor Wise Process Quality Report</div>
                                                )}
                                                {selectedProduct === 'ERC' && (
                                                    <div className={`report-link ${activeReport === 'pwmr' && activeMainCard === 'reports' ? 'active' : ''}`} onClick={() => handleReportLink('pwmr')} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}>PO Wise Quality Report</div>
                                                )}
                                                {selectedProduct === 'ERC' && (
                                                    <div className={`report-link ${activeReport === 'rmstatus' && activeMainCard === 'reports' ? 'active' : ''}`} onClick={() => handleReportLink('rmstatus')} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}>Raw Material Status Report</div>
                                                )}
                                                {selectedProduct === 'Sleeper' && (
                                                    <>
                                                    <div className={`report-link ${activeReport === 'sqr' && activeMainCard === 'reports' ? 'active' : ''}`} onClick={() => handleReportLink('sqr')} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}>Quality of PSC Sleepers Report</div>
                                                    <div className={`report-link ${activeReport === 'vdb' && activeMainCard === 'reports' ? 'active' : ''}`} onClick={() => handleReportLink('vdb')} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}>Vendor wise Monthly Defect Breakup</div>
                                                    </>
                                                )}
                                                <div className={`report-link ${activeMainCard === 'performance' ? 'active' : ''}`} onClick={() => handleSwitchTab('performance')} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}>Performance</div>
                                                <div className={`report-link ${activeReport === 'ic_annexures' && activeMainCard === 'reports' ? 'active' : ''}`} onClick={() => handleReportLink('ic_annexures')} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}>Download IC & Annexures</div>
                                            </div>
                                        )}

                                        {(selectedProduct === 'ERC' || selectedProduct === 'Sleeper' || selectedProduct === 'Rail Pad') && (
                                            <div className={`report-link ${activeMainCard === 'monthly-report' ? 'active' : ''}`} onClick={() => handleSwitchTab('monthly-report')} style={{ fontSize: '15px' }}>
                                                <i className="fa-solid fa-calendar-days" style={{ marginRight: '8px' }}></i>Monthly Report
                                            </div>
                                        )}

                                        {!HIDDEN_RB_TABS.has('production-status') && (
                                        <div className={`report-link ${activeMainCard === 'production-status' ? 'active' : ''}`} onClick={() => handleSwitchTab('production-status')} style={{ fontSize: '15px' }}>
                                            <i className="fa-solid fa-industry" style={{ marginRight: '8px' }}></i>Production Status
                                        </div>
                                        )}

                                        {selectedProduct === 'ERC' && (
                                            <div className={`report-link ${activeMainCard === 'sqc' ? 'active' : ''}`} onClick={() => handleSwitchTab('sqc')} style={{ fontSize: '15px' }}>
                                                <i className="fa-solid fa-chart-line" style={{ marginRight: '8px' }}></i>SQC Analysis
                                            </div>
                                        )}
                                        <div className={`report-link ${activeMainCard === 'scada' ? 'active' : ''}`} onClick={() => handleSwitchTab('scada')} style={{ fontSize: '15px' }}>
                                            <i className="fa-solid fa-desktop" style={{ marginRight: '8px' }}></i>Scada Monitor
                                        </div>
                                        <div className={`report-link ${activeMainCard === 'feedback' ? 'active' : ''}`} onClick={() => handleSwitchTab('feedback')} style={{ fontSize: '15px' }}>
                                            <i className="fa-solid fa-comment-dots" style={{ marginRight: '8px' }}></i>Feedback
                                        </div>
                                        {!HIDDEN_RB_TABS.has('rejection-scrap') && (
                                        <div className={`report-link ${activeMainCard === 'rejection-scrap' ? 'active' : ''}`} onClick={() => handleSwitchTab('rejection-scrap')} style={{ fontSize: '15px' }}>
                                            <i className="fa-solid fa-trash-can-arrow-up" style={{ marginRight: '8px' }}></i>Rejection &amp; Disposal
                                        </div>
                                        )}
                                        <div className={`report-link ${activeMainCard === 'org-structure' ? 'active' : ''}`} onClick={() => handleSwitchTab('org-structure')} style={{ fontSize: '15px' }}>
                                            <i className="fa-solid fa-address-book" style={{ marginRight: '8px' }}></i>Contact Details
                                        </div>
                                        {!HIDDEN_RB_TABS.has('udm') && (
                                        <div className={`report-link ${activeMainCard === 'udm' ? 'active' : ''}`} onClick={() => handleSwitchTab('udm')} style={{ fontSize: '15px' }}>
                                            <i className="fa-solid fa-triangle-exclamation" style={{ marginRight: '8px' }}></i>UDM Rejections
                                        </div>
                                        )}
                                        {!HIDDEN_RB_TABS.has('active-login') && (
                                        <div className={`report-link ${activeMainCard === 'active-login' ? 'active' : ''}`} onClick={() => handleSwitchTab('active-login')} style={{ fontSize: '15px' }}>
                                            <i className="fa-solid fa-id-card" style={{ marginRight: '8px' }}></i>Active Login
                                        </div>
                                        )}
                                        <div className={`report-link ${activeMainCard === 'passive-login' ? 'active' : ''}`} onClick={() => handleSwitchTab('passive-login')} style={{ fontSize: '15px' }}>
                                            <i className="fa-solid fa-user-clock" style={{ marginRight: '8px' }}></i>Passive Login
                                        </div>
                                    </div>
                                )}
                                <div className={`nav-item ${activeMainCard === 'cm-module' ? 'active' : ''}`} onClick={() => {
                                    setIsCmDropdownOpen(!isCmDropdownOpen);
                                    if (!isCmDropdownOpen) setIsRailwayNavOpen(false);
                                }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                                        <div><i className="fa-solid fa-users-gear"></i> {!isSidebarCollapsed && <span>Controlling Manager</span>}</div>
                                        {!isSidebarCollapsed && <i className={`fa-solid fa-chevron-${isCmDropdownOpen ? 'up' : 'down'}`} style={{ fontSize: '12px' }}></i>}
                                    </div>
                                </div>
                                {isCmDropdownOpen && !isSidebarCollapsed && (
                                    <div className="report-submenu open">
                                        {/* Dashboard */}
                                        <div className={`report-link ${activeMainCard === 'cm-module' && cmActiveTab === 'Dashboard' ? 'active' : ''}`} onClick={() => { setActiveMainCard('cm-module'); setCmActiveTab('Dashboard'); setCmCallMenuOpen(false); setCmIeMenuOpen(false); setCmReportsMenuOpen(false); }} style={{ fontSize: '15px' }}><i className="fa-solid fa-chart-pie" style={{ marginRight: '8px' }}></i>Dashboard</div>

                                        {/* Call Monitoring */}
                                        <div className={`report-link ${activeMainCard === 'cm-module' && cmActiveTab === 'Call Monitoring' ? 'active' : ''}`}
                                            onClick={() => { setActiveMainCard('cm-module'); setCmActiveTab('Call Monitoring'); setCmActiveCallFilter('all'); setCmCallMenuOpen(!cmCallMenuOpen); setCmIeMenuOpen(false); setCmReportsMenuOpen(false); }}
                                            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '15px' }}>
                                            <div><i className="fa-solid fa-phone" style={{ marginRight: '8px' }}></i>Call Monitoring</div>
                                            <i className={`fa-solid fa-chevron-${cmCallMenuOpen ? 'up' : 'down'}`} style={{ fontSize: '10px', opacity: 0.6 }}></i>
                                        </div>
                                        {cmCallMenuOpen && (
                                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                <div className={`report-link ${activeMainCard === 'cm-module' && cmActiveTab === 'Call Monitoring' && cmActiveCallFilter === 'all' ? 'active' : ''}`} onClick={() => { setActiveMainCard('cm-module'); setCmActiveTab('Call Monitoring'); setCmActiveCallFilter('all'); }} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}><i className="fa-solid fa-phone" style={{ marginRight: '6px' }}></i>All Calls</div>
                                                <div className={`report-link ${activeMainCard === 'cm-module' && cmActiveTab === 'Call Monitoring' && cmActiveCallFilter === 'pending' ? 'active' : ''}`} onClick={() => { setActiveMainCard('cm-module'); setCmActiveTab('Call Monitoring'); setCmActiveCallFilter('pending'); }} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}><i className="fa-solid fa-hourglass-half" style={{ marginRight: '6px' }}></i>Pending Calls</div>
                                                <div className={`report-link ${activeMainCard === 'cm-module' && cmActiveTab === 'Call Monitoring' && cmActiveCallFilter === 'under_inspection' ? 'active' : ''}`} onClick={() => { setActiveMainCard('cm-module'); setCmActiveTab('Call Monitoring'); setCmActiveCallFilter('under_inspection'); }} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}><i className="fa-solid fa-sliders" style={{ marginRight: '6px' }}></i>Under Inspection Calls</div>
                                                <div className={`report-link ${activeMainCard === 'cm-module' && cmActiveTab === 'Call Monitoring' && cmActiveCallFilter === 'ic_pending' ? 'active' : ''}`} onClick={() => { setActiveMainCard('cm-module'); setCmActiveTab('Call Monitoring'); setCmActiveCallFilter('ic_pending'); }} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}><i className="fa-solid fa-file-invoice" style={{ marginRight: '6px' }}></i>IC Issuance Pending</div>
                                                <div className={`report-link ${activeMainCard === 'cm-module' && cmActiveTab === 'Call Monitoring' && cmActiveCallFilter === 'completed' ? 'active' : ''}`} onClick={() => { setActiveMainCard('cm-module'); setCmActiveTab('Call Monitoring'); setCmActiveCallFilter('completed'); }} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}><i className="fa-solid fa-circle-check" style={{ marginRight: '6px' }}></i>Completed Calls</div>
                                                <div className={`report-link ${activeMainCard === 'cm-module' && cmActiveTab === 'Call Monitoring' && cmActiveCallFilter === 'overdue' ? 'active' : ''}`} onClick={() => { setActiveMainCard('cm-module'); setCmActiveTab('Call Monitoring'); setCmActiveCallFilter('overdue'); }} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}><i className="fa-solid fa-triangle-exclamation" style={{ marginRight: '6px' }}></i>Overdue Calls</div>
                                            </div>
                                        )}

                                        {/* RB View — all Railway Board sections (same menu as SBU Head RB View) */}
                                        <div className={`report-link ${activeMainCard !== 'cm-module' && isRbViewOpen ? 'active' : ''}`}
                                            onClick={() => { setIsRbViewOpen(!isRbViewOpen); setCmCallMenuOpen(false); setCmIeMenuOpen(false); setCmReportsMenuOpen(false); }}
                                            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '15px' }}>
                                            <div><i className="fa-solid fa-train" style={{ marginRight: '8px' }}></i>RB View</div>
                                            <i className={`fa-solid fa-chevron-${isRbViewOpen ? 'up' : 'down'}`} style={{ fontSize: '10px', opacity: 0.6 }}></i>
                                        </div>
                                        {isRbViewOpen && (
                                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                {rbNavItems.map((item) => (
                                                    <React.Fragment key={item.tab}>
                                                        <div className={`report-link ${activeMainCard === item.tab ? 'active' : ''}`} onClick={() => handleSwitchTab(item.tab)}
                                                            style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                            <div><i className={`fa-solid ${item.icon}`} style={{ marginRight: '6px' }}></i>{item.label}</div>
                                                            {item.children && <i className={`fa-solid fa-chevron-${reportSubmenuOpen ? 'up' : 'down'}`} style={{ fontSize: '10px', opacity: 0.6 }}></i>}
                                                        </div>
                                                        {item.children && reportSubmenuOpen && item.children.map((ch) => ch.tab ? (
                                                            <div key={ch.tab} className={`report-link ${activeMainCard === ch.tab ? 'active' : ''}`} onClick={() => handleSwitchTab(ch.tab)} style={{ padding: '5px 8px', paddingLeft: '46px', fontSize: '13px' }}>{ch.label}</div>
                                                        ) : (
                                                            <div key={ch.report} className={`report-link ${activeReport === ch.report && activeMainCard === 'reports' ? 'active' : ''}`} onClick={() => handleReportLink(ch.report)} style={{ padding: '5px 8px', paddingLeft: '46px', fontSize: '13px' }}>{ch.label}</div>
                                                        ))}
                                                    </React.Fragment>
                                                ))}
                                            </div>
                                        )}

                                        {/* IE Monitoring */}
                                        <div className={`report-link ${activeMainCard === 'cm-module' && ['IE wise Call Status', 'IE Performance Monitoring'].includes(cmActiveTab) ? 'active' : ''}`}
                                            onClick={() => { setActiveMainCard('cm-module'); setCmActiveTab('IE wise Call Status'); setCmIeMenuOpen(!cmIeMenuOpen); setCmCallMenuOpen(false); setCmReportsMenuOpen(false); }}
                                            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '15px' }}>
                                            <div><i className="fa-solid fa-users-viewfinder" style={{ marginRight: '8px' }}></i>IE Monitoring</div>
                                            <i className={`fa-solid fa-chevron-${cmIeMenuOpen ? 'up' : 'down'}`} style={{ fontSize: '10px', opacity: 0.6 }}></i>
                                        </div>
                                        {cmIeMenuOpen && (
                                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                <div className={`report-link ${activeMainCard === 'cm-module' && cmActiveTab === 'IE wise Call Status' ? 'active' : ''}`} onClick={() => { setActiveMainCard('cm-module'); setCmActiveTab('IE wise Call Status'); }} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}><i className="fa-solid fa-map-pin" style={{ marginRight: '6px' }}></i>IE wise Call Status</div>
                                                <div className={`report-link ${activeMainCard === 'cm-module' && cmActiveTab === 'IE Performance Monitoring' ? 'active' : ''}`} onClick={() => { setActiveMainCard('cm-module'); setCmActiveTab('IE Performance Monitoring'); }} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}><i className="fa-solid fa-trophy" style={{ marginRight: '6px' }}></i>IE Performance Monitoring</div>
                                            </div>
                                        )}

                                        <div className={`report-link ${activeMainCard === 'cm-module' && ['Mandays Calculation', 'Billing Sheet'].includes(cmActiveTab) ? 'active' : ''}`}
                                            onClick={() => { setActiveMainCard('cm-module'); setCmActiveTab('Mandays Calculation'); setCmReportsMenuOpen(!cmReportsMenuOpen); setCmCallMenuOpen(false); setCmIeMenuOpen(false); }}
                                            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '15px' }}>
                                            <div><i className="fa-solid fa-download" style={{ marginRight: '8px' }}></i>Reports</div>
                                            <i className={`fa-solid fa-chevron-${cmReportsMenuOpen ? 'up' : 'down'}`} style={{ fontSize: '10px', opacity: 0.6 }}></i>
                                        </div>
                                        {cmReportsMenuOpen && (
                                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                <div className={`report-link ${activeMainCard === 'cm-module' && cmActiveTab === 'Mandays Calculation' ? 'active' : ''}`} onClick={() => { setActiveMainCard('cm-module'); setCmActiveTab('Mandays Calculation'); }} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}>
                                                    <i className="fa-solid fa-calculator" style={{ marginRight: '6px' }}></i>Process Inspection Mandays Calculation
                                                </div>
                                                <div className={`report-link ${activeMainCard === 'cm-module' && cmActiveTab === 'Billing Sheet' ? 'active' : ''}`} onClick={() => { setActiveMainCard('cm-module'); setCmActiveTab('Billing Sheet'); }} style={{ padding: '6px 8px', paddingLeft: '28px', fontSize: '14px' }}>
                                                    <i className="fa-solid fa-file-invoice-dollar" style={{ marginRight: '6px' }}></i>Billing Sheet
                                                </div>
                                            </div>
                                        )}
                                        {/* Moved to Super Admin (Admin module → IC Date Change)
                                        <div className={`report-link ${activeMainCard === 'manage-ic-dates' ? 'active' : ''}`} onClick={() => { setActiveMainCard('manage-ic-dates'); setCmCallMenuOpen(false); setCmIeMenuOpen(false); setCmReportsMenuOpen(false); }} style={{ fontSize: '15px' }}><i className="fa-solid fa-calendar-days" style={{ marginRight: '8px' }}></i>Manage IC Dates</div>
                                        */}
                                        <div className={`report-link ${activeMainCard === 'cm-module' && cmActiveTab === 'Notification & Approval' ? 'active' : ''}`} onClick={() => { setActiveMainCard('cm-module'); setCmActiveTab('Notification & Approval'); setCmCallMenuOpen(false); setCmIeMenuOpen(false); setCmReportsMenuOpen(false); }} style={{ fontSize: '15px' }}><i className="fa-solid fa-key" style={{ marginRight: '8px' }}></i>Notification & Approval</div>
                                        {/* Moved to Super Admin (Admin module → Inspection Certificates)
                                        <div className={`report-link ${activeMainCard === 'cm-module' && cmActiveTab === 'Inspection Certificates' ? 'active' : ''}`} onClick={() => { setActiveMainCard('cm-module'); setCmActiveTab('Inspection Certificates'); setCmCallMenuOpen(false); setCmIeMenuOpen(false); setCmReportsMenuOpen(false); }} style={{ fontSize: '15px' }}><i className="fa-solid fa-file-shield" style={{ marginRight: '8px' }}></i>Inspection Certificates</div>
                                        */}
                                    </div>
                                )}
                            </>
                        ) : (
                            <>
                                <div className="nav-label">Navigation</div>
                                {/* Rendered from rbNavItems (single source; also drives SBU Head "RB View" submenu) */}
                                {rbNavItems.map((item) => item.children ? (
                                    <React.Fragment key={item.tab}>
                                        <div className={`nav-item ${activeMainCard === item.tab ? 'active' : ''}`} onClick={() => handleSwitchTab(item.tab)}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                                                <div><i className={`fa-solid ${item.icon}`}></i> {!isSidebarCollapsed && <span>{item.label}</span>}</div>
                                                {!isSidebarCollapsed && <i className={`fa-solid fa-chevron-${reportSubmenuOpen ? 'up' : 'down'}`} style={{ fontSize: '12px' }}></i>}
                                            </div>
                                        </div>
                                        {reportSubmenuOpen && !isSidebarCollapsed && (
                                            <div className="report-submenu open">
                                                {item.children.map((ch) => ch.tab ? (
                                                    <div key={ch.tab} className={`report-link ${activeMainCard === ch.tab ? 'active' : ''}`} onClick={() => handleSwitchTab(ch.tab)}>{ch.label}</div>
                                                ) : (
                                                    <div key={ch.report} className={`report-link ${activeReport === ch.report && activeMainCard === 'reports' ? 'active' : ''}`} onClick={() => handleReportLink(ch.report)}>{ch.label}</div>
                                                ))}
                                            </div>
                                        )}
                                    </React.Fragment>
                                ) : (
                                    <div key={item.tab} className={`nav-item ${activeMainCard === item.tab ? 'active' : ''}`} onClick={() => handleSwitchTab(item.tab)}>
                                        <i className={`fa-solid ${item.icon}`}></i> {!isSidebarCollapsed && <span>{item.label}</span>}
                                    </div>
                                ))}
                            </>
                        )}

                        {/* Rites Admin menu: AI Engine for Sleeper (other roles get it from rbNavItems above) */}
                        {isRitesAdmin && selectedProduct === 'Sleeper' && (
                            <div className={`nav-item ${activeMainCard === 'sleeper-anomaly' ? 'active' : ''}`} onClick={() => handleSwitchTab('sleeper-anomaly')}>
                                <i className="fa-solid fa-microchip"></i> {!isSidebarCollapsed && <span>AI Engine</span>}
                            </div>
                        )}
                    </div>
                </nav>
                </>)}

                {/* MAIN */}
                <div id="prof-main" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {/* GLOBAL PRODUCT SELECTION - Above everything */}
                    {activeMainCard === 'manage-ic-dates' ? null : activeMainCard !== 'cm-module' && activeMainCard !== 'udm' && activeMainCard !== 'active-login' && activeMainCard !== 'passive-login' ? (
                        <div className="sub-tabs rb-glass-bar" style={{ padding: '0 24px', marginTop: '24px', marginBottom: '4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', gap: '8px' }}>
                                <button className={`sub-tab-btn ${selectedProduct === 'ERC' ? 'active' : ''}`} onClick={() => setSelectedProduct('ERC')}>ERC</button>
                                <button className={`sub-tab-btn ${selectedProduct === 'Sleeper' ? 'active' : ''}`} onClick={() => {
                                    setSelectedProduct('Sleeper');
                                    if (activeReport === 'mpia') setActiveReport('mpr');
                                }}>Sleeper</button>
                                <button className={`sub-tab-btn ${selectedProduct === 'Rail Pad' ? 'active' : ''}`} onClick={() => setSelectedProduct('Rail Pad')}>Rail Pad</button>
                            </div>
                            
                            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                                {activeMainCard !== 'org-structure' && (
                                    <button
                                        className="rb-btn rb-btn-refresh"
                                        onClick={handleDataRefresh}
                                        style={{ 
                                            padding: '6px 12px', 
                                            backgroundColor: '#10b981', 
                                            color: 'white', 
                                            border: 'none', 
                                            borderRadius: '6px', 
                                            cursor: 'pointer',
                                            display: activeMainCard === 'org-structure' ? 'none' : 'flex',
                                            alignItems: 'center',
                                            gap: '6px',
                                            fontSize: '13px',
                                            fontWeight: '500',
                                            boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                                        }}
                                        title="Refresh dashboard data"
                                    >
                                        <i className="fa-solid fa-arrows-rotate"></i> Refresh Data
                                    </button>
                                )}
                                {/* Monthly Report has its own report PDF / Excel: no screen-capture PDF there */}
                                {activeMainCard !== 'monthly-report' && <button
                                    className="rb-btn rb-btn-pdf"
                                    onClick={handleDownloadDashboardPdf}
                                    disabled={isExportingPdf}
                                    style={{ 
                                        padding: '6px 14px', 
                                        backgroundColor: '#1e40af', 
                                        color: 'white', 
                                        border: 'none', 
                                        borderRadius: '6px', 
                                        cursor: isExportingPdf ? 'not-allowed' : 'pointer',
                                        display: activeMainCard === 'org-structure' ? 'none' : 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        fontSize: '13px',
                                        fontWeight: '600',
                                        boxShadow: '0 2px 4px rgba(0,0,0,0.15)',
                                        opacity: isExportingPdf ? 0.75 : 1,
                                        transition: 'all 0.2s ease'
                                    }}
                                    title="Download complete dashboard screen as PDF"
                                >
                                    <i className={isExportingPdf ? "fa-solid fa-spinner fa-spin" : "fa-solid fa-file-pdf"}></i>
                                    {isExportingPdf ? "Generating PDF..." : "Download PDF"}
                                </button>}
                            </div>
                        </div>
                    ) : activeMainCard !== 'udm' && activeMainCard !== 'active-login' && activeMainCard !== 'monthly-report'
                        // Call Monitoring has its own list PDF ("Download PDF" in the calls table): no screen-capture PDF here
                        && !(activeMainCard === 'cm-module' && cmActiveTab === 'Call Monitoring') && (
                        <div className="sub-tabs" style={{ padding: '0 24px', marginTop: '16px', marginBottom: '4px', display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
                            <button
                                onClick={handleDownloadDashboardPdf}
                                disabled={isExportingPdf}
                                style={{
                                    padding: '6px 14px',
                                    backgroundColor: '#1e40af',
                                    color: 'white',
                                    border: 'none',
                                    borderRadius: '6px',
                                    cursor: isExportingPdf ? 'not-allowed' : 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    fontSize: '13px',
                                    fontWeight: '600',
                                    boxShadow: '0 2px 4px rgba(0,0,0,0.15)',
                                    opacity: isExportingPdf ? 0.75 : 1,
                                    transition: 'all 0.2s ease'
                                }}
                                title="Download complete dashboard screen as PDF"
                            >
                                <i className={isExportingPdf ? "fa-solid fa-spinner fa-spin" : "fa-solid fa-file-pdf"}></i>
                                {isExportingPdf ? "Generating PDF..." : "Download PDF"}
                            </button>
                        </div>
                    )}

                    {/* TOPBAR / FILTERS - Hidden on Dashboard (summary), Quality, Lifecycle, Feedback, Scada Monitor, SQC tabs, and ERC/Sleeper SWP Reports, and Lot Wise Closed Loop Reports, and IC Annexures */}
                    {activeMainCard !== 'manage-ic-dates' && activeMainCard !== 'cm-module' && activeMainCard !== 'active-login' && activeMainCard !== 'summary' && activeMainCard !== 'quality' && activeMainCard !== 'lifecycle' && activeMainCard !== 'feedback' && activeMainCard !== 'udm' && activeMainCard !== 'scada' && activeMainCard !== 'sqc' && activeMainCard !== 'sleeper-anomaly' && activeMainCard !== 'rejection-scrap' && activeMainCard !== 'org-structure' && activeMainCard !== 'monthly-report' && activeMainCard !== 'production-status' && !(activeMainCard === 'reports' && activeReport === 'swp' && (selectedProduct === 'ERC' || selectedProduct === 'Sleeper')) && !(activeMainCard === 'reports' && activeReport === 'lwcl') && !(activeMainCard === 'reports' && activeReport === 'ic_annexures') && !(activeMainCard === 'reports' && activeReport === 'rmstatus') && !(activeMainCard === 'reports' && activeReport === 'qrp' && selectedProduct === 'Rail Pad') && (
                        <div id="prof-topbar" className="rbf-bar">
                            <div className="rbf-field">
                                <label htmlFor="rbf-from"><i className="fa-regular fa-calendar"></i>From</label>
                                <input id="rbf-from" type="date" value={draftFromDate} max={draftToDate || undefined} onChange={(e) => setDraftFromDate(e.target.value)} />
                            </div>
                            <span className="rbf-sep" aria-hidden="true"><i className="fa-solid fa-arrow-right-long"></i></span>
                            <div className="rbf-field">
                                <label htmlFor="rbf-to"><i className="fa-regular fa-calendar"></i>To</label>
                                <input id="rbf-to" type="date" value={draftToDate} min={draftFromDate || undefined} onChange={(e) => setDraftToDate(e.target.value)} />
                            </div>

                            {!(activeMainCard === 'reports' && (activeReport === 'mpia' || activeReport === 'vwpqr')) && (
                                (activeMainCard === 'reports' && activeReport === 'mau') || activeMainCard === 'performance' ? (
                                    <div className="rbf-field rbf-field-select">
                                        <label><i className="fa-solid fa-building-shield"></i>RIO</label>
                                        <SearchableDropdown
                                            value={draftRio === 'all' ? 'All RIOs' : draftRio}
                                            onChange={(val) => setDraftRio(!val || val === 'All RIOs' ? 'all' : val)}
                                            options={[{ label: 'All RIOs', value: 'All RIOs' }, ...uniqueRios.map(rio => ({ label: rio, value: rio }))]}
                                            placeholder="All RIOs"
                                        />
                                    </div>
                                ) : (
                                    <div className="rbf-field rbf-field-select">
                                        <label><i className="fa-solid fa-train"></i>Zone</label>
                                        <SearchableDropdown
                                            value={draftZone === 'all' ? 'All Zones' : draftZone}
                                            onChange={(val) => setDraftZone(!val || val === 'All Zones' ? 'all' : val)}
                                            options={[{ label: 'All Zones', value: 'All Zones' }, ...uniqueZones.map(zone => ({ label: zone, value: zone }))]}
                                            placeholder="All Zones"
                                        />
                                    </div>
                                )
                            )}

                            <div className="rbf-actions">
                                <button className="btn-apply rbf-apply" onClick={() => {
                                    setFromDate(draftFromDate);
                                    setToDate(draftToDate);
                                    setSelectedZone(draftZone);
                                    setSelectedRio(draftRio);
                                }}><i className="fa-solid fa-magnifying-glass"></i>Apply</button>
                                <button className="btn-reset rbf-reset" onClick={() => {
                                    const from = monthStartLocal();
                                    const to = todayLocal();
                                    setFromDate(from); setDraftFromDate(from);
                                    setToDate(to); setDraftToDate(to);
                                    setDraftZone('all'); setDraftRio('all');
                                    setSelectedProduct('ERC'); setSelectedZone('all'); setSelectedRio('all');
                                }}><i className="fa-solid fa-rotate-left"></i>Reset</button>
                            </div>
                        </div>
                    )}

                    {/* CONTENT AREA */}
                    <div id="dashboard-capture-area">
                        {/* key = refreshTick: "Refresh Data" remounts the open page so every screen (also the ones that
                            fetch their own data, e.g. Monthly Report, Production Status, report tables) loads afresh */}
                        <div id="prof-content-area" key={refreshTick}>
                            {activeMainCard === 'udm' ? (
                                <UdmRejectionDashboard
                                    mode={(localStorage.getItem('roleName') || '').trim().toLowerCase() === 'railway board' ? 'rb' : 'board'} />
                            ) : activeMainCard === 'active-login' ? (
                                <ActiveLoginDashboard mode="ACTIVE" />
                            ) : activeMainCard === 'passive-login' ? (
                                <ActiveLoginDashboard mode="PASSIVE" />
                            ) : activeMainCard === 'monthly-report' ? (
                                <Suspense fallback={<div className="ps-state">Loading…</div>}>
                                    {selectedProduct === 'ERC' && <ErcMonthlyReport readOnly={!isRitesAdmin} />}
                                    {selectedProduct === 'Sleeper' && <SleeperMonthlyReport readOnly={!isRitesAdmin} />}
                                    {selectedProduct === 'Rail Pad' && <RailPadMonthlyReport readOnly={!isRitesAdmin} />}
                                </Suspense>
                            ) : activeMainCard === 'production-status' ? (
                                <Suspense fallback={<div className="ps-state">Loading…</div>}>
                                    <ProductionStatusReport key={selectedProduct} selectedProduct={selectedProduct} />
                                </Suspense>
                            ) : activeMainCard === 'rejection-scrap' ? (
                                <RailwayBoardRejectionScrap selectedProduct={selectedProduct} />
                            ) : activeMainCard === 'org-structure' ? (
                                <OrgStructureViewer selectedProduct={selectedProduct} />
                            ) : activeMainCard === 'manage-ic-dates' && isRitesAdmin ? (
                                <ManageIcDatesForm />
                            ) : activeMainCard === 'cm-module' ? (
                                <CMDashboardPage isEmbedded={true} activeTabFromProps={cmActiveTab} activeCallFilterFromProps={cmActiveCallFilter} />
                            ) : (
                                <ProfessionalCardSection
                                    poTable={poTable} poGraph={poGraph} kpiGrid={kpiGrid}
                                    selectedProduct={selectedProduct}
                                    selectedZone={selectedZone}
                                    activeMainCard={activeMainCard} setActiveMainCard={setActiveMainCard}
                                    qualityRejectionData={qualityRejectionData}
                                    refreshTick={refreshTick}
                                    manufacturerRejectionData={manufacturerRejectionData}
                                    stepWiseRejectionData={stepWiseRejectionData}
                                    processPerformanceData={processPerformanceData}
                                    paretoAnalysisData={paretoAnalysisData}
                                    monthlyRejectionTrendData={monthlyRejectionTrendData}
                                    perfData={filteredPerfData} perfLoading={perfLoading} perfError={perfError} perfPagination={perfPagination}
                                    perfPage={perfPage} setPerfPage={setPerfPage}
                                    perfRowsPerPage={perfRowsPerPage} setPerfRowsPerPage={setPerfRowsPerPage}
                                    mprData={filteredMprData} mprLoading={mprLoading} mprPagination={mprPagination}
                                    mprPage={mprPage} setMprPage={setMprPage}
                                    mprRowsPerPage={mprRowsPerPage} setMprRowsPerPage={setMprRowsPerPage}
                                    mauData={filteredMauData} mauLoading={mauLoading} mauPagination={mauPagination}
                                    mauPage={mauPage} setMauPage={setMauPage}
                                    mauRowsPerPage={mauRowsPerPage} setMauRowsPerPage={setMauRowsPerPage}
                                    mpiaData={filteredMpiaData} mpiaLoading={mpiaLoading} mpiaPagination={mpiaPagination}
                                    mpiaPage={mpiaPage} setMpiaPage={setMpiaPage}
                                    mpiaRowsPerPage={mpiaRowsPerPage} setMpiaRowsPerPage={setMpiaRowsPerPage}
                                    lwclData={filteredLwclData} lwclLoading={lwclLoading}
                                    lwclCallNo={lwclCallNo} setLwclCallNo={setLwclCallNo}
                                    lwclLotNo={lwclLotNo} setLwclLotNo={setLwclLotNo}
                                    lwclRequestIds={lwclRequestIds} lwclLotNumbers={lwclLotNumbers}
                                    lwclManufacturer={lwclManufacturer} setLwclManufacturer={setLwclManufacturer}
                                    lwclManufacturersList={lwclManufacturersList}
                                    lwclPoNo={lwclPoNo} setLwclPoNo={setLwclPoNo}
                                    lwclPoNumbersList={lwclPoNumbersList}
                                    level4Data={level4Data} level4Loading={level4Loading}
                                    onZonesUpdate={setPwmrZones}
                                    activeReportFromParent={activeReport}
                                    onReportTabChange={handleReportLink}
                                    setSelectedProduct={setSelectedProduct}
                                    fromDate={fromDate}
                                    toDate={toDate}
                                    setFromDate={setFromDate}
                                    setToDate={setToDate}
                                />
                            )}
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
};

// Helper: map product tab name to database item_cat_descr value
const PRODUCT_TO_ITEM_CAT = {
    'ERC': 'Elastic Rail Clips',
    'Sleeper': 'PSC Mainline Sleeper',
    'Rail Pad': 'Rail Pads',
};

// Helper function to filter records by the correct item category for the selected product
const getFilteredRecordsByProduct = (data, product) => {
    if (!data || !Array.isArray(data)) return [];
    const category = PRODUCT_TO_ITEM_CAT[product] || 'Elastic Rail Clips';
    return data.filter(po => po.itemCatDescr === category);
};

export default RailwayBoardDashboard;
