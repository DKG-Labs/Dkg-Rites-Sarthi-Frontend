import React, { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtPct, fmtQty, plantLabel, rowKey } from './sleeperProcessQualityUtils';

const TOP_N = 10;
const LABEL_MAX = 27;

const cut = (t, n) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

// One-line axis label that keeps the place: "Patil Rail Infra… – Kargi"; the full name is in the tooltip
const shortLabel = (r) => {
    const name = (r.plantName || r.plantId || '').trim();
    const [vendor, ...rest] = name.split(/\s+[-–]\s+/);
    const place = rest.join(' - ').trim();
    return place ? `${cut(vendor, LABEL_MAX - Math.min(place.length, 12) - 3)} – ${cut(place, 12)}` : cut(name, LABEL_MAX);
};

// Compact Indian axis numbers: 17L, 1.2Cr
const compactQty = (v) => {
    const n = Number(v || 0);
    if (n >= 1e7) return `${+(n / 1e7).toFixed(1)}Cr`;
    if (n >= 1e5) return `${+(n / 1e5).toFixed(1)}L`;
    if (n >= 1e3) return `${+(n / 1e3).toFixed(1)}K`;
    return `${n}`;
};

// Wrapping tooltip: full plant name + value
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

const pctTick = (v) => `${Number(v).toFixed(Number(v) < 1 ? 2 : 1)}%`;

const ChartCard = ({ title, sub, icon, data, dataKey, color, isPct, barName = 'Produced' }) => (
    <div className="sppq-card">
        <div className="sppq-card-head">
            <span className="sppq-card-icon" style={{ background: `${color}1a`, color }}><i className={`fa-solid ${icon}`}></i></span>
            <div>
                <div className="sppq-card-title">{title}</div>
                <div className="sppq-card-sub">{sub}</div>
            </div>
        </div>
        <div style={{ height: `${Math.max(240, data.length * 34 + 40)}px` }}>
            {data.length === 0 ? (
                <div className="sppq-empty">
                    <i className="fa-solid fa-chart-column"></i>
                    <strong>No data yet</strong>
                    <span>No plant has records for this period.</span>
                </div>
            ) : (
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data} layout="vertical" margin={{ top: 4, right: 52, left: 0, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="4 4" horizontal={false} stroke="#eef2f7" />
                        <XAxis type="number" axisLine={false} tickLine={false} tickFormatter={isPct ? pctTick : compactQty} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                        <YAxis type="category" dataKey="shortLabel" width={210} interval={0} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#334155', fontWeight: 600, width: 400 }} />
                        <Tooltip
                            content={<SupplierTooltip isPct={isPct} />}
                            wrapperStyle={{ zIndex: 20, outline: 'none' }}
                            cursor={{ fill: 'rgba(37, 99, 235, 0.06)' }}
                        />
                        <Bar dataKey={dataKey} name={isPct ? 'Rejection %' : barName} fill={color} radius={[0, 6, 6, 0]} barSize={16}>
                            <LabelList dataKey={dataKey} position="right" style={{ fontSize: 10.5, fontWeight: 700, fill: '#475569' }}
                                formatter={isPct ? fmtPct : compactQty} />
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            )}
        </div>
    </div>
);

/** Charts 2–4: top 10 by production, top 10 (lowest) and worst 10 (highest) by rejection %. */
const SleeperSupplierCharts = ({
    rows,
    productionSub = 'Production declared and verified (Nos.)',
    productionName = 'Produced',
}) => {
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
        <div className="sppq-chart-grid">
            <ChartCard title="Top 10 Suppliers by Production" icon="fa-industry" sub={productionSub} barName={productionName}
                data={byProduction} dataKey="totalProduced" color="#2563eb" />
            <ChartCard title="Top 10 Suppliers by Rejection %" icon="fa-award" sub="Lowest rejection %"
                data={best} dataKey="rejectionPercent" color="#10b981" isPct />
            <ChartCard title="Worst 10 Suppliers by Rejection %" icon="fa-triangle-exclamation" sub="Highest rejection %"
                data={worst} dataKey="rejectionPercent" color="#ef4444" isPct />
        </div>
    );
};

export default SleeperSupplierCharts;
