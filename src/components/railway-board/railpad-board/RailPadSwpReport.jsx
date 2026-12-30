import React, { useState, useEffect } from 'react';
import { ExportButton, downloadExcel, SearchableDropdown } from '../SharedComponents';
import reportService from '../../../services/reportService';
import { useTableControls, TableFilterBar, SortTh } from '../common/TableControls';

const RailPadSwpReport = ({ refreshTick = 0 }) => {
    const [loading, setLoading] = useState(false);
    const [vendors, setVendors] = useState([]);
    const [plants, setPlants] = useState([]);
    const [reportData, setReportData] = useState([]);
    const table = useTableControls(reportData, { zoneKey: (r) => r.zone || r.zonalRailway, rioKey: 'rio', searchKeys: ['date', 'shift', 'plantName', 'poNo'] });

    // Filters state
    const [selectedVendor, setSelectedVendor] = useState('All Manufacturers');
    const [selectedPlant, setSelectedPlant] = useState('All Places');
    const [startDate, setStartDate] = useState(() => {
        const d = new Date();
        d.setDate(d.getDate() - 30);
        return d.toISOString().split('T')[0];
    });
    const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);

    // Load manufacturers on mount
    useEffect(() => {
        const fetchVendors = async () => {
            try {
                const vendorRes = await reportService.getRailPadManufacturers();
                
                if (vendorRes?.responseData) {
                    setVendors(vendorRes.responseData);
                } else if (Array.isArray(vendorRes)) {
                    setVendors(vendorRes);
                }
            } catch (err) {
                console.error("Error loading vendors:", err);
            }
        };
        fetchVendors();
    }, []);

    // Load places of inspection dynamically when manufacturer changes
    useEffect(() => {
        const fetchPlants = async () => {
            try {
                const vendorCode = selectedVendor === 'All Manufacturers' ? '' : selectedVendor;
                const plantRes = await reportService.getRailPadPlaces(vendorCode);
                
                const data = plantRes?.responseData || plantRes || [];
                setPlants(Array.isArray(data) ? data : []);
            } catch (err) {
                console.error("Error loading plants:", err);
                setPlants([]);
            }
        };
        fetchPlants();
        setSelectedPlant('All Places');
    }, [selectedVendor]);

    // Load report data when filters change
    useEffect(() => {
        const fetchReportData = async () => {
            setLoading(true);
            try {
                const params = {
                    startDate,
                    endDate,
                    vendor: selectedVendor === 'All Manufacturers' ? '' : selectedVendor,
                    plant: selectedPlant === 'All Places' ? '' : selectedPlant
                };
                const res = await reportService.getRailPadShiftWiseProductionReport(params);
                const data = res?.responseData || res || [];
                setReportData(Array.isArray(data) ? data : []);
            } catch (err) {
                console.error("Error fetching SWP report:", err);
                setReportData([]);
            } finally {
                setLoading(false);
            }
        };

        fetchReportData();
    }, [selectedVendor, selectedPlant, startDate, endDate, refreshTick]);

    const handleExport = () => {
        const headers = [
            { label: 'Date', key: 'date' },
            { label: 'Shift', key: 'shift' },
            { label: 'Name of Plant', key: 'plantName' },
            { label: 'PO Number', key: 'poNo' },
            { label: 'No. of Batches', key: 'noOfBatches' },
            { label: 'Produced Qty (Nos.)', key: 'producedQty' },
            { label: 'Accepted Qty (Nos.)', key: 'acceptedQty' },
            { label: 'Rejected Qty (Nos.)', key: 'rejectedQty' }
        ];
        downloadExcel(reportData, headers, 'RailPad_Shift_Wise_Production_Report');
    };

    // Deduplicate and format vendors for searchable dropdown using vendorCode as value
    const dropdownOptions = [{ label: 'All Manufacturers', value: 'All Manufacturers' }];
    const seenCodes = new Set();
    vendors.forEach(v => {
        if (v.vendorCode) {
            const code = v.vendorCode.trim();
            if (!seenCodes.has(code)) {
                seenCodes.add(code);
                dropdownOptions.push({
                    label: v.vendorName || code,
                    value: code
                });
            }
        }
    });

    return (
        <div className="report-content fade-in">
            <div className="prof-card" style={{ marginBottom: '20px', padding: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                    <div className="sec-title" style={{ color: '#166534', fontWeight: 'bold', fontSize: '16px', margin: 0 }}>
                        Shift Wise Production Report - Rail Pad
                    </div>
                    <ExportButton onClick={handleExport} />
                </div>
                
                {/* Filters Row */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginBottom: '20px' }}>
                    <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 'bold', color: '#64748b', marginBottom: '8px' }}>Manufacturer</label>
                        <SearchableDropdown 
                            value={selectedVendor}
                            onChange={(val) => setSelectedVendor(val)}
                            options={dropdownOptions}
                        />
                    </div>
                    <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 'bold', color: '#64748b', marginBottom: '8px' }}>Place of Inspection</label>
                        <SearchableDropdown
                            value={selectedPlant}
                            onChange={(val) => setSelectedPlant(val)}
                            options={[
                                { label: 'All Places', value: 'All Places' },
                                ...plants.map(p => ({ label: p, value: p }))
                            ]}
                            placeholder="All Places"
                        />
                    </div>
                    <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 'bold', color: '#64748b', marginBottom: '8px' }}>From Date</label>
                        <input 
                            type="date" 
                            className="prof-search" 
                            style={{ width: '100%', height: '38px' }}
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                        />
                    </div>
                    <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 'bold', color: '#64748b', marginBottom: '8px' }}>To Date</label>
                        <input 
                            type="date" 
                            className="prof-search" 
                            style={{ width: '100%', height: '38px' }}
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                        />
                    </div>
                </div>

                <TableFilterBar exportName="RailPad_Shift_Wise_Production" controls={table} placeholder="Search date, shift, plant, PO..." />

                <div className="table-responsive">
                    <table className="prof-table">
                        <thead>
                            <tr>
                                <SortTh controls={table} sortKey="date">Date</SortTh>
                                <SortTh controls={table} sortKey="shift">Shift</SortTh>
                                <SortTh controls={table} sortKey="plantName">Name of Plant</SortTh>
                                <SortTh controls={table} sortKey="poNo">PO Number</SortTh>
                                <SortTh controls={table} sortKey="noOfBatches" className="text-center">No. of Batches</SortTh>
                                <SortTh controls={table} sortKey="producedQty" className="text-center">Produced Qty</SortTh>
                                <SortTh controls={table} sortKey="acceptedQty" className="text-center">Accepted Qty</SortTh>
                                <SortTh controls={table} sortKey="rejectedQty" className="text-center">Rejected Qty</SortTh>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan="8" className="text-center p-8 text-slate-400">Loading records...</td>
                                </tr>
                            ) : table.rows.length === 0 ? (
                                <tr>
                                    <td colSpan="8" className="text-center p-8 text-slate-400">No records found.</td>
                                </tr>
                            ) : (
                                table.rows.map((row, i) => (
                                    <tr key={i} className={i % 2 === 0 ? 'row-odd' : 'row-even'}>
                                        <td>{row.date}</td>
                                        <td>
                                            <span className="prof-badge" style={{ background: '#f0f9ff', color: '#075985' }}>
                                                {row.shift}
                                            </span>
                                        </td>
                                        <td>{row.plantName || '-'}</td>
                                        <td style={{ fontWeight: '600' }}>{row.poNo}</td>
                                        <td className="text-center">{row.noOfBatches}</td>
                                        <td className="text-center">{row.producedQty.toLocaleString()} Nos.</td>
                                        <td className="text-center" style={{ color: '#16a34a', fontWeight: 'bold' }}>
                                            {row.acceptedQty.toLocaleString()} Nos.
                                        </td>
                                        <td className="text-center" style={{ color: '#dc2626' }}>
                                            {row.rejectedQty.toLocaleString()} Nos.
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default RailPadSwpReport;
