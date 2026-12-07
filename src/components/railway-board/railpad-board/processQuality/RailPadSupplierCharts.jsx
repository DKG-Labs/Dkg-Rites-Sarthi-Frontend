import React, { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtPct, fmtQty, plantLabel, rowKey } from './railPadProcessQualityUtils';

const TOP_N = 10;
const LABEL_MAX = 26;

// One-line axis label: vendor (or plant) name cut to LABEL_MAX + unit; full name is in the tooltip
const shortLabel = (r) => {
    const name = (r.companyName || r.plantName || r.plantId || '').trim();
    return name.length > LABEL_MAX ? `${name.slice(0, LABEL_MAX - 1)}…` : name;
};

// Compact Indian axis numbers: 17L, 1.2Cr
const compactQty = (v) => {
    const n = Number(v || 0);
    if (n >= 1e7) return `${+(n / 1e7).toFixed(1)}Cr`;
    if (n >= 1e5) return `${+(n / 1e5).toFixed(1)}L`;
    if (n >= 1e3) return `${+(n / 1e3).toFixed(1)}K`;
    return `${n}`;
};

// Wrapping tooltip: full vendor – plant (unit) name + value
const SupplierTooltip = ({ active, payload, isPct }) => {
    if (!active || !payload?.length) return null;
    const p = payload[0];
    return (
        <div className="rppq-tip">
            <div className="rppq-tip-title">{p.payload.label}</div>
            <div className="rppq-tip-row">
                <span className="rppq-tip-dot" style={{ background: p.color || p.fill }}></span>
                {p.name}: <strong>{isPct ? fmtPct(p.value) : fmtQty(p.value)}</strong>
            </div>
        </div>
    );
};

const ChartCard = ({ title, sub, data, dataKey, color, isPct }) => (
    <div className="rpqa-card">
        <div className="rpqa-card-head">
            <div>
                <div className="rpqa-card-title">{title}</div>
                <div className="rpqa-card-sub">{sub}</div>
            </div>
        </div>
        <div className="chart-wrap" style={{ height: `${Math.max(220, data.length * 34 + 40)}px` }}>
            {data.length === 0 ? (
                <div className="rpqa-empty">
                    <span className="rpq-empty-icon"><i className="fa-solid fa-chart-column"></i></span>
                    <strong>No data yet</strong>
                    <span>No plant has records for this period.</span>
                </div>
            ) : (
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="4 4" horizontal={false} stroke="#eef2f7" />
                        <XAxis type="number" axisLine={false} tickLine={false} tickFormatter={isPct ? (v) => `${v}%` : compactQty} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                        <YAxis type="category" dataKey="shortLabel" width={170} interval={0} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }} />
                        <Tooltip
                            content={<SupplierTooltip isPct={isPct} />}
                            wrapperStyle={{ zIndex: 20, outline: 'none' }}
                            cursor={{ fill: 'rgba(37, 99, 235, 0.06)' }}
                        />
                        <Bar dataKey={dataKey} name={isPct ? 'Rejection %' : 'Produced'} fill={color} radius={[0, 6, 6, 0]} barSize={18} />
                    </BarChart>
                </ResponsiveContainer>
            )}
        </div>
    </div>
);

/** Charts 2–4: top 10 by production, top 10 (lowest) and worst 10 (highest) by rejection %. */
const RailPadSupplierCharts = ({ rows }) => {
    const { byProduction, best, worst } = useMemo(() => {
        const labelled = rows.map(r => ({ ...r, key: rowKey(r), label: plantLabel(r), shortLabel: shortLabel(r) }));
        // Same as ERC: only plants with inspected qty are ranked on rejection %
        const inspected = labelled.filter(r => Number(r.totalInspected) > 0);
        return {
            byProduction: labelled.filter(r => Number(r.totalProduced) > 0)
                .sort((a, b) => b.totalProduced - a.totalProduced).slice(0, TOP_N),
            best: [...inspected].sort((a, b) => a.rejectionPercent - b.rejectionPercent).slice(0, TOP_N),
            worst: [...inspected].sort((a, b) => b.rejectionPercent - a.rejectionPercent).slice(0, TOP_N),
        };
    }, [rows]);

    return (
        <div className="rppq-chart-grid">
            <ChartCard title="Top 10 Suppliers by Production" sub="Production declared (Nos.)"
                data={byProduction} dataKey="totalProduced" color="#2563eb" />
            <ChartCard title="Top 10 Suppliers by Rejection %" sub="Lowest process rejection %"
                data={best} dataKey="rejectionPercent" color="#10b981" isPct />
            <ChartCard title="Worst 10 Suppliers by Rejection %" sub="Highest process rejection %"
                data={worst} dataKey="rejectionPercent" color="#ef4444" isPct />
        </div>
    );
};

export default RailPadSupplierCharts;
