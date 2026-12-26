import React, { useState, useEffect } from 'react';
import { Select } from 'antd';
import './SleeperSummary.css';
import ExcelJS from 'exceljs/dist/exceljs.min.js';
import { useTableControls, TableFilterBar, SortTh } from '../common/TableControls';

const SCADA_MANUFACTURERS = [
{ label: 'Patil Rail Infrastructure Pvt. Ltd.', value: 'PRIL' },
{ label: 'The Concrete Products & Construction Company', value: 'TCPCC' },
{ label: 'BEMCO SLEEPERS LTD', value: 'BSL' },
{ label: 'TRACK INNOVATIONS(I) PVT LTD', value: 'TIPL' },
{ label: 'Skyrail Buildcon Private Limited', value: 'SKY' },
{ label: 'Daya Engineering Works Private Limited', value: 'DAYA' },
{ label: 'SWARNAA TECHNO CONSTRUCTION PRIVATE LIMITED', value: 'STCPL' },
{ label: 'S N JYOTI ASSOCIATES PVT.LTD.', value: 'SNJA' },
{ label: 'COROMANDEL CONCRETE PRODUCTION PRIVATE LIMITED', value: 'CCPL' },
{ label: 'Manibhai & Brothers', value: 'MBSL' },
{ label: 'SRI MARUTHI BUILDERS', value: 'SMB' },
{ label: 'GPT Infraprojects Limited', value: 'GPTIL' },
{ label: 'Supertech Rail Infra Projects Pvt. Ltd.', value: 'SRIPPL' },
{ label: 'Lakshmi Rail Infra Pvt. Ltd.', value: 'LRIPL' },
{ label: 'CALSTAR STEEL LTD', value: 'CSSL' },
{ label: 'Tirumala Balaji Sleepers Pvt.Ltd.', value: 'TBS' },
{ label: 'Rayalseema Concrete Sleepers Pvt. Ltd.', value: 'RCS' },
{ label: 'Vee Kay Prestressed Pvt. Ltd.', value: 'VKPPL' },
{ label: 'Buildworth Pvt. Ltd.', value: 'BWPL' },
{ label: 'Orissa Concrete & Allied Ind. Ltd.', value: 'OCB' },
{ label: 'Rampurhat PSC Sleepers Ltd.', value: 'RPSL' },
{ label: 'Orissa Concrete & Allied Industries Ltd. (Kapa)', value: 'OCAK' },
{ label: 'Raghavendra Rail Infrastructure Pvt. Ltd.', value: 'RRIPL' },
{ label: 'Ashi Private Limited', value: 'ASHL' },
{ label: 'Tayal & Co.', value: 'TYL' },
{ label: 'Jay Prestressed Products Ltd.', value: 'JPPL' }
];

const SCADA_UNITS = [
    { label: 'Wadiyaram Unit', value: 'Wadiyaram Unit', code: 'WDM', manufacturer: 'PRIL' },
    { label: 'Thirumangalam', value: 'Thirumangalam', code: 'TMQ', manufacturer: 'PRIL' },
    { label: 'Pahtri', value: 'Pahtri', code: 'PAT', manufacturer: 'PRIL' },
    { label: 'Sholaka', value: 'Sholaka', code: 'SHO', manufacturer: 'PRIL' },
    { label: 'Anara', value: 'Anara', code: 'ANR', manufacturer: 'PRIL' },
    { label: 'Kaipadar', value: 'Kaipadar', code: 'KPR', manufacturer: 'PRIL' },
    { label: 'Kargi', value: 'Kargi', code: 'KAR', manufacturer: 'PRIL' },
    { label: 'ACPL', value: 'ACPL', code: 'BUW', manufacturer: 'PRIL' },
    { label: 'Kondapalli', value: 'Kondapalli', code: 'KND', manufacturer: 'TCPCC' },
    { label: 'Khandwa', value: 'Khandwa', code: 'KNW', manufacturer: 'BSL' },
    { label: 'Nandgaon', value: 'Nandgaon', code: 'NGN', manufacturer: 'BSL' },
    { label: 'Shree Amirgadh', value: 'Shree Amirgadh', code: 'SIM', manufacturer: 'SKY' },
    // Daya: SPLR/DAYA/GYA/..., SPLR/DAYA/MIR/...
    { label: 'Gaya', value: 'Gaya', code: 'GYA', manufacturer: 'DAYA' },
    { label: 'Mirza', value: 'Mirza', code: 'MIR', manufacturer: 'DAYA' },
    // Plants onboarded Nov-Dec 2026 (topic SPLR/<vendor>/<plant>/<line>/<stage>)
    { label: 'Hubli', value: 'Hubli', code: 'HUB', manufacturer: 'STCPL' },
    { label: 'Chandikhole', value: 'Chandikhole', code: 'CKL', manufacturer: 'SNJA' },
    { label: 'Kovvur', value: 'Kovvur', code: 'KVR', manufacturer: 'CCPL' },
    { label: 'Chandigarh', value: 'Chandigarh', code: 'CDG', manufacturer: 'TIPL' },
    { label: 'Kharsaliya', value: 'Kharsaliya', code: 'MBKRSA', manufacturer: 'MBSL' },
    { label: 'Mallasandra', value: 'Mallasandra', code: 'MLSA', manufacturer: 'SMB' },
    { label: 'Panagarh', value: 'Panagarh', code: 'PAN', manufacturer: 'GPTIL' },
    { label: 'Kasthi', value: 'Kasthi', code: 'KST', manufacturer: 'SRIPPL' },
    { label: 'Yellakaru', value: 'Yellakaru', code: 'YLK', manufacturer: 'LRIPL' },
    { label: 'Kanpur', value: 'Kanpur', code: 'CPA', manufacturer: 'CSSL' },
    { label: 'Garudabilli', value: 'Garudabilli', code: 'GRBL', manufacturer: 'TBS' },
    { label: 'Saidapur', value: 'Saidapur', code: 'SADP', manufacturer: 'RCS' },
    { label: 'Virbhadra', value: 'Virbhadra', code: 'VRH', manufacturer: 'VKPPL' },
    { label: 'New Bongaigaon', value: 'Buildworth', code: 'BWL', manufacturer: 'BWPL' },
    { label: 'Bhanpuri', value: 'Bhanpuri', code: 'BNP', manufacturer: 'OCB' },
    { label: 'Buildworth', value: 'Buildworth', code: 'BWL', manufacturer: 'BWPL' },
    { label: 'Bhanpuri', value: 'Bhanpuri', code: 'BNP', manufacturer: 'OCB' },
    { label: 'Rampurhat', value: 'Rampurhat', code: 'RPH', manufacturer: 'RPSL' },
    { label: 'Kapa', value: 'Kapa', code: 'KAPA', manufacturer: 'OCAK' },
    { label: 'Harihar', value: 'Harihar', code: 'HRR', manufacturer: 'RRIPL' },
    { label: 'Rewari', value: 'Rewari', code: 'ASL', manufacturer: 'ASHL' },
    { label: 'Rukhi Gohana', value: 'Rukhi Gohana', code: 'TYL', manufacturer: 'TYL' },
    { label: 'Kosikalan', value: 'Kosikalan', code: 'KSK', manufacturer: 'JPPL' }
];

const SCADA_LINES = [
    { label: 'Line 1', value: 'U1' },
    { label: 'Line 2', value: 'U2' }
];

const SCADA_STAGES = [
    { label: 'BATCHING', value: 'BATCHING' },
    { label: 'CHAMBERS', value: 'CHAMBERS' },
    { label: 'FLEXURAL BEAM', value: 'FLEXURALBEAM' },
    { label: 'MORTAR CUBE', value: 'MORTARCUBE' },
    { label: 'SBT', value: 'SBT' },
    { label: 'STEAM CUBE', value: 'STEAMCUBE' },
    { label: 'TENSIONING', value: 'TENSIONING' },
    { label: 'VIBRATOR', value: 'VIBRATOR' },
    { label: 'WATER CUBE', value: 'WATERCUBE' }
];

const ExportButton = ({ onClick }) => (
    <button 
        onClick={onClick}
        style={{
            background: '#10b981',
            color: 'white',
            border: 'none',
            padding: '8px 16px',
            borderRadius: '6px',
            fontSize: '12px',
            fontWeight: '700',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 2px 4px rgba(16, 185, 129, 0.2)'
        }}
    >
        <i className="fa-solid fa-file-excel"></i> Export Excel
    </button>
);

const Pagination = ({ currentPage, totalPages, start, end, totalCount, onPageChange }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px' }}>
        <div style={{ fontSize: '13px', color: '#64748b' }}>
            Showing {start + 1} to {end} of {totalCount} entries
        </div>
        <div style={{ display: 'flex', gap: '5px' }}>
            <button 
                disabled={currentPage === 0}
                onClick={() => onPageChange(currentPage - 1)}
                style={{ padding: '5px 10px', borderRadius: '4px', border: '1px solid #e2e8f0', background: '#fff', cursor: currentPage === 0 ? 'not-allowed' : 'pointer' }}
            >
                Prev
            </button>
            <span style={{ padding: '5px 15px', borderRadius: '4px', background: '#10b981', color: '#fff', fontWeight: 'bold' }}>
                {currentPage + 1}
            </span>
            <button 
                disabled={totalPages <= currentPage + 1}
                onClick={() => onPageChange(currentPage + 1)}
                style={{ padding: '5px 10px', borderRadius: '4px', border: '1px solid #e2e8f0', background: '#fff', cursor: totalPages <= currentPage + 1 ? 'not-allowed' : 'pointer' }}
            >
                Next
            </button>
        </div>
    </div>
);
const getCellToleranceStyle = (stage, colName, value, row) => {
    if (!stage || !colName || value === undefined || value === null || value === '') return {};
    
    const colLower = colName.toLowerCase();
    const valFloat = parseFloat(value);
    
    if (stage === 'VIBRATOR') {
        // 1. vibrator rpm - 8640 to 9360
        if (colLower.includes('rpm')) {
            if (!isNaN(valFloat) && (valFloat < 8640 || valFloat > 9360)) {
                return { backgroundColor: '#fee2e2', color: '#991b1b', fontWeight: '700' };
            }
        }
        // 2. vibration time 2 to 8
        if (colLower.includes('vibrator') && colLower.includes('time')) {
            if (!isNaN(valFloat) && (valFloat < 2 || valFloat > 8)) {
                return { backgroundColor: '#fee2e2', color: '#991b1b', fontWeight: '700' };
            }
        }
    }
    
    if (stage === 'CHAMBERS') {
        // 1. Actual status for cycle status == constant - 55 to 60
        if (colLower === 'act_temp') {
            const cycleStatus = String(row.Cycle_Status || row.cycle_status || '').toLowerCase();
            if (cycleStatus === 'constant') {
                if (!isNaN(valFloat) && (valFloat < 55 || valFloat > 60)) {
                    return { backgroundColor: '#fee2e2', color: '#991b1b', fontWeight: '700' };
                }
            }
        }
    }
    
    if (stage === 'STEAMCUBE') {
        // 1. Strength - greater than 50
        if (colLower === 'strength') {
            if (!isNaN(valFloat) && valFloat <= 50) {
                return { backgroundColor: '#fee2e2', color: '#991b1b', fontWeight: '700' };
            }
        }
    }
    
    if (stage === 'WATERCUBE') {
        // 1. Strength - greater than 60
        if (colLower === 'strength') {
            if (!isNaN(valFloat) && valFloat <= 60) {
                return { backgroundColor: '#fee2e2', color: '#991b1b', fontWeight: '700' };
            }
        }
    }
    
    return {};
};

const SleeperScadaMonitor = ({ selectedProduct }) => {
    const [currentPage, setCurrentPage] = useState(0);
    const [manufacturer, setManufacturer] = useState('');
    const [unit, setUnit] = useState('');
    const [line, setLine] = useState('');
    const [stage, setStage] = useState('');
    const [data, setData] = useState([]);
    // Search / sort within the loaded page of SCADA rows (shared Railway Board controls)
    const table = useTableControls(data);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [status, setStatus] = useState('No Data');
    const [lastTimestamp, setLastTimestamp] = useState('N/A');

    // Manufacturers / plants come only from the hardcoded lists above (add new plants there).
    const manufacturerOptions = SCADA_MANUFACTURERS;
    const unitOptions = SCADA_UNITS.filter(u => u.manufacturer === manufacturer);
    const selectedUnitOption = unitOptions.find(u => u.value === unit || u.label === unit || u.code === unit);
    // plain string, so the fetch effect can depend on it without re-running every render
    const selectedPlantCode = selectedUnitOption ? selectedUnitOption.code : '';
    const lineOptions = selectedUnitOption && Array.isArray(selectedUnitOption.lines) && selectedUnitOption.lines.length
        ? selectedUnitOption.lines.map(l => ({ label: `Line ${l}`, value: l }))
        : SCADA_LINES;

    useEffect(() => {
        const fetchScadaData = async () => {
            if (!manufacturer || !unit || !line || !stage) {
                setData([]);
                setHasMore(false);
                setStatus('No Data');
                setLastTimestamp('N/A');
                return;
            }
            
            setLoading(true);
            setError(null);
            
            const apiType = 'SPLR';
            let success = false;
            let finalData = [];
            let currentHasMore = false;
            
            const fetchOptions = {
                headers: {
                    'Content-Type': 'application/json',
                    ...(localStorage.getItem('authToken') && { 'Authorization': `Bearer ${localStorage.getItem('authToken')}` })
                }
            };
            
            try {
                const fallbackUnit = SCADA_UNITS.find(u => u.value === unit || u.label === unit || u.code === unit);
                const plantUnitCode = selectedPlantCode || (fallbackUnit ? fallbackUnit.code : unit);
                const params = new URLSearchParams({
                    type: apiType,
                    plant: manufacturer,
                    plantUnit: plantUnitCode,
                    line: line,
                    machine: stage,
                    page: currentPage.toString(),
                    size: '30'
                });
                const scadaUrl = `https://scada.ritesqasarthi.com/api/scada/scada-data?${params.toString()}`;
                const response = await fetch(scadaUrl, fetchOptions);
                
                if (response.ok) {
                    const resData = await response.json();
                    finalData = Array.isArray(resData) ? resData : (resData.content || []);
                    currentHasMore = finalData.length === 30;
                    success = true;
                }
            } catch (err) {
                // silent fail
            }
            
            if (success) {
                if (stage === 'BATCHING') {
                    finalData = finalData.map(row => {
                        const sum = ['Act_20mm', 'Act_10mm', 'Act_Sand', 'Act_sand', 'Act_Cement', 'Act_Water', 'Act_Admix']
                            .reduce((acc, key) => {
                                const val = Number(row[key]);
                                return acc + (isNaN(val) ? 0 : val);
                            }, 0);
                        return { ...row, Total: sum > 0 ? parseFloat(sum.toFixed(3)) : '' };
                    });
                }
                setData(finalData);
                setHasMore(currentHasMore);
                setStatus(finalData.length > 0 ? 'Live' : 'No Data');
                setLastTimestamp(new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }));
            } else {
                setError('Failed to connect to SCADA servers.');
                setStatus('No Data');
                setData([]);
                setHasMore(false);
            }
            setLoading(false);
        };

        fetchScadaData();
    }, [manufacturer, unit, line, stage, currentPage, selectedPlantCode]);

    const STAGE_CONFIGS = {
        'VIBRATOR': {
            order: ['time', 'Batch_No', 'Bench_No', 'Running_Bench', 'Vibrator1_RPM', 'Vibrator1_Time', 'Vibrator2_RPM', 'Vibrator2_Time', 'Vibrator3_RPM', 'Vibrator3_Time', 'Vibrator4_RPM', 'Vibrator4_Time', 'Vibrator5_RPM', 'Vibrator5_Time', 'Vibrator6_RPM', 'Vibrator6_Time', 'Vibrator7_RPM', 'Vibrator7_Time', 'Vibrator8_RPM', 'Vibrator8_Time'],
            labels: { 'time': 'Time', 'Batch_No': 'Batch No', 'Bench_No': 'Bench No', 'Running_Bench': 'Running Bench', 'Vibrator1_RPM': 'Vibrator 1 RPM', 'Vibrator1_Time': 'Vibrator 1 Time (minutes)', 'Vibrator2_RPM': 'Vibrator 2 RPM', 'Vibrator2_Time': 'Vibrator 2 Time (minutes)', 'Vibrator3_RPM': 'Vibrator 3 RPM', 'Vibrator3_Time': 'Vibrator 3 Time (minutes)', 'Vibrator4_RPM': 'Vibrator 4 RPM', 'Vibrator4_Time': 'Vibrator 4 Time (minutes)', 'Vibrator5_RPM': 'Vibrator 5 RPM', 'Vibrator5_Time': 'Vibrator 5 Time (minutes)', 'Vibrator6_RPM': 'Vibrator 6 RPM', 'Vibrator6_Time': 'Vibrator 6 Time (minutes)', 'Vibrator7_RPM': 'Vibrator 7 RPM', 'Vibrator7_Time': 'Vibrator 7 Time (minutes)', 'Vibrator8_RPM': 'Vibrator 8 RPM', 'Vibrator8_Time': 'Vibrator 8 Time (minutes)' }
        },
        'STEAMCUBE': {
            order: ['time', 'Batch_No', 'Date_Of_Casting', 'LBC_Time', 'Cube_No', 'Type_of_Sleeper', 'Chamber_No', 'Age', 'Weight', 'Load(KN)', 'Strength'],
            labels: { 'time': 'Time', 'Batch_No': 'Batch No', 'Date_Of_Casting': 'Date of Casting', 'LBC_Time': 'LBC Time', 'Cube_No': 'Cube No', 'Type_of_Sleeper': 'Type of Sleeper', 'Chamber_No': 'Chamber No', 'Age': 'Age (Hrs.)', 'Weight': 'Weight (Kg)', 'Load(KN)': 'Load (KN)', 'Strength': 'Strength (N/mm2)' }
        },
        'CHAMBERS': {
            order: ['time', 'Batch_No', 'Chamber_No', 'Set_Temp', 'Act_Temp', 'Start_Time', 'Cycle_Status'],
            labels: { 'time': 'Time', 'Batch_No': 'Batch No', 'Chamber_No': 'Chamber No', 'Set_Temp': 'Set Temp (°C)', 'Act_Temp': 'Act Temp (°C)', 'Start_Time': 'Start Time', 'Cycle_Status': 'Cycle Status' }
        },
        'WATERCUBE': {
            order: ['time', 'Batch_No', 'Date_Of_Casting', 'LBC_Time', 'Cube_No', 'Type_of_Sleeper', 'Age', 'Weight', 'Load(KN)', 'Strength'],
            labels: { 'time': 'Time', 'Batch_No': 'Batch No', 'Date_Of_Casting': 'Date of Casting', 'LBC_Time': 'LBC Time', 'Cube_No': 'Cube No', 'Type_of_Sleeper': 'Type of Sleeper', 'Age': 'Age (Hrs.)', 'Weight': 'Weight (Kg)', 'Load(KN)': 'Load (KN)', 'Strength': 'Strength (N/mm2)' }
        },
        'FLEXURALBEAM': {
            order: ['time'],
            labels: { 'time': 'Time' }
        },
        'MORTARCUBE': {
            order: ['time'],
            labels: { 'time': 'Time' }
        },
        'TENSIONING': {
            order: ['time', 'Batch_No', 'Bench_No', 'Wire_Length', 'Total_Cross_Section', 'Young_Modulus', '10%_LU', '10%_LL', '10%_RU', '10%_RL', '100%_LU', '100%_LL', '100%_RU', '100%_RL', 'Measured_Elongation', 'Pressed_Load', 'Total_Pressed_Load', 'Final_Load'],
            labels: { 'time': 'Time', 'Batch_No': 'Batch No', 'Bench_No': 'Bench No', 'Wire_Length': 'Wire Length (mm)', 'Total_Cross_Section': 'Total Cross Section (mm2)', 'Young_Modulus': 'Young\'s Modulus (KN/mm2)', '10%_LU': '10% LU (mm)', '10%_LL': '10% LL (mm)', '10%_RU': '10% RU (mm)', '10%_RL': '10% RL (mm)', '100%_LU': '100% LU (mm)', '100%_LL': '100% LL (mm)', '100%_RU': '100% RU (mm)', '100%_RL': '100% RL (mm)', 'Measured_Elongation': 'Total Elongation (mm)', 'Pressed_Load': 'Pre stress (KN)', 'Total_Pressed_Load': 'Total Pre stress (KN)', 'Final_Load': 'Final Load (KN)' }
        },
        'BATCHING': {
            order: ['time', 'Batch_No', 'Batch_Time', 'Running_Batch_No', 'Set_20mm', 'Act_20mm', 'Set_10mm', 'Act_10mm', 'Set_Sand', 'Act_Sand', 'Set_sand', 'Act_sand', 'Set_Cement', 'Act_Cement', 'Set_Water', 'Act_Water', 'Set_Admix', 'Act_Admix', 'Total'],
            labels: { 'time': 'Time', 'Batch_No': 'Batch No', 'Batch_Time': 'Batch Time', 'Running_Batch_No': 'Running Batch No', 'Set_20mm': 'Set 20mm (kg)', 'Act_20mm': 'Act 20mm (kg)', 'Set_10mm': 'Set 10mm (kg)', 'Act_10mm': 'Act 10mm (kg)', 'Set_Sand': 'Set Sand (kg)', 'Act_Sand': 'Act Sand (kg)', 'Set_sand': 'Set Sand (kg)', 'Act_sand': 'Act Sand (kg)', 'Set_Cement': 'Set Cement (kg)', 'Act_Cement': 'Act Cement (kg)', 'Set_Water': 'Set Water (kg)', 'Act_Water': 'Act Water (kg)', 'Set_Admix': 'Set Admix (kg)', 'Act_Admix': 'Act Admix (kg)', 'Total': 'Total' }
        },
        'SBT': {
            order: ['Batch_No', 'Type_of_Sleeper', 'Sleeper_No', 'Date_Of_Casting', 'time', 'Center_Top', 'Center_Bottom', 'MR_I', 'MR_II', 'MF_I', 'MF_II', 'MF_Bottom'],
            labels: { 'time': 'Time', 'Batch_No': 'Batch No', 'Date_Of_Casting': 'Date of Casting', 'Sleeper_No': 'Sleeper No', 'Type_of_Sleeper': 'Type of Sleeper', 'Age': 'Age (Hrs.)', 'MF_I': 'MF I', 'MF_II': 'MF II', 'MF_Bottom': 'MF Bottom', 'MR_I': 'MR I', 'MR_II': 'MR II', 'Center_Top': 'Center Top', 'Center_Bottom': 'Center Bottom' }
        }
    };

    const currentConfig = STAGE_CONFIGS[stage] || { order: ['time'], labels: { 'time': 'Time' } };
    const COLUMN_ORDER = currentConfig.order;
    const COLUMN_LABELS = currentConfig.labels;
    const EXCLUDED_COLUMNS = ['line', 'module', 'plant', 'topic', 'machine', 'host', 'table', 'result'];
    
    if (stage === 'SBT') {
        EXCLUDED_COLUMNS.push('Age', 'age');
    }

    // Get all unique keys across all rows to avoid relying only on data[0]
    const allKeysSet = new Set();
    data.forEach(row => {
        if (row) {
            Object.keys(row).forEach(key => allKeysSet.add(key));
        }
    });

    const rawKeys = Array.from(allKeysSet).filter(key => !EXCLUDED_COLUMNS.includes(key));

    const normalizeKey = (key) => String(key).replace(/[\s_]/g, '').toLowerCase();

    const allColumns = [];
    // First, add columns in the specified order
    COLUMN_ORDER.forEach(orderedKey => {
        const normOrdered = normalizeKey(orderedKey);
        // Find ALL matching keys in rawKeys to handle cases where API returns multiple variations (e.g., null 'Batch_No' and populated 'BATCH NO')
        const matchingKeys = rawKeys.filter(rk => rk === orderedKey || normalizeKey(rk) === normOrdered);
        matchingKeys.forEach(match => {
            if (!allColumns.includes(match)) {
                allColumns.push(match);
            }
        });
    });

    // Then add any other columns that are not in the order list
    rawKeys.forEach(k => {
        if (!allColumns.includes(k)) {
            allColumns.push(k);
        }
    });

    // Filter out columns that have no data across all rows
    const columns = allColumns.filter(col => {
        return data.some(row => {
            const val = row[col];
            return val !== null && val !== undefined && String(val).trim() !== '';
        });
    });

    const effectiveRowsPerPage = 30;
    const totalPages = hasMore ? currentPage + 2 : currentPage + 1;
    const start = currentPage * effectiveRowsPerPage;
    const end = start + data.length;
    const totalElements = hasMore ? (currentPage + 2) * effectiveRowsPerPage : (currentPage * effectiveRowsPerPage + data.length);

    const formatTimestamp = (val) => {
        if (!val) return 'N/A';
        return new Date(val).toLocaleString('en-IN', { 
            day: '2-digit', 
            month: '2-digit', 
            year: 'numeric', 
            hour: '2-digit', 
            minute: '2-digit', 
            second: '2-digit', 
            hour12: true 
        });
    };

    const downloadExcel = async (data, columns, filename) => {
        if (!data || data.length === 0) return;
        const displayTitle = filename.replace(/_/g, ' ');
        
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Report');

        const titleRow = worksheet.addRow([displayTitle]);
        titleRow.font = { bold: true, size: 14 };
        if (columns.length > 1) {
            worksheet.mergeCells(1, 1, 1, columns.length);
        }
        
        worksheet.addRow([]);
        
        const headerRow = worksheet.addRow(columns.map(col => COLUMN_LABELS[col] || COLUMN_LABELS[col.toLowerCase()] || col));
        headerRow.font = { bold: true };
        headerRow.eachCell(cell => {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E0E0' } };
            cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
        });

        data.forEach(row => {
            const rowData = columns.map(col => {
                let val = row[col];
                if (col.toLowerCase() === 'time') val = formatTimestamp(val);
                return (val === null || val === undefined) ? '' : val;
            });
            worksheet.addRow(rowData);
        });

        worksheet.columns.forEach(column => {
            let maxLength = 0;
            column.eachCell({ includeEmpty: true }, cell => {
                let columnLength = cell.value ? cell.value.toString().length : 10;
                if (columnLength > maxLength) maxLength = columnLength;
            });
            column.width = maxLength < 10 ? 10 : maxLength + 2;
        });

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `${filename}.xlsx`;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="sleeper-summary-container fade-in" style={{ padding: '10px 0' }}>
            <div className="prof-card mb" style={{ background: '#fff', padding: '24px', borderRadius: '16px', border: '1px solid #d1fae5', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)' }}>
                <div style={{ fontSize: '20px', fontWeight: '800', color: '#166534', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ background: '#f0fdf4', padding: '10px', borderRadius: '12px' }}>
                        <i className="fa-solid fa-tower-broadcast" style={{ color: '#10b981' }}></i>
                    </div>
                    SCADA Live Monitor - Sleeper Board
                </div>
                
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginBottom: '20px' }}>
                    <div className="filter-group">
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Manufacturer</label>
                        <Select 
                            showSearch
                            allowClear
                            placeholder="Select Manufacturer"
                            value={manufacturer || undefined} 
                            onChange={(val) => { setManufacturer(val || ''); setUnit(''); setLine(''); setStage(''); setCurrentPage(0); }}
                            className="scada-select"
                            popupClassName="scada-select-dropdown"
                            dropdownClassName="scada-select-dropdown"
                            style={{ width: '100%' }}
                            listHeight={260}
                            options={manufacturerOptions}
                            filterOption={(input, option) =>
                                (option?.label ?? '').toLowerCase().includes(input.toLowerCase()) ||
                                (option?.value ?? '').toLowerCase().includes(input.toLowerCase())
                            }
                        />
                    </div>
                    
                    <div className="filter-group">
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Unit</label>
                        <Select 
                            showSearch
                            allowClear
                            placeholder="Search or Select Unit"
                            value={unit || undefined} 
                            onChange={(val) => { setUnit(val || ''); setLine(''); setCurrentPage(0); }}
                            disabled={!manufacturer}
                            className="scada-select"
                            popupClassName="scada-select-dropdown"
                            dropdownClassName="scada-select-dropdown"
                            style={{ width: '100%' }}
                            listHeight={260}
                            options={unitOptions.map(u => ({
                                label: u.label,
                                value: u.value,
                                code: u.code
                            }))}
                            filterOption={(input, option) => {
                                const text = `${option?.label ?? ''} ${option?.code ?? ''} ${option?.value ?? ''}`;
                                return text.toLowerCase().includes(input.toLowerCase());
                            }}
                        />
                    </div>
                    
                    <div className="filter-group">
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Line</label>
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
                            options={lineOptions}
                            filterOption={(input, option) =>
                                (option?.label ?? '').toLowerCase().includes(input.toLowerCase()) ||
                                (option?.value ?? '').toLowerCase().includes(input.toLowerCase())
                            }
                        />
                    </div>
                    
                    <div className="filter-group">
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Acquisition Stage</label>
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

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #f1f5f9', paddingTop: '20px', marginTop: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 12px', background: status === 'Live' ? '#f0fdf4' : '#f8fafc', borderRadius: '50px' }}>
                            <span style={{
                                width: '10px', height: '10px', borderRadius: '50%', 
                                background: status === 'Live' ? '#22c55e' : '#cbd5e1',
                                display: 'inline-block',
                                animation: status === 'Live' ? 'pulse-green 2s infinite' : 'none'
                            }}></span>
                            <span style={{ fontSize: '12px', fontWeight: '800', color: status === 'Live' ? '#166534' : '#64748b', textTransform: 'uppercase' }}>{status}</span>
                        </div>
                        {status === 'Live' && (
                            <div style={{ fontSize: '12px', color: '#94a3b8', fontWeight: '600' }}>
                                <i className="fa-solid fa-clock-rotate-left" style={{ marginRight: '6px' }}></i>
                                Last Feed: <span style={{ color: '#1e293b' }}>{lastTimestamp}</span>
                            </div>
                        )}
                    </div>
                    {data.length > 0 && (
                        <ExportButton 
                            onClick={() => downloadExcel(data, columns, `SCADA_Live_Feed_Sleeper_${stage}_Page_${currentPage + 1}`)}
                        />
                    )}
                </div>
            </div>

            {loading ? (
                <div className="prof-card" style={{ background: '#fff', padding: '60px', borderRadius: '16px', border: '1px solid #d1fae5', textAlign: 'center' }}>
                    <div className="loading-spinner" style={{ width: '48px', height: '48px', border: '5px solid #f0fdf4', borderTopColor: '#10b981', margin: '0 auto 20px' }}></div>
                    <div style={{ fontSize: '16px', color: '#1e293b', fontWeight: '700' }}>Syncing with SCADA Gateway...</div>
                    <div style={{ fontSize: '13px', color: '#64748b', marginTop: '5px' }}>Fetching real-time industrial data feeds</div>
                </div>
            ) : error ? (
                <div className="prof-card" style={{ background: '#fff', padding: '60px', borderRadius: '16px', border: '1px solid #fee2e2', textAlign: 'center' }}>
                    <div style={{ background: '#fef2f2', width: '64px', height: '64px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
                        <i className="fa-solid fa-circle-exclamation" style={{ fontSize: '32px', color: '#ef4444' }}></i>
                    </div>
                    <div style={{ fontSize: '16px', color: '#991b1b', fontWeight: '700' }}>{error}</div>
                    <p style={{ fontSize: '13px', color: '#b91c1c', marginTop: '5px' }}>The SCADA server could not be reached. Please check network connectivity.</p>
                </div>
            ) : data.length > 0 ? (
                <div className="prof-card" style={{ background: '#fff', padding: '0', borderRadius: '16px', border: '1px solid #d1fae5', overflow: 'hidden' }}>
                    <TableFilterBar controls={table} placeholder="Search batch, sleeper, value on this page..." style={{ margin: 0, borderRadius: 0, border: 'none', borderBottom: '1px solid #d1fae5' }} />
                    <div style={{ overflow: 'auto', maxHeight: '600px' }}>
                        <table className="prof-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                                <tr>
                                    {columns.map(col => (
                                        <SortTh controls={table} sortKey={col} key={col} style={{ background: '#166534', color: '#ffffff', padding: '16px', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', textAlign: 'left', fontWeight: '800', borderBottom: '1px solid #14532d', position: 'sticky', top: 0, zIndex: 10 }}>
                                            {COLUMN_LABELS[col] || COLUMN_LABELS[col.toLowerCase()] || col}
                                        </SortTh>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {table.rows.map((row, idx) => (
                                    <tr key={idx} style={{ background: idx % 2 === 0 ? '#fff' : '#f9fafb', borderBottom: '1px solid #f1f5f9', transition: 'background 0.2s' }}>
                                        {columns.map(col => {
                                            const toleranceStyle = getCellToleranceStyle(stage, col, row[col], row);
                                            return (
                                                <td 
                                                    key={col} 
                                                    style={{ 
                                                        padding: '14px 16px', 
                                                        fontSize: '13px', 
                                                        color: col.toLowerCase() === 'time' ? '#64748b' : '#1e293b', 
                                                        fontWeight: (col === 'PO_No' || col === 'Batch_No') ? '700' : '500',
                                                        ...toleranceStyle
                                                    }}
                                                >
                                                    {col.toLowerCase() === 'time' 
                                                        ? formatTimestamp(row[col]) 
                                                        : typeof row[col] === 'object' 
                                                            ? JSON.stringify(row[col]) 
                                                            : String(row[col])}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div style={{ padding: '16px 24px', borderTop: '1px solid #f1f5f9', background: '#fcfdfd' }}>
                        <Pagination
                            currentPage={currentPage} totalPages={totalPages}
                            start={start} end={end}
                            totalCount={totalElements} onPageChange={setCurrentPage}
                        />
                    </div>
                </div>
            ) : (
                <div className="prof-card" style={{ background: '#fff', padding: '80px', borderRadius: '16px', border: '1px solid #d1fae5', textAlign: 'center' }}>
                    <div style={{ background: '#f0fdf4', width: '80px', height: '80px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
                        <i className="fa-solid fa-microchip" style={{ fontSize: '40px', color: '#10b981' }}></i>
                    </div>
                    <div style={{ fontSize: '18px', fontWeight: '800', color: '#1e293b', marginBottom: '8px' }}>Waiting for Data Source</div>
                    <p style={{ fontSize: '14px', color: '#64748b', maxWidth: '450px', margin: '0 auto' }}>
                        Please select the plant configuration parameters above to initiate the live data stream from the manufacturing floor.
                    </p>
                </div>
            )}

            <style>{`
                @keyframes pulse-green {
                    0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.7); }
                    70% { transform: scale(1); box-shadow: 0 0 0 10px rgba(34, 197, 94, 0); }
                    100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(34, 197, 94, 0); }
                }
                .prof-table tr:hover { background-color: #f0fdf4 !important; }
            `}</style>
        </div>
    );
};

export default SleeperScadaMonitor;
