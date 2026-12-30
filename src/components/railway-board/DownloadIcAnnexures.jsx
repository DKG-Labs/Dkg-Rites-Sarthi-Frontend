import React, { useState, useMemo, useEffect, useCallback } from 'react';
import Pagination from '../Pagination';
import { useInspection } from '../../context/InspectionContext';
import AnnexureUploadModal from '../AnnexureUploadModal';
import AnnexurePage from '../../pages/AnnexurePage';
import { API_ENDPOINTS, getAuthHeaders, handleResponse } from '../../services/apiConfig';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { downloadExcel } from './SharedComponents';
import { fetchSavedCaseLetterInfo, viewSavedCaseLetterPdf } from '../../services/caseLetterService';
import { getAnnexureDocuments } from '../../services/certificateService';
import { fetchStoredFile } from '../../services/storedFileService';
import { fetchCallLetterDetails } from '../../call-desk-module/src/services/callLetterApi';
import { generateCallLetterPDF } from '../../call-desk-module/src/utils/generateCallLetterPDF';
import { Snackbar, Alert } from '@mui/material';
import './DownloadIcAnnexures.css';
import '../productionStatus/ProductionStatus.css';
import SleeperCallAnnexuresModal from './sleeper-annexures/SleeperCallAnnexuresModal';
import SearchSelect from './SearchSelect';
import { buildSleeperCallAnnexuresPdf } from './sleeper-annexures/sleeperCallAnnexurePdf';

// Same labels as the Production Status page's product-type filter
const ITEM_CATEGORY_LABEL = { ERC: 'ERC Type', Sleeper: 'Sleeper Category', 'Rail Pad': 'Rail Pad Type' };

const formatPoNumber = (record) => {
    if (!record) return '';
    const rly = record.railwayShortName || 'N/A';
    const poNum = record.poNumberOnly || '';
    const poSn = record.poSerialNumber || '';
    
    if (!poSn) return `${rly}/${poNum}`;
    
    // If serial number already contains the PO number, don't duplicate it
    if (poSn.includes(poNum) || poSn.includes('/')) {
        return `${rly}/${poSn}`;
    }
    
    return `${rly}/${poNum}/${poSn}`;
};

const base64ToBlob = (base64, type = 'application/pdf') => {
    const binStr = window.atob(base64);
    const len = binStr.length;
    const arr = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        arr[i] = binStr.charCodeAt(i);
    }
    return new Blob([arr], { type });
};

const formatCallSubmissionDate = (dt) => {
    if (!dt || dt === '-' || dt === 'N/A') return '-';
    const str = String(dt).trim();
    const datePart = str.split(' ')[0].split('T')[0];
    return datePart || str;
};

const getQuantityColumns = (record) => {
    if (!record) return { qtySet: '-', qtyNos: '-' };
    
    // 1. Prefer backend calculated fields if present
    const bSet = record.callQtySet && record.callQtySet !== '-' ? String(record.callQtySet).trim() : null;
    const bNos = record.callQtyNos && record.callQtyNos !== '-' ? String(record.callQtyNos).trim() : null;
    if (bSet || bNos) {
        return {
            qtySet: bSet || '-',
            qtyNos: bNos || '-'
        };
    }

    const rawQty = record.callQty;
    if (rawQty === null || rawQty === undefined || rawQty === '' || rawQty === '-' || rawQty === '0' || rawQty === 0) {
        return { qtySet: '-', qtyNos: '-' };
    }

    const s = String(rawQty).trim();

    // 2. Check if unit is MT (e.g. 30.879 MT): show MT only, Nos stays '-'
    if (s.toLowerCase().includes('mt')) {
        return {
            qtySet: s,
            qtyNos: '-'
        };
    }

    // 3. Check if unit is Set (e.g. 5000 Set or 31 Sets)
    if (s.toLowerCase().includes('set')) {
        return {
            qtySet: s,
            qtyNos: '-'
        };
    }

    // 4. Check if unit is Nos (e.g. 28381 Nos) or numeric
    const cleanNumStr = s.replace(/nos\.?/gi, '').replace(/,/g, '').trim();
    const num = parseFloat(cleanNumStr);
    if (!isNaN(num) && num > 0) {
        const formattedNos = `${Math.round(num).toLocaleString('en-IN')} Nos`;

        // Quantity in Nos: show Nos only, MT/Set stays '-'
        return {
            qtySet: '-',
            qtyNos: formattedNos
        };
    }

    return {
        qtySet: '-',
        qtyNos: s
    };
};

const DownloadIcAnnexures = ({ selectedProduct = 'ERC', fromDate: initialFromDate = '', toDate: initialToDate = '', hideFilters = false, vendorPlantCode = '', zonalRailway = '', poNumber = '', defaultStage = 'all' }) => {
    // 1. Backend Data State
    // In-page notification instead of browser alert() popups
    const [toast, setToast] = useState({ open: false, message: '', severity: 'warning' });
    const notify = useCallback((message, severity = 'warning') => setToast({ open: true, message, severity }), []);
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(false);
    const [checkingAnnexureCallNo, setCheckingAnnexureCallNo] = useState(null);
    const [viewAnnexureModal, setViewAnnexureModal] = useState({
        isOpen: false,
        callNo: '',
        icNumber: '',
        moduleType: 'SLEEPER'
    });
    const { setSelectedCall } = useInspection();
    const [annexurePageModal, setAnnexurePageModal] = useState({ isOpen: false, callNo: '' });
    const [sleeperAnnexureModal, setSleeperAnnexureModal] = useState({ isOpen: false, callNo: '', record: null });

    // 2. Local Filters state
    const [stageFilter, setStageFilter] = useState(defaultStage);
    // Sleeper has only Final ICs: stage cards / stage dropdowns are hidden for it
    const isSleeperProduct = selectedProduct === 'Sleeper';
    const [fromDate, setFromDate] = useState(initialFromDate || '2025-01-01');
    const [toDate, setToDate] = useState(initialToDate || new Date().toISOString().split('T')[0]);
    const [globalSearch, setGlobalSearch] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [searchType, setSearchType] = useState('global'); // 'global' | 'callNo' | 'po' | 'vendor'

    // Active filters used for matching logic
    const [activeFilters, setActiveFilters] = useState({
        stage: defaultStage,
        fromDate: initialFromDate || '2025-01-01',
        toDate: initialToDate || new Date().toISOString().split('T')[0],
        search: ''
    });

    const getSearchPlaceholder = () => {
        switch (searchType) {
            case 'callNo':
                return 'Search by Call Number (e.g. RPP-080426008, EF-, SF-)...';
            case 'po':
                return 'Search by PO Number or Serial No...';
            case 'vendor':
                return 'Search by Vendor Name...';
            default:
                return 'Search Call No, PO No, Vendor Name, IC No...';
        }
    };

    // 2. Pagination state
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);

    // 3. Sorting state
    // Latest issued IC on top by default (ERC, Sleeper, Rail Pad); column headers can still re-sort
    const [sortConfig, setSortConfig] = useState({ key: 'icIssuedDate', direction: 'desc' });

    // 4. Download Dialog animation state
    const [isDownloading, setIsDownloading] = useState(false);
    const [downloadProgress, setDownloadProgress] = useState(0);
    const [currentStep, setCurrentStep] = useState('');
    const [downloadingRecord, setDownloadingRecord] = useState(null);

    // Sync dates from parent if they change
    useEffect(() => {
        if (initialFromDate) setFromDate(initialFromDate);
        if (initialToDate) setToDate(initialToDate);
        setActiveFilters(prev => ({
            ...prev,
            fromDate: initialFromDate || prev.fromDate,
            toDate: initialToDate || prev.toDate
        }));
    }, [initialFromDate, initialToDate]);

    // Server paging: the server filters (stage, search, IC date, PO), sorts and returns one page.
    const [totalCount, setTotalCount] = useState(0);
    const [stageCounts, setStageCounts] = useState({ total: 0, rawMaterial: 0, process: 0, final: 0 });
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [itemCategories, setItemCategories] = useState([]);
    const [categoryOptions, setCategoryOptions] = useState([]);
    useEffect(() => {
        const t = setTimeout(() => setDebouncedSearch(searchQuery), 400);
        return () => clearTimeout(t);
    }, [searchQuery]);

    const buildPageUrl = useCallback((pg, size) => {
        const qs = new URLSearchParams({ product: selectedProduct, page: String(pg), size: String(size) });
        if (vendorPlantCode) qs.append('vendorPlantCode', vendorPlantCode);
        if (zonalRailway) qs.append('zonalRailway', zonalRailway);
        if (initialFromDate) qs.append('startDate', initialFromDate);
        if (initialToDate) qs.append('endDate', initialToDate);
        if (poNumber) qs.append('poNumber', poNumber);
        itemCategories.forEach(c => qs.append('itemCategory', c));
        const st = activeFilters.stage || stageFilter;
        if (st && st !== 'all') qs.append('stage', st);
        const q = (debouncedSearch || activeFilters.search || '').trim();
        if (q) { qs.append('search', q); qs.append('searchType', searchType); }
        // the dashboard range is already applied on the server; the in-screen range filters the IC date
        if (!hideFilters && activeFilters.fromDate) qs.append('icFrom', activeFilters.fromDate);
        if (!hideFilters && activeFilters.toDate) qs.append('icTo', activeFilters.toDate);
        const serverSort = ['callQtySet', 'callQtyNos'].includes(sortConfig.key) ? 'poWise' : (sortConfig.key || 'poWise');
        qs.append('sortKey', serverSort);
        qs.append('sortDir', sortConfig.direction || 'asc');
        return `${API_ENDPOINTS.REPORTS}/downloadIcAnnexures/page?${qs.toString()}`;
    }, [selectedProduct, vendorPlantCode, zonalRailway, initialFromDate, initialToDate, poNumber, activeFilters,
        stageFilter, debouncedSearch, searchType, hideFilters, sortConfig, itemCategories]);

    const fetchRecords = useCallback(async () => {
        setLoading(true);
        try {
            const response = await fetch(buildPageUrl(page, rowsPerPage), { method: 'GET', headers: getAuthHeaders() });
            const data = await handleResponse(response);
            const res = data && data.responseData ? data.responseData : null;
            setRecords(res && Array.isArray(res.content) ? res.content : []);
            setTotalCount(res ? (res.total || 0) : 0);
            if (res && res.counts) setStageCounts(res.counts);
            if (res && Array.isArray(res.categories)) setCategoryOptions(res.categories);
        } catch (err) {
            console.error("Error fetching IC Annexures report:", err);
            setRecords([]);
            setTotalCount(0);
        } finally {
            setLoading(false);
        }
    }, [buildPageUrl, page, rowsPerPage]);

    // Load the page whenever the page, page size, filters, search or sort change
    useEffect(() => {
        fetchRecords();
    }, [fetchRecords]);

    /** Every row matching the current filters (for Excel / PDF export). */
    const fetchAllForExport = async () => {
        const response = await fetch(buildPageUrl(0, 0), { method: 'GET', headers: getAuthHeaders() });
        const data = await handleResponse(response);
        return data && data.responseData && Array.isArray(data.responseData.content) ? data.responseData.content : [];
    };

    // Item category filter, same control and look as the Production Status page
    const categoryFilter = (
        <div className="ps-field ps-field--select">
            <SearchSelect
                label={ITEM_CATEGORY_LABEL[selectedProduct] || 'Item Category'}
                value={itemCategories}
                onChange={(v) => setItemCategories(v || [])}
                options={[...new Set([...categoryOptions, ...itemCategories])]}
                placeholder="All"
                multiple
            />
        </div>
    );

    // Reset pagination when filter triggers or tab changes
    useEffect(() => {
        setPage(0);
    }, [selectedProduct, activeFilters, itemCategories]);

    // A product switch starts with no category selected
    useEffect(() => { setItemCategories([]); setCategoryOptions([]); }, [selectedProduct]);

    // Apply filters
    const handleApplyFilters = () => {
        setActiveFilters({
            stage: stageFilter,
            fromDate: fromDate,
            toDate: toDate,
            search: globalSearch
        });
    };

    // Reset filters
    const handleResetFilters = () => {
        setStageFilter('all');
        const defaultFrom = initialFromDate || '2025-01-01';
        const defaultTo = initialToDate || new Date().toISOString().split('T')[0];
        setFromDate(defaultFrom);
        setToDate(defaultTo);
        setGlobalSearch('');
        setSearchQuery('');
        setSearchType('global');
        setItemCategories([]);
        setPage(0);
        setActiveFilters({
            stage: 'all',
            fromDate: defaultFrom,
            toDate: defaultTo,
            search: ''
        });
    };

    // Sorting implementation
    const handleSort = (key) => {
        setSortConfig(prev => ({
            key,
            direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
        }));
    };

    const renderSortIcon = (key) => {
        if (sortConfig.key !== key) return <span style={{ opacity: 0.3, marginLeft: '5px', fontSize: '11px' }}>↕</span>;
        return <span style={{ marginLeft: '5px', color: '#10b981', fontSize: '11px' }}>{sortConfig.direction === 'asc' ? '▲' : '▼'}</span>;
    };

    // Fetch and filter records client-side
    const filteredRecords = useMemo(() => {
        const recordsSource = records || [];
        
        // The server already applied stage, search, IC date and PO filters and sorted the page.
        let result = [...recordsSource];

        // Sorting
        // Only the quantity columns are sorted here (within the page); all other sorting is done on the server
        if (sortConfig.key === 'callQtySet' || sortConfig.key === 'callQtyNos') {
            result.sort((a, b) => {
                if (sortConfig.key === 'poWise') {
                    const poA = formatPoNumber(a).toLowerCase();
                    const poB = formatPoNumber(b).toLowerCase();
                    if (poA !== poB) return poA < poB ? -1 : 1;
                    const stageOrder = s => {
                        const u = (s || '').toUpperCase();
                        if (u === 'PROCESS') return 0;
                        if (u === 'FINAL') return 1;
                        return 2;
                    };
                    const stageDiff = stageOrder(a.stage) - stageOrder(b.stage);
                    if (stageDiff !== 0) return stageDiff;
                    const dateA = new Date(a.callSubmissionDateTime || 0);
                    const dateB = new Date(b.callSubmissionDateTime || 0);
                    return dateA - dateB;
                }

                if (sortConfig.key === 'callQtySet') {
                    const aSet = getQuantityColumns(a).qtySet;
                    const bSet = getQuantityColumns(b).qtySet;
                    const aNum = parseFloat(aSet.replace(/[^0-9.]/g, '')) || 0;
                    const bNum = parseFloat(bSet.replace(/[^0-9.]/g, '')) || 0;
                    return sortConfig.direction === 'asc' ? aNum - bNum : bNum - aNum;
                }

                if (sortConfig.key === 'callQtyNos') {
                    const aNos = getQuantityColumns(a).qtyNos;
                    const bNos = getQuantityColumns(b).qtyNos;
                    const aNum = parseFloat(aNos.replace(/[^0-9.]/g, '')) || 0;
                    const bNum = parseFloat(bNos.replace(/[^0-9.]/g, '')) || 0;
                    return sortConfig.direction === 'asc' ? aNum - bNum : bNum - aNum;
                }

                let aVal = a[sortConfig.key];
                let bVal = b[sortConfig.key];

                // Combine PO for sorting if PO number is sorted
                if (sortConfig.key === 'poNumber') {
                    aVal = formatPoNumber(a);
                    bVal = formatPoNumber(b);
                }

                if (sortConfig.key === 'icIssuedDate') {
                    const dateA = new Date(aVal);
                    const dateB = new Date(bVal);
                    return sortConfig.direction === 'asc' ? dateA - dateB : dateB - dateA;
                }

                aVal = (aVal || '').toString().toLowerCase();
                bVal = (bVal || '').toString().toLowerCase();
                if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
                if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        }

        return result;
    }, [sortConfig, records]);



    // Accepted totals split by stage (RM / Process / Final), in that order; only stages present are shown
    const stageTotals = useMemo(() => {
        const order = [['RAW MATERIAL', 'Raw Material'], ['PROCESS', 'Process'], ['FINAL', 'Final']];
        const keyOf = (s) => {
            const u = (s || '').toUpperCase();
            if (u.includes('RAW') || u === 'RM') return 'RAW MATERIAL';
            if (u.includes('PROCESS')) return 'PROCESS';
            if (u.includes('FINAL')) return 'FINAL';
            return null;
        };
        const acc = {};
        filteredRecords.forEach(r => {
            const k = keyOf(r.stage);
            if (!k) return;
            const t = acc[k] || (acc[k] = { set: 0, nos: 0, isMt: false, hasSet: false, hasNos: false });
            const { qtySet, qtyNos } = getQuantityColumns(r);
            if (qtySet && qtySet !== '-') {
                const n = parseFloat(qtySet.replace(/[^0-9.]/g, ''));
                if (!isNaN(n)) {
                    t.set += n;
                    if (qtySet.toLowerCase().includes('mt')) t.isMt = true;
                    if (qtySet.toLowerCase().includes('set')) t.hasSet = true;
                }
            }
            if (qtyNos && qtyNos !== '-') {
                const n = parseFloat(qtyNos.replace(/[^0-9.]/g, ''));
                if (!isNaN(n)) { t.nos += n; t.hasNos = true; }
            }
        });
        return order.filter(([k]) => acc[k]).map(([k, label]) => {
            const t = acc[k];
            return {
                label,
                set: (t.set === 0 && !t.hasSet && !t.isMt) ? '-'
                    : t.isMt ? `${t.set.toFixed(3)} MT` : `${Math.round(t.set).toLocaleString('en-IN')} Sets`,
                nos: (t.nos === 0 && !t.hasNos) ? '-' : `${Math.round(t.nos).toLocaleString('en-IN')} Nos`,
            };
        });
    }, [filteredRecords]);

    const paginatedRecords = useMemo(() => {
        return filteredRecords; // already one page from the server
    }, [filteredRecords]);

    // View IC directly from Certificate Storage (Azure Blob)
    const handleViewIc = async (record) => {
        if (!record) {
            notify('Record details not available.', 'warning');
            return;
        }

        const candidateSet = new Set();
        const addCandidate = (val) => {
            if (!val || val === 'N/A' || val === 'Pending') return;
            const str = val.toString().trim();
            if (!str) return;
            candidateSet.add(str);
            const noExt = str.replace(/\.pdf$/i, '');
            candidateSet.add(noExt);
            candidateSet.add(noExt.replace(/\//g, '-'));
            candidateSet.add(noExt.replace(/\//g, '_'));
            candidateSet.add(`${noExt.replace(/\//g, '-')}.pdf`);
        };

        addCandidate(record.icNumber);
        addCandidate(record.callNumber);

        const candidates = Array.from(candidateSet).filter(Boolean);

        if (candidates.length === 0) {
            notify('Certificate / Call Number is missing.', 'warning');
            return;
        }

        setDownloadingRecord(record);
        setIsDownloading(true);
        setDownloadProgress(20);
        setCurrentStep('Connecting to SARTHI certificate storage...');

        setTimeout(() => {
            setDownloadProgress(60);
            setCurrentStep('Retrieving stored Inspection Certificate PDF...');
        }, 300);

        try {
            let foundData = null;
            for (const targetIc of candidates) {
                const url = `${API_ENDPOINTS.CERTIFICATE_STORAGE}/view?icNumber=${encodeURIComponent(targetIc)}`;
                try {
                    const response = await fetch(url, {
                        method: 'GET',
                        headers: getAuthHeaders()
                    });

                    if (response.ok) {
                        const data = await response.json();
                        if (data && (data.signedData || data.url)) {
                            foundData = data;
                            break;
                        }
                    }
                } catch (e) {
                    console.warn(`Attempt for ${targetIc} failed:`, e);
                }
            }

            if (foundData) {
                setDownloadProgress(90);
                setCurrentStep('Opening Inspection Certificate...');
                let targetUrl = '';
                // Only the file read by the backend can be opened: raw Azure links are blocked (public access is off)
                if (foundData.signedData) {
                    const blob = base64ToBlob(foundData.signedData, 'application/pdf');
                    targetUrl = window.URL.createObjectURL(blob);
                } else if (foundData.url) {
                    try {
                        targetUrl = window.URL.createObjectURL(await fetchStoredFile(foundData.url));
                    } catch (e) {
                        setIsDownloading(false);
                        setDownloadingRecord(null);
                        notify(`The IC file for "${record.icNumber || record.callNumber}" could not be read from storage. Please contact the administrator.`, 'error');
                        return;
                    }
                }

                if (targetUrl) {
                    setDownloadProgress(100);
                    setTimeout(() => {
                        setIsDownloading(false);
                        setDownloadingRecord(null);
                        window.open(targetUrl, '_blank');
                    }, 400);
                    return;
                }
            }

            setIsDownloading(false);
            setDownloadingRecord(null);
            notify(`Inspection Certificate PDF for "${record.icNumber || record.callNumber}" is not found in Certificate Storage.`, 'warning');
        } catch (err) {
            console.error('Error fetching certificate:', err);
            setIsDownloading(false);
            setDownloadingRecord(null);
            notify(`Error retrieving Inspection Certificate from Certificate Storage: ${err.message || err}`, 'error');
        }
    };

    // 3-tier Fallback Download Annexures sequence:
    // Tier 1: Check & Open Case Letter PDF if exists
    // Tier 2: Check & Display Uploaded Annexures (or ERC Inspection Register)
    // Tier 3: Fetch & Generate Call Letter PDF
    // Tier 4: Show alert if none found
    const handleDownloadAnnexures = async (record) => {
        const callNo = record.callNumber || record.callNo;
        if (!callNo) {
            notify('Call number not found for this record.', 'warning');
            return;
        }

        const normProduct = (selectedProduct || '').toUpperCase();
        const moduleType = normProduct.includes('SLEEPER') ? 'SLEEPER' : normProduct.includes('RAIL') ? 'RAILPAD' : 'ERC';

        setCheckingAnnexureCallNo(callNo);

        try {
            // ==========================================
            // TIER 1: Check Stored Case Letter
            // ==========================================
            try {
                const caseLetterInfo = await fetchSavedCaseLetterInfo(callNo);
                if (caseLetterInfo && caseLetterInfo.exists && caseLetterInfo.data) {
                    const blob = await viewSavedCaseLetterPdf(callNo);
                    // Direct download: a new tab opened after the await is blocked by the browser
                    const fileUrl = window.URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
                    const a = document.createElement('a');
                    a.href = fileUrl;
                    a.download = `${callNo}_Case_Letter.pdf`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => window.URL.revokeObjectURL(fileUrl), 60000);
                    return;
                }
            } catch (caseErr) {
                console.warn('[Annexures] No case letter found or error checking case letter:', caseErr);
            }

            // ==========================================
            // TIER 2: System Annexures (ERC) / Uploaded Annexures (others)
            // ==========================================
            if (moduleType === 'ERC') {
                setSelectedCall({ call_no: callNo });
                setAnnexurePageModal({ isOpen: true, callNo });
                return;
            }
            // Sleeper with no saved case letter: a PDF of the ITP + annexures built from the call's inspection records
            if (moduleType === 'SLEEPER') {
                try {
                    const blob = await buildSleeperCallAnnexuresPdf(callNo, record);
                    // Direct download: a new tab opened seconds after the click is blocked by the browser
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${callNo}_ITP_Annexures.pdf`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => window.URL.revokeObjectURL(url), 60000);
                } catch (pdfErr) {
                    console.error('[Annexures] Sleeper PDF build failed:', pdfErr);
                    notify(`Could not build annexures PDF: ${pdfErr?.message || pdfErr}`, 'error');
                }
                return;
            }

            try {
                const annexRes = await getAnnexureDocuments(callNo, moduleType);
                if (annexRes && annexRes.success && Array.isArray(annexRes.data) && annexRes.data.length > 0) {
                    setViewAnnexureModal({
                        isOpen: true,
                        callNo: callNo,
                        icNumber: record.icNumber || '',
                        moduleType: moduleType
                    });
                    return;
                }
            } catch (annexErr) {
                console.warn('[Annexures] Error checking uploaded annexures:', annexErr);
            }

            // ==========================================
            // TIER 3: Check & Generate Call Letter
            // ==========================================
            try {
                const details = await fetchCallLetterDetails(callNo);
                if (details && (details.responseData || details.callNumber || details.poNumber || details.poNo)) {
                    const callDetails = details.responseData || details;
                    const enrichedCall = {
                        ...record,
                        ...callDetails,
                        callNumber: callNo,
                        call_no: callNo,
                        requestId: callNo,
                        poNumber: record.formattedPo || record.poNumber || callDetails.poNo || callDetails.poNumber,
                        po_no: record.formattedPo || record.poNumber || callDetails.poNo || callDetails.poNumber,
                        vendorName: record.vendorName || callDetails.vendorName || callDetails.vendor_name,
                        vendor_name: record.vendorName || callDetails.vendorName || callDetails.vendor_name
                    };
                    generateCallLetterPDF(enrichedCall, true);
                    return;
                }
            } catch (callLetterErr) {
                console.warn('[Annexures] Error fetching call letter details:', callLetterErr);
            }

            // ==========================================
            // TIER 4: None Found
            // ==========================================
            notify(`No Case Letter, Annexures, or Call Letter found for Call No: ${callNo}`, 'warning');
        } catch (err) {
            console.error('[Annexures] Error in handleDownloadAnnexures:', err);
            notify(`Failed to retrieve documents for Call No: ${callNo}. Error: ${err.message || err}`, 'error');
        } finally {
            setCheckingAnnexureCallNo(null);
        }
    };

    // Export entire filtered Inspection Certificates list to Excel (.xlsx)
    const handleExportExcel = async () => {
        // export every row matching the filters, not just the page on screen
        let exportRows = [];
        try { exportRows = await fetchAllForExport(); } catch (e) { notify("Export failed: " + e.message, 'error'); return; }
        if (!exportRows || exportRows.length === 0) {
            notify("No Inspection Certificate records available to export.", 'warning');
            return;
        }

        const headers = [
            { label: 'S.No.', key: 'sNo' },
            { label: 'Vendor Name', key: 'vendorName' },
            { label: 'PO Number', key: 'formattedPo' },
            { label: 'Call Number', key: 'callNumber' },
            { label: 'Inspection Certificate Number', key: 'icNumber' },
            { label: 'Stage of Inspection', key: 'stage' },
            { label: 'Call Submission Date', key: 'callSubmissionDate' },
            { label: 'Desired Date of Inspection', key: 'desiredInspectionDate' },
            { label: 'Acceptance Qty (Set / MT)', key: 'acceptanceQtySet' },
            { label: 'Acceptance Qty (Nos)', key: 'acceptanceQtyNos' },
            { label: 'IC Issued Date', key: 'icIssuedDate' },
            { label: 'Consignee / Railway', key: 'consignee' },
        ];

        const exportData = exportRows.map((record, index) => {
            const { qtySet, qtyNos } = getQuantityColumns(record);
            return {
                sNo: index + 1,
                vendorName: record.vendorName || '-',
                formattedPo: formatPoNumber(record) || record.poNumber || '-',
                callNumber: record.callNumber || '-',
                icNumber: record.icNumber || 'Pending',
                stage: record.stage || '-',
                callSubmissionDate: formatCallSubmissionDate(record.callSubmissionDateTime),
                desiredInspectionDate: record.desiredInspectionDate || '-',
                acceptanceQtySet: qtySet,
                acceptanceQtyNos: qtyNos,
                icIssuedDate: record.icIssuedDate ? new Date(record.icIssuedDate).toLocaleDateString('en-GB') : '-',
                consignee: record.consignee || record.purchasingAuthority || record.railwayShortName || '-',
            };
        });

        await downloadExcel(
            exportData, 
            headers, 
            `Inspection_Certificates_${selectedProduct}_${new Date().toISOString().split('T')[0]}`,
            `Inspection Certificates (${selectedProduct}) - SARTHI Railway Board`
        );
    };

    // Export entire filtered Inspection Certificates list to PDF
    const handleExportPdf = async () => {
        // export every row matching the filters, not just the page on screen
        let exportRows = [];
        try { exportRows = await fetchAllForExport(); } catch (e) { notify("Export failed: " + e.message, 'error'); return; }
        if (!exportRows || exportRows.length === 0) {
            notify("No Inspection Certificate records available to export.", 'warning');
            return;
        }

        const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

        // Official SARTHI Header
        doc.setFillColor(20, 83, 45); // Forest green #14532d
        doc.rect(10, 8, 3, 9, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.setTextColor(20, 83, 45);
        doc.text(`SARTHI - Inspection Certificates Issued (${selectedProduct})`, 15, 14);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(100, 116, 139);
        
        const formattedNow = new Date().toLocaleDateString('en-GB', {
            day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
        });
        doc.text(`Generated on: ${formattedNow} | Total Records: ${exportRows.length} | Product: ${selectedProduct}`, 15, 19);

        const headers = [
            'S.No.',
            'Vendor Name',
            'PO Number',
            'Call Number',
            'Inspection Certificate No.',
            'Stage',
            'Call Date',
            'Desired Date of Inspection',
            'Accepted Qty (Set/MT)',
            'Accepted Qty (Nos)',
            'IC Issued Date'
        ];

        const tableRows = exportRows.map((record, index) => {
            const { qtySet, qtyNos } = getQuantityColumns(record);
            return [
                index + 1,
                record.vendorName || '-',
                formatPoNumber(record) || record.poNumber || '-',
                record.callNumber || '-',
                record.icNumber || 'Pending',
                record.stage || '-',
                formatCallSubmissionDate(record.callSubmissionDateTime),
                record.desiredInspectionDate || '-',
                qtySet,
                qtyNos,
                record.icIssuedDate ? new Date(record.icIssuedDate).toLocaleDateString('en-GB') : '-'
            ];
        });

        autoTable(doc, {
            head: [headers],
            body: tableRows,
            startY: 23,
            styles: {
                fontSize: 7.5,
                cellPadding: 2.5,
                textColor: [30, 41, 59],
                lineColor: [226, 232, 240],
                lineWidth: 0.2
            },
            headStyles: {
                fillColor: [30, 58, 138], // Dark navy
                textColor: [255, 255, 255],
                fontStyle: 'bold',
                fontSize: 8
            },
            alternateRowStyles: {
                fillColor: [248, 250, 252]
            },
            didDrawPage: (data) => {
                const pageSize = doc.internal.pageSize;
                const pageHeight = pageSize.height || pageSize.getHeight();
                const pageWidth = pageSize.width || pageSize.getWidth();
                doc.setFontSize(7.5);
                doc.setTextColor(148, 163, 184);
                doc.text('Confidential - For Official Use Only | System for Automated Review, Tracking & Holistic Inspection (SARTHI)', 10, pageHeight - 6);
                doc.text(`Page ${doc.internal.getNumberOfPages()}`, pageWidth - 10, pageHeight - 6, { align: 'right' });
            }
        });

        doc.save(`Inspection_Certificates_${selectedProduct}_${new Date().toISOString().split('T')[0]}.pdf`);
    };


    return (
        <div className="ic-annexures-container">
            {!hideFilters && (
                <>
                    <div className="ica-hero">
                        <span className="ica-hero-icon"><i className="fa-solid fa-cloud-arrow-down"></i></span>
                        <div>
                            <h2 className="ica-hero-title">Download IC &amp; Annexures</h2>
                            <span className="ica-hero-sub">Inspection certificates issued for {selectedProduct}</span>
                        </div>
                        <span className="ica-hero-badge">{selectedProduct}</span>
                    </div>

                    {/* Filters panel */}
                    <div className="ic-filters-card">
                        <div className="ic-filters-grid">
                            {/* Stage Filter (Sleeper has only Final ICs — no stage choice) */}
                            {!isSleeperProduct && (
                            <div className="ic-filter-group">
                                <label className="ic-filter-label">Stage of Inspection</label>
                                <select 
                                    className="ic-filter-select" 
                                    value={stageFilter}
                                    onChange={(e) => {
                                        setStageFilter(e.target.value);
                                        setActiveFilters(prev => ({ ...prev, stage: e.target.value }));
                                    }}
                                >
                                    <option value="all">All Stages</option>
                                    {(selectedProduct !== 'Sleeper' && selectedProduct !== 'Rail Pad') && <option value="RAW MATERIAL">Raw Material (RM)</option>}
                                    <option value="PROCESS">Process</option>
                                    <option value="FINAL">Final Inspection</option>
                                </select>
                            </div>
                            )}

                            {categoryFilter}

                            {/* From Date */}
                            <div className="ic-filter-group">
                                <label className="ic-filter-label">From Date</label>
                                <input 
                                    type="date" 
                                    className="ic-filter-input"
                                    value={fromDate}
                                    onChange={(e) => setFromDate(e.target.value)}
                                />
                            </div>

                            {/* To Date */}
                            <div className="ic-filter-group">
                                <label className="ic-filter-label">To Date</label>
                                <input 
                                    type="date" 
                                    className="ic-filter-input"
                                    value={toDate}
                                    onChange={(e) => setToDate(e.target.value)}
                                />
                            </div>

                            {/* Global Search */}
                            <div className="ic-filter-group" style={{ flexGrow: 2 }}>
                                <label className="ic-filter-label">Global Search</label>
                                <input 
                                    type="text" 
                                    className="ic-filter-input"
                                    placeholder="Search Vendor, PO, Call or IC Number..."
                                    value={globalSearch}
                                    onChange={(e) => setGlobalSearch(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === 'Enter') handleApplyFilters(); }}
                                />
                            </div>

                            {/* Actions buttons */}
                            <div className="ic-filter-actions">
                                <button className="ic-btn-apply" onClick={handleApplyFilters}>
                                    <i className="fa-solid fa-filter"></i> Apply
                                </button>
                                <button className="ic-btn-reset" onClick={handleResetFilters}>
                                    <i className="fa-solid fa-arrows-rotate"></i> Reset
                                </button>
                            </div>
                        </div>
                    </div>
                </>
            )}

            {/* Stage KPI strip (counts of the current result set) — not shown for Sleeper (Final ICs only) */}
            {!isSleeperProduct && (
            <div className="ica-kpis">
                {[
                    { key: 'all', label: 'Total ICs', icon: 'fa-file-circle-check', tone: '#0d9488', count: stageCounts.total || 0 },
                    ...((selectedProduct !== 'Sleeper' && selectedProduct !== 'Rail Pad') ? [{ key: 'RAW MATERIAL', label: 'Raw Material', icon: 'fa-cubes', tone: '#7c3aed', count: stageCounts.rawMaterial || 0 }] : []),
                    { key: 'PROCESS', label: 'Process', icon: 'fa-gears', tone: '#c2410c', count: stageCounts.process || 0 },
                    { key: 'FINAL', label: 'Final', icon: 'fa-clipboard-check', tone: '#15803d', count: stageCounts.final || 0 },
                ].map(k => (
                    <button
                        type="button"
                        key={k.key}
                        className={`ica-kpi ${stageFilter === k.key ? 'is-active' : ''}`}
                        onClick={() => {
                            setStageFilter(k.key);
                            setActiveFilters(prev => ({ ...prev, stage: k.key }));
                            setPage(0);
                        }}
                        title={`Show ${k.label}`}
                    >
                        <span className="ica-kpi-icon" style={{ color: k.tone, background: `${k.tone}14` }}>
                            <i className={`fa-solid ${k.icon}`}></i>
                        </span>
                        <span className="ica-kpi-text">
                            <span className="ica-kpi-label">{k.label}</span>
                            {loading
                                ? <span className="ica-skeleton" style={{ width: '50px', height: '16px' }}></span>
                                : <strong className="ica-kpi-value">{k.count.toLocaleString()}</strong>}
                        </span>
                    </button>
                ))}
            </div>
            )}

            {/* Table Search & Quick Filter Toolbar */}
            <div className="ic-table-toolbar">
                <div className="ic-toolbar-search-group">
                    <select 
                        className="ic-search-type-select"
                        value={searchType}
                        onChange={(e) => {
                            setSearchType(e.target.value);
                            setPage(0);
                        }}
                        title="Select search field"
                    >
                        <option value="global">Global Search</option>
                        <option value="callNo">Call No</option>
                        <option value="po">PO Number</option>
                        <option value="vendor">Vendor Name</option>
                    </select>

                    <div className="ic-search-input-wrapper">
                        <i className="fa-solid fa-magnifying-glass ic-search-icon"></i>
                        <input 
                            type="text" 
                            className="ic-toolbar-search-input"
                            placeholder={getSearchPlaceholder()}
                            value={searchQuery}
                            onChange={(e) => {
                                setSearchQuery(e.target.value);
                                setPage(0);
                            }}
                        />
                        {searchQuery && (
                            <button 
                                type="button"
                                className="ic-search-clear-btn" 
                                onClick={() => {
                                    setSearchQuery('');
                                    setPage(0);
                                }}
                                title="Clear search"
                            >
                                <i className="fa-solid fa-xmark"></i>
                            </button>
                        )}
                    </div>
                </div>

                <div className="ic-toolbar-filters">
                    {hideFilters && categoryFilter}
                    {!isSleeperProduct && (
                    <div className="ic-toolbar-stage-wrapper">
                        <select
                            className="ic-toolbar-stage-select"
                            value={stageFilter}
                            onChange={(e) => {
                                setStageFilter(e.target.value);
                                setActiveFilters(prev => ({ ...prev, stage: e.target.value }));
                                setPage(0);
                            }}
                            title="Filter by Stage"
                        >
                            <option value="all">All Stages</option>
                            {(selectedProduct !== 'Sleeper' && selectedProduct !== 'Rail Pad') && <option value="RAW MATERIAL">Raw Material (RM)</option>}
                            <option value="PROCESS">Process</option>
                            <option value="FINAL">Final Inspection</option>
                        </select>
                    </div>
                    )}

                    <span className="ic-toolbar-count-badge">
                        Showing <strong>{totalCount}</strong> of <strong>{stageCounts.total || 0}</strong>
                    </span>

                    {/* Download IC in Excel and PDF Buttons */}
                    <button
                        type="button"
                        className="ica-export-btn ica-export-excel"
                        onClick={handleExportExcel}
                        title="Download IC List in Excel (.xlsx)"
                        disabled={loading || totalCount === 0}
                    >
                        <i className="fa-solid fa-file-excel"></i> Excel
                    </button>

                    <button
                        type="button"
                        className="ica-export-btn ica-export-pdf"
                        onClick={handleExportPdf}
                        title="Download IC List in PDF"
                        disabled={loading || totalCount === 0}
                    >
                        <i className="fa-solid fa-file-pdf"></i> PDF
                    </button>

                    <button
                        type="button"
                        className="ic-toolbar-refresh-btn"
                        onClick={() => fetchRecords()}
                        title="Refresh records"
                        disabled={loading}
                    >
                        <i className={`fa-solid fa-arrows-rotate ${loading ? 'fa-spin' : ''}`}></i>
                    </button>
                </div>
            </div>

            {/* IC Listing Table - Compact Fit (No Horizontal Scroll) */}
            <div className="ic-table-wrapper mb">
                <table className="ic-table-fit main-table">
                    <thead>
                        <tr>
                            <th style={{ width: '32px', textAlign: 'center' }}>S.No.</th>
                            <th onClick={() => handleSort('vendorName')} style={{ cursor: 'pointer' }}>
                                Vendor Name {renderSortIcon('vendorName')}
                            </th>
                            <th onClick={() => handleSort('poNumber')} style={{ cursor: 'pointer' }}>
                                PO Number {renderSortIcon('poNumber')}
                            </th>
                            <th onClick={() => handleSort('callNumber')} style={{ cursor: 'pointer', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                Call No. {renderSortIcon('callNumber')}
                            </th>
                            <th onClick={() => handleSort('icNumber')} style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}>
                                IC Number {renderSortIcon('icNumber')}
                            </th>
                            <th onClick={() => handleSort('stage')} style={{ cursor: 'pointer', textAlign: 'center', width: '65px' }}>
                                Stage {renderSortIcon('stage')}
                            </th>
                            <th onClick={() => handleSort('callSubmissionDateTime')} style={{ cursor: 'pointer', whiteSpace: 'nowrap', textAlign: 'center' }}>
                                Call Date {renderSortIcon('callSubmissionDateTime')}
                            </th>
                            <th style={{ whiteSpace: 'normal', textAlign: 'center', minWidth: '84px', lineHeight: 1.25 }}>
                                Desired Date of Inspection
                            </th>
                            <th onClick={() => handleSort('callQtySet')} style={{ cursor: 'pointer', whiteSpace: 'nowrap', textAlign: 'center' }}>
                                Acceptance Qty (Set/MT) {renderSortIcon('callQtySet')}
                            </th>
                            <th onClick={() => handleSort('callQtyNos')} style={{ cursor: 'pointer', whiteSpace: 'nowrap', textAlign: 'center' }}>
                                Acceptance Qty (Nos) {renderSortIcon('callQtyNos')}
                            </th>
                            <th onClick={() => handleSort('icIssuedDate')} style={{ cursor: 'pointer', whiteSpace: 'nowrap', textAlign: 'center' }}>
                                IC Date {renderSortIcon('icIssuedDate')}
                            </th>
                            <th style={{ textAlign: 'center', width: '130px' }}>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <>
                                <tr className="ica-loading-banner">
                                    <td colSpan="12">
                                        <div className="ica-loading-pill">
                                            <span className="ica-loading-dots"><span></span><span></span><span></span></span>
                                            Fetching inspection certificates
                                        </div>
                                    </td>
                                </tr>
                                {Array.from({ length: 8 }).map((_, r) => (
                                    <tr key={`sk-${r}`} className="ica-skeleton-row" style={{ animationDelay: `${r * 0.06}s` }}>
                                        {[24, 140, 120, 90, 130, 60, 80, 70, 70, 80, 110].map((w, c) => (
                                            <td key={c}>
                                                <span className="ica-skeleton" style={{ width: `${Math.max(30, w - ((r * 13 + c * 7) % 30))}px` }}></span>
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </>
                        ) : paginatedRecords.length > 0 ? (
                            paginatedRecords.map((record, index) => {
                                const serialNo = page * rowsPerPage + index + 1;
                                const combinedPo = formatPoNumber(record);
                                const { qtySet, qtyNos } = getQuantityColumns(record);
                                return (
                                    <tr key={record.id || index} className={index % 2 === 0 ? 'row-odd' : 'row-even'}>
                                        <td style={{ textAlign: 'center', color: '#64748b' }}>{serialNo}</td>
                                        <td className="font-semibold text-slate-800" style={{ maxWidth: '170px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={record.vendorName}>
                                            {record.vendorName}
                                        </td>
                                        <td className="font-bold text-indigo-700" style={{ whiteSpace: 'nowrap' }}>{combinedPo}</td>
                                        <td style={{ textAlign: 'center' }}>
                                            <span className="prof-badge" style={{ background: '#f1f5f9', color: '#475569', fontSize: '10.5px' }}>
                                                {record.callNumber}
                                            </span>
                                        </td>
                                        <td className="font-mono text-emerald-800 font-semibold" style={{ whiteSpace: 'nowrap' }}>{record.icNumber || 'Pending'}</td>
                                        <td style={{ textAlign: 'center' }}>
                                            <span className={`ic-stage-badge ${(record.stage || '').toLowerCase()}`}>
                                                {record.stage}
                                            </span>
                                        </td>
                                        <td style={{ fontSize: '11.5px', whiteSpace: 'nowrap', textAlign: 'center' }}>
                                            {formatCallSubmissionDate(record.callSubmissionDateTime)}
                                        </td>
                                        <td style={{ fontSize: '11.5px', whiteSpace: 'nowrap', textAlign: 'center' }}>
                                            {record.desiredInspectionDate || '-'}
                                        </td>
                                        <td style={{ fontWeight: '600', color: '#0f766e', whiteSpace: 'nowrap', textAlign: 'center' }}>
                                            {qtySet}
                                        </td>
                                        <td style={{ fontWeight: '600', color: '#1e293b', whiteSpace: 'nowrap', textAlign: 'center' }}>
                                            {qtyNos}
                                        </td>
                                        <td style={{ fontSize: '11.5px', whiteSpace: 'nowrap', textAlign: 'center' }}>
                                            {record.icIssuedDate ? new Date(record.icIssuedDate).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '-'}
                                        </td>
                                        <td style={{ textAlign: 'center' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                                                <button 
                                                    className="ic-view-btn"
                                                    onClick={() => handleViewIc(record)}
                                                    title="View Stored Inspection Certificate"
                                                >
                                                    View IC
                                                </button>
                                                <button 
                                                    className="ic-annexures-btn"
                                                    onClick={() => handleDownloadAnnexures(record)}
                                                    disabled={checkingAnnexureCallNo === (record.callNumber || record.callNo)}
                                                    title="View Case Letter / Annexures / Call Letter"
                                                >
                                                    {checkingAnnexureCallNo === (record.callNumber || record.callNo) ? (
                                                        <>
                                                            <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '4px' }}></i>
                                                            Loading...
                                                        </>
                                                    ) : (
                                                        'Annexures'
                                                    )}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        ) : (
                            <tr>
                                <td colSpan="12" className="text-center p-8 text-slate-400">
                                    No records found matching the filters.
                                </td>
                            </tr>
                        )}
                    </tbody>
                    {totalCount > 0 && (
                        <tfoot>
                            {stageTotals.map((t, i) => {
                                const first = i === 0;
                                const cell = { padding: '6px 12px', fontSize: '12px', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', borderTop: first ? '1px solid #cbd5e1' : 'none' };
                                return (
                                    <tr key={t.label} style={{ background: '#f8fafc' }}>
                                        <td colSpan="8" style={{ ...cell, textAlign: 'right', color: '#64748b', fontWeight: 400, paddingTop: first ? '10px' : '6px' }}>
                                            {first && <span style={{ color: '#334155', fontWeight: 500, marginRight: '12px' }}>Total accepted</span>}
                                            <span style={{ display: 'inline-block', minWidth: '84px', textAlign: 'left' }}>{t.label}</span>
                                        </td>
                                        <td style={{ ...cell, textAlign: 'center', color: '#0f172a', fontWeight: 500, paddingTop: first ? '10px' : '6px' }}>
                                            {t.set}
                                        </td>
                                        <td style={{ ...cell, textAlign: 'center', color: '#0f172a', fontWeight: 500, paddingTop: first ? '10px' : '6px' }}>
                                            {t.nos}
                                        </td>
                                        <td colSpan="2" style={cell}></td>
                                    </tr>
                                );
                            })}
                        </tfoot>
                    )}
                </table>
            </div>

            {/* Pagination */}
            {totalCount > 0 && (
                <div style={{ marginTop: '15px' }}>
                    <Pagination
                        currentPage={page}
                        totalPages={Math.ceil(totalCount / rowsPerPage)}
                        start={page * rowsPerPage}
                        end={Math.min((page + 1) * rowsPerPage, totalCount)}
                        totalCount={totalCount}
                        onPageChange={setPage}
                        rows={rowsPerPage}
                        onRowsChange={setRowsPerPage}
                    />
                </div>
            )}

            {/* Premium Download Animation Dialog overlay */}
            {isDownloading && downloadingRecord && (
                <div className="download-modal-overlay">
                    <div className="download-modal-card">
                        <div className="download-animation-icon">
                            <i className="fa-solid fa-circle-notch fa-spin"></i>
                        </div>
                        <div className="download-percent">{downloadProgress}%</div>
                        <div className="download-progress-track">
                            <div 
                                className="download-progress-bar" 
                                style={{ width: `${downloadProgress}%` }}
                            ></div>
                        </div>
                        <div className="download-step-text">{currentStep}</div>

                        <div className="download-details-box">
                            <div className="download-detail-row">
                                <span className="download-detail-label">Vendor:</span>
                                <span className="download-detail-value">{downloadingRecord.vendorName}</span>
                            </div>
                            <div className="download-detail-row">
                                <span className="download-detail-label">IC Number:</span>
                                <span className="download-detail-value font-mono">{downloadingRecord.icNumber}</span>
                            </div>
                            <div className="download-detail-row">
                                <span className="download-detail-label">Call No:</span>
                                <span className="download-detail-value">{downloadingRecord.callNumber}</span>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* View Annexure Modal for Sleeper / Railpad uploaded documents */}
            {viewAnnexureModal.isOpen && (
                <AnnexureUploadModal
                    isOpen={viewAnnexureModal.isOpen}
                    onClose={() => setViewAnnexureModal({ isOpen: false, callNo: '', icNumber: '', moduleType: 'SLEEPER' })}
                    callNo={viewAnnexureModal.callNo}
                    icNumber={viewAnnexureModal.icNumber}
                    moduleType={viewAnnexureModal.moduleType}
                    mode="view"
                />
            )}

            {/* System Annexures Modal for ERC */}
            {sleeperAnnexureModal.isOpen && (
                <SleeperCallAnnexuresModal
                    isOpen={sleeperAnnexureModal.isOpen}
                    callNo={sleeperAnnexureModal.callNo}
                    record={sleeperAnnexureModal.record}
                    onClose={() => setSleeperAnnexureModal({ isOpen: false, callNo: '', record: null })}
                />
            )}
            {annexurePageModal.isOpen && (
                <div style={{
                    position: 'fixed', inset: 0, zIndex: 9999,
                    background: 'rgba(0,0,0,0.6)',
                    display: 'flex', flexDirection: 'column'
                }}>
                    <div style={{
                        background: '#fff', flex: 1, display: 'flex', flexDirection: 'column',
                        maxHeight: '100vh', overflow: 'hidden'
                    }}>
                        <div style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                            padding: '12px 20px', background: '#0f3a5e', color: '#fff'
                        }}>
                            <span style={{ fontWeight: 600, fontSize: '15px' }}>
                                Annexures — Call No: {annexurePageModal.callNo}
                            </span>
                            <button
                                onClick={() => setAnnexurePageModal({ isOpen: false, callNo: '' })}
                                style={{
                                    background: 'none', border: 'none', color: '#fff',
                                    fontSize: '22px', cursor: 'pointer', lineHeight: 1
                                }}
                            >✕</button>
                        </div>
                        <div className="rb-annexure-compact" style={{ flex: 1, overflowY: 'auto' }}>
                            <AnnexurePage onBack={() => setAnnexurePageModal({ isOpen: false, callNo: '' })} />
                        </div>
                    </div>
                </div>
            )}
            <Snackbar
                open={toast.open}
                autoHideDuration={5000}
                onClose={(_, reason) => { if (reason !== 'clickaway') setToast(t => ({ ...t, open: false })); }}
                anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
            >
                <Alert onClose={() => setToast(t => ({ ...t, open: false }))} severity={toast.severity} variant="filled" sx={{ width: '100%', maxWidth: 480 }}>
                    {toast.message}
                </Alert>
            </Snackbar>
        </div>
    );
};

export default DownloadIcAnnexures;
