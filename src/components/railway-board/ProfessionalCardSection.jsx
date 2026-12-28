import React, { useState, useEffect } from 'react'; // Re-adding hooks
import { Select, Skeleton } from 'antd';
import { ExportButton, downloadExcel } from './SharedComponents';
import reportService from '../../services/reportService';
import Pagination from '../Pagination';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
    Cell, PieChart, Pie, Legend, Line, ComposedChart, AreaChart, Area, LabelList
} from 'recharts';
import { formatDecimal } from '../../utils/helpers';
import html2canvas from 'html2canvas';
import PptxGenJS from 'pptxgenjs';
import './ProfessionalCardSection.css';
import './InspectionStackedCharts.css';
import './PerformanceMatrixTheme.css';
import FeedbackSection from './FeedbackSection';
import UdmRejectionDashboard from './UdmRejectionDashboard';
import SleeperSummary from './sleeper-board/SleeperSummary';
import SleeperProcessQuality from './sleeper-board/processQuality/SleeperProcessQuality';
import ErcSupplierCharts from './erc-board/ErcSupplierCharts';
import SleeperLifecycle from './sleeper-board/SleeperLifecycle';
import SleeperMauReport from './sleeper-board/SleeperMauReport';
import { computeAcceptedQty } from '../ProcessDefectSummaryCard';
import SleeperMprReport from './sleeper-board/SleeperMprReport';
import SleeperLwclReport from './sleeper-board/SleeperLwclReport';
import SleeperScadaMonitor from './sleeper-board/SleeperScadaMonitor';
import SleeperPerformance from './sleeper-board/SleeperPerformance';
import SleeperQualityReport from './sleeper-board/SleeperQualityReport';
import SleeperDefectBreakupReport from './sleeper-board/SleeperDefectBreakupReport';
import SleeperProcessMauReport from './sleeper-board/SleeperProcessMauReport';
import RailPadProcessMauReport from './railpad-board/RailPadProcessMauReport';
import RailPadSummary from './railpad-board/RailPadSummary';
import CountUp from '../common/CountUp';
import LakhsValue from '../common/LakhsValue';
import RailPadProcessQuality from './railpad-board/processQuality/RailPadProcessQuality';
import RailPadLifecycle from './railpad-board/RailPadLifecycle';
import RailPadPerformance from './railpad-board/RailPadPerformance';
import RailPadMprReport from './railpad-board/RailPadMprReport';
import RailPadMauReport from './railpad-board/RailPadMauReport';
import RailPadLwcpReport from './railpad-board/RailPadLwcpReport';
import RailPadSwpReport from './railpad-board/RailPadSwpReport';
import RailPadVwpqrReport from './railpad-board/RailPadVwpqrReport';
import RailPadQualityReport from './railpad-board/RailPadQualityReport';
import ShiftWiseProductionReport from './ShiftWiseProductionReport';
import PoWiseMonthlyReport from './PoWiseMonthlyReport';
import ErcRawMaterialReport from './ErcRawMaterialReport';
import SleeperShiftWiseProductionReport from './sleeper-board/SleeperShiftWiseProductionReport';
import SqcAnalysis from './SqcAnalysis';
import PoIssuedModal from './PoIssuedModal';
import InspectionCallStatusModal from './InspectionCallStatusModal';
import SleeperAnomalyDiagnostics from './sleeper-anomaly/SleeperAnomalyDiagnostics';
import DownloadIcAnnexures from './DownloadIcAnnexures';
import ProductionRejectionTrendModal from './ProductionRejectionTrendModal';
import ProcessInspectionQualityTable from './erc-board/ProcessInspectionQualityTable';
import { useTableControls, TableFilterBar } from './common/TableControls';

const { Option } = Select;

const formatPoDate = (dateStr) => {
    if (!dateStr) return '';
    try {
        const d = new Date(dateStr);
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch {
        return dateStr;
    }
};

// PO Wise Monthly Progress quantities: up to 3 decimals, no trailing zeros
const mprQty = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? Number(n.toFixed(3)) : 0;
};

// Raw material is always accepted in MT (the column header says so)
const mprRmText = (row) => mprQty(row?.monthlyRm);

// --- Static Data moved outside component to fix ESLint re-render warnings ---
const staticInspectionCallsData = [
    { name: 'Total', under: 0, pending: 0 },
    { name: 'RM', under: 0, pending: 0 },
    { name: 'Process', under: 0, pending: 0 },
    { name: 'Final', under: 0, pending: 0 },
];

const staticInspectionDetailsData = [
    { name: 'Total', accepted: 0, rejected: 0 },
    { name: 'RM', accepted: 0, rejected: 0 },
    { name: 'Process', accepted: 0, rejected: 0 },
    { name: 'Final', accepted: 0, rejected: 0 },
];

const ProfessionalCardSection = ({
    poTable,
    poGraph,
    kpiGrid,
    selectedProduct,
    summaryData,
    inspectionCallStatusData = [],
    inspectionDetailsData = [],
    activeMainCard,
    setActiveMainCard,
    qualityRejectionData = [],
    manufacturerRejectionData = [],
    stepWiseRejectionData = [],
    processPerformanceData = { topPerforming: [], worstPerforming: [] },
    paretoAnalysisData = [],
    monthlyRejectionTrendData = [],
    // New Performance Matrix Props from API
    perfData = [],
    perfLoading = false,
    perfError = null,
    perfPagination = { totalElements: 0, totalPages: 0 },
    perfPage = 0,
    setPerfPage = () => { },
    perfRowsPerPage = 10,
    setPerfRowsPerPage = () => { },
    // New Monthly Progress Report Props from API
    mprData = [],
    mprLoading = false,
    mprPagination = { totalElements: 0, totalPages: 0 },
    mprPage = 0,
    setMprPage = () => { },
    mprRowsPerPage = 10,
    setMprRowsPerPage = () => { },
    // New Monthly Analysis of Units Props from API
    mauData = [],
    mauLoading = false,
    mauPagination = { totalElements: 0, totalPages: 0 },
    mauPage = 0,
    setMauPage = () => { },
    mauRowsPerPage = 10,
    setMauRowsPerPage = () => { },
    // New Lot Wise Closed Loop Props from API
    lwclData = [],
    lwclLoading = false,
    lwclCallNo = '',
    setLwclCallNo = () => { },
    lwclLotNo = '',
    setLwclLotNo = () => { },
    lwclRequestIds = [],
    lwclLotNumbers = [],
    lwclManufacturer = '',
    setLwclManufacturer = () => { },
    lwclManufacturersList = [],
    lwclPoNo = '',
    setLwclPoNo = () => { },
    lwclPoNumbersList = [],
    // NEW: Level 4 Report Props
    level4Data = [],
    level4Loading = false,
    onZonesUpdate = () => { },
    activeReportFromParent = 'mpr',
    setSelectedProduct = () => { },
    selectedZone = 'all',
    // New Manufacture Process Inspection Analysis Props from API
    mpiaData = [],
    mpiaLoading = false,
    mpiaPagination = { totalElements: 0, totalPages: 0 },
    mpiaPage = 0,
    setMpiaPage = () => { },
    mpiaRowsPerPage = 10,
    setMpiaRowsPerPage = () => { },
    onReportTabChange = () => { },
    fromDate,
    toDate,
    setFromDate = () => { },
    setToDate = () => { },
    refreshTick = 0
}) => {
    // Map selectedProduct to summary data keys
    const getSummaryKey = (prod) => {
        if (!prod || prod === 'all') return 'erc';
        const p = prod.toLowerCase();
        if (p.includes('erc')) return 'erc';
        if (p.includes('sleeper')) return 'sleeper';
        if (p.includes('rail pad') || p.includes('railpad')) return 'railpad';
        return 'erc'; // Default
    };

    const currentProductLower = (selectedProduct || '').toLowerCase();
    const isRailPad = currentProductLower.includes('rail pad') || currentProductLower.includes('railpad');
    const isSleeper = currentProductLower.includes('sleeper');
    const isErc = currentProductLower.includes('erc') || currentProductLower === 'all' || !currentProductLower;

    getSummaryKey(selectedProduct);
    const [activeReport, setActiveReport] = useState(activeReportFromParent || 'mpr');
    const [drilldownManufacturer, setDrilldownManufacturer] = useState(null);
    const [drilldownData, setDrilldownData] = useState([]);
    const [isDrilldownLoading, setIsDrilldownLoading] = useState(false);
    const [localProcessOverallRejection, setLocalProcessOverallRejection] = useState(null);

    // PO Issued Modal State
    const [isPoModalOpen, setIsPoModalOpen] = useState(false);
    const [poModalData, setPoModalData] = useState([]);
    const [isPoModalLoading, setIsPoModalLoading] = useState(false);

    // Global Filters State
    const [filterMode, setFilterMode] = useState('zonalwise'); // 'vendorwise' or 'zonalwise'
    const [vendorPlants, setVendorPlants] = useState([]);
    const [zonalRailways, setZonalRailways] = useState([]);
    const [selectedVendorPlant, setSelectedVendorPlant] = useState('');
    const [selectedZonalRailway, setSelectedZonalRailway] = useState('');
    // Helper to get Current Financial Year start and end dates
    const getCurrentFY = () => {
        const today = new Date();
        const year = today.getFullYear();
        const month = today.getMonth(); // 0 = Jan, 3 = Apr
        const startYear = month >= 3 ? year : year - 1;
        return {
            start: `${startYear}-04-01`,
            end: today.toISOString().split('T')[0]
        };
    };

    const initialFY = getCurrentFY();
    const [filterStartDate, setFilterStartDate] = useState(initialFY.start);
    const [filterEndDate, setFilterEndDate] = useState(initialFY.end);
    const [dateFilterType, setDateFilterType] = useState('current_fy');

    // Auto-calculate dates when preset dropdown changes
    useEffect(() => {
        if (dateFilterType === 'custom') return; // Do nothing for custom

        const today = new Date();
        const todayStr = today.toISOString().split('T')[0];

        if (dateFilterType === 'current_fy') {
            const fy = getCurrentFY();
            setFilterStartDate(fy.start);
            setFilterEndDate(fy.end);
        } else if (dateFilterType === 'last_1_month') {
            const d = new Date();
            d.setMonth(today.getMonth() - 1);
            setFilterStartDate(d.toISOString().split('T')[0]);
            setFilterEndDate(todayStr);
        } else if (dateFilterType === 'last_3_months') {
            const d = new Date();
            d.setMonth(today.getMonth() - 3);
            setFilterStartDate(d.toISOString().split('T')[0]);
            setFilterEndDate(todayStr);
        } else if (dateFilterType === 'last_6_months') {
            const d = new Date();
            d.setMonth(today.getMonth() - 6);
            setFilterStartDate(d.toISOString().split('T')[0]);
            setFilterEndDate(todayStr);
        }
    }, [dateFilterType]);


    // IC Issued State
    const [icIssuedData, setIcIssuedData] = useState({ total: 0, rmCount: 0, processCount: 0, finalCount: 0 });
    const [isIcIssuedModalOpen, setIsIcIssuedModalOpen] = useState(false);
    const [localInspectionCallStatus, setLocalInspectionCallStatus] = useState([]);
    const [localInspectionDetails, setLocalInspectionDetails] = useState([]);
    const [localAvgProduction, setLocalAvgProduction] = useState(null);
    const [localSummaryData, setLocalSummaryData] = useState(null);
    const [localSleeperSummaryData, setLocalSleeperSummaryData] = useState(null);
    const [totalCallsData, setTotalCallsData] = useState(null);
    const [isTrendModalOpen, setIsTrendModalOpen] = useState(false);
    const [trendModalMetric, setTrendModalMetric] = useState('production');
    const [trendModalProduct, setTrendModalProduct] = useState('ERC');
    const [ercQualitySubTab, setErcQualitySubTab] = useState('table'); // 'table' | 'charts'
    const [chartFilterManufacturers, setChartFilterManufacturers] = useState([]);

    const handleOpenTrendModal = (metric, prod = selectedProduct) => {
        setTrendModalMetric(metric);
        setTrendModalProduct(prod || selectedProduct || 'ERC');
        setIsTrendModalOpen(true);
    };

    // Initial fetch based on filterMode
    useEffect(() => {
        const fetchInitialOptions = async () => {
            try {
                if (isSleeper) {
                    if (filterMode === 'vendorwise') {
                        const response = await reportService.getSleeperVendorPlantCompanies();
                        const data = response.responseData || response.data || response || [];
                        if (Array.isArray(data)) {
                            const formattedData = data.map(c => ({
                                poiCode: c,
                                companyName: c,
                                unitName: c,
                                address: ''
                            }));
                            const sortedData = [...formattedData].sort((a, b) => (a.companyName || '').localeCompare(b.companyName || ''));
                            setVendorPlants(sortedData);
                        }
                    } else {
                        const response = await reportService.getAllZonalRailways();
                        const data = response.responseData || response.data || response || [];
                        if (Array.isArray(data)) {
                            const sortedData = [...data].sort((a, b) => (a || '').localeCompare(b || ''));
                            setZonalRailways(sortedData);
                        }
                    }
                } else if (filterMode === 'vendorwise') {
                    if (isRailPad) {
                        const response = await reportService.getRailPadVendorPlants();
                        const data = response.responseData || response.data || response;
                        if (Array.isArray(data)) {
                            const formattedData = data.map(vp => ({
                                poiCode: vp.plantId || vp.vendorCode,
                                companyName: vp.companyName || vp.plantName,
                                unitName: vp.plantName || '',
                                address: vp.plantName || ''
                            }));
                            const sortedData = [...formattedData].sort((a, b) =>
                                (a.unitName || a.companyName || '').localeCompare(b.unitName || b.companyName || '', undefined, { sensitivity: 'base' })
                            );
                            setVendorPlants(sortedData);
                        }
                    } else {
                        const response = await reportService.getVendorPlants();
                        const data = response.responseData || response.data || response;
                        if (Array.isArray(data)) {
                            const filteredData = data.filter(vp => !vp.companyName?.toLowerCase().includes('dummy'));
                            const sortedData = [...filteredData].sort((a, b) =>
                                (a.companyName || '').localeCompare(b.companyName || '')
                            );
                            setVendorPlants(sortedData);
                        }
                    }
                } else {
                    const response = isRailPad 
                        ? await reportService.getRailPadZonalRailways() 
                        : await reportService.getAllZonalRailways();
                    const data = response.responseData || response.data || response;
                    if (Array.isArray(data)) {
                        const sortedData = [...data].sort((a, b) =>
                            (a || '').localeCompare(b || '')
                        );
                        setZonalRailways(sortedData);
                    }
                }
            } catch (error) {
                console.error("Error fetching initial options:", error);
            }
        };

        // Reset selections when mode changes
        setSelectedVendorPlant('');
        setSelectedZonalRailway('');

        fetchInitialOptions();
    }, [filterMode, selectedProduct, isRailPad, isSleeper]);

    // Dependent fetch: Zonal Railways based on selected Vendor
    useEffect(() => {
        if (filterMode !== 'vendorwise') return;
        const fetchZonalRailways = async () => {
            setSelectedZonalRailway(''); // Reset dependent dropdown
            if (!selectedVendorPlant) {
                setZonalRailways([]);
                return;
            }
            if (isSleeper) {
                try {
                    const response = await reportService.getAllZonalRailways();
                    const data = response.responseData || response.data || response || [];
                    if (Array.isArray(data)) {
                        setZonalRailways([...data].sort());
                    }
                } catch (e) {
                    console.error("Error fetching zonal railways:", e);
                }
                return;
            }
            try {
                const response = await reportService.getZonalRailways(selectedVendorPlant);
                const data = response.responseData || response.data || response;
                if (Array.isArray(data)) {
                    const sortedData = [...data].sort((a, b) =>
                        (a || '').localeCompare(b || '')
                    );
                    setZonalRailways(sortedData);
                }
            } catch (error) {
                console.error("Error fetching zonal railways:", error);
            }
        };
        fetchZonalRailways();
    }, [selectedVendorPlant, filterMode, isSleeper, vendorPlants]);

    // Dependent fetch: Vendors based on selected Zonal Railway
    useEffect(() => {
        if (filterMode !== 'zonalwise') return;
        const fetchVendorPlants = async () => {
            setSelectedVendorPlant(''); // Reset dependent dropdown
            if (isSleeper) {
                if (!selectedZonalRailway) { setVendorPlants([]); return; }
                try {
                    const response = await reportService.getSleeperVendorPlantCompanies(selectedZonalRailway);
                    const data = response.responseData || response.data || response || [];
                    if (Array.isArray(data)) {
                        const formattedData = data.map(c => ({
                            poiCode: c,
                            companyName: c,
                            unitName: c,
                            address: ''
                        }));
                        const sortedData = [...formattedData].sort((a, b) => (a.companyName || '').localeCompare(b.companyName || ''));
                        setVendorPlants(sortedData);
                    }
                } catch (error) {
                    console.error("Error fetching sleeper vendors:", error);
                }
                return;
            }
            if (filterMode !== 'zonalwise') return;
            if (!selectedZonalRailway) { setVendorPlants([]); return; }
            try {
                if (isRailPad) {
                    const response = await reportService.getRailPadVendorPlantsByZone(selectedZonalRailway);
                    const data = response.responseData || response.data || response;
                    if (Array.isArray(data)) {
                        const formattedData = data.map(vp => ({
                            poiCode: vp.poiCode || vp.plantId || vp.vendorCode,
                            companyName: vp.companyName || vp.unitName || vp.plantName,
                            unitName: vp.unitName || vp.plantName || vp.companyName || '',
                            address: vp.address || vp.plantName || ''
                        }));
                        const sortedData = [...formattedData].sort((a, b) =>
                            (a.unitName || a.companyName || '').localeCompare(b.unitName || b.companyName || '', undefined, { sensitivity: 'base' })
                        );
                        setVendorPlants(sortedData);
                    }
                } else {
                    const response = await reportService.getVendorPlantsByZone(selectedZonalRailway);
                    const data = response.responseData || response.data || response;
                    if (Array.isArray(data)) {
                        const filteredData = data.filter(vp => !vp.companyName?.toLowerCase().includes('dummy'));
                        const sortedData = [...filteredData].sort((a, b) =>
                            (a.companyName || '').localeCompare(b.companyName || '')
                        );
                        setVendorPlants(sortedData);
                    }
                }
            } catch (error) {
                console.error("Error fetching vendor plants by zone:", error);
            }
        };
        fetchVendorPlants();
    }, [selectedZonalRailway, filterMode, selectedProduct, isRailPad, isSleeper]);

    const [isDashboardLoading, setIsDashboardLoading] = useState(false);

    // Fetch All Dashboard Data
    useEffect(() => {
        let isActive = true;

        const fetchAllDashboardData = async () => {
            setIsDashboardLoading(true);
            setLocalInspectionCallStatus(null);
            setLocalInspectionDetails(null);
            setLocalProcessOverallRejection(null);
            setLocalAvgProduction(null);
            setLocalSummaryData(null);
            setLocalSleeperSummaryData(null);
            setTotalCallsData(null);
            try {
                const minLoadingPromise = new Promise(resolve => setTimeout(resolve, 500));

                const params = {
                    vendorPlantCode: selectedVendorPlant,
                    vendor: selectedVendorPlant,
                    zonalRailway: selectedZonalRailway,
                    zone: selectedZonalRailway,
                    startDate: filterStartDate,
                    endDate: filterEndDate,
                    product: isRailPad ? 'RailPad' : isSleeper ? 'Sleeper' : 'ERC',
                    _refresh: refreshTick
                };

                const sleeperSummaryPromise = isSleeper
                    ? reportService.getSleeperDashboardSummaryFiltered(
                        selectedVendorPlant,
                        selectedZonalRailway,
                        filterStartDate,
                        filterEndDate,
                        refreshTick > 0 // Refresh Data bypasses the backend's cached summary
                    ).catch(e => { console.error(e); return null; })
                    : Promise.resolve(null);

                const [
                    icIssuedRes,
                    callStatusRes,
                    detailsRes,
                    processOverallRes,
                    avgProdRes,
                    summaryRes,
                    sleeperSummaryRes
                ] = await Promise.all([
                    // The Sleeper tab shows its own summary, so the ERC-only calls below are not loaded for it
                    isSleeper ? Promise.resolve(null) : reportService.getIcIssuedCounts(params).catch(e => { console.error(e); return null; }),
                    reportService.getInspectionCallStatus(params).catch(e => { console.error(e); return null; }),
                    isSleeper ? Promise.resolve(null) : reportService.getInspectionDetails(params).catch(e => { console.error(e); return null; }),
                    isSleeper ? Promise.resolve(null) : reportService.getProcessOverallRejection().catch(e => { console.error(e); return null; }),
                    isSleeper ? Promise.resolve(null) : reportService.getAvgProductionPerDay(
                        selectedVendorPlant,
                        selectedZonalRailway,
                        filterStartDate,
                        filterEndDate
                    ).catch(e => { console.error(e); return null; }),
                    reportService.getDashboardSummary(params).catch(e => { console.error(e); return null; }),
                    sleeperSummaryPromise,
                    minLoadingPromise
                ]);

                if (!isActive) return;

                if (sleeperSummaryRes) {
                    const data = sleeperSummaryRes.responseData || sleeperSummaryRes.data || sleeperSummaryRes;
                    if (data) setLocalSleeperSummaryData(data);
                }

                if (icIssuedRes) {
                    const data = icIssuedRes.responseData || icIssuedRes.data || icIssuedRes;
                    if (data) setIcIssuedData(data);
                }

                if (callStatusRes) {
                    const data = callStatusRes.responseData || callStatusRes.data || callStatusRes;
                    if (data && Array.isArray(data)) setLocalInspectionCallStatus(data);
                }

                if (detailsRes) {
                    const data = detailsRes.responseData || detailsRes.data || detailsRes;
                    if (data && Array.isArray(data)) setLocalInspectionDetails(data);
                }

                if (processOverallRes) {
                    const data = processOverallRes.responseData || processOverallRes.data || processOverallRes;
                    if (data) setLocalProcessOverallRejection(data);
                }

                if (avgProdRes) {
                    const data = avgProdRes.responseData ?? avgProdRes.data ?? avgProdRes;
                    setLocalAvgProduction(data);
                }

                if (summaryRes) {
                    const data = summaryRes.responseData ?? summaryRes.data ?? summaryRes;
                    if (data) setLocalSummaryData(data);
                }

            } catch (error) {
                if (!isActive) return;
                console.error("Error in dashboard Promise.all:", error);
            } finally {
                if (isActive) {
                    setIsDashboardLoading(false);
                }
            }
        };

        fetchAllDashboardData();

        return () => {
            isActive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedVendorPlant, selectedZonalRailway, filterStartDate, filterEndDate, refreshTick, selectedProduct]);

    useEffect(() => {
        let isActive = true;

        const fetchTotalCalls = async () => {
            try {
                if (getSummaryKey(selectedProduct) !== 'erc') {
                    setTotalCallsData(null);
                    return;
                }

                const params = {
                    zone: selectedZonalRailway,
                    vendor: selectedVendorPlant,
                    startDate: filterStartDate,
                    endDate: filterEndDate,
                    _refresh: refreshTick
                };
                const response = await reportService.getErcDashboardTotalCalls(params);

                if (!isActive) return;

                const data = response?.responseData || response?.data || response;
                if (data) {
                    setTotalCallsData(data);
                }
            } catch (error) {
                if (!isActive) return;
                console.error("Error fetching total calls:", error);
            }
        };

        fetchTotalCalls();

        return () => {
            isActive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedProduct, selectedZonalRailway, selectedVendorPlant, filterStartDate, filterEndDate, refreshTick]);

    const handlePoIssuedClick = async () => {
        try {
            setPoModalData([]);
            setIsPoModalLoading(true);
            setIsPoModalOpen(true);
            let itemCatDescr;
            if (selectedProduct === 'Sleeper') {
                itemCatDescr = 'PSC Mainline Sleeper';
            } else if (selectedProduct === 'Rail Pad') {
                itemCatDescr = 'Rail Pads';
            } else {
                itemCatDescr = 'Elastic Rail Clips';
            }
            const response = await reportService.getPoIssuedDetails(
                itemCatDescr,
                selectedVendorPlant || null,
                selectedZonalRailway || null,
                filterStartDate || null,
                filterEndDate || null
            );
            const data = response.responseData || response || [];
            setPoModalData(data);
        } catch (error) {
            console.error("Error fetching PO issued details:", error);
        } finally {
            setIsPoModalLoading(false);
        }
    };

    // Inspection Call Status Modal State
    const [isIcModalOpen, setIsIcModalOpen] = useState(false);
    const [icModalTitle, setIcModalTitle] = useState('');
    const [icModalData, setIcModalData] = useState([]);
    const [isIcModalLoading, setIsIcModalLoading] = useState(false);

    const handleInspectionCallClick = async (stage, status) => {
        if (!status) return;
        try {
            const title = `${stage} Stage - ${status}`;
            setIcModalTitle(title);
            setIcModalData([]);
            setIsIcModalLoading(true);
            setIsIcModalOpen(true);
            const response = await reportService.getInspectionCallStatusDetails(stage, status, {
                isRailPad: isRailPad,
                isSleeper: isSleeper,
                vendor: selectedVendorPlant,
                zone: selectedZonalRailway,
                startDate: filterStartDate,
                endDate: filterEndDate
            });
            const data = response.responseData || response || [];
            setIcModalData(data);
        } catch (error) {
            console.error("Error fetching active call details:", error);
        } finally {
            setIsIcModalLoading(false);
        }
    };

    const handleTotalCallsClick = async (type) => {
        try {
            setIcModalTitle(`Total Calls - ${type}`);
            setIcModalData([]);
            setIsIcModalLoading(true);
            setIsIcModalOpen(true);
            let response;
            const filters = {
                vendor: selectedVendorPlant,
                zone: selectedZonalRailway,
                startDate: filterStartDate,
                endDate: filterEndDate
            };
            if (isRailPad) {
                response = await reportService.getInspectionCallStatusDetails('ALL', type, {
                    isRailPad: true,
                    ...filters
                });
            } else if (isSleeper) {
                response = await reportService.getInspectionCallStatusDetails('ALL', type, {
                    isSleeper: true,
                    ...filters
                });
            } else {
                if (type === 'Open') response = await reportService.getErcDashboardOpenCalls(filters);
                else if (type === 'Under Inspection') response = await reportService.getErcDashboardUnderInspectionCalls(filters);
                else if (type === 'Pending') response = await reportService.getErcDashboardPendingCalls(filters);
            }

            const data = response?.responseData || response?.data || response || [];
            setIcModalData(data);
        } catch (error) {
            console.error(`Error fetching ${type} calls:`, error);
        } finally {
            setIsIcModalLoading(false);
        }
    };

    // Fetch Drill-down data when manufacturer is selected
    useEffect(() => {
        if (drilldownManufacturer) {
            const fetchDrilldown = async () => {
                setIsDrilldownLoading(true);
                const end = new Date().toISOString().split('T')[0];
                const start = new Date(new Date().setFullYear(new Date().getFullYear() - 1)).toISOString().split('T')[0];
                try {
                    const res = await reportService.getCompanyMonthWiseData({
                        companyName: drilldownManufacturer,
                        startDate: start,
                        endDate: end,
                        page: 0,
                        size: 30
                    });
                    const data = res.responseData?.content || res.content || res || [];
                    setDrilldownData(Array.isArray(data) ? data : []);
                } catch (e) {
                    console.error("Failed to fetch drilldown data:", e);
                    setDrilldownData([]);
                }
                setIsDrilldownLoading(false);
            };
            fetchDrilldown();
        }
    }, [drilldownManufacturer]);

    // Reports: Zone / RIO / search / sort from the shared Railway Board table controls
    const mprBase = React.useMemo(() => (mprData || []).filter(item => !(item.poNumber || '').toLowerCase().includes('dummy')), [mprData]);
    const mprTable = useTableControls(mprBase, {
        zoneKey: 'rly',
        rioKey: 'rio',
        searchKeys: ['rly', 'poNumber', (r) => formatPoDate(r.poDate), 'manufacturer'],
    });
    const mauTable = useTableControls(mauData, { zoneKey: (r) => r.zone || r.zonalRailway, rioKey: 'rio', searchKeys: ['manufacturer', 'rio', 'uom'] });
    const mpiaTable = useTableControls(mpiaData, { zoneKey: (r) => r.zone || r.zonalRailway, rioKey: 'rio', searchKeys: ['manufacture'] });
    const mprSort = mprTable.sort;
    const mauSort = mauTable.sort;
    const mpiaSort = mpiaTable.sort;

    // Reset pages to 0 when the filters change
    useEffect(() => { setMprPage(0); }, [mprTable.search, mprTable.zone, mprTable.rio, setMprPage]);
    useEffect(() => { setMauPage(0); }, [mauTable.search, mauTable.zone, mauTable.rio, setMauPage]);
    useEffect(() => { setMpiaPage(0); }, [mpiaTable.search, mpiaTable.zone, mpiaTable.rio, setMpiaPage]);

    const [isPreparingBatchPdf, setIsPreparingBatchPdf] = useState(false);
    const [batchReportData, setBatchReportData] = useState(null);
    const [batchProgress, setBatchProgress] = useState(0);

    // Sync activeReport with parent navigation
    React.useEffect(() => {
        if (activeReportFromParent) {
            setActiveReport(activeReportFromParent);
            setDrilldownManufacturer(null); // Reset drilldown when tab changes
        }
    }, [activeReportFromParent]);

    // Handle Batch PDF Printing
    React.useEffect(() => {
        if (batchReportData && batchReportData.length > 0) {
            // Give Recharts and React a full second to render all pages/charts off-screen
            const timer = setTimeout(() => {
                window.print();
                // Add an extra delay before clearing to allow print engine to fully capture the DOM
                setTimeout(() => {
                    setBatchReportData(null);
                    setIsPreparingBatchPdf(false);
                }, 1000);
            }, 2000);
            return () => clearTimeout(timer);
        }
    }, [batchReportData]);

    // States for Performance Matrix Filtering & Sorting
    const [perfFilterIe, setPerfFilterIe] = useState('all');
    const [perfFilterStage, setPerfFilterStage] = useState('all');

    const perfBase = React.useMemo(() => (perfData || []).filter(d =>
        (perfFilterIe === 'all' || d.username === perfFilterIe) && (perfFilterStage === 'all' || d.stage === perfFilterStage)), [perfData, perfFilterIe, perfFilterStage]);
    const perfTable = useTableControls(perfBase, { zoneKey: (r) => r.zone || r.zonalRailway, rioKey: 'rio', searchKeys: ['manufacturerName', 'rio', 'username', 'stage'] });

    // Reset performance page when filters change
    useEffect(() => { setPerfPage(0); }, [perfFilterIe, perfFilterStage, perfTable.search, perfTable.zone, perfTable.rio, setPerfPage]);

    // Filtered & Sorted MPR Data
    const displayMprData = mprTable.rows;

    // Filtered & Sorted MAU Data
    const displayMauData = mauTable.rows;

    // Filtered & Sorted MPIA Data
    const displayMpiaData = mpiaTable.rows;

    // Calculated data for charts


    // Calculate Stage vs Defect Contribution dynamic data (Top 3 defects for Process stage)
    const stageVsDefectTop3 = React.useMemo(() => {
        if (!paretoAnalysisData || paretoAnalysisData.length === 0) {
            // Visual fallback if no data
            return [
                { name: 'Raw Material' },
                { name: 'Process', 'Turning Dia': 35, 'MPI': 28, 'Full Turning Length': 22 },
                { name: 'Final' }
            ];
        }

        const sorted = [...(paretoAnalysisData || [])].sort((a, b) => (b.count || b.value) - (a.count || a.value));
        const top3 = sorted.slice(0, 3);
        const processStage = { name: 'Process' };
        top3.forEach(d => {
            processStage[d.name] = d.count || d.value;
        });

        return [
            { name: 'Raw Material' },
            processStage,
            { name: 'Final' }
        ];
    }, [paretoAnalysisData]);

    const top3DefectNames = React.useMemo(() => {
        if (!paretoAnalysisData || paretoAnalysisData.length === 0) {
            return ['Turning Dia', 'MPI', 'Full Turning Length'];
        }
        return [...(paretoAnalysisData || [])]
            .sort((a, b) => (b.count || b.value) - (a.count || a.value))
            .slice(0, 3)
            .map(d => d.name);
    }, [paretoAnalysisData]);

    const handleMprSort = mprTable.toggleSort;
    const handleMauSort = mauTable.toggleSort;
    const handleMpiaSort = mpiaTable.toggleSort;



    const renderSortIcon = (key, config) => {
        if (config.key !== key) return <span style={{ opacity: 0.3, marginLeft: '5px', fontSize: '10px' }}>↕</span>;
        return <span style={{ marginLeft: '5px', color: '#10b981', fontSize: '10px' }}>{config.direction === 'asc' ? '▲' : '▼'}</span>;
    };


    const renderSubContent = () => {
        const isUnderDev = (!isErc && !isSleeper && !isRailPad) || (isSleeper && activeMainCard !== 'summary' && activeMainCard !== 'quality' && activeMainCard !== 'lifecycle' && activeMainCard !== 'feedback' && activeMainCard !== 'reports' && activeMainCard !== 'scada' && activeMainCard !== 'performance' && activeMainCard !== 'sleeper-anomaly');



        if (isUnderDev) {
            return (
                <div className="under-dev-container fade-in" style={{ padding: '2rem 0' }}>
                    <div className="prof-card" style={{
                        height: '450px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: 'rgba(255, 255, 255, 0.8)',
                        backdropFilter: 'blur(10px)',
                        border: '2px dashed #10b981',
                        borderRadius: '24px',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.05)',
                        textAlign: 'center'
                    }}>
                        <div style={{
                            fontSize: '6rem',
                            marginBottom: '1rem',
                            filter: 'drop-shadow(0 10px 15px rgba(0,0,0,0.1))',
                            animation: 'bounce 2s infinite'
                        }}>{isSleeper ? '📊' : '🏗️'}</div>
                        <h2 style={{ fontSize: '32px', color: '#065f46', marginBottom: '10px' }}>
                            {selectedProduct?.toUpperCase()} {isSleeper ? activeMainCard.toUpperCase() : ''}
                        </h2>
                        <h3 style={{ fontSize: '20px', color: '#059669', marginBottom: '20px', fontWeight: '600' }}>
                            Section Under Development
                        </h3>
                        <p style={{ color: '#475569', maxWidth: '450px', lineHeight: '1.6', fontSize: '15px' }}>
                            We are currently integrating data for this {isSleeper ? 'specific analysis' : 'product line'}.
                            Stay tuned for a complete performance overview soon!
                        </p>
                        <div style={{
                            marginTop: '2rem',
                            padding: '10px 20px',
                            background: '#10b981',
                            color: 'white',
                            borderRadius: '30px',
                            fontWeight: '600',
                            fontSize: '14px',
                            boxShadow: '0 4px 6px -1px rgba(16, 185, 129, 0.4)'
                        }}>
                            Coming Soon
                        </div>
                    </div>
                </div>
            );
        }

        // Client-side filtering logic for Performance Matrix
        const uniqueIes = [...new Set((perfData || []).map(d => d.username))].filter(Boolean).sort();
        const uniqueStages = [...new Set((perfData || []).map(d => d.stage))].filter(Boolean).sort();

        const filteredPerfRecords = perfTable.rows;

        return (
            <div className="tab-body-wrapper fade-in">
                {(() => {
                    switch (activeMainCard) {
                        case 'summary':
                            const s = localSummaryData || summaryData || {};
                            const isPrimaryFilterApplied = filterMode === 'vendorwise' ? !!selectedVendorPlant : !!selectedZonalRailway;

                            return (
                                <div className="summary-tab-content">
                                    {/* Global Filters for ERC, Rail Pad, and Sleeper */}
                                    {(isErc || isRailPad || isSleeper) && (
                                        <div className="global-filters rb-filter-glass mb" style={{
                                            display: 'flex', gap: '12px', background: '#f8fafc',
                                            padding: '8px 14px', borderRadius: '12px', border: '1px solid #e2e8f0',
                                            alignItems: 'flex-end', flexWrap: 'wrap'
                                        }}>
                                            <div style={{ order: 0, flex: '0 0 auto' }}>
                                                <div style={{ display: 'inline-flex', background: '#e2e8f0', padding: '3px', borderRadius: '8px', height: '36px', boxSizing: 'border-box', alignItems: 'center' }}>
                                                    <button
                                                        style={{
                                                            padding: '5px 14px', borderRadius: '6px', border: 'none', cursor: 'pointer', fontSize: '13px', fontWeight: '600',
                                                            background: filterMode === 'zonalwise' ? '#fff' : 'transparent',
                                                            color: filterMode === 'zonalwise' ? '#0f172a' : '#64748b',
                                                            boxShadow: filterMode === 'zonalwise' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                                            marginRight: '4px'
                                                        }}
                                                        onClick={() => setFilterMode('zonalwise')}
                                                    >
                                                        Zonalwise
                                                    </button>
                                                    <button
                                                        style={{
                                                            padding: '5px 14px', borderRadius: '6px', border: 'none', cursor: 'pointer', fontSize: '13px', fontWeight: '600',
                                                            background: filterMode === 'vendorwise' ? '#fff' : 'transparent',
                                                            color: filterMode === 'vendorwise' ? '#0f172a' : '#64748b',
                                                            boxShadow: filterMode === 'vendorwise' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
                                                        }}
                                                        onClick={() => setFilterMode('vendorwise')}
                                                    >
                                                        Vendor wise
                                                    </button>
                                                </div>
                                            </div>

                                            <div style={{ flex: '1', minWidth: '220px', order: filterMode === 'vendorwise' ? 1 : 2 }}>
                                                <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', marginBottom: '4px', textTransform: 'uppercase' }}>
                                                    {isSleeper ? 'Vendor' : 'Vendor Plant'}
                                                </label>
                                                <Select
                                                    showSearch
                                                    allowClear
                                                    placeholder={isSleeper ? 'All Vendors' : 'All Vendor Plants'}
                                                    value={selectedVendorPlant || undefined}
                                                    onChange={(val) => {
                                                        setSelectedVendorPlant(val || '');
                                                        if (filterMode === 'vendorwise') setSelectedZonalRailway('');
                                                    }}
                                                    style={{ width: '100%', height: '36px' }}
                                                    popupMatchSelectWidth={false}
                                                    styles={{ popup: { root: { maxWidth: '600px' } } }}
                                                    optionFilterProp="children"
                                                    filterOption={(input, option) =>
                                                        (option?.children ?? option?.title ?? '').toString().toLowerCase().includes(input.toLowerCase())
                                                    }
                                                    disabled={filterMode === 'zonalwise' ? (!selectedZonalRailway || vendorPlants.length === 0) : false}
                                                >
                                                    {vendorPlants.map((vp, i) => {
                                                        const label = isSleeper
                                                            ? (vp.companyName || vp.unitName)
                                                            : isRailPad
                                                            ? (vp.unitName || vp.companyName)
                                                            : (vp.unitName && vp.unitName !== vp.companyName ? `${vp.companyName} - ${vp.unitName}` : (vp.unitName || vp.companyName));
                                                        return (
                                                            <Option
                                                                key={i}
                                                                value={vp.poiCode}
                                                                title={`${vp.companyName || ''}`}
                                                            >
                                                                {label}
                                                            </Option>
                                                        );
                                                    })}
                                                </Select>
                                            </div>
                                            <div style={{ flex: '1', minWidth: '170px', order: filterMode === 'zonalwise' ? 1 : 2 }}>
                                                <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', marginBottom: '4px', textTransform: 'uppercase' }}>
                                                    Zonal Railway
                                                </label>
                                                <Select
                                                    showSearch
                                                    allowClear
                                                    placeholder="All Zonal Railways"
                                                    value={selectedZonalRailway || undefined}
                                                    onChange={(val) => {
                                                        setSelectedZonalRailway(val || '');
                                                        if (filterMode === 'zonalwise') setSelectedVendorPlant('');
                                                    }}
                                                    style={{ width: '100%', height: '36px' }}
                                                    popupMatchSelectWidth={false}
                                                    optionFilterProp="children"
                                                    filterOption={(input, option) =>
                                                        (option?.children ?? '').toString().toLowerCase().includes(input.toLowerCase())
                                                    }
                                                    disabled={filterMode === 'vendorwise' ? (!selectedVendorPlant || zonalRailways.length === 0) : false}
                                                >
                                                    {zonalRailways.map((zr, i) => (
                                                        <Option key={i} value={zr}>{zr}</Option>
                                                    ))}
                                                </Select>
                                            </div>
                                            <div style={{ flex: '1', minWidth: '150px', order: 3 }}>
                                                <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', marginBottom: '4px', textTransform: 'uppercase' }}>Date Range</label>
                                                <Select
                                                    value={dateFilterType || null}
                                                    placeholder="Select Date Range"
                                                    onChange={(val) => setDateFilterType(val || 'current_fy')}
                                                    style={{ width: '100%', height: '36px' }}
                                                    disabled={false}
                                                >
                                                    <Option value="current_fy">Current Fin. Year</Option>
                                                    <Option value="last_1_month">Last 1 Month</Option>
                                                    <Option value="last_3_months">Last 3 Months</Option>
                                                    <Option value="last_6_months">Last 6 Months</Option>
                                                    <Option value="custom">Custom Range</Option>
                                                </Select>
                                            </div>
                                            <div style={{ flex: '1', minWidth: '130px', order: 4 }}>
                                                <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', marginBottom: '4px', textTransform: 'uppercase' }}>From Date</label>
                                                <input
                                                    type="date"
                                                    value={filterStartDate || ''}
                                                    max={filterEndDate || undefined}
                                                    onChange={(e) => {
                                                        const newStart = e.target.value;
                                                        setFilterStartDate(newStart);
                                                        setDateFilterType('custom');
                                                        // If From > To, reset To date to match From
                                                        if (filterEndDate && newStart > filterEndDate) {
                                                            setFilterEndDate(newStart);
                                                        }
                                                    }}
                                                    disabled={false}
                                                    style={{
                                                        width: '100%', height: '36px', padding: '0 11px',
                                                        border: '1px solid #d9d9d9', borderRadius: '6px',
                                                        backgroundColor: '#fff',
                                                        color: 'rgba(0, 0, 0, 0.88)', fontSize: '14px'
                                                    }}
                                                />
                                            </div>
                                            <div style={{ flex: '1', minWidth: '130px', order: 5 }}>
                                                <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', marginBottom: '4px', textTransform: 'uppercase' }}>To Date</label>
                                                <input
                                                    type="date"
                                                    value={filterEndDate || ''}
                                                    min={filterStartDate || undefined}
                                                    onChange={(e) => {
                                                        const newEnd = e.target.value;
                                                        setFilterEndDate(newEnd);
                                                        setDateFilterType('custom');
                                                        // If To < From, reset From date to match To
                                                        if (filterStartDate && newEnd < filterStartDate) {
                                                            setFilterStartDate(newEnd);
                                                        }
                                                    }}
                                                    disabled={false}
                                                    style={{
                                                        width: '100%', height: '36px', padding: '0 11px',
                                                        border: '1px solid #d9d9d9', borderRadius: '6px',
                                                        backgroundColor: '#fff',
                                                        color: 'rgba(0, 0, 0, 0.88)', fontSize: '14px'
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {isDashboardLoading ? (
                                        <div style={{ marginTop: '10px' }}>
                                            <div className="g4 mb">
                                                <div className="prof-card" style={{ padding: '24px' }}><Skeleton active paragraph={{ rows: 2 }} title={false} /></div>
                                                <div className="prof-card" style={{ padding: '24px' }}><Skeleton active paragraph={{ rows: 2 }} title={false} /></div>
                                                <div className="prof-card" style={{ padding: '24px' }}><Skeleton active paragraph={{ rows: 2 }} title={false} /></div>
                                                <div className="prof-card" style={{ padding: '24px' }}><Skeleton active paragraph={{ rows: 2 }} title={false} /></div>
                                            </div>
                                            <div className="g4 mb">
                                                <div className="prof-card" style={{ padding: '24px', gridColumn: 'span 2' }}><Skeleton active paragraph={{ rows: 4 }} title={false} /></div>
                                                <div className="prof-card" style={{ padding: '24px', gridColumn: 'span 2' }}><Skeleton active paragraph={{ rows: 4 }} title={false} /></div>
                                            </div>
                                        </div>
                                    ) : isRailPad ? (
                                        <RailPadSummary
                                            summaryData={localSummaryData || {}}
                                            inspectionCallStatus={localInspectionCallStatus || []}
                                            inspectionDetails={localInspectionDetails || []}
                                            icIssuedData={icIssuedData}
                                            totalCallsData={totalCallsData}
                                            onPoIssuedClick={handlePoIssuedClick}
                                            onInspectionCallClick={handleInspectionCallClick}
                                            onTotalCallsClick={handleTotalCallsClick}
                                            onIcIssuedClick={() => setIsIcIssuedModalOpen(true)}
                                            onTrendCardClick={handleOpenTrendModal}
                                            vendor={selectedVendorPlant}
                                            zone={selectedZonalRailway}
                                            filterStartDate={filterStartDate}
                                            filterEndDate={filterEndDate}
                                        />
                                    ) : isSleeper ? (
                                        <SleeperSummary
                                            summaryData={localSummaryData || summaryData || {}}
                                            inspectionCallStatus={localInspectionCallStatus || []}
                                            inspectionDetails={localInspectionDetails || []}
                                            icIssuedData={icIssuedData}
                                            totalCallsData={totalCallsData}
                                            onPoIssuedClick={handlePoIssuedClick}
                                            onInspectionCallClick={handleInspectionCallClick}
                                            onTotalCallsClick={handleTotalCallsClick}
                                            onIcIssuedClick={() => setIsIcIssuedModalOpen(true)}
                                            onTrendCardClick={handleOpenTrendModal}
                                            refreshTick={refreshTick}
                                            filterApplied={isPrimaryFilterApplied}
                                            vendor={selectedVendorPlant}
                                            zone={selectedZonalRailway}
                                            filterStartDate={filterStartDate}
                                            filterEndDate={filterEndDate}
                                            filterMode={filterMode}
                                            filterData={localSleeperSummaryData}
                                            isDashboardLoading={isDashboardLoading}
                                        />
                                    ) : (
                                        <div className="erc-summary-container rps-glass fade-in">
                                            <div className="g3 mb">
                                                <div className="prof-card card-dark-green"
                                                    style={{ textAlign: 'center', cursor: 'pointer' }}
                                                    onClick={handlePoIssuedClick}
                                                >
                                                    <span className="rps-icon"><i className="fa-solid fa-file-signature"></i></span>
                                                    <div className="kpi-lbl">PO Issued</div>
                                                    <div className="kpi-val"><CountUp value={s.poIssued ?? 0} /></div>
                                                    <div className="kpi-sub">Nos.</div>
                                                </div>
                                                <div className="prof-card card-ocean" style={{ textAlign: 'center' }}>
                                                    <span className="rps-icon"><i className="fa-solid fa-boxes-stacked"></i></span>
                                                    <div className="kpi-lbl">PO Quantity</div>
                                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '4px' }}>
                                                        <div style={{ borderRight: '1px solid rgba(255,255,255,0.2)', paddingRight: '4px' }}>
                                                            <div className="kpi-val" style={{ fontSize: '26px' }}><LakhsValue value={s.poQuantityNos || 0} /></div>
                                                            <div className="kpi-sub" style={{ fontSize: '11px', opacity: 0.9 }}>Nos.</div>
                                                        </div>
                                                        <div style={{ paddingLeft: '4px' }}>
                                                            <div className="kpi-val" style={{ fontSize: '26px' }}><CountUp value={s.poQuantityMt || 0} /></div>
                                                            <div className="kpi-sub" style={{ fontSize: '11px', opacity: 0.9 }}>MT</div>
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="prof-card card-indigo" style={{ textAlign: 'center' }}>
                                                    <span className="rps-icon"><i className="fa-solid fa-circle-check"></i></span>
                                                    <div className="kpi-lbl">Final Inspection Qty</div>
                                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '4px' }}>
                                                        <div style={{ borderRight: '1px solid rgba(255,255,255,0.2)', paddingRight: '4px' }}>
                                                            <div className="kpi-val" style={{ fontSize: '26px' }}><LakhsValue value={s.finalInspectionQuantity || 0} /></div>
                                                            <div className="kpi-sub" style={{ fontSize: '11px', opacity: 0.9 }}>Nos.</div>
                                                        </div>
                                                        <div style={{ paddingLeft: '4px' }}>
                                                            <div className="kpi-val" style={{ fontSize: '26px' }}><CountUp value={Number((s.finalInspectionQuantityMt || 0).toFixed(3))} /></div>
                                                            <div className="kpi-sub" style={{ fontSize: '11px', opacity: 0.9 }}>MT</div>
                                                        </div>
                                                    </div>
                                                </div>

                                            </div>

                                            <div className="sec-title-flex" style={{ marginBottom: '12px', marginTop: '10px' }}>
                                                <span style={{ fontSize: '14px', fontWeight: '700', color: '#166534' }}>Stagewise Inspection Call Status</span>
                                            </div>
                                            <div className="g5 mb">
                                                <div className="prof-card" style={{ padding: '15px', borderLeft: '4px solid #3b82f6', background: '#eff6ff' }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                                        <span style={{ fontSize: '14px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>Total Calls</span>
                                                        <span className="prof-badge" style={{ background: '#bfdbfe', color: '#1e3a8a', fontSize: '10px' }}>Nos.</span>
                                                    </div>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', textAlign: 'center' }}>
                                                        <div onClick={() => handleTotalCallsClick('Open')} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer', background: 'rgba(255,255,255,0.7)', padding: '8px 4px', borderRadius: '6px', transition: 'all 0.2s', flex: 1 }} onMouseEnter={e => e.currentTarget.style.background = '#dbeafe'} onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.7)'} title="Click to view Open calls">
                                                            <span style={{ fontSize: '10px', color: '#64748b', fontWeight: '700', lineHeight: '1.2', marginBottom: '4px' }}>TOTAL<br />OPEN</span>
                                                            <span style={{ fontSize: '18px', fontWeight: '800', color: '#3b82f6' }}><CountUp value={totalCallsData?.totalOpenCalls || 0} /></span>
                                                        </div>
                                                        <div onClick={() => handleTotalCallsClick('Under Inspection')} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer', background: 'rgba(255,255,255,0.7)', padding: '8px 4px', borderRadius: '6px', transition: 'all 0.2s', flex: 1 }} onMouseEnter={e => e.currentTarget.style.background = '#dbeafe'} onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.7)'} title="Click to view Under Inspection calls">
                                                            <span style={{ fontSize: '10px', color: '#64748b', fontWeight: '700', lineHeight: '1.2', marginBottom: '4px' }}>UNDER<br />INSPECTION</span>
                                                            <span style={{ fontSize: '18px', fontWeight: '800', color: '#f59e0b' }}><CountUp value={totalCallsData?.totalUnderInspectionCalls || 0} /></span>
                                                        </div>
                                                        <div onClick={() => handleTotalCallsClick('Pending')} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer', background: 'rgba(255,255,255,0.7)', padding: '8px 4px', borderRadius: '6px', transition: 'all 0.2s', flex: 1 }} onMouseEnter={e => e.currentTarget.style.background = '#dbeafe'} onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.7)'} title="Click to view Pending calls">
                                                            <span style={{ fontSize: '10px', color: '#64748b', fontWeight: '700', lineHeight: '1.2', marginBottom: '4px' }}>PENDING<br />CALLS</span>
                                                            <span style={{ fontSize: '18px', fontWeight: '800', color: '#ef4444' }}><CountUp value={totalCallsData?.totalPendingCalls || 0} /></span>
                                                        </div>
                                                    </div>
                                                </div>
                                                {[{ id: 'RM', label: 'Raw Material' }, { id: 'Process', label: 'Process' }, { id: 'Final', label: 'Final Product' }].map((catObj, idx) => {
                                                    const cat = catObj.id;
                                                    const activeData = localInspectionCallStatus?.length > 0 ? localInspectionCallStatus : (inspectionCallStatusData?.length > 0 ? inspectionCallStatusData : staticInspectionCallsData);
                                                    const d = activeData.find(x => x.name === cat || x.category === cat);
                                                    return (
                                                        <div className="prof-card" key={idx} style={{
                                                            padding: '15px',
                                                            borderLeft: cat === 'RM' ? '4px solid #3b82f6' : cat === 'Process' ? '4px solid #f59e0b' : '4px solid #ef4444',
                                                            background: cat === 'RM' ? '#eff6ff' : cat === 'Process' ? '#fff7ed' : '#fef2f2'
                                                        }}>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                                                <span style={{ fontSize: '14px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>{catObj.label}</span>
                                                                <span className="prof-badge" style={{ background: '#f8fafc', color: '#64748b', fontSize: '10px' }}>CALLS</span>
                                                            </div>
                                                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                                                                <div
                                                                    style={{ cursor: 'pointer', padding: '6px', borderRadius: '8px', transition: 'all 0.2s' }}
                                                                    onClick={() => handleInspectionCallClick(cat, 'Under Inspection')}
                                                                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(245, 158, 11, 0.12)'}
                                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                                                    title="Click to view Under Inspection calls"
                                                                >
                                                                    <div style={{ fontSize: '10px', color: '#64748b', fontWeight: '700' }}>UNDER INSPECTION</div>
                                                                    <div style={{ fontSize: '28px', fontWeight: '800', color: '#f59e0b' }}><CountUp value={d?.under || 0} /></div>
                                                                </div>
                                                                <div
                                                                    style={{ textAlign: 'right', cursor: 'pointer', padding: '6px', borderRadius: '8px', transition: 'all 0.2s' }}
                                                                    onClick={() => handleInspectionCallClick(cat, 'Pending')}
                                                                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(239, 68, 68, 0.12)'}
                                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                                                    title="Click to view Pending calls"
                                                                >
                                                                    <div style={{ fontSize: '10px', color: '#64748b', fontWeight: '700' }}>PENDING</div>
                                                                    <div style={{ fontSize: '28px', fontWeight: '800', color: '#ef4444' }}><CountUp value={d?.pending || 0} /></div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                                {/* IC ISSUED Card moved to the right */}
                                                <div className="prof-card card-gold"
                                                    style={{ textAlign: 'center', cursor: 'pointer', background: 'linear-gradient(135deg, #f59e0b, #d97706)' }}
                                                    onClick={() => setIsIcIssuedModalOpen(true)}
                                                    title="Click to view stage-wise breakdown"
                                                >
                                                    <span className="rps-icon"><i className="fa-solid fa-certificate"></i></span>
                                                    <div className="kpi-lbl">IC Issued</div>
                                                    <div style={{ marginTop: '12px' }}>
                                                        <div className="kpi-val" style={{ fontSize: '32px' }}><CountUp value={icIssuedData.total || 0} /></div>
                                                        <div className="kpi-sub" style={{ fontSize: '11px', opacity: 0.9, marginTop: '2px' }}>Total Calls</div>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="sec-title-flex" style={{ marginBottom: '12px' }}>
                                                <span style={{ fontSize: '14px', fontWeight: '700', color: '#166534' }}>Inspection Details</span>
                                            </div>
                                            <div className="g3 mb">
                                                {[{ id: 'RM', label: 'Raw Material' }, { id: 'Process', label: 'Process' }, { id: 'Final', label: 'Final Product' }].map((catObj, idx) => {
                                                    const cat = catObj.id;
                                                    const activeDetails = localInspectionDetails?.length > 0 ? localInspectionDetails : (inspectionDetailsData?.length > 0 ? inspectionDetailsData : staticInspectionDetailsData);
                                                    const d = activeDetails.find(x => x.name === cat);
                                                    return (
                                                        <div className="prof-card" key={idx} style={{
                                                            padding: '15px',
                                                            borderLeft: cat === 'RM' ? '4px solid #0d9488' : cat === 'Process' ? '4px solid #7c3aed' : '4px solid #db2777',
                                                            background: cat === 'RM' ? '#f0fdfa' : cat === 'Process' ? '#f5f3ff' : '#fff1f2'
                                                        }}>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                                                <span style={{ fontSize: '14px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>{catObj.label}</span>
                                                                <span className="prof-badge" style={{ background: '#f8fafc', color: '#64748b', fontSize: '10px' }}>Nos.</span>
                                                            </div>
                                                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                                                                <div>
                                                                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>ACCEPTED (Nos.)</div>
                                                                    <div style={{ fontSize: '26px', fontWeight: '800', color: '#22c55e' }}><LakhsValue value={d?.accepted || 0} /></div>
                                                                </div>
                                                                <div style={{ textAlign: 'right' }}>
                                                                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>REJECTED (Nos.)</div>
                                                                    <div style={{ fontSize: '26px', fontWeight: '800', color: '#ef4444' }}><CountUp value={d?.rejected || 0} /></div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>

                                            <div className="prof-card">
                                                <div className="sec-title">Production & Rejection</div>
                                                {(() => {
                                                    // Rejection % is for IC / calls closed (sent to IBS) in the selected filters only: use the
                                                    // filtered Inspection Details and never the all-India, static or unfiltered backend values,
                                                    // so a zone with no closed calls shows 0% instead of someone else's number.
                                                    const activeDetails = localInspectionDetails || [];

                                                    const procData = activeDetails.find(x => x.name === 'Process');
                                                    const pAcc = procData?.accepted || 0;
                                                    const pRej = procData?.rejected || 0;
                                                    const pInsp = pAcc + pRej;
                                                    const pRejPct = pInsp > 0 ? (pRej * 100) / pInsp : 0;

                                                    const rmData = activeDetails.find(x => x.name === 'RM');
                                                    const rmAcc = rmData?.accepted || 0;
                                                    const rmRej = rmData?.rejected || 0;
                                                    const rmInsp = rmAcc + rmRej;
                                                    const rmRejPct = rmInsp > 0 ? (rmRej * 100) / rmInsp : 0;

                                                    const finalData = activeDetails.find(x => x.name === 'Final');
                                                    const fAcc = finalData?.accepted || 0;
                                                    const fRej = finalData?.rejected || 0;
                                                    const fInsp = fAcc + fRej;
                                                    const fRejPct = fInsp > 0 ? (fRej * 100) / fInsp : 0;

                                                    const avgProd = localAvgProduction !== null ? localAvgProduction : (s.avgProductionPerDay ?? 0);

                                                    return (
                                                        <div className="g4">
                                                            <div
                                                                className="prof-card card-spring-green interactive-trend-card"
                                                                style={{ textAlign: 'center', cursor: 'pointer' }}
                                                                onClick={() => handleOpenTrendModal('production', 'ERC')}
                                                                title="Click to view Production Trendline"
                                                            >
                                                                <i className="fa-solid fa-chart-line trend-cue-icon"></i>
                                                                <div className="kpi-lbl">Avg Production/Day</div>
                                                                <div className="kpi-val"><CountUp value={Math.round(avgProd)} /></div>
                                                                <div className="kpi-sub">Nos.</div>
                                                            </div>
                                                            <div
                                                                className="prof-card card-gold interactive-trend-card"
                                                                style={{ textAlign: 'center', cursor: 'pointer' }}
                                                                onClick={() => handleOpenTrendModal('rmRejection', 'ERC')}
                                                                title="Click to view RM Rejection Trendline"
                                                            >
                                                                <i className="fa-solid fa-chart-line trend-cue-icon"></i>
                                                                <div className="kpi-lbl">RM Rejection</div>
                                                                <div className="kpi-val"><CountUp value={formatDecimal(rmRejPct)} />%</div>
                                                                <div className="prof-prog"><div className="prof-prog-f" style={{ width: `${Math.min(100, rmRejPct * 10)}%`, background: '#eab308' }}></div></div>
                                                            </div>
                                                            <div
                                                                className="prof-card card-lime interactive-trend-card"
                                                                style={{ textAlign: 'center', cursor: 'pointer' }}
                                                                onClick={() => handleOpenTrendModal('processRejection', 'ERC')}
                                                                title="Click to view Process Rejection Trendline"
                                                            >
                                                                <i className="fa-solid fa-chart-line trend-cue-icon"></i>
                                                                <div className="kpi-lbl">Process Rejection</div>
                                                                <div className="kpi-val"><CountUp value={formatDecimal(pRejPct)} />%</div>
                                                                <div className="prof-prog"><div className="prof-prog-f" style={{ width: `${Math.min(100, pRejPct * 10)}%`, background: '#84cc16' }}></div></div>
                                                            </div>
                                                            <div
                                                                className="prof-card card-ruby interactive-trend-card"
                                                                style={{ textAlign: 'center', cursor: 'pointer' }}
                                                                onClick={() => handleOpenTrendModal('finalRejection', 'ERC')}
                                                                title="Click to view Final Rejection Trendline"
                                                            >
                                                                <i className="fa-solid fa-chart-line trend-cue-icon"></i>
                                                                <div className="kpi-lbl">Final Rejection</div>
                                                                <div className="kpi-val"><CountUp value={formatDecimal(fRejPct)} />%</div>
                                                                <div className="prof-prog"><div className="prof-prog-f" style={{ width: `${Math.min(100, fRejPct * 10)}%`, background: '#e11d48' }}></div></div>
                                                            </div>
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );

                        case 'quality':
                            if (isSleeper) {
                                return <SleeperProcessQuality refreshTick={refreshTick} />;
                            }
                            if (isRailPad) {
                                return <RailPadProcessQuality
                                    paretoData={paretoAnalysisData}
                                    rejectionTrendData={monthlyRejectionTrendData}
                                    refreshTick={refreshTick}
                                />;
                            }
                            return (
                                <div className="quality-tab-content fade-in">
                                    {/* ERC Sub-tab switcher */}
                                    <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', background: '#f1f5f9', padding: '4px', borderRadius: '8px', width: 'fit-content' }}>
                                        <button
                                            style={{
                                                padding: '8px 18px',
                                                borderRadius: '6px',
                                                fontWeight: '700',
                                                fontSize: '13px',
                                                border: 'none',
                                                cursor: 'pointer',
                                                transition: 'all 0.2s',
                                                background: ercQualitySubTab === 'table' ? '#0f172a' : 'transparent',
                                                color: ercQualitySubTab === 'table' ? '#ffffff' : '#64748b',
                                                boxShadow: ercQualitySubTab === 'table' ? '0 2px 4px rgba(0,0,0,0.1)' : 'none'
                                            }}
                                            onClick={() => setErcQualitySubTab('table')}
                                        >
                                            <i className="fa-solid fa-table-cells mr-2"></i> Process Inspection Quality Table
                                        </button>
                                        <button
                                            style={{
                                                padding: '8px 18px',
                                                borderRadius: '6px',
                                                fontWeight: '700',
                                                fontSize: '13px',
                                                border: 'none',
                                                cursor: 'pointer',
                                                transition: 'all 0.2s',
                                                background: ercQualitySubTab === 'charts' ? '#0f172a' : 'transparent',
                                                color: ercQualitySubTab === 'charts' ? '#ffffff' : '#64748b',
                                                boxShadow: ercQualitySubTab === 'charts' ? '0 2px 4px rgba(0,0,0,0.1)' : 'none'
                                            }}
                                            onClick={() => setErcQualitySubTab('charts')}
                                        >
                                            <i className="fa-solid fa-chart-pie mr-2"></i> Chart Section
                                        </button>
                                    </div>

                                    {ercQualitySubTab === 'table' ? (
                                        <ProcessInspectionQualityTable refreshTick={refreshTick} />
                                    ) : (
                                        <>
                                            {/* Filters Bar for Chart Section */}
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#ffffff', padding: '12px 18px', borderRadius: '10px', border: '1px solid #e2e8f0', marginBottom: '16px', flexWrap: 'wrap', gap: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: '600', color: '#475569' }}>
                                                        <label>From</label>
                                                        <input type="date" value={fromDate} onChange={(e) => setFromDate && setFromDate(e.target.value)} style={{ border: '1px solid #cbd5e1', borderRadius: '6px', padding: '5px 10px', fontSize: '13px', background: '#f8fafc' }} />
                                                    </div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: '600', color: '#475569' }}>
                                                        <label>To</label>
                                                        <input type="date" value={toDate} onChange={(e) => setToDate && setToDate(e.target.value)} style={{ border: '1px solid #cbd5e1', borderRadius: '6px', padding: '5px 10px', fontSize: '13px', background: '#f8fafc' }} />
                                                    </div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: '600', color: '#475569' }}>
                                                        <label>Manufacturer</label>
                                                        <Select
                                                            mode="multiple"
                                                            allowClear
                                                            style={{ minWidth: '240px', maxWidth: '380px' }}
                                                            placeholder="All Manufacturers"
                                                            value={chartFilterManufacturers}
                                                            onChange={setChartFilterManufacturers}
                                                            maxTagCount="responsive"
                                                        >
                                                            {Array.from(new Set([
                                                                ...(manufacturerRejectionData || []).map(m => m.name),
                                                                ...(processPerformanceData?.topPerforming || []).map(m => m.name),
                                                                ...(processPerformanceData?.worstPerforming || []).map(m => m.name),
                                                                ...(mpiaData || []).map(m => m.manufacture)
                                                            ])).filter(Boolean).sort().map(m => (
                                                                <Option key={m} value={m}>{m}</Option>
                                                            ))}
                                                        </Select>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="sec-title" style={{ fontSize: '14px', marginBottom: '10px' }}>Railway Quality Surveillance · ERC Defect Analysis</div>

                                    {/* KPI Row exactly from Index 5, adjusted to hide Total Defects */}
                                    {(() => {
                                        const pAcc = localProcessOverallRejection?.accepted || 0;
                                        const pRej = localProcessOverallRejection?.rejected || 0;
                                        const pInsp = pAcc + pRej;
                                        const pRejPct = pInsp > 0 ? (pRej * 100) / pInsp : 0;

                                        return (
                                            <div className="g3 mb">
                                                <div className="prof-card" style={{ textAlign: 'center', background: '#fef2f2', border: '1px solid #fee2e2' }}>
                                                    <div className="kpi-lbl" style={{ color: '#991b1b' }}>Process Overall Rejection %</div>
                                                    <div className="kpi-val" style={{ color: '#dc2626' }}>{formatDecimal(pRejPct)}%</div>
                                                </div>
                                                <div className="prof-card card-mint" style={{ textAlign: 'center' }}>
                                                    <div className="kpi-lbl" style={{ color: '#15803d' }}>Top Defect</div>
                                                    <div style={{ fontSize: '16px', fontWeight: '800', marginTop: '8px', color: '#166534' }}>{paretoAnalysisData?.[0]?.name || 'Turning Length'}</div>
                                                </div>
                                                <div className="prof-card" style={{ textAlign: 'center', background: '#fffbeb', border: '1px solid #fef3c7' }}>
                                                    <div className="kpi-lbl" style={{ color: '#92400e' }}>Plant with Max Rejection</div>
                                                    <div style={{ fontSize: '12px', fontWeight: '800', marginTop: '8px', color: '#78350f', lineHeight: '1.2' }}>
                                                        {processPerformanceData?.worstPerforming?.filter(c => c.name !== 'Dummy Po Hyd Company').length > 0 ? processPerformanceData.worstPerforming.filter(c => c.name !== 'Dummy Po Hyd Company')[0]?.name : manufacturerRejectionData?.length > 0 ? [...manufacturerRejectionData].sort((a, b) => b.value - a.value)[0]?.name : 'Adinath Industries'}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })()}

                                    {/* Analysis Grid (3x2) exactly from Index 5 */}
                                    <div className="g2 mb">
                                        <div className="prof-card">
                                            <div className="sec-title">Defect Distribution</div>
                                            <div className="chart-wrap" style={{ height: '210px' }}>
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <PieChart>
                                                        <Pie
                                                            data={[...(stepWiseRejectionData || [])].sort((a, b) => (b.value || 0) - (a.value || 0))}
                                                            innerRadius={60}
                                                            outerRadius={90}
                                                            paddingAngle={3}
                                                            dataKey="value"
                                                        >
                                                            {[...(stepWiseRejectionData || [])].sort((a, b) => (b.value || 0) - (a.value || 0)).map((entry, i) => {
                                                                const colors = ['#3b82f6', '#f59e0b', '#8b5cf6', '#ef4444', '#10b981', '#06b6d4', '#f43f5e', '#14b8a6', '#64748b', '#84cc16'];
                                                                return <Cell key={`cell-${i}`} fill={entry.color || colors[i % colors.length]} />;
                                                            })}
                                                        </Pie>
                                                        <Tooltip formatter={(v) => `${v}%`} />
                                                        <Legend
                                                            layout="vertical"
                                                            align="right"
                                                            verticalAlign="middle"
                                                            content={({ payload }) => {
                                                                const sorted = [...(payload || [])].sort(
                                                                    (a, b) => (b.payload?.value || 0) - (a.payload?.value || 0)
                                                                );
                                                                return (
                                                                    <div style={{ paddingLeft: '20px', lineHeight: '28px', fontSize: '14px', fontWeight: 'bold' }}>
                                                                        {sorted.map((entry, i) => (
                                                                            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                                                <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: entry.color, flexShrink: 0 }} />
                                                                                <span style={{ color: entry.color, fontWeight: '700', display: 'inline-flex', justifyContent: 'space-between', width: '160px' }}>
                                                                                    <span>{entry.value}</span>
                                                                                    <span>{entry.payload?.value}%</span>
                                                                                </span>
                                                                            </div>
                                                                        );
                                                                    }}
                                                                />
                                                            </PieChart>
                                                        </ResponsiveContainer>
                                                    </div>
                                                </div>
                                                <div className="prof-card">
                                                    <div className="sec-title">Pareto Analysis</div>
                                                    <div className="chart-wrap" style={{ height: '380px' }}>
                                                        <ResponsiveContainer width="100%" height="100%">
                                                            <ComposedChart data={paretoAnalysisData?.length ? paretoAnalysisData.map(d => ({
                                                                ...d,
                                                                count: d.value || 0,
                                                                percentage: d.percentage || 0,
                                                                cumulativePercentage: d.cumulative || 0
                                                            })) : []} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                                                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                                                <XAxis
                                                                    dataKey="name"
                                                                    axisLine={false}
                                                                    tickLine={false}
                                                                    interval={0}
                                                                    height={100}
                                                                    tick={({ x, y, payload }) => (
                                                                        <g transform={`translate(${x},${y + 10})`}>
                                                                            <text
                                                                                x={0}
                                                                                y={0}
                                                                                dy={3.5}
                                                                                transform="rotate(-45)"
                                                                                textAnchor="end"
                                                                                fill="#475569"
                                                                                style={{ fontSize: '12px', fontWeight: 'bold', fontFamily: 'sans-serif' }}
                                                                            >
                                                                                {payload.value.length > 22
                                                                                    ? payload.value.substring(0, 20) + '…'
                                                                                    : payload.value}
                                                                            </text>
                                                                        </g>
                                                                    )}
                                                                />
                                                                <YAxis yAxisId="left" axisLine={false} tickLine={false} style={{ fontSize: '12px', fontWeight: 'bold' }} />
                                                                <YAxis
                                                                    yAxisId="right"
                                                                    orientation="right"
                                                                    axisLine={false}
                                                                    tickLine={false}
                                                                    unit="%"
                                                                    style={{ fontSize: '12px', fontWeight: 'bold' }}
                                                                    domain={[0, 100]}
                                                                />
                                                                <Tooltip />
                                                                <Bar yAxisId="left" dataKey="count" fill="#16a34a" radius={[2, 2, 0, 0]} barSize={20} />
                                                                <Line
                                                                    yAxisId="right"
                                                                    type="monotone"
                                                                    dataKey="percentage"
                                                                    stroke="#ef4444"
                                                                    strokeWidth={2}
                                                                    dot={{ r: 4, fill: '#ef4444', strokeWidth: 1, stroke: '#fff' }}
                                                                    activeDot={{ r: 6 }}
                                                                />
                                                            </ComposedChart>
                                                        </ResponsiveContainer>
                                                    </div>
                                                </div>
                                                <div className="prof-card">
                                                    <div className="sec-title">Stage-wise Rejection %</div>
                                                    <div className="chart-wrap" style={{ height: '170px' }}>
                                                        <ResponsiveContainer width="100%" height="100%">
                                                            <BarChart data={qualityRejectionData?.length ? qualityRejectionData : [{ name: 'Raw Material', value: 0.8 }, { name: 'Process', value: 1.6 }, { name: 'Final', value: 0.9 }]}>
                                                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0fdf4" />
                                                                <XAxis dataKey="name" axisLine={false} tickLine={false} style={{ fontSize: '12px', fontWeight: 'bold' }} />
                                                                <YAxis axisLine={false} tickLine={false} unit="%" style={{ fontSize: '12px', fontWeight: 'bold' }} />
                                                                <Tooltip />
                                                                <Bar dataKey="value" radius={[4, 4, 0, 0]} barSize={40}>
                                                                    {qualityRejectionData?.map((entry, index) => (
                                                                        <Cell key={`cell-${index}`} fill={index === 0 ? '#22c55e' : index === 1 ? '#f59e0b' : '#ef4444'} />
                                                                    )) || [<Cell fill="#22c55e" />, <Cell fill="#f59e0b" />, <Cell fill="#ef4444" />]}
                                                                </Bar>
                                                            </BarChart>
                                                        </ResponsiveContainer>
                                                    </div>
                                                </div>
                                                <div className="prof-card">
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                                                        <div className="sec-title" style={{ marginBottom: 0 }}>Rejection % by RM Manufacturer</div>
                                                    </div>
                                                    <div className="chart-wrap" style={{ height: '170px' }}>
                                                        <ResponsiveContainer width="100%" height="100%">
                                                            <BarChart data={manufacturerRejectionData?.length ? [...manufacturerRejectionData].sort((a, b) => b.value - a.value).slice(0, 5) : [
                                                                { name: 'JSPL', value: 0.9 },
                                                                { name: 'RINL', value: 1.2 },
                                                                { name: 'Neco Jaiswal', value: 1.8 },
                                                                { name: 'Bhushan', value: 1.1 },
                                                                { name: 'Surya', value: 0.7 }
                                                            ]}>
                                                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                                                <XAxis
                                                                    dataKey="name"
                                                                    axisLine={false}
                                                                    tickLine={false}
                                                                    style={{ fontSize: '12px', fontWeight: 'bold' }}
                                                                    tickFormatter={(name) => name.length > 12 ? name.substring(0, 10) + '...' : name}
                                                                />
                                                                <YAxis axisLine={false} tickLine={false} unit="%" style={{ fontSize: '12px', fontWeight: 'bold' }} />
                                                                <Tooltip formatter={(v) => `${v}%`} />
                                                                <Bar dataKey="value" fill="#166534" radius={[4, 4, 0, 0]} barSize={24}>
                                                                    <LabelList dataKey="value" position="top" formatter={(v) => `${formatDecimal(v)}%`} style={{ fontSize: '12px', fill: '#166534', fontWeight: 'bold' }} />
                                                                </Bar>
                                                            </BarChart>
                                                        </ResponsiveContainer>
                                                    </div>
                                                </div>
                                                <div className="prof-card">
                                                    <div className="sec-title">Monthly Rejection Trend</div>
                                                    <div className="chart-wrap" style={{ height: '170px' }}>
                                                        <ResponsiveContainer width="100%" height="100%">
                                                            <AreaChart data={monthlyRejectionTrendData}>
                                                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0fdf4" />
                                                                <XAxis dataKey="name" axisLine={false} tickLine={false} style={{ fontSize: '12px', fontWeight: 'bold' }} />
                                                                <YAxis axisLine={false} tickLine={false} style={{ fontSize: '12px', fontWeight: 'bold' }} />
                                                                <Tooltip />
                                                                <Area type="monotone" dataKey="value" stroke="#16a34a" fill="rgba(22,163,74,0.1)" strokeWidth={3} dot={{ r: 4, fill: '#16a34a' }} />
                                                            </AreaChart>
                                                        </ResponsiveContainer>
                                                    </div>
                                                </div>
                                                <div className="prof-card">
                                                    <div className="sec-title">Stage vs Defect Contribution</div>
                                                    <div className="chart-wrap" style={{ height: '170px' }}>
                                                        <ResponsiveContainer width="100%" height="100%">
                                                            <BarChart data={stageVsDefectTop3} margin={{ bottom: 5 }}>
                                                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0fdf4" />
                                                                <XAxis dataKey="name" axisLine={false} tickLine={false} style={{ fontSize: '12px', fontWeight: 'bold' }} />
                                                                <YAxis axisLine={false} tickLine={false} style={{ fontSize: '12px', fontWeight: 'bold' }} />
                                                                <Tooltip />
                                                                <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', fontWeight: 'bold', paddingTop: '10px' }} />
                                                                {top3DefectNames.map((name, i) => (
                                                                    <Bar
                                                                        key={name}
                                                                        dataKey={name}
                                                                        fill={i === 0 ? '#3b82f6' : i === 1 ? '#f59e0b' : '#ef4444'}
                                                                        radius={[4, 4, 0, 0]}
                                                                        barSize={20}
                                                                    />
                                                                ))}
                                                            </BarChart>
                                                        </ResponsiveContainer>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="prof-card">
                                            <div className="sec-title">Pareto Analysis</div>
                                            <div className="chart-wrap" style={{ height: '380px' }}>
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <ComposedChart data={paretoAnalysisData?.length ? paretoAnalysisData.map(d => ({
                                                        ...d,
                                                        count: d.value || 0,
                                                        percentage: d.percentage || 0,
                                                        cumulativePercentage: d.cumulative || 0
                                                    })) : []} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                                        <XAxis
                                                            dataKey="name"
                                                            axisLine={false}
                                                            tickLine={false}
                                                            interval={0}
                                                            height={100}
                                                            tick={({ x, y, payload }) => (
                                                                <g transform={`translate(${x},${y + 10})`}>
                                                                    <text
                                                                        x={0}
                                                                        y={0}
                                                                        dy={3.5}
                                                                        transform="rotate(-45)"
                                                                        textAnchor="end"
                                                                        fill="#475569"
                                                                        style={{ fontSize: '12px', fontWeight: 'bold', fontFamily: 'sans-serif' }}
                                                                    >
                                                                        {payload.value.length > 22
                                                                            ? payload.value.substring(0, 20) + '…'
                                                                            : payload.value}
                                                                    </text>
                                                                </g>
                                                            )}
                                                        />
                                                        <YAxis yAxisId="left" axisLine={false} tickLine={false} style={{ fontSize: '12px', fontWeight: 'bold' }} />
                                                        <YAxis
                                                            yAxisId="right"
                                                            orientation="right"
                                                            axisLine={false}
                                                            tickLine={false}
                                                            unit="%"
                                                            style={{ fontSize: '12px', fontWeight: 'bold' }}
                                                            domain={[0, 100]}
                                                        />
                                                        <Tooltip />
                                                        <Bar yAxisId="left" dataKey="count" fill="#16a34a" radius={[2, 2, 0, 0]} barSize={20} />
                                                        <Line
                                                            yAxisId="right"
                                                            type="monotone"
                                                            dataKey="percentage"
                                                            stroke="#ef4444"
                                                            strokeWidth={2}
                                                            dot={{ r: 4, fill: '#ef4444', strokeWidth: 1, stroke: '#fff' }}
                                                            activeDot={{ r: 6 }}
                                                        />
                                                    </ComposedChart>
                                                </ResponsiveContainer>
                                            </div>
                                        </div>
                                        <div className="prof-card">
                                            <div className="sec-title">Stage-wise Rejection %</div>
                                            <div className="chart-wrap" style={{ height: '170px' }}>
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <BarChart data={qualityRejectionData?.length ? qualityRejectionData : [{ name: 'Raw Material', value: 0.8 }, { name: 'Process', value: 1.6 }, { name: 'Final', value: 0.9 }]}>
                                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0fdf4" />
                                                        <XAxis dataKey="name" axisLine={false} tickLine={false} style={{ fontSize: '12px', fontWeight: 'bold' }} />
                                                        <YAxis axisLine={false} tickLine={false} unit="%" style={{ fontSize: '12px', fontWeight: 'bold' }} />
                                                        <Tooltip />
                                                        <Bar dataKey="value" radius={[4, 4, 0, 0]} barSize={40}>
                                                            {qualityRejectionData?.map((entry, index) => (
                                                                <Cell key={`cell-${index}`} fill={index === 0 ? '#22c55e' : index === 1 ? '#f59e0b' : '#ef4444'} />
                                                            )) || [<Cell fill="#22c55e" />, <Cell fill="#f59e0b" />, <Cell fill="#ef4444" />]}
                                                        </Bar>
                                                    </BarChart>
                                                </ResponsiveContainer>
                                            </div>
                                        </div>
                                        <div className="prof-card">
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                                                <div className="sec-title" style={{ marginBottom: 0 }}>Rejection % by RM Manufacturer</div>
                                            </div>
                                            <div className="chart-wrap" style={{ height: '170px' }}>
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <BarChart data={manufacturerRejectionData?.length ? [...manufacturerRejectionData].sort((a, b) => b.value - a.value).slice(0, 5) : [
                                                        { name: 'JSPL', value: 0.9 },
                                                        { name: 'RINL', value: 1.2 },
                                                        { name: 'Neco Jaiswal', value: 1.8 },
                                                        { name: 'Bhushan', value: 1.1 },
                                                        { name: 'Surya', value: 0.7 }
                                                    ]}>
                                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                                        <XAxis
                                                            dataKey="name"
                                                            axisLine={false}
                                                            tickLine={false}
                                                            style={{ fontSize: '12px', fontWeight: 'bold' }}
                                                            tickFormatter={(name) => name.length > 12 ? name.substring(0, 10) + '...' : name}
                                                        />
                                                        <YAxis axisLine={false} tickLine={false} unit="%" style={{ fontSize: '12px', fontWeight: 'bold' }} />
                                                        <Tooltip formatter={(v) => `${v}%`} />
                                                        <Bar dataKey="value" fill="#166534" radius={[4, 4, 0, 0]} barSize={24}>
                                                            <LabelList dataKey="value" position="top" formatter={(v) => `${formatDecimal(v)}%`} style={{ fontSize: '12px', fill: '#166534', fontWeight: 'bold' }} />
                                                        </Bar>
                                                    </BarChart>
                                                </ResponsiveContainer>
                                            </div>
                                        </div>
                                        <div className="prof-card">
                                            <div className="sec-title">Monthly Rejection Trend</div>
                                            <div className="chart-wrap" style={{ height: '170px' }}>
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <AreaChart data={monthlyRejectionTrendData?.length ? monthlyRejectionTrendData : [
                                                        { name: 'Apr', value: 1.4 }, { name: 'May', value: 1.2 },
                                                        { name: 'Jun', value: 1.6 }, { name: 'Jul', value: 1.3 },
                                                        { name: 'Aug', value: 1.1 }, { name: 'Sep', value: 0.9 }
                                                    ]}>
                                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0fdf4" />
                                                        <XAxis dataKey="name" axisLine={false} tickLine={false} style={{ fontSize: '12px', fontWeight: 'bold' }} />
                                                        <YAxis axisLine={false} tickLine={false} style={{ fontSize: '12px', fontWeight: 'bold' }} />
                                                        <Tooltip />
                                                        <Area type="monotone" dataKey="value" stroke="#16a34a" fill="rgba(22,163,74,0.1)" strokeWidth={3} dot={{ r: 4, fill: '#16a34a' }} />
                                                    </AreaChart>
                                                </ResponsiveContainer>
                                            </div>
                                        </div>
                                        <div className="prof-card">
                                            <div className="sec-title">Stage vs Defect Contribution</div>
                                            <div className="chart-wrap" style={{ height: '170px' }}>
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <BarChart data={stageVsDefectTop3} margin={{ bottom: 5 }}>
                                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0fdf4" />
                                                        <XAxis dataKey="name" axisLine={false} tickLine={false} style={{ fontSize: '12px', fontWeight: 'bold' }} />
                                                        <YAxis axisLine={false} tickLine={false} style={{ fontSize: '12px', fontWeight: 'bold' }} />
                                                        <Tooltip />
                                                        <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', fontWeight: 'bold', paddingTop: '10px' }} />
                                                        {top3DefectNames.map((name, i) => (
                                                            <Bar
                                                                key={name}
                                                                dataKey={name}
                                                                fill={i === 0 ? '#3b82f6' : i === 1 ? '#f59e0b' : '#ef4444'}
                                                                radius={[4, 4, 0, 0]}
                                                                barSize={20}
                                                            />
                                                        ))}
                                                    </BarChart>
                                                </ResponsiveContainer>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Benchmark Row: Top vs Worst Performers using processPerformance API */}
                                    <div className="g2">
                                        <div className="prof-card">
                                            <div className="sec-title" style={{ fontSize: '11px', color: '#166534' }}>Top 5 Performing Companies (Process Rejection %)</div>
                                            <div className="chart-wrap" style={{ height: '220px' }}>
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <BarChart
                                                        data={processPerformanceData?.topPerforming?.length > 0
                                                            ? processPerformanceData.topPerforming.filter(c => c.name !== 'Dummy Po Hyd Company').slice(0, 5)
                                                            : [
                                                                { name: 'JSPL', value: 0.15 }, { name: 'Surya Steel', value: 0.22 },
                                                                { name: 'RINL', value: 0.28 }, { name: 'Bhushan Steel', value: 0.32 },
                                                                { name: 'Surya', value: 0.45 }
                                                            ]
                                                        }
                                                        layout="vertical"
                                                        margin={{ left: 5, right: 45, top: 10, bottom: 10 }}
                                                    >
                                                        <XAxis type="number" hide />
                                                        <YAxis
                                                            dataKey="name"
                                                            type="category"
                                                            axisLine={false}
                                                            tickLine={false}
                                                            style={{ fontSize: '12px', fontWeight: 'bold', fill: '#475569' }}
                                                            width={90}
                                                            tickFormatter={(name) => name.length > 15 ? name.substring(0, 12) + '...' : name}
                                                        />
                                                        <Tooltip formatter={(v) => `${v}%`} />
                                                        <Bar dataKey="value" fill="#10b981" barSize={16} radius={[0, 4, 4, 0]}>
                                                            <LabelList dataKey="value" position="right" formatter={(v) => `${formatDecimal(v)}%`} style={{ fontSize: '12px', fontWeight: 'bold', fill: '#059669' }} />
                                                        </Bar>
                                                    </BarChart>
                                                </ResponsiveContainer>
                                            </div>
                                        </div>
                                        <div className="prof-card">
                                            <div className="sec-title" style={{ fontSize: '11px', color: '#991b1b' }}>Worst 5 Performing Companies (Process Rejection %)</div>
                                            <div className="chart-wrap" style={{ height: '220px' }}>
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <BarChart
                                                        data={processPerformanceData?.worstPerforming?.length > 0
                                                            ? processPerformanceData.worstPerforming.filter(c => c.name !== 'Dummy Po Hyd Company').slice(0, 5)
                                                            : [
                                                                { name: 'Adinath Ind.', value: 1.85 }, { name: 'Nova Jaiswal', value: 1.62 },
                                                                { name: 'Prakash Met.', value: 1.45 }, { name: 'Kalimata Ind.', value: 1.32 },
                                                                { name: 'Royal Comp.', value: 1.15 }
                                                            ]
                                                        }
                                                        layout="vertical"
                                                        margin={{ left: 5, right: 45, top: 10, bottom: 10 }}
                                                    >
                                                        <XAxis type="number" hide />
                                                        <YAxis
                                                            dataKey="name"
                                                            type="category"
                                                            axisLine={false}
                                                            tickLine={false}
                                                            style={{ fontSize: '12px', fontWeight: 'bold', fill: '#475569' }}
                                                            width={90}
                                                            tickFormatter={(name) => name.length > 15 ? name.substring(0, 12) + '...' : name}
                                                        />
                                                        <Tooltip formatter={(v) => `${v}%`} />
                                                        <Bar dataKey="value" fill="#ef4444" barSize={16} radius={[0, 4, 4, 0]}>
                                                            <LabelList dataKey="value" position="right" formatter={(v) => `${formatDecimal(v)}%`} style={{ fontSize: '12px', fontWeight: 'bold', fill: '#dc2626' }} />
                                                        </Bar>
                                                    </BarChart>
                                                </ResponsiveContainer>
                                            </div>
                                        </div>
                                    </div>
                                            <ErcSupplierCharts fromDate={fromDate} toDate={toDate}
                                                manufacturers={chartFilterManufacturers || []} refreshTick={refreshTick} />
                                        </>
                                    )}
                                </div>
                            );

                        case 'lifecycle':
                            if (isSleeper) {
                                return <SleeperLifecycle refreshTick={refreshTick} />;
                            }
                            if (isRailPad) {
                                return <RailPadLifecycle refreshTick={refreshTick} />;
                            }
                            return (

                                <div className="lifecycle-tab-content">
                                    <div className="prof-card mb">
                                        <div className="sec-title">Purchase Order Lifecycle Tracking</div>

                                        {poTable}
                                    </div>
                                </div>
                            );

                        case 'performance':
                            if (isSleeper) {
                                return <SleeperPerformance fromDate={fromDate} toDate={toDate} />;
                            }
                            if (isRailPad) {
                                return <RailPadPerformance perfData={perfData} loading={perfLoading} error={perfError} />;
                            }
                            return (
                                <div className="performance-tab-content fade-in">
                                    <div className="prof-card">
                                        <div className="sec-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <span>Performance Monitoring Matrix</span>
                                            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                                                <ExportButton
                                                    onClick={() => downloadExcel(
                                                        filteredPerfRecords,
                                                        [
                                                            { label: 'MANUFACTURER', key: 'manufacturerName' },
                                                            { label: 'RIO', key: 'rio' },
                                                            { label: 'IE', key: 'username' },
                                                            { label: 'STAGE', key: 'stage' },
                                                            { label: 'INSPECTED', key: 'inspectedQty' },
                                                            { label: 'ACCEPTED', key: 'acceptedQty' },
                                                            { label: 'REJECTED', key: 'rejectedQty' },
                                                            { label: 'REJECTION %', key: 'rejectionPercentage' }
                                                        ],
                                                        'Performance_Monitoring_Matrix'
                                                    )}
                                                />
                                                <select className="prof-select" value={perfFilterIe} onChange={(e) => setPerfFilterIe(e.target.value)}>
                                                    <option value="all">All Engineers</option>
                                                    {uniqueIes.map(ie => <option key={ie} value={ie}>{ie}</option>)}
                                                </select>
                                                <select className="prof-select" value={perfFilterStage} onChange={(e) => setPerfFilterStage(e.target.value)}>
                                                    <option value="all">All Stages</option>
                                                    {uniqueStages.map(s => <option key={s} value={s}>{s}</option>)}
                                                </select>
                                            </div>
                                        </div>
                                        <TableFilterBar controls={perfTable} placeholder="Search manufacturer, RIO, IE, stage..." />
                                        <div className="table-responsive">
                                            <table className="prof-table">
                                                <thead>
                                                    <tr>
                                                        <th onClick={() => perfTable.toggleSort('id')}># {renderSortIcon('id', perfTable.sort)}</th>
                                                        <th onClick={() => perfTable.toggleSort('manufacturerName')}>MANUFACTURER {renderSortIcon('manufacturerName', perfTable.sort)}</th>
                                                        <th onClick={() => perfTable.toggleSort('rio')}>RIO {renderSortIcon('rio', perfTable.sort)}</th>
                                                        <th onClick={() => perfTable.toggleSort('username')}>IE {renderSortIcon('username', perfTable.sort)}</th>
                                                        <th onClick={() => perfTable.toggleSort('stage')}>STAGE {renderSortIcon('stage', perfTable.sort)}</th>
                                                        <th className="text-right" onClick={() => perfTable.toggleSort('inspectedQty')} style={{ cursor: 'pointer' }}>INSPECTED {renderSortIcon('inspectedQty', perfTable.sort)}</th>
                                                        <th className="text-right" onClick={() => perfTable.toggleSort('acceptedQty')} style={{ cursor: 'pointer' }}>ACCEPTED {renderSortIcon('acceptedQty', perfTable.sort)}</th>
                                                        <th className="text-right" onClick={() => perfTable.toggleSort('rejectedQty')} style={{ cursor: 'pointer' }}>REJECTED {renderSortIcon('rejectedQty', perfTable.sort)}</th>
                                                        <th className="text-right" onClick={() => perfTable.toggleSort('rejectionPercentage')} style={{ cursor: 'pointer' }}>REJ % {renderSortIcon('rejectionPercentage', perfTable.sort)}</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {filteredPerfRecords.slice(perfPage * perfRowsPerPage, (perfPage + 1) * perfRowsPerPage).map((record, idx) => (
                                                        <tr key={idx} className={idx % 2 === 0 ? 'row-odd' : 'row-even'}>
                                                            <td>{(perfPage * perfRowsPerPage) + idx + 1}</td>
                                                            <td>{record.manufacturerName}</td>
                                                            <td><span className="prof-badge" style={{ background: '#f0fdf4', color: '#166534' }}>{record.rio}</span></td>
                                                            <td>👤 {record.username}</td>
                                                            <td><span className="prof-badge" style={{ background: '#f0f9ff', color: '#075985' }}>{record.stage}</span></td>
                                                            <td className="text-right">{record.inspectedQty}</td>
                                                            <td className="text-right" style={{ color: '#16a34a' }}>{record.acceptedQty}</td>
                                                            <td className="text-right" style={{ color: '#dc2626' }}>{record.rejectedQty}</td>
                                                            <td className="text-right"><span className="prof-badge" style={{ background: '#fff7ed', color: '#9a3412' }}>{formatDecimal(record.rejectionPercentage)}%</span></td>
                                                        </tr>
                                                    ))}
                                                    {filteredPerfRecords.length === 0 && (
                                                        <tr>
                                                            <td colSpan="9" className="text-center p-8 text-slate-400">No records found.</td>
                                                        </tr>
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>
                                        <div className="mt-4">
                                            <Pagination
                                                currentPage={perfPage} totalPages={Math.ceil(filteredPerfRecords.length / perfRowsPerPage)}
                                                start={perfPage * perfRowsPerPage} end={Math.min((perfPage + 1) * perfRowsPerPage, filteredPerfRecords.length)}
                                                totalCount={filteredPerfRecords.length} onPageChange={setPerfPage}
                                                rows={perfRowsPerPage} onRowsChange={setPerfRowsPerPage}
                                            />
                                        </div>
                                    </div>
                                </div>
                            );

                        case 'reports':
                            return (
                                <div className="reports-tab-content fade-in">
                                    {/* 
                                    <div className="sub-tabs">
                                        <div className={`sub-tab-btn ${activeReport === 'mpr' ? 'active' : ''}`} onClick={() => { setActiveReport('mpr'); onReportTabChange('mpr'); }}>📋 {selectedProduct === 'ERC' ? 'PWMPR' : 'MPR'}</div>
                                        <div className={`sub-tab-btn ${activeReport === 'mau' ? 'active' : ''}`} onClick={() => { setActiveReport('mau'); onReportTabChange('mau'); }}>📈 MAU</div>
                                        <div className={`sub-tab-btn ${activeReport === 'lwcl' ? 'active' : ''}`} onClick={() => { setActiveReport('lwcl'); onReportTabChange('lwcl'); }}>🔄 LWCL</div>
                                        <div className={`sub-tab-btn ${activeReport === 'swp' ? 'active' : ''}`} onClick={() => { setActiveReport('swp'); onReportTabChange('swp'); }}>⏱️ SWP</div>
                                        {isRailPad && (
                                            <div className={`sub-tab-btn ${activeReport === 'qrp' ? 'active' : ''}`} onClick={() => { setActiveReport('qrp'); onReportTabChange('qrp'); }}>📊 Quality Report</div>
                                        )}
                                        {!isSleeper && !isRailPad && (
                                            <div className={`sub-tab-btn ${activeReport === 'mpia' ? 'active' : ''}`} onClick={() => { setActiveReport('mpia'); onReportTabChange('mpia'); }}>⚙️ VWPQR</div>
                                        )}
                                        {!isSleeper && !isRailPad && (
                                            <div className={`sub-tab-btn ${activeReport === 'pwmr' ? 'active' : ''}`} onClick={() => { setActiveReport('pwmr'); onReportTabChange('pwmr'); }}>📊 PWQR</div>
                                        )}
                                    </div>
                                    */}

                                    <div className="report-viewer-content">
                                        {isRailPad ? (
                                            (() => {
                                                switch (activeReport) {
                                                    case 'mpr': return <RailPadMprReport mprData={mprData} loading={mprLoading} />;
                                                    case 'mau': return <RailPadMauReport mauData={mauData} loading={mauLoading} startDate={fromDate} endDate={toDate} />;
                                                    case 'lwcl': return <RailPadLwcpReport refreshTick={refreshTick} />;
                                                    case 'swp': return <RailPadSwpReport refreshTick={refreshTick} />;
                                                    case 'vwpqr': return <RailPadVwpqrReport refreshTick={refreshTick} />;
                                                    case 'qrp': return <RailPadQualityReport refreshTick={refreshTick} fromDate={fromDate} toDate={toDate} />;
                                                    case 'mau_process': return <RailPadProcessMauReport fromDate={fromDate} toDate={toDate} />;
                                                    case 'ic_annexures': return <DownloadIcAnnexures selectedProduct="Rail Pad" fromDate={fromDate} toDate={toDate} />;
                                                    default: return <RailPadMprReport mprData={mprData} loading={mprLoading} />;
                                                }
                                            })()
                                        ) : isSleeper ? (
                                            (() => {
                                                switch (activeReport) {
                                                    case 'mpr': return <SleeperMprReport mprData={mprData} loading={mprLoading} />;
                                                    case 'mau': return <SleeperMauReport mauData={mauData} loading={mauLoading} startDate={fromDate} endDate={toDate} />;
                                                    case 'lwcl': return <SleeperLwclReport lwclData={lwclData} loading={lwclLoading} callNo={lwclCallNo} setCallNo={setLwclCallNo} lotNo={lwclLotNo} setLotNo={setLwclLotNo} requestIds={lwclRequestIds} lotNumbers={lwclLotNumbers} />;
                                                    case 'swp': return <SleeperShiftWiseProductionReport />;
                                                    case 'mau_process': return <SleeperProcessMauReport fromDate={fromDate} toDate={toDate} />;
                                                    case 'vdb': return <SleeperDefectBreakupReport fromDate={fromDate} toDate={toDate} />;
                                                    case 'sqr': return <SleeperQualityReport fromDate={fromDate} toDate={toDate} selectedZone={selectedZone} onZonesUpdate={onZonesUpdate} />;
                                                    case 'ic_annexures': return <DownloadIcAnnexures selectedProduct="Sleeper" fromDate={fromDate} toDate={toDate} />;
                                                    default: return <SleeperMprReport mprData={mprData} />;
                                                }
                                            })()
                                        ) : (
                                            (() => {
                                                switch (activeReport) {
                                                    case 'mpr':
                                                        return (
                                                            <div className="prof-card animate-up">
                                                                <div className="sec-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                                    <span>PO Wise Monthly Progress Report</span>
                                                                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                                                                        <ExportButton
                                                                            onClick={() => downloadExcel(
                                                                                displayMprData.map(v => ({
                                                                                    ...v,
                                                                                    poDateFormatted: formatPoDate(v.poDate),
                                                                                    uom: v.uom || '-',
                                                                                    poQty: mprQty(v.poQty),
                                                                                    monthlyRm: mprRmText(v),
                                                                                    monthlyProcess: mprQty(v.monthlyProcess),
                                                                                    monthlyFinal: mprQty(v.monthlyFinal),
                                                                                    totalFinalInspected: mprQty(v.totalFinalInspected),
                                                                                    poBalance: mprQty(v.poBalance)
                                                                                })),
                                                                                [
                                                                                    { label: 'Rly', key: 'rly' },
                                                                                    { label: 'PO Number', key: 'poNumber' },
                                                                                    { label: 'PO Date', key: 'poDateFormatted' },
                                                                                    { label: 'Manufacturer', key: 'manufacturer' },
                                                                                    { label: 'UoM', key: 'uom' },
                                                                                    { label: 'PO Qty', key: 'poQty' },
                                                                                    { label: 'RM Accepted (MT)', key: 'monthlyRm' },
                                                                                    { label: 'Process Accepted (Nos)', key: 'monthlyProcess' },
                                                                                    { label: 'Final Accepted', key: 'monthlyFinal' },
                                                                                    { label: 'Total Final Accepted Quantity', key: 'totalFinalInspected' },
                                                                                    { label: 'Balance', key: 'poBalance' }
                                                                                ],
                                                                                'PO_Wise_Monthly_Progress_Report'
                                                                            )}
                                                                        />
                                                                    </div>
                                                                </div>
                                                                <TableFilterBar controls={mprTable} placeholder="Search Rly, PO, Manufacturer..." />
                                                                <div className="table-responsive">
                                                                    <table className="prof-table">
                                                                        <thead>
                                                                            <tr className="sortable-header">
                                                                                <th onClick={() => handleMprSort('rly')}>Rly {renderSortIcon('rly', mprSort)}</th>
                                                                                <th onClick={() => handleMprSort('poNumber')}>PO Number {renderSortIcon('poNumber', mprSort)}</th>
                                                                                <th onClick={() => handleMprSort('poDate')}>PO Date {renderSortIcon('poDate', mprSort)}</th>
                                                                                <th onClick={() => handleMprSort('manufacturer')}>Manufacturer {renderSortIcon('manufacturer', mprSort)}</th>
                                                                                <th className="text-center" onClick={() => handleMprSort('uom')}>UoM {renderSortIcon('uom', mprSort)}</th>
                                                                                <th className="text-center" onClick={() => handleMprSort('poQty')}>PO Qty {renderSortIcon('poQty', mprSort)}</th>
                                                                                <th className="text-center" onClick={() => handleMprSort('monthlyRm')}>RM Accepted (MT) {renderSortIcon('monthlyRm', mprSort)}</th>
                                                                                <th className="text-center" onClick={() => handleMprSort('monthlyProcess')}>Process Accepted (Nos) {renderSortIcon('monthlyProcess', mprSort)}</th>
                                                                                <th className="text-center" onClick={() => handleMprSort('monthlyFinal')}>Final Accepted {renderSortIcon('monthlyFinal', mprSort)}</th>
                                                                                <th className="text-center" onClick={() => handleMprSort('totalFinalInspected')}>Total Final Accepted Quantity {renderSortIcon('totalFinalInspected', mprSort)}</th>
                                                                                <th className="text-center" onClick={() => handleMprSort('poBalance')}>Balance {renderSortIcon('poBalance', mprSort)}</th>
                                                                            </tr>
                                                                        </thead>
                                                                        <tbody>
                                                                            {displayMprData.slice(mprPage * mprRowsPerPage, (mprPage + 1) * mprRowsPerPage).map((row, idx) => (
                                                                                <tr key={idx} className={idx % 2 === 0 ? 'row-odd' : 'row-even'}>
                                                                                    <td>{row.rly}</td>
                                                                                    <td>{row.poNumber}</td>
                                                                                    <td>{formatPoDate(row.poDate)}</td>
                                                                                    <td>{row.manufacturer}</td>
                                                                                    <td className="text-center">{row.uom || '-'}</td>
                                                                                    <td className="text-center">{mprQty(row.poQty)}</td>
                                                                                    <td className="text-center">{mprRmText(row)}</td>
                                                                                    <td className="text-center">{mprQty(row.monthlyProcess)}</td>
                                                                                    <td className="text-center">{mprQty(row.monthlyFinal)}</td>
                                                                                    <td className="text-center">{mprQty(row.totalFinalInspected)}</td>
                                                                                    <td className="text-center font-bold" style={{ color: '#16a34a' }}>{mprQty(row.poBalance)}</td>
                                                                                </tr>
                                                                            ))}
                                                                        </tbody>
                                                                    </table>
                                                                </div>
                                                                <div className="mt-4">
                                                                    <Pagination
                                                                        currentPage={mprPage} totalPages={Math.ceil(displayMprData.length / mprRowsPerPage)}
                                                                        start={mprPage * mprRowsPerPage} end={Math.min((mprPage + 1) * mprRowsPerPage, displayMprData.length)}
                                                                        totalCount={displayMprData.length} onPageChange={setMprPage}
                                                                        rows={mprRowsPerPage} onRowsChange={setMprRowsPerPage}
                                                                    />
                                                                </div>
                                                            </div>
                                                        );
                                                    case 'mau': {
                                                        const mauFmt = (v) => (v === undefined || v === null ? '-' : Number(v).toLocaleString('en-IN'));
                                                        const mauPct = (v) => (v === undefined || v === null ? '-' : `${Number(v).toFixed(2)}%`);
                                                        const fyStartYear = new Date().getMonth() >= 3 ? new Date().getFullYear() : new Date().getFullYear() - 1;
                                                        const fyLabel = `Cumulative for FY ${String(fyStartYear).slice(2)}-${String(fyStartYear + 1).slice(2)} (upto Current Month)`;
                                                        const grpTh = { textAlign: 'center', borderLeft: '2px solid rgba(255,255,255,0.5)' };
                                                        const grpSep = { borderLeft: '2px solid rgba(255,255,255,0.5)' };
                                                        return (
                                                            <div className="prof-card animate-up">
                                                                <div className="sec-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                                    <span>Monthly Analysis of Units - Final Inspection</span>
                                                                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                                                                        <ExportButton
                                                                            onClick={() => downloadExcel(
                                                                                displayMauData.map(row => ({
                                                                                    ...row,
                                                                                    uom: row.uom || '-',
                                                                                    poQty: row.poQty !== undefined && row.poQty !== null ? row.poQty : '-',
                                                                                    processRejectionPct: mauPct(row.processRejectionPct),
                                                                                    fyRejectionPct: mauPct(row.fyRejectionPct)
                                                                                })),
                                                                                [
                                                                                    { label: 'Manufacturer', key: 'manufacturer' },
                                                                                    { label: 'RITES RIO', key: 'rio' },
                                                                                    { label: 'UoM', key: 'uom' },
                                                                                    { label: 'No. of PO', key: 'noOfPos' },
                                                                                    { label: 'PO Qty', key: 'poQty' },
                                                                                    { label: 'Monthly - Inspected', key: 'processInspected' },
                                                                                    { label: 'Monthly - Accepted', key: 'processAccepted' },
                                                                                    { label: 'Monthly - Rejected', key: 'processRejectedQty' },
                                                                                    { label: 'Monthly - Rejection %', key: 'processRejectionPct' },
                                                                                    { label: 'FY - Inspected', key: 'fyInspected' },
                                                                                    { label: 'FY - Accepted', key: 'fyAccepted' },
                                                                                    { label: 'FY - Rejected', key: 'fyRejected' },
                                                                                    { label: 'FY - Rejection %', key: 'fyRejectionPct' }
                                                                                ],
                                                                                'Monthly_Analysis_of_Units_Process_Inspection'
                                                                            )}
                                                                        />
                                                                    </div>
                                                                </div>
                                                                <TableFilterBar controls={mauTable} placeholder="Search Manufacturer, RIO..." />
                                                                <div className="table-responsive">
                                                                    <table className="prof-table">
                                                                        <thead>
                                                                            <tr className="sortable-header">
                                                                                <th rowSpan={2} onClick={() => handleMauSort('manufacturer')}>Manufacturer {renderSortIcon('manufacturer', mauSort)}</th>
                                                                                <th rowSpan={2} onClick={() => handleMauSort('rio')}>RITES RIO {renderSortIcon('rio', mauSort)}</th>
                                                                                <th rowSpan={2} onClick={() => handleMauSort('uom')}>UoM {renderSortIcon('uom', mauSort)}</th>
                                                                                <th rowSpan={2} className="text-right" onClick={() => handleMauSort('noOfPos')}>No. of PO {renderSortIcon('noOfPos', mauSort)}</th>
                                                                                <th rowSpan={2} className="text-right" onClick={() => handleMauSort('poQty')}>PO Qty {renderSortIcon('poQty', mauSort)}</th>
                                                                                <th colSpan={4} style={grpTh}>Monthly Process Inspection Data</th>
                                                                                <th colSpan={4} style={grpTh}>{fyLabel}</th>
                                                                            </tr>
                                                                            <tr className="sortable-header">
                                                                                <th className="text-right" style={grpSep} onClick={() => handleMauSort('processInspected')}>Inspected {renderSortIcon('processInspected', mauSort)}</th>
                                                                                <th className="text-right" onClick={() => handleMauSort('processAccepted')}>Accepted {renderSortIcon('processAccepted', mauSort)}</th>
                                                                                <th className="text-right" onClick={() => handleMauSort('processRejectedQty')}>Rejected {renderSortIcon('processRejectedQty', mauSort)}</th>
                                                                                <th className="text-right" onClick={() => handleMauSort('processRejectionPct')}>Rejection % {renderSortIcon('processRejectionPct', mauSort)}</th>
                                                                                <th className="text-right" style={grpSep} onClick={() => handleMauSort('fyInspected')}>Inspected {renderSortIcon('fyInspected', mauSort)}</th>
                                                                                <th className="text-right" onClick={() => handleMauSort('fyAccepted')}>Accepted {renderSortIcon('fyAccepted', mauSort)}</th>
                                                                                <th className="text-right" onClick={() => handleMauSort('fyRejected')}>Rejected {renderSortIcon('fyRejected', mauSort)}</th>
                                                                                <th className="text-right" onClick={() => handleMauSort('fyRejectionPct')}>Rejection % {renderSortIcon('fyRejectionPct', mauSort)}</th>
                                                                            </tr>
                                                                        </thead>
                                                                        <tbody>
                                                                            {displayMauData.slice(mauPage * mauRowsPerPage, (mauPage + 1) * mauRowsPerPage).map((row, idx) => (
                                                                                <tr key={idx} className={idx % 2 === 0 ? 'row-odd' : 'row-even'}>
                                                                                    <td>{row.manufacturer}</td>
                                                                                    <td>{row.rio || '-'}</td>
                                                                                    <td>{row.uom || '-'}</td>
                                                                                    <td className="text-right">{row.noOfPos !== undefined && row.noOfPos !== null ? row.noOfPos : '-'}</td>
                                                                                    <td className="text-right">{mauFmt(row.poQty)}</td>
                                                                                    <td className="text-right" style={{ borderLeft: '2px solid #e2e8f0' }}>{mauFmt(row.processInspected)}</td>
                                                                                    <td className="text-right">{mauFmt(row.processAccepted)}</td>
                                                                                    <td className="text-right" style={{ color: '#dc2626' }}>{mauFmt(row.processRejectedQty)}</td>
                                                                                    <td className="text-right">{mauPct(row.processRejectionPct)}</td>
                                                                                    <td className="text-right" style={{ borderLeft: '2px solid #e2e8f0' }}>{mauFmt(row.fyInspected)}</td>
                                                                                    <td className="text-right">{mauFmt(row.fyAccepted)}</td>
                                                                                    <td className="text-right" style={{ color: '#dc2626' }}>{mauFmt(row.fyRejected)}</td>
                                                                                    <td className="text-right">{mauPct(row.fyRejectionPct)}</td>
                                                                                </tr>
                                                                            ))}
                                                                        </tbody>
                                                                    </table>
                                                                </div>
                                                                <div className="mt-4">
                                                                    <Pagination
                                                                        currentPage={mauPage} totalPages={Math.ceil(displayMauData.length / mauRowsPerPage)}
                                                                        start={mauPage * mauRowsPerPage} end={Math.min((mauPage + 1) * mauRowsPerPage, displayMauData.length)}
                                                                        totalCount={displayMauData.length} onPageChange={setMauPage}
                                                                        rows={mauRowsPerPage} onRowsChange={setMauRowsPerPage}
                                                                    />
                                                                </div>
                                                            </div>
                                                        );
                                                    }
                                                    case 'lwcl':
                                                        return (
                                                            <div className="prof-card animate-up lwcl-card" style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 240px)', minHeight: '400px', boxSizing: 'border-box', overflow: 'hidden' }}>
                                                                <div className="sec-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                                    <span>Lot Wise Closed Loop</span>
                                                                    {level4Data && level4Data.length > 0 && (
                                                                        <ExportButton
                                                                            onClick={() => {
                                                                                const flattened = level4Data.map((row, idx) => ({
                                                                                    sl: idx + 1,
                                                                                    date: row.basicDetails?.date ? new Date(row.basicDetails.date).toLocaleDateString('en-GB') : 'N/A',
                                                                                    shift: row.basicDetails?.shift || '-',
                                                                                    poSrNo: row.basicDetails?.poSrNo || '-',
                                                                                    lotNumber: row.basicDetails?.lotNumber || '-',
                                                                                    acceptedQty: computeAcceptedQty(row),
                                                                                    rejectedQty: row.basicDetails?.totalRejectionQty || 0,
                                                                                    shearingProd: row.processQty?.shearingProductionQty || 0,
                                                                                    shearingRej: row.processQty?.shearingRejectionQty || 0,
                                                                                    turningProd: row.processQty?.turningProductionQty || 0,
                                                                                    turningRej: row.processQty?.turningRejectionQty || 0,
                                                                                    mpiProd: row.processQty?.mpiProductionQty || 0,
                                                                                    mpiRej: row.processQty?.mpiRejectionQty || 0,
                                                                                    forgingProd: row.processQty?.forgingProductionQty || 0,
                                                                                    forgingRej: row.processQty?.forgingRejectionQty || 0,
                                                                                    quenchingProd: row.processQty?.quenchingProductionQty || 0,
                                                                                    quenchingRej: row.processQty?.quenchingRejectionQty || 0,
                                                                                    temperingProd: row.processQty?.temperingProductionQty || 0,
                                                                                    temperingRej: row.processQty?.temperingRejectionQty || 0,

                                                                                    // Shearing Defects
                                                                                    sDefLen: row.shearingDefects?.lengthOfCutBar || 0,
                                                                                    sDefOval: row.shearingDefects?.ovalityImproperDiaAtEnd || 0,
                                                                                    sDefSharp: row.shearingDefects?.sharpEdges || 0,
                                                                                    sDefCrack: row.shearingDefects?.crackedEdges || 0,

                                                                                    // Turning Defects
                                                                                    tDefPara: row.turningDefects?.parallelLength || 0,
                                                                                    tDefFull: row.turningDefects?.fullTurningLength || 0,
                                                                                    tDefDia: row.turningDefects?.turningDia || 0,

                                                                                    // Forging Defects
                                                                                    fDefTemp: row.forgingDefects?.forgingTemperature || 0,
                                                                                    fDefStab: row.forgingDefects?.forgingStabilisationRejection || 0,
                                                                                    fDefImp: row.forgingDefects?.improperForging || 0,
                                                                                    fDefMarks: row.forgingDefects?.forgingMarksNotches || 0,

                                                                                    // Quenching Defects
                                                                                    qDefHard: row.quenchingDefects?.quenchingHardness || 0,
                                                                                    qDefBox: row.quenchingDefects?.boxGaugeRejected || 0,
                                                                                    qDefFlat: row.quenchingDefects?.flatBearingAreaRejected || 0,
                                                                                    qDefFall: row.quenchingDefects?.fallingGaugeRejected || 0,

                                                                                    // Tempering Defects
                                                                                    tempDefTemp: row.temperingDefects?.temperingTemp || 0,
                                                                                    tempDefDur: row.temperingDefects?.temperingDuration || 0,

                                                                                    // Dimensional Defects (Final Check)
                                                                                    dimDefBox: row.dimensionalDefects?.boxGauge || 0,
                                                                                    dimDefFlat: row.dimensionalDefects?.flatBearingArea || 0,
                                                                                    dimDefFall: row.dimensionalDefects?.fallingGauge || 0,

                                                                                    // Visual Defects (Final Check)
                                                                                    visDefSurf: row.visualDefects?.surfaceDefect || 0,
                                                                                    visDefEmb: row.visualDefects?.embossingDefect || 0,
                                                                                    visDefMark: row.visualDefects?.marking || 0,

                                                                                    // Testing Defects
                                                                                    testDefHard: row.testingDefects?.temperingHardness || 0,
                                                                                    testDefToe: row.testingDefects?.toeLoad || 0,
                                                                                    testDefWt: row.testingDefects?.weight || 0,

                                                                                    // Finishing Defects
                                                                                    finDefPaint: row.finishingDefects?.paintIdentification || 0,
                                                                                    finDefCoat: row.finishingDefects?.ercCoating || 0
                                                                                }));
                                                                                downloadExcel(
                                                                                    flattened,
                                                                                    [
                                                                                        { label: 'SL', key: 'sl' },
                                                                                        { label: 'DATE', key: 'date' },
                                                                                        { label: 'SHIFT', key: 'shift' },
                                                                                        { label: 'PO_SR. NO.', key: 'poSrNo' },
                                                                                        { label: 'LOT NO.', key: 'lotNumber' },
                                                                                        { label: 'Accepted Qty (Nos.)', key: 'acceptedQty' },
                                                                                        { label: 'Rejected Qty (Nos.)', key: 'rejectedQty' },
                                                                                        { label: 'SHEARING PROD', key: 'shearingProd' },
                                                                                        { label: 'SHEARING REJ', key: 'shearingRej' },
                                                                                        { label: 'TURNING PROD', key: 'turningProd' },
                                                                                        { label: 'TURNING REJ', key: 'turningRej' },
                                                                                        { label: 'MPI PROD', key: 'mpiProd' },
                                                                                        { label: 'MPI REJ', key: 'mpiRej' },
                                                                                        { label: 'FORGING PROD', key: 'forgingProd' },
                                                                                        { label: 'FORGING REJ', key: 'forgingRej' },
                                                                                        { label: 'QUENCHING PROD', key: 'quenchingProd' },
                                                                                        { label: 'QUENCHING REJ', key: 'quenchingRej' },
                                                                                        { label: 'TEMPERING PROD', key: 'temperingProd' },
                                                                                        { label: 'TEMPERING REJ', key: 'temperingRej' },
                                                                                        { label: 'SHEARING: Length of Cut Bar', key: 'sDefLen' },
                                                                                        { label: 'SHEARING: Ovality/Improper Dia', key: 'sDefOval' },
                                                                                        { label: 'SHEARING: Sharp Edges', key: 'sDefSharp' },
                                                                                        { label: 'SHEARING: Cracks', key: 'sDefCrack' },
                                                                                        { label: 'TURNING: Parallel Length', key: 'tDefPara' },
                                                                                        { label: 'TURNING: Full Turning Length', key: 'tDefFull' },
                                                                                        { label: 'TURNING: Turning Dia', key: 'tDefDia' },
                                                                                        { label: 'FORGING: Forging Temperature', key: 'fDefTemp' },
                                                                                        { label: 'FORGING: Forging Stabilisation', key: 'fDefStab' },
                                                                                        { label: 'FORGING: Improper Forging', key: 'fDefImp' },
                                                                                        { label: 'FORGING: Marks/Notches', key: 'fDefMarks' },
                                                                                        { label: 'QUENCHING: Hardness', key: 'qDefHard' },
                                                                                        { label: 'QUENCHING: Box Gauge', key: 'qDefBox' },
                                                                                        { label: 'QUENCHING: Flat Bearing Area', key: 'qDefFlat' },
                                                                                        { label: 'QUENCHING: Falling Gauge', key: 'qDefFall' },
                                                                                        { label: 'TEMPERING: Temp', key: 'tempDefTemp' },
                                                                                        { label: 'TEMPERING: Duration', key: 'tempDefDur' },
                                                                                        { label: 'DIMENSIONAL: Box Gauge', key: 'dimDefBox' },
                                                                                        { label: 'DIMENSIONAL: Bearing Area', key: 'dimDefFlat' },
                                                                                        { label: 'DIMENSIONAL: Falling', key: 'dimDefFall' },
                                                                                        { label: 'VISUAL: Surface', key: 'visDefSurf' },
                                                                                        { label: 'VISUAL: Embossing', key: 'visDefEmb' },
                                                                                        { label: 'VISUAL: Marking', key: 'visDefMark' },
                                                                                        { label: 'TESTING: Temp Hard', key: 'testDefHard' },
                                                                                        { label: 'TESTING: Toe Load', key: 'testDefToe' },
                                                                                        { label: 'TESTING: Weight', key: 'testDefWt' },
                                                                                        { label: 'FINISHING: Paint ID', key: 'finDefPaint' },
                                                                                        { label: 'FINISHING: Coating', key: 'finDefCoat' }
                                                                                    ],
                                                                                    `Lot_Wise_Closed_Loop_${lwclCallNo}`
                                                                                );
                                                                            }}
                                                                        />
                                                                    )}
                                                                </div>
                                                                <div style={{ display: 'flex', gap: '10px', marginBottom: '15px' }}>
                                                                    <Select
                                                                        showSearch
                                                                        allowClear
                                                                        style={{ width: '240px' }}
                                                                        placeholder="Select Manufacturer"
                                                                        value={lwclManufacturer || undefined}
                                                                        onChange={(val) => setLwclManufacturer(val || '')}
                                                                        filterOption={(input, option) =>
                                                                            (option?.value ?? '').toLowerCase().includes(input.toLowerCase())
                                                                        }
                                                                        popupMatchSelectWidth={false}
                                                                    >
                                                                        {lwclManufacturersList.map((m, i) => (
                                                                            <Option key={i} value={m}>
                                                                                <div style={{ whiteSpace: 'normal', wordWrap: 'break-word', maxWidth: '350px' }}>
                                                                                    {m}
                                                                                </div>
                                                                            </Option>
                                                                        ))}
                                                                    </Select>
                                                                    <Select
                                                                        showSearch
                                                                        allowClear
                                                                        style={{ width: '200px' }}
                                                                        placeholder="Select PO No."
                                                                        value={lwclPoNo || undefined}
                                                                        onChange={(val) => setLwclPoNo(val || '')}
                                                                        filterOption={(input, option) =>
                                                                            (option?.children ?? '').toString().toLowerCase().includes(input.toLowerCase())
                                                                        }
                                                                    >
                                                                        {lwclPoNumbersList.map((po, i) => <Option key={i} value={po.poNo}>{po.displayPoNo}</Option>)}
                                                                    </Select>
                                                                    <Select
                                                                        showSearch
                                                                        allowClear
                                                                        style={{ width: '200px' }}
                                                                        placeholder="Select Call No."
                                                                        value={lwclCallNo || undefined}
                                                                        onChange={(val) => setLwclCallNo(val || '')}
                                                                        filterOption={(input, option) =>
                                                                            (option?.children ?? '').toString().toLowerCase().includes(input.toLowerCase())
                                                                        }
                                                                    >
                                                                        {lwclRequestIds.map(id => <Option key={id} value={id}>{id}</Option>)}
                                                                    </Select>
                                                                    <Select
                                                                        showSearch
                                                                        allowClear
                                                                        style={{ width: '200px' }}
                                                                        placeholder="Select Lot No."
                                                                        value={lwclLotNo || undefined}
                                                                        onChange={(val) => setLwclLotNo(val || '')}
                                                                        filterOption={(input, option) =>
                                                                            (option?.children ?? '').toString().toLowerCase().includes(input.toLowerCase())
                                                                        }
                                                                    >
                                                                        {lwclLotNumbers.map(lot => <Option key={lot} value={lot}>{lot}</Option>)}
                                                                    </Select>
                                                                </div>
                                                                {level4Loading ? (
                                                                    <div className="p-12 text-center text-teal font-medium">Loading Process Defect Summary...</div>
                                                                ) : lwclCallNo ? (
                                                                    <Level4ReportTable data={lwclLotNo ? level4Data.filter(row => row.basicDetails && row.basicDetails.lotNumber === lwclLotNo) : level4Data} />
                                                                ) : (
                                                                    <div className="p-12 text-center text-slate-400">
                                                                        Please select a <strong>Call Number</strong> from the dropdown above to view the report details.
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    case 'mpia':
                                                        return (
                                                            <div className={`prof-card animate-up ${batchReportData ? 'no-print' : ''}`} style={{ padding: drilldownManufacturer ? '0' : '15px' }}>
                                                                {drilldownManufacturer ? (
                                                                    <MpiaDrillDown
                                                                        data={drilldownData}
                                                                        manufacturer={drilldownManufacturer}
                                                                        loading={isDrilldownLoading}
                                                                        onBack={() => setDrilldownManufacturer(null)}
                                                                    />
                                                                ) : (
                                                                    <>
                                                                        <div className="sec-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                                            <span>Vendor Wise Process Quality Report</span>
                                                                            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                                                                                <ExportButton
                                                                                    label="Download Summary"
                                                                                    onClick={() => downloadExcel(
                                                                                        displayMpiaData,
                                                                                        [
                                                                                            { label: 'Manufacture', key: 'manufacture' },
                                                                                            { label: 'Total Inspected', key: 'totalInspected' },
                                                                                            { label: 'Total Accepted', key: 'totalAccepted' },
                                                                                            { label: 'Total Rejected', key: 'totalRejected' },
                                                                                            { label: 'Rejection %', key: 'rejectionPercent' }
                                                                                        ],
                                                                                        'Vendor_Wise_Process_Quality_Report_Summary'
                                                                                    )}
                                                                                />
                                                                                <ExportButton
                                                                                    label={isPreparingBatchPdf ? `Preparing (${batchProgress}/${mpiaData.length})...` : "Batch PDF Report"}
                                                                                    disabled={isPreparingBatchPdf}
                                                                                    onClick={async () => {
                                                                                        if (!mpiaData || mpiaData.length === 0) {
                                                                                            alert("No manufacturers found to process.");
                                                                                            return;
                                                                                        }
                                                                                        try {
                                                                                            setBatchProgress(0);
                                                                                            setIsPreparingBatchPdf(true);
                                                                                            const end = new Date().toISOString().split('T')[0];
                                                                                            const start = new Date(new Date().setFullYear(new Date().getFullYear() - 1)).toISOString().split('T')[0];

                                                                                            const results = await Promise.all(mpiaData.map(async (m) => {
                                                                                                try {
                                                                                                    const res = await reportService.getCompanyMonthWiseData({
                                                                                                        companyName: m.manufacture,
                                                                                                        startDate: start,
                                                                                                        endDate: end,
                                                                                                        page: 0,
                                                                                                        size: 13
                                                                                                    });
                                                                                                    const data = res.responseData?.content || res.content || res || [];
                                                                                                    setBatchProgress(prev => prev + 1);
                                                                                                    return { manufacturer: m.manufacture, data: Array.isArray(data) ? data : [] };
                                                                                                } catch (e) {
                                                                                                    return { manufacturer: m.manufacture, data: [] };
                                                                                                }
                                                                                            }));

                                                                                            setBatchReportData(results);
                                                                                        } catch (err) {
                                                                                            setIsPreparingBatchPdf(false);
                                                                                            alert("Failed to prepare batch PDF data.");
                                                                                        }
                                                                                    }}
                                                                                />
                                                                            </div>
                                                                        </div>
                                                                        <TableFilterBar controls={mpiaTable} placeholder="Search Manufacturer..." />
                                                                        <div className="table-responsive">
                                                                            <table className="prof-table">
                                                                                <thead>
                                                                                    <tr className="sortable-header">
                                                                                        <th onClick={() => handleMpiaSort('manufacture')}>Manufacture {renderSortIcon('manufacture', mpiaSort)}</th>
                                                                                        <th className="text-center" onClick={() => handleMpiaSort('totalInspected')}>Total Inspected (Nos.) {renderSortIcon('totalInspected', mpiaSort)}</th>
                                                                                        <th className="text-center" onClick={() => handleMpiaSort('totalAccepted')}>Total Accepted (Nos.) {renderSortIcon('totalAccepted', mpiaSort)}</th>
                                                                                        <th className="text-center" onClick={() => handleMpiaSort('totalRejected')}>Total Rejected (Nos.) {renderSortIcon('totalRejected', mpiaSort)}</th>
                                                                                        <th className="text-center" onClick={() => handleMpiaSort('rejectionPercent')}>Rejection % {renderSortIcon('rejectionPercent', mpiaSort)}</th>
                                                                                    </tr>
                                                                                </thead>
                                                                                <tbody>
                                                                                    {displayMpiaData.slice(mpiaPage * mpiaRowsPerPage, (mpiaPage + 1) * mpiaRowsPerPage).map((row, idx) => (
                                                                                        <tr key={idx} className={idx % 2 === 0 ? 'row-odd' : 'row-even'}>
                                                                                            <td
                                                                                                className="font-bold text-emerald-800 cursor-pointer hover:underline"
                                                                                                onClick={() => setDrilldownManufacturer(row.manufacture)}
                                                                                            >
                                                                                                {row.manufacture}
                                                                                            </td>
                                                                                            <td className="text-center">{row.totalInspected}</td>
                                                                                            <td className="text-center" style={{ color: '#16a34a' }}>{row.totalAccepted}</td>
                                                                                            <td className="text-center" style={{ color: '#dc2626' }}>{row.totalRejected}</td>
                                                                                            <td className="text-center">
                                                                                                <span className="prof-badge" style={{ background: '#fff7ed', color: '#9a3412', fontWeight: 'bold' }}>
                                                                                                    {row.rejectionPercent?.toFixed(2)}%
                                                                                                </span>
                                                                                            </td>
                                                                                        </tr>
                                                                                    ))}
                                                                                </tbody>
                                                                            </table>
                                                                        </div>
                                                                        <div className="mt-4">
                                                                            <Pagination
                                                                                currentPage={mpiaPage} totalPages={Math.ceil(displayMpiaData.length / mpiaRowsPerPage)}
                                                                                start={mpiaPage * mpiaRowsPerPage} end={Math.min((mpiaPage + 1) * mpiaRowsPerPage, displayMpiaData.length)}
                                                                                totalCount={displayMpiaData.length} onPageChange={setMpiaPage}
                                                                                rows={mpiaRowsPerPage} onRowsChange={setMpiaRowsPerPage}
                                                                            />
                                                                        </div>
                                                                    </>
                                                                )}
                                                            </div>
                                                        );
                                                    case 'swp':
                                                        return <ShiftWiseProductionReport />;
                                                    case 'pwmr':
                                                        return <PoWiseMonthlyReport fromDate={fromDate} toDate={toDate} selectedZone={selectedZone} onZonesUpdate={onZonesUpdate} />;
                                                    case 'rmstatus':
                                                        return <ErcRawMaterialReport />;
                                                    case 'ic_annexures':
                                                        return <DownloadIcAnnexures selectedProduct="ERC" fromDate={fromDate} toDate={toDate} />;
                                                    default:
                                                        return null;
                                                }
                                            })()
                                        )
                                        }
                                    </div>
                                </div>
                            );

                        case 'udm':
                            return <UdmRejectionDashboard
                                mode={(localStorage.getItem('roleName') || '').trim().toLowerCase() === 'railway board' ? 'rb' : 'board'} />;
                        case 'feedback':
                            return <FeedbackSection selectedProduct={selectedProduct} />;
                        case 'sqc':
                            return <SqcAnalysis selectedProduct={selectedProduct} />;
                        case 'scada':
                            return isSleeper ? <SleeperScadaMonitor selectedProduct={selectedProduct} /> : <ScadaMonitor selectedProduct={selectedProduct} />;
                        case 'sleeper-anomaly':
                            return <SleeperAnomalyDiagnostics />;
                        default:
                            return null;
                    }
                })()}
            </div >
        );
    };

    return (
        <div className="dashboard-content-integrated">
            {renderSubContent()}
            {batchReportData && (
                <div className="mpia-batch-print-viewport">
                    {batchReportData.map((item, idx) => (
                        <MpiaReportPage key={idx} manufacturer={item.manufacturer} data={item.data} />
                    ))}
                </div>
            )}

            {/* PO Issued Details Modal */}
            <PoIssuedModal
                isOpen={isPoModalOpen}
                onClose={() => setIsPoModalOpen(false)}
                data={poModalData}
                title={selectedProduct}
                isLoading={isPoModalLoading}
            />

            {/* Active Inspection Call Status Modal */}
            <InspectionCallStatusModal
                isOpen={isIcModalOpen}
                onClose={() => setIsIcModalOpen(false)}
                data={icModalData}
                title={icModalTitle}
                isLoading={isIcModalLoading}
            />

            {/* IC Issued Breakdown Modal -> Now showing Download IC Annexures */}
            {isIcIssuedModalOpen && (
                <div className="modal-overlay ica-overlay" onClick={() => setIsIcIssuedModalOpen(false)} style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center',
                    justifyContent: 'center', zIndex: 1000
                }}>
                    <div className="modal-content fade-in ica-glass-modal" onClick={e => e.stopPropagation()} style={{
                        background: '#f8fafc', borderRadius: '16px', overflow: 'hidden',
                        width: '96vw', maxWidth: '1550px', height: '90vh', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)',
                        display: 'flex', flexDirection: 'column'
                    }}>
                        <div className="ica-glass-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', borderBottom: '1px solid #e2e8f0', background: 'white' }}>
                            <h3 style={{ margin: 0, color: '#1e293b', fontSize: '20px', fontWeight: 'bold' }}>
                                <span className="ica-head-icon"><i className="fa-solid fa-file-contract"></i></span>
                                Download IC & Annexures
                            </h3>
                            <button className="ica-close-btn" onClick={() => setIsIcIssuedModalOpen(false)} style={{
                                background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#64748b', lineHeight: 1
                            }}>&times;</button>
                        </div>
                        <div style={{ flex: 1, overflow: 'auto', position: 'relative', padding: '20px' }}>
                            <DownloadIcAnnexures
                                selectedProduct={selectedProduct}
                                fromDate={filterStartDate}
                                toDate={filterEndDate}
                                vendorPlantCode={selectedVendorPlant}
                                zonalRailway={selectedZonalRailway}
                                hideFilters={true}
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* Production & Rejection Trendline Modal */}
            {isTrendModalOpen && (
                <ProductionRejectionTrendModal
                    isOpen={isTrendModalOpen}
                    onClose={() => setIsTrendModalOpen(false)}
                    product={trendModalProduct}
                    initialMetric={trendModalMetric}
                    filters={{
                        vendor: selectedVendorPlant,
                        zone: selectedZonalRailway,
                        startDate: filterStartDate,
                        endDate: filterEndDate
                    }}
                />
            )}
        </div>
    );
};

export default ProfessionalCardSection;

const Level4ReportTable = ({ data }) => {
    const wrapperRef = React.useRef(null);
    const [sortConfig, setSortConfig] = useState({ key: 'date', direction: 'asc' });

    useEffect(() => {
        // Lock body/window scroll so ONLY the table container scrolls internally
        const prevBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        // Also lock main-content
        const mainContent = document.querySelector('.main-content');
        const prevMainOverflow = mainContent ? mainContent.style.overflow : '';
        if (mainContent) mainContent.style.overflow = 'hidden';

        // Measure actual available height and set it directly on the wrapper
        if (wrapperRef.current) {
            const rect = wrapperRef.current.getBoundingClientRect();
            const available = window.innerHeight - rect.top - 8;
            wrapperRef.current.style.height = available + 'px';
            wrapperRef.current.style.maxHeight = available + 'px';
        }

        return () => {
            document.body.style.overflow = prevBodyOverflow;
            if (mainContent) mainContent.style.overflow = prevMainOverflow;
        };
    }, []);

    const handleSort = (key) => {
        let direction = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const renderSortIcon = (key) => {
        if (sortConfig.key !== key) return <i className="fa-solid fa-sort sort-icon-idle ml-1 opacity-50" style={{ fontSize: '10px' }}></i>;
        return sortConfig.direction === 'asc' ? <i className="fa-solid fa-sort-up sort-icon-active ml-1" style={{ fontSize: '10px' }}></i> : <i className="fa-solid fa-sort-down sort-icon-active ml-1" style={{ fontSize: '10px' }}></i>;
    };

    const sortedData = React.useMemo(() => {
        if (!data) return [];
        let sortableItems = [...data];
        sortableItems.sort((a, b) => {
            let aVal, bVal;
            const basicA = a.basicDetails || {};
            const qtyA = a.processQty || {};
            const sDefA = a.shearingDefects || {};
            const tDefA = a.turningDefects || {};
            const fDefA = a.forgingDefects || {};
            const qDefA = a.quenchingDefects || {};
            const tempDefA = a.temperingDefects || {};
            const dDefA = a.dimensionalDefects || {};

            const basicB = b.basicDetails || {};
            const qtyB = b.processQty || {};
            const sDefB = b.shearingDefects || {};
            const tDefB = b.turningDefects || {};
            const fDefB = b.forgingDefects || {};
            const qDefB = b.quenchingDefects || {};
            const tempDefB = b.temperingDefects || {};
            const dDefB = b.dimensionalDefects || {};

            switch (sortConfig.key) {
                case 'date': aVal = basicA.date ? new Date(basicA.date).getTime() : 0; bVal = basicB.date ? new Date(basicB.date).getTime() : 0; break;
                case 'shift': aVal = basicA.shift || ''; bVal = basicB.shift || ''; break;
                case 'poSrNo': aVal = basicA.poSrNo || ''; bVal = basicB.poSrNo || ''; break;
                case 'lotNumber': aVal = basicA.lotNumber || ''; bVal = basicB.lotNumber || ''; break;
                case 'acceptedQty': aVal = computeAcceptedQty(a); bVal = computeAcceptedQty(b); break;
                case 'rejectedQty': aVal = basicA.totalRejectionQty || 0; bVal = basicB.totalRejectionQty || 0; break;
                case 'shearProd': aVal = qtyA.shearingProductionQty || 0; bVal = qtyB.shearingProductionQty || 0; break;
                case 'shearRej': aVal = qtyA.shearingRejectionQty || 0; bVal = qtyB.shearingRejectionQty || 0; break;
                case 'turnProd': aVal = qtyA.turningProductionQty || 0; bVal = qtyB.turningProductionQty || 0; break;
                case 'turnRej': aVal = qtyA.turningRejectionQty || 0; bVal = qtyB.turningRejectionQty || 0; break;
                case 'mpiProd': aVal = qtyA.mpiProductionQty || 0; bVal = qtyB.mpiProductionQty || 0; break;
                case 'mpiRej': aVal = qtyA.mpiRejectionQty || 0; bVal = qtyB.mpiRejectionQty || 0; break;
                case 'forgeProd': aVal = qtyA.forgingProductionQty || 0; bVal = qtyB.forgingProductionQty || 0; break;
                case 'forgeRej': aVal = qtyA.forgingRejectionQty || 0; bVal = qtyB.forgingRejectionQty || 0; break;
                case 'quenchProd': aVal = qtyA.quenchingProductionQty || 0; bVal = qtyB.quenchingProductionQty || 0; break;
                case 'quenchRej': aVal = qtyA.quenchingRejectionQty || 0; bVal = qtyB.quenchingRejectionQty || 0; break;
                case 'tempProd': aVal = qtyA.temperingProductionQty || 0; bVal = qtyB.temperingProductionQty || 0; break;
                case 'tempRej': aVal = qtyA.temperingRejectionQty || 0; bVal = qtyB.temperingRejectionQty || 0; break;
                case 'sDefLen': aVal = sDefA.lengthOfCutBar || 0; bVal = sDefB.lengthOfCutBar || 0; break;
                case 'sDefOval': aVal = sDefA.ovalityImproperDiaAtEnd || 0; bVal = sDefB.ovalityImproperDiaAtEnd || 0; break;
                case 'sDefSharp': aVal = sDefA.sharpEdges || 0; bVal = sDefB.sharpEdges || 0; break;
                case 'sDefCrack': aVal = sDefA.crackedEdges || 0; bVal = sDefB.crackedEdges || 0; break;
                case 'tDefPass': aVal = tDefA.parallelLength || 0; bVal = tDefB.parallelLength || 0; break;
                case 'tDefFull': aVal = tDefA.fullTurningLength || 0; bVal = tDefB.fullTurningLength || 0; break;
                case 'tDefDia': aVal = tDefA.turningDia || 0; bVal = tDefB.turningDia || 0; break;
                case 'mpiDef': aVal = qtyA.mpiRejectionQty || 0; bVal = qtyB.mpiRejectionQty || 0; break;
                case 'fDefTemp': aVal = fDefA.forgingTemperature || 0; bVal = fDefB.forgingTemperature || 0; break;
                case 'fDefStab': aVal = fDefA.forgingStabilisationRejection || 0; bVal = fDefB.forgingStabilisationRejection || 0; break;
                case 'fDefImp': aVal = fDefA.improperForging || 0; bVal = fDefB.improperForging || 0; break;
                case 'fDefDef': aVal = fDefA.forgingMarksNotches || 0; bVal = fDefB.forgingMarksNotches || 0; break;
                case 'qDefHard': aVal = qDefA.quenchingHardness || 0; bVal = qDefB.quenchingHardness || 0; break;
                case 'tempDefTemp': aVal = tempDefA.temperingTemp || 0; bVal = tempDefB.temperingTemp || 0; break;
                case 'tempDefDist': aVal = tempDefA.temperingDuration || 0; bVal = tempDefB.temperingDuration || 0; break;
                case 'dDefBox': aVal = dDefA.boxGauge || 0; bVal = dDefB.boxGauge || 0; break;
                case 'dDefBear': aVal = dDefA.flatBearingArea || 0; bVal = dDefB.flatBearingArea || 0; break;
                default: return 0;
            }
            if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
            if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
            return 0;
        });
        return sortableItems;
    }, [data, sortConfig]);

    if (!data || data.length === 0) {
        return (
            <div className="p-8 text-center text-slate-400">
                No process defect records found for this call number.
            </div>
        );
    }

    // Inline sticky styles — guaranteed to override any global CSS
    const stickyTop = { position: 'sticky', top: 0, zIndex: 52 };
    const greenBg = { background: '#d1fae5', color: '#065f46' };
    const emerBg = { background: '#a7f3d0', color: '#064e3b' };
    const redBg = { background: '#fee2e2', color: '#991b1b' };

    return (
        <div ref={wrapperRef} className="report-table-wrapper sticky-header level-4-enhanced" style={{ overflowY: 'auto', overflowX: 'auto', minHeight: '200px' }}>
            <table className="report-data-table level-4-table">
                <thead>
                    <tr style={{ height: '42px' }}>
                        <th style={{ ...stickyTop, ...greenBg, cursor: 'pointer' }} className="bg-green-header" onClick={() => handleSort('date')}>DATE {renderSortIcon('date')}</th>
                        <th style={{ ...stickyTop, ...greenBg, cursor: 'pointer' }} className="bg-green-header" onClick={() => handleSort('shift')}>SHIFT {renderSortIcon('shift')}</th>
                        <th style={{ ...stickyTop, ...greenBg, cursor: 'pointer' }} className="bg-green-header" onClick={() => handleSort('poSrNo')}>PO_SR. NO. {renderSortIcon('poSrNo')}</th>
                        <th style={{ ...stickyTop, ...greenBg, cursor: 'pointer' }} className="bg-green-header" onClick={() => handleSort('lotNumber')}>LOT NO. {renderSortIcon('lotNumber')}</th>
                        <th style={{ ...stickyTop, ...emerBg, cursor: 'pointer' }} className="bg-emerald-header" onClick={() => handleSort('acceptedQty')}>Accepted Qty (Nos.) {renderSortIcon('acceptedQty')}</th>
                        <th style={{ ...stickyTop, ...redBg, cursor: 'pointer' }} className="bg-red-header" onClick={() => handleSort('rejectedQty')}>Rejected Qty (Nos.) {renderSortIcon('rejectedQty')}</th>
                        <th style={{ ...stickyTop, cursor: 'pointer' }} onClick={() => handleSort('shearRej')}>Shearing (Rej) {renderSortIcon('shearRej')}</th>
                        <th style={{ ...stickyTop, cursor: 'pointer' }} onClick={() => handleSort('turnRej')}>Turning Rej. {renderSortIcon('turnRej')}</th>
                        <th style={{ ...stickyTop, cursor: 'pointer' }} onClick={() => handleSort('mpiRej')}>MPI Rejection {renderSortIcon('mpiRej')}</th>
                        <th style={{ ...stickyTop, cursor: 'pointer' }} onClick={() => handleSort('forgeRej')}>Forging Rejection {renderSortIcon('forgeRej')}</th>
                        <th style={{ ...stickyTop, cursor: 'pointer' }} onClick={() => handleSort('quenchRej')}>Quenching Rejection {renderSortIcon('quenchRej')}</th>
                        <th style={{ ...stickyTop, cursor: 'pointer' }} onClick={() => handleSort('tempRej')}>Tempering Rejection {renderSortIcon('tempRej')}</th>
                    </tr>
                </thead>
                <tbody>
                    {sortedData.map((row, idx) => {
                        const basic = row.basicDetails || {};
                        const qty = row.processQty || {};
                        const sDef = row.shearingDefects || {};
                        const tDef = row.turningDefects || {};
                        const fDef = row.forgingDefects || {};
                        const qDef = row.quenchingDefects || {};
                        const tempDef = row.temperingDefects || {};

                        const visDef = row.visualDefects || {};
                        const testDef = row.testingDefects || {};
                        const finDef = row.finishingDefects || {};
                        const dimDef = row.dimensionalDefects || {};

                        const shearingTitle = `Length of Cut Bar: ${sDef.lengthOfCutBar || 0}\nOvality/Improper Dia at end: ${sDef.ovalityImproperDiaAtEnd || 0}\nSharp Edges: ${sDef.sharpEdges || 0}\nCracks: ${sDef.crackedEdges || 0}`;
                        const turningTitle = `Parallel Length: ${tDef.parallelLength || 0}\nFull Turning Length: ${tDef.fullTurningLength || 0}\nTurning Dia: ${tDef.turningDia || 0}`;
                        const mpiTitle = `MPI Rejection: ${qty.mpiRejectionQty || 0}`;
                        const forgingTitle = `Forging Temperature: ${fDef.forgingTemperature || 0}\nForging Stabilisation: ${fDef.forgingStabilisationRejection || 0}\nImproper Forging: ${fDef.improperForging || 0}\nForging Marks/Notches: ${fDef.forgingMarksNotches || 0}`;
                        const quenchingTitle = `Quenching Hardness: ${qDef.quenchingHardness || 0}\nBox Gauge: ${qDef.boxGaugeRejected || 0}\nFlat Bearing Area: ${qDef.flatBearingAreaRejected || 0}\nFalling Gauge: ${qDef.fallingGaugeRejected || 0}`;
                        const temperingTitle = [
                            `Tempering Temp: ${tempDef.temperingTemp || 0}`,
                            `Tempering Duration: ${tempDef.temperingDuration || 0}`,
                            `Box Gauge (FC): ${dimDef.boxGauge || 0}`,
                            `Flat Bearing (FC): ${dimDef.flatBearingArea || 0}`,
                            `Falling Gauge (FC): ${dimDef.fallingGauge || 0}`,
                            `Surface Defect: ${visDef.surfaceDefect || 0}`,
                            `Embossing Defect: ${visDef.embossingDefect || 0}`,
                            `Marking: ${visDef.marking || 0}`,
                            `Tempering Hardness: ${testDef.temperingHardness || 0}`,
                            `Toe Load: ${testDef.toeLoad || 0}`,
                            `Weight: ${testDef.weight || 0}`,
                            `Paint ID: ${finDef.paintIdentification || 0}`,
                            `ERC Coating: ${finDef.ercCoating || 0}`
                        ].join('\\n');

                        return (
                            <tr key={idx} className={idx % 2 === 0 ? 'row-odd' : 'row-even'}>
                                <td>{basic.date ? new Date(basic.date).toLocaleDateString('en-GB') : 'N/A'}</td>
                                <td className="text-center"><span className="shift-badge">{basic.shift || '-'}</span></td>
                                <td className="text-center">{basic.poSrNo || '-'}</td>
                                <td className="text-center">{basic.lotNumber || '-'}</td>
                                <td className="text-center text-emerald-600 bg-emerald-50/30 font-bold">{computeAcceptedQty(row)?.toLocaleString() || 0}</td>
                                <td className="text-center text-red-600 bg-red-50/30 font-bold">{basic.totalRejectionQty?.toLocaleString() || 0}</td>
                                <td className="text-center text-red-500 font-medium" title={shearingTitle} style={{ cursor: 'help' }}>{qty.shearingRejectionQty || 0}</td>
                                <td className="text-center text-red-500 font-medium" title={turningTitle} style={{ cursor: 'help' }}>{qty.turningRejectionQty || 0}</td>
                                <td className="text-center text-red-500 font-medium" title={mpiTitle} style={{ cursor: 'help' }}>{qty.mpiRejectionQty || 0}</td>
                                <td className="text-center text-red-500 font-medium" title={forgingTitle} style={{ cursor: 'help' }}>{qty.forgingRejectionQty || 0}</td>
                                <td className="text-center text-red-500 font-medium" title={quenchingTitle} style={{ cursor: 'help' }}>{qty.quenchingRejectionQty || 0}</td>
                                <td className="text-center text-red-500 font-medium" title={temperingTitle} style={{ cursor: 'help' }}>{qty.temperingRejectionQty || 0}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            <style jsx="true">{`
                .level-4-enhanced.sticky-header {
                    overflow: auto !important;
                    border-radius: 12px;
                    border: 1px solid #e2e8f0;
                    box-shadow: 0 4px 15px rgba(0,0,0,0.05);
                }
                
                .level-4-table {
                    border-collapse: separate !important;
                    border-spacing: 0 !important;
                    width: 100%;
                    table-layout: fixed !important;
                }
                
                .level-4-table thead th {
                    position: sticky !important;
                    top: 0 !important;
                    z-index: 50 !important;
                    box-shadow: inset 0 -1px 0 #e2e8f0, inset 0 1px 0 #e2e8f0;
                    padding: 6px 4px !important;
                    font-size: 11px !important;
                    white-space: normal !important;
                    word-wrap: break-word !important;
                    line-height: 1.2 !important;
                    box-sizing: border-box !important;
                    vertical-align: middle !important;
                    color: #000000 !important;
                    font-weight: bold !important;
                }
                
                .level-4-table thead th:not(.bg-green-header):not(.bg-emerald-header):not(.bg-red-header) {
                    background: #f8fafc !important;
                }
                
                .level-4-table thead tr:nth-child(2) th {
                    position: sticky !important;
                    top: 42px !important;
                    z-index: 49 !important;
                    box-sizing: border-box !important;
                    padding: 6px 8px !important;
                    font-size: 10px !important;
                    vertical-align: middle !important;
                    white-space: nowrap !important;
                }

                .level-4-table thead tr:nth-child(2) th:not(.bg-green-header):not(.bg-emerald-header):not(.bg-red-header) {
                    background: #ffffff !important;
                }

                .level-4-table thead th.bg-green-header {
                    background-color: #d1fae5 !important;
                }
                
                .level-4-table thead th.bg-emerald-header {
                    background-color: #ecfdf5 !important;
                }
                
                .level-4-table thead th.bg-red-header {
                    background-color: #fef2f2 !important;
                }
                
                .level-4-table td {
                    padding: 6px 4px;
                    border-bottom: 1px solid #f1f5f9;
                    border-right: 1px solid #f1f5f9;
                    font-size: 12px;
                    white-space: normal !important;
                    word-wrap: break-word !important;
                }
                
                .level-4-table .text-center {
                    text-align: center !important;
                }
                
                .level-4-table .stage-header {
                    border-bottom: 2px solid #e2e8f0 !important;
                }
                
                .level-4-table tr:hover td {
                    background-color: #f8fafc !important;
                }
            `}</style>
        </div>
    );
};



const MpiaDrillDown = ({ data = [], manufacturer, onBack, loading }) => {
    const [isPrinting, setIsPrinting] = useState(false);
    const [isExporting, setIsExporting] = useState(false);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center p-20 bg-white">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600 mb-4"></div>
                <p className="text-slate-500 font-medium">Fetching Monthly Analysis for {manufacturer}...</p>
            </div>
        );
    }

    const handlePrint = () => {
        setIsPrinting(true);
        setTimeout(() => {
            window.print();
            setIsPrinting(false);
        }, 1200);
    };

    const handleDownloadImage = async () => {
        const chartElement = document.getElementById('mpia-report-content');
        if (!chartElement) return;
        setIsExporting(true);
        try {
            const canvas = await html2canvas(chartElement, { scale: 2 });
            const dataUrl = canvas.toDataURL('image/png');
            const link = document.createElement('a');
            link.href = dataUrl;
            link.download = `Vendor_Wise_Report_${manufacturer}.png`;
            link.click();
        } catch (e) {
            console.error("Failed to generate image", e);
        } finally {
            setIsExporting(false);
        }
    };

    const handleDownloadPpt = async () => {
        const chartElement = document.getElementById('mpia-report-content');
        if (!chartElement) return;
        setIsExporting(true);
        try {
            const canvas = await html2canvas(chartElement, { scale: 2 });
            const dataUrl = canvas.toDataURL('image/png');

            const pptx = new PptxGenJS();
            const slide = pptx.addSlide();

            slide.addText(`Vendor Wise Report: ${manufacturer}`, {
                x: 0.5, y: 0.3, fontSize: 18, bold: true, color: "363636"
            });

            slide.addImage({ data: dataUrl, x: 0.5, y: 0.8, w: 9, h: 4.5, sizing: { type: "contain", w: 9, h: 4.5 } });

            pptx.writeFile({ fileName: `Vendor_Wise_Report_${manufacturer}.pptx` });
        } catch (e) {
            console.error("Failed to generate PPT", e);
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <div className="bg-slate-50 p-6 min-h-screen">
            <div className="max-w-6xl mx-auto mb-6 flex justify-between items-center no-print">
                <button
                    onClick={onBack}
                    className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-all font-medium"
                >
                    <span className="text-xl">←</span> Back to Summary
                </button>
                <div className="flex gap-3">
                    <button
                        onClick={handleDownloadImage}
                        disabled={isExporting}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-all font-bold shadow-sm no-print disabled:opacity-70"
                    >
                        {isExporting ? 'Exporting...' : <><span>📷</span> Image</>}
                    </button>
                    <button
                        onClick={handleDownloadPpt}
                        disabled={isExporting}
                        className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-all font-bold shadow-sm no-print disabled:opacity-70"
                    >
                        {isExporting ? 'Exporting...' : <><span>📊</span> PPT</>}
                    </button>
                    <button
                        onClick={handlePrint}
                        disabled={isPrinting}
                        className="flex items-center gap-2 px-6 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-all font-bold shadow-lg no-print disabled:opacity-70"
                    >
                        {isPrinting ? (
                            <>
                                <div className="animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white"></div>
                                Preparing PDF...
                            </>
                        ) : (
                            <>
                                <span>PDF</span> Download Report
                            </>
                        )}
                    </button>
                </div>
            </div>

            <MpiaReportPage manufacturer={manufacturer} data={data} />
        </div>
    );
};


export const MpiaReportPage = ({ manufacturer, data, showFooter = true }) => {
    const defectAgg = {
        'Shearing': 0, 'Turning': 0, 'Forging': 0, 'Finishing': 0, 'Quenching': 0, 'Tempering': 0
    };

    data.forEach(m => {
        defectAgg['Shearing'] += (m.shearingDefects?.lengthOfCutBar || 0) + (m.shearingDefects?.ovalityImproperDiaAtEnd || 0) + (m.shearingDefects?.sharpEdges || 0) + (m.shearingDefects?.crackedEdges || 0);
        defectAgg['Turning'] += (m.turningDefects?.parallelLength || 0) + (m.turningDefects?.fullTurningLength || 0) + (m.turningDefects?.turningDia || 0);
        defectAgg['Forging'] += (m.forgingDefects?.forgingTemperature || 0) + (m.forgingDefects?.forgingStabilisationRejection || 0) + (m.forgingDefects?.improperForging || 0) + (m.forgingDefects?.forgingMarksNotches || 0);
        defectAgg['Finishing'] += (m.finishingDefects?.paintIdentification || 0) + (m.finishingDefects?.ercCoating || 0);
        defectAgg['Quenching'] += (m.quenchingDefects?.quenchingTemperatureRejected || 0) + (m.quenchingDefects?.quenchingDurationRejected || 0) + (m.quenchingDefects?.quenchingHardnessRejected || 0) + (m.quenchingDefects?.boxGaugeRejected || 0) + (m.quenchingDefects?.flatBearingAreaRejected || 0);
        defectAgg['Tempering'] += (m.temperingDefects?.temperingTemp || 0) + (m.temperingDefects?.temperingDuration || 0);
    });

    const totalInspectedAllMonths = data.reduce((acc, m) => acc + (m.inspected || 0), 0);

    const pieData = Object.entries(defectAgg)
        .map(([name, value]) => ({
            name,
            value,
            rate: totalInspectedAllMonths > 0 ? (value / totalInspectedAllMonths) * 100 : 0
        }))
        .filter(d => d.value > 0);

    const totalDefects = pieData.reduce((acc, d) => acc + d.value, 0);

    const COLORS = ['#0f172a', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

    return (
        <>
            <style type="text/css" media="print">
                {`@page { size: landscape; margin: 0; }`}
            </style>
            <div
                id="mpia-report-content"
                className="bg-white px-6 pb-6 pt-2 shadow-none rounded-sm mx-auto print-container page-break full-report-page"
                style={{
                    width: '280mm',
                    height: '190mm',
                    minHeight: '190mm',
                    maxHeight: '190mm',
                    boxSizing: 'border-box',
                    overflow: 'hidden',
                    position: 'relative',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    margin: '0 auto',
                    border: 'none',
                    background: 'white'
                }}
            >
                <div className="text-center mb-2">
                    <h2 className="text-2xl font-black text-slate-800 uppercase tracking-tight">{manufacturer}</h2>
                    <p className="text-slate-400 font-bold uppercase tracking-widest text-xs mt-1">Manufacturer Performance Analysis (Monthly)</p>
                    <div className="h-1 w-20 bg-emerald-500 mx-auto mt-4 rounded-full"></div>
                </div>

                <div className="grid grid-cols-2 gap-8 items-start">
                    <div className="flex flex-col items-center">
                        <h3 className="font-bold text-slate-700 mb-2 text-sm uppercase">Process Defect Distribution</h3>
                        {pieData.length > 0 ? (
                            <PieChart
                                width={340}
                                height={280}
                                margin={{ top: 0, right: 60, bottom: 0, left: 60 }}
                            >
                                <Pie
                                    data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={75} paddingAngle={5} minAngle={15} dataKey="value"
                                    isAnimationActive={false}
                                    label={({ cx, cy, midAngle, outerRadius, name, percent, payload }) => {
                                        const RADIAN = Math.PI / 180;
                                        const radius = outerRadius + 25;
                                        const x = cx + radius * Math.cos(-midAngle * RADIAN);
                                        const y = cy + radius * Math.sin(-midAngle * RADIAN);
                                        return (
                                            <text x={x} y={y} fill="#475569" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" fontSize="10" fontWeight="700">
                                                {`${name} ${payload.rate.toFixed(2)}%`}
                                            </text>
                                        );
                                    }}
                                    labelLine={{ stroke: '#cbd5e1', strokeWidth: 1.5 }}
                                >
                                    {pieData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                    ))}
                                </Pie>
                            </PieChart>
                        ) : (
                            <div className="h-[300px] flex items-center justify-center border-2 border-dashed border-slate-100 rounded-2xl w-full">
                                <p className="text-slate-400 italic text-sm">No process defects recorded.</p>
                            </div>
                        )}
                        <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-2 w-full">
                            {pieData.map((d, i) => (
                                <div key={i} className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                                    <div className="w-2 h-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }}></div>
                                    <span>{d.name}: {d.value} Nos. ({((d.value / totalDefects) * 100).toFixed(0)}%)</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div>
                        <h3 className="font-bold text-slate-700 mb-6 text-sm flex items-center gap-2 uppercase">Monthly Performance</h3>
                        <div className="overflow-hidden border border-slate-100 rounded-xl">
                            <table className="w-full text-xs">
                                <thead className="bg-slate-800 text-white" style={{ backgroundColor: '#1e293b', color: 'white', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}>
                                    <tr>
                                        <th className="p-3 text-left">MONTH</th>
                                        <th className="p-3 text-right">INSPECTED (Nos.)</th>
                                        <th className="p-3 text-right">REJECTED (Nos.)</th>
                                        <th className="p-3 text-right">% REJ</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {data.map((m, i) => (
                                        <tr key={i} className="hover:bg-slate-50 transition-colors">
                                            <td className="p-3 font-bold text-slate-700 uppercase">
                                                {(() => {
                                                    const [year, month] = (m.month || '').split('-');
                                                    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                                                    return month ? `${months[parseInt(month) - 1]} ${year}` : m.month;
                                                })()}
                                            </td>
                                            <td className="p-3 text-right font-medium text-slate-600">{m.inspected}</td>
                                            <td className="p-3 text-right font-bold text-red-600">{m.processRejected}</td>
                                            <td className="p-3 text-right">
                                                <span className="bg-red-50 text-red-700 px-2 py-0.5 rounded font-bold">
                                                    {m.processRejPercent?.toFixed(2)}%
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                    {data.length === 0 && (
                                        <tr><td colSpan="4" className="p-4 text-center italic text-slate-400">No data available.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        <div className="mt-8 grid grid-cols-3 gap-4">
                            <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 text-center">
                                <p className="text-[9px] text-slate-400 font-bold mb-1">INSPECTED (Nos.)</p>
                                <p className="text-sm font-black text-slate-800">{data.reduce((acc, m) => acc + (m.inspected || 0), 0)}</p>
                            </div>
                            <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 text-center">
                                <p className="text-[9px] text-slate-400 font-bold mb-1">REJECTED (Nos.)</p>
                                <p className="text-sm font-black text-red-600">{data.reduce((acc, m) => acc + (m.processRejected || 0), 0)}</p>
                            </div>
                            <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 text-center">
                                <p className="text-[9px] text-slate-400 font-bold mb-1">AVG% REJ</p>
                                <p className="text-sm font-black text-slate-800">
                                    {totalInspectedAllMonths > 0 ? ((data.reduce((acc, m) => acc + (m.processRejected || 0), 0) / totalInspectedAllMonths) * 100).toFixed(2) : 0}%
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                {showFooter && (
                    <div className="mt-8 pt-4 border-t border-slate-100 text-[10px] text-slate-300 flex justify-between font-bold uppercase">
                        <span>SARTHI RAILWAY DASHBOARD - CONFIDENTIAL</span>
                        <span>GENERATED ON: {new Date().toLocaleDateString()}</span>
                    </div>
                )}
            </div>
        </>
    );
};

const SCADA_MANUFACTURERS = [
    { label: 'Patil Rail Infrastructure Pvt. Ltd.', value: 'PRIL' }
];

const SCADA_UNITS = [
    { label: 'Medchal Unit', value: 'MDL-U1' }
];

const SCADA_LINES = [
    { label: 'line 1', value: 'L1' }
];

const SCADA_STAGES = [
    { label: 'AUTO_COPYING', value: 'AUTO_COPYING' },
    { label: 'BAR_CROPPING', value: 'BAR_CROPPING' }
];

const ScadaMonitor = ({ selectedProduct }) => {
    const [currentPage, setCurrentPage] = useState(0);
    const [manufacturer, setManufacturer] = useState('');
    const [unit, setUnit] = useState('');
    const [line, setLine] = useState('');
    const [stage, setStage] = useState('');
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [status, setStatus] = useState('No Data');
    const [lastTimestamp, setLastTimestamp] = useState('N/A');

    useEffect(() => {
        const fetchScadaData = async () => {
            if (selectedProduct === 'Rail Pad') return;

            if (!manufacturer || !unit || !line || !stage) {
                setData([]);
                setStatus('No Data');
                setLastTimestamp('N/A');
                return;
            }

            setLoading(true);
            setError(null);

            const apiType = (selectedProduct || '').toUpperCase().replace(' ', '');

            const params = new URLSearchParams({
                type: apiType,
                plant: manufacturer,
                plantUnit: unit,
                line: line,
                machine: stage,
                page: currentPage.toString(),
                size: '30'
            });

            const scadaUrl = `https://scada.ritesqasarthi.com/api/scada/scada?${params.toString()}`;

            let success = false;
            let finalData = [];

            try {
                const fetchOptions = {
                    headers: {
                        'Content-Type': 'application/json',
                        ...(localStorage.getItem('authToken') && { 'Authorization': `Bearer ${localStorage.getItem('authToken')}` })
                    }
                };

                const response = await fetch(scadaUrl, fetchOptions);

                if (response.ok) {
                    const resData = await response.json();
                    finalData = Array.isArray(resData) ? resData : (resData.content || []);
                    success = true;
                }
            } catch (err) {
                // silent fail
            }

            if (success) {
                setData(finalData);
                setStatus(finalData.length > 0 ? 'Live' : 'No Data');
                setLastTimestamp(new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }));
            } else {
                setError('Failed to connect to SCADA servers.');
                setStatus('No Data');
                setData([]);
            }
            setLoading(false);
        };

        fetchScadaData();
    }, [manufacturer, unit, line, stage, selectedProduct, currentPage]);

    if (selectedProduct === 'Rail Pad') {
        return (
            <div className="scada-monitor-container fade-in" style={{ padding: '20px 0' }}>
                <div className="scada-soon">
                    <div className="scada-soon-glow" aria-hidden="true"></div>
                    <div className="scada-soon-icon">
                        <span className="scada-soon-pulse" aria-hidden="true"></span>
                        <i className="fa-solid fa-tower-broadcast"></i>
                    </div>
                    <span className="scada-soon-chip"><span className="scada-soon-dot"></span>Under Development</span>
                    <h2 className="scada-soon-title">SCADA Live Monitor</h2>
                    <div className="scada-soon-sub">Rail Pad manufacturing units</div>
                    <p className="scada-soon-text">
                        We are currently integrating the SCADA systems for Rail Pad manufacturing units. This feature will be available soon.
                    </p>
                    <div className="scada-soon-steps">
                        {[
                            { icon: 'fa-plug', label: 'Plant connectivity', state: 'done' },
                            { icon: 'fa-database', label: 'Data pipeline', state: 'active' },
                            { icon: 'fa-chart-line', label: 'Live dashboard', state: '' },
                        ].map(s => (
                            <div key={s.label} className={`scada-soon-step ${s.state}`}>
                                <span className="scada-soon-step-icon">
                                    <i className={`fa-solid ${s.state === 'done' ? 'fa-check' : s.icon}`}></i>
                                </span>
                                {s.label}
                            </div>
                        ))}
                    </div>
                    <style>{`
                        .scada-soon { position: relative; overflow: hidden; isolation: isolate; min-height: 420px; padding: 64px 20px;
                            display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
                            border-radius: 22px; background: rgba(255,255,255,0.78); border: 1px solid rgba(255,255,255,0.9);
                            box-shadow: 0 20px 45px -24px rgba(15,23,42,0.22), inset 0 1px 0 rgba(255,255,255,0.95);
                            backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); }
                        .scada-soon-glow { position: absolute; inset: -40% -10% auto; height: 120%; z-index: -1; pointer-events: none;
                            background: radial-gradient(circle at 30% 30%, rgba(134,239,172,0.45), transparent 45%),
                                        radial-gradient(circle at 75% 25%, rgba(147,197,253,0.4), transparent 45%); }
                        .scada-soon-icon { position: relative; width: 84px; height: 84px; border-radius: 26px; display: flex; align-items: center;
                            justify-content: center; font-size: 34px; color: #fff; margin-bottom: 20px;
                            background: linear-gradient(135deg, #16a34a, #0d9488); box-shadow: 0 18px 34px -16px rgba(22,163,74,0.8); }
                        .scada-soon-pulse { position: absolute; inset: -8px; border-radius: 32px; border: 2px solid rgba(22,163,74,0.35);
                            animation: scada-pulse 2.2s ease-out infinite; }
                        .scada-soon-chip { display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px; border-radius: 999px;
                            font-size: 11px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; color: #b45309;
                            background: rgba(254,243,199,0.9); border: 1px solid rgba(252,211,77,0.7); }
                        .scada-soon-dot { width: 7px; height: 7px; border-radius: 50%; background: #f59e0b; animation: scada-blink 1.4s ease-in-out infinite; }
                        .scada-soon-title { margin: 16px 0 4px; font-size: 28px; font-weight: 800; letter-spacing: -0.02em;
                            background: linear-gradient(90deg, #14532d, #0d9488); -webkit-background-clip: text; background-clip: text; color: transparent; }
                        .scada-soon-sub { font-size: 13px; font-weight: 600; color: #16a34a; }
                        .scada-soon-text { max-width: 460px; margin: 14px 0 0; font-size: 15px; line-height: 1.65; color: #64748b; }
                        .scada-soon-steps { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-top: 28px; }
                        .scada-soon-step { display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 14px; font-size: 12.5px;
                            font-weight: 600; color: #94a3b8; background: rgba(255,255,255,0.85); border: 1px solid #e2e8f0; }
                        .scada-soon-step-icon { width: 24px; height: 24px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center;
                            font-size: 11px; background: #f1f5f9; color: #94a3b8; }
                        .scada-soon-step.done { color: #166534; border-color: rgba(134,239,172,0.8); }
                        .scada-soon-step.done .scada-soon-step-icon { background: linear-gradient(135deg,#16a34a,#0d9488); color: #fff; }
                        .scada-soon-step.active { color: #1d4ed8; border-color: rgba(147,197,253,0.8); }
                        .scada-soon-step.active .scada-soon-step-icon { background: rgba(219,234,254,0.9); color: #1d4ed8; }
                        @keyframes scada-pulse { 0% { transform: scale(0.95); opacity: 1; } 100% { transform: scale(1.25); opacity: 0; } }
                        @keyframes scada-blink { 0%,100% { opacity: 1; } 50% { opacity: 0.3; } }
                        @media (max-width: 480px) { .scada-soon { padding: 44px 16px; min-height: 360px; } .scada-soon-title { font-size: 22px; }
                            .scada-soon-text { font-size: 14px; } }
                        @media (prefers-reduced-motion: reduce) { .scada-soon-pulse, .scada-soon-dot { animation: none; } }
                    `}</style>
                </div>
            </div>
        );
    }

    const COLUMN_ORDER = ['time', 'PO_No', 'Heat_Code', 'sample', 'length', 'end'];
    const EXCLUDED_COLUMNS = ['line', 'module', 'plant', 'topic', 'machine', 'host', 'result', 'table'];

    const COLUMN_LABELS = {
        'time': 'Date & Time',
        'PO_No': 'PO Number',
        'Heat_Code': 'Heat Number',
        'length': 'Length(mm)',
        'sample': 'Sample Number',
        'end': 'End Squareness (mm)',
        'MC': 'Machine Number',
        'mc': 'Machine Number',
        'DIA': 'Diameter (mm)',
        'dia': 'Diameter (mm)'
    };

    const getColumnLabel = (col) => {
        const lowerCol = String(col).trim().toLowerCase();
        if (lowerCol === 'mc') return 'Machine Number';
        if (lowerCol === 'dia') return 'Diameter (mm)';
        return COLUMN_LABELS[col] || COLUMN_LABELS[lowerCol] || col;
    };


    const rawKeys = data.length > 0
        ? Object.keys(data[0]).filter(key => !EXCLUDED_COLUMNS.includes(key))
        : [];

    const columns = [];
    COLUMN_ORDER.forEach(orderedKey => {
        if (rawKeys.includes(orderedKey)) {
            columns.push(orderedKey);
        }
    });
    rawKeys.forEach(k => {
        if (!COLUMN_ORDER.includes(k)) {
            columns.push(k);
        }
    });

    const rowsPerPage = 30;
    const totalPages = data.length === 30 ? currentPage + 2 : currentPage + 1;
    const start = currentPage * rowsPerPage;
    const end = start + data.length;
    const totalElements = data.length === 30 ? (currentPage + 2) * 30 : (currentPage * 30 + data.length);

    return (
        <div className="scada-monitor-container fade-in" style={{ padding: '10px 0' }}>
            <div className="prof-card mb-6" style={{ background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #d1fae5' }}>
                <div className="sec-title" style={{ fontSize: '18px', color: '#14532d', marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <i className="fa-solid fa-desktop"></i> SCADA Live Monitor - {selectedProduct}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '15px', marginBottom: '15px' }}>
                    <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#166534', marginBottom: '5px' }}>Manufacturer</label>
                        <Select
                            showSearch
                            allowClear
                            placeholder="Select Manufacturer"
                            value={manufacturer || undefined}
                            onChange={(val) => { setManufacturer(val || ''); setCurrentPage(0); }}
                            className="scada-select"
                            popupClassName="scada-select-dropdown"
                            dropdownClassName="scada-select-dropdown"
                            style={{ width: '100%' }}
                            listHeight={260}
                            options={SCADA_MANUFACTURERS}
                            filterOption={(input, option) =>
                                (option?.label ?? '').toLowerCase().includes(input.toLowerCase()) ||
                                (option?.value ?? '').toLowerCase().includes(input.toLowerCase())
                            }
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#166534', marginBottom: '5px' }}>Unit</label>
                        <Select
                            showSearch
                            allowClear
                            placeholder="Search or Select Unit"
                            value={unit || undefined}
                            onChange={(val) => { setUnit(val || ''); setCurrentPage(0); }}
                            disabled={!manufacturer}
                            className="scada-select"
                            popupClassName="scada-select-dropdown"
                            dropdownClassName="scada-select-dropdown"
                            style={{ width: '100%' }}
                            listHeight={260}
                            options={SCADA_UNITS}
                            filterOption={(input, option) =>
                                (option?.label ?? '').toLowerCase().includes(input.toLowerCase()) ||
                                (option?.value ?? '').toLowerCase().includes(input.toLowerCase())
                            }
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#166534', marginBottom: '5px' }}>Line</label>
                        <Select
                            showSearch
                            allowClear
                            placeholder="Select Line"
                            value={line || undefined}
                            onChange={(val) => { setLine(val || ''); setCurrentPage(0); }}
                            disabled={!unit}
                            className="scada-select"
                            popupClassName="scada-select-dropdown"
                            dropdownClassName="scada-select-dropdown"
                            style={{ width: '100%' }}
                            listHeight={260}
                            options={SCADA_LINES}
                            filterOption={(input, option) =>
                                (option?.label ?? '').toLowerCase().includes(input.toLowerCase()) ||
                                (option?.value ?? '').toLowerCase().includes(input.toLowerCase())
                            }
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#166534', marginBottom: '5px' }}>Data Acquisition Stage</label>
                        <Select
                            showSearch
                            allowClear
                            placeholder="Select Stage"
                            value={stage || undefined}
                            onChange={(val) => { setStage(val || ''); setCurrentPage(0); }}
                            disabled={!line}
                            className="scada-select"
                            popupClassName="scada-select-dropdown"
                            dropdownClassName="scada-select-dropdown"
                            style={{ width: '100%' }}
                            listHeight={260}
                            options={SCADA_STAGES}
                            filterOption={(input, option) =>
                                (option?.label ?? '').toLowerCase().includes(input.toLowerCase()) ||
                                (option?.value ?? '').toLowerCase().includes(input.toLowerCase())
                            }
                        />
                    </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', borderTop: '1px solid #d1fae5', paddingTop: '15px', marginTop: '15px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <span style={{
                                width: '10px', height: '10px', borderRadius: '50%',
                                background: status === 'Live' ? '#22c55e' : '#cbd5e1',
                                display: 'inline-block',
                                animation: status === 'Live' ? 'pulse 2s infinite' : 'none'
                            }}></span>
                            <span style={{ fontSize: '13px', fontWeight: '700', color: status === 'Live' ? '#15803d' : '#64748b' }}>{status}</span>
                        </div>
                    </div>
                </div>
            </div>

            {loading ? (
                <div className="prof-card" style={{ background: '#fff', padding: '40px', borderRadius: '12px', border: '1px solid #d1fae5', textAlign: 'center' }}>
                    <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '36px', color: '#16a34a', marginBottom: '15px' }}></i>
                    <div style={{ fontSize: '14px', color: '#64748b' }}>Fetching live feeds from SCADA gateway...</div>
                </div>
            ) : error ? (
                <div className="prof-card" style={{ background: '#fff', padding: '40px', borderRadius: '12px', border: '1px solid #d1fae5', textAlign: 'center' }}>
                    <i className="fa-solid fa-triangle-exclamation" style={{ fontSize: '36px', color: '#dc2626', marginBottom: '15px' }}></i>
                    <div style={{ fontSize: '14px', color: '#991b1b', fontWeight: 'bold' }}>{error}</div>
                </div>
            ) : data.length > 0 ? (
                <div className="prof-card" style={{ background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #d1fae5', overflowX: 'auto' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                        <div className="sec-title" style={{ marginBottom: 0 }}>
                            Live Data Feed <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 'normal' }}>({data.length} records)</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                            <ExportButton
                                onClick={() => {
                                    const excelColumns = columns.map(col => ({
                                        label: getColumnLabel(col),
                                        key: col
                                    }));
                                    downloadExcel(data, excelColumns, `SCADA_Live_Feed_${selectedProduct}_Page_${currentPage + 1}`);
                                }}
                            />
                            <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '600' }}>
                                Last Received: <span style={{ color: '#1e293b' }}>{lastTimestamp}</span>
                            </div>
                        </div>
                    </div>

                    <table className="prof-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                            <tr>
                                {columns.map(col => (
                                    <th key={col} style={{ background: '#1e3a8a', color: '#fff', padding: '10px', fontSize: '12px', textTransform: 'uppercase' }}>
                                        {getColumnLabel(col)}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {data.map((row, idx) => (
                                <tr key={idx} style={{ background: idx % 2 === 0 ? '#fff' : '#f0fdf4', borderBottom: '1px solid #e2e8f0' }}>
                                    {columns.map(col => (
                                        <td key={col} style={{ padding: '10px', fontSize: '13px', color: '#1e293b' }}>
                                            {col === 'time'
                                                ? new Date(row[col]).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
                                                : typeof row[col] === 'object'
                                                    ? JSON.stringify(row[col])
                                                    : String(row[col])}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <div className="mt-4">
                        <Pagination
                            currentPage={currentPage} totalPages={totalPages}
                            start={start} end={end}
                            totalCount={totalElements} onPageChange={setCurrentPage}
                            rows={rowsPerPage} onRowsChange={() => { }}
                            showRows={false}
                        />
                    </div>
                </div>
            ) : (
                <div className="prof-card" style={{ background: '#fff', padding: '40px', borderRadius: '12px', border: '1px solid #d1fae5', textAlign: 'center' }}>
                    <i className="fa-solid fa-tower-broadcast" style={{ fontSize: '48px', color: '#cbd5e1', marginBottom: '15px' }}></i>
                    <div style={{ fontSize: '16px', fontWeight: '700', color: '#64748b', marginBottom: '5px' }}>No Data Available</div>
                    <p style={{ fontSize: '14px', color: '#94a3b8', maxWidth: '400px', margin: '0 auto' }}>
                        Please select Manufacturer, Unit, Line, and Data Acquisition Stage to view the live SCADA data feed.
                    </p>
                </div>
            )}
        </div>
    );
};
