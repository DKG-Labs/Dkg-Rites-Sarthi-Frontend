import React, { useEffect, useState } from 'react';
import reportService from '../../../services/reportService';
import SleeperSupplierCharts from '../sleeper-board/processQuality/SleeperSupplierCharts';
import '../sleeper-board/processQuality/SleeperProcessQuality.css';
import '../railpad-board/processQuality/RailPadProcessQuality.css';

/**
 * ERC → Quality → Chart View: top 10 by volume, top 10 / worst 10 by rejection %, from the
 * Process Inspection Quality table rows (same dates). ERC has no separate production figure,
 * so the volume chart uses process-inspected Nos.
 */
const ErcSupplierCharts = ({ fromDate, toDate, manufacturers = [], refreshTick = 0 }) => {
    const [rows, setRows] = useState([]);

    useEffect(() => {
        let active = true;
        reportService.getProcessInspectionQualityTable({ startDate: fromDate, endDate: toDate })
            .then(res => {
                const list = res?.responseData || res?.content || (Array.isArray(res) ? res : []);
                if (active) setRows(list);
            })
            .catch(() => active && setRows([]));
        return () => { active = false; };
    }, [fromDate, toDate, refreshTick]);

    const picked = manufacturers.length ? rows.filter(r => manufacturers.includes(r.manufacturerName)) : rows;
    const mapped = picked.map(r => ({
        plantId: r.manufacturerName,
        plantName: r.manufacturerName,
        totalProduced: Number(r.totalInspected || 0),
        totalInspected: Number(r.totalInspected || 0),
        rejectionPercent: Number(r.rejectionPercent || 0),
    }));

    return <SleeperSupplierCharts rows={mapped} productionSub="Process inspected quantity (Nos.)" productionName="Inspected" />;
};

export default ErcSupplierCharts;
