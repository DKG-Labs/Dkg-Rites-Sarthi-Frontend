import React from 'react';
import { Bar, CartesianGrid, ComposedChart, LabelList, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtMonth, fmtPct, fmtQty } from './sleeperProcessQualityUtils';

const TrendTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    const d = payload[0].payload;
    return (
        <div className="rppq-tip">
            <div className="rppq-tip-title">{label}</div>
            <div className="rppq-tip-row">Inspected: <strong>{fmtQty(d.inspected)}</strong></div>
            <div className="rppq-tip-row">Rejected: <strong>{fmtQty(d.rejected)}</strong></div>
            <div className="rppq-tip-row">Rejection: <strong>{fmtPct(d.rejectionPercent)}</strong></div>
        </div>
    );
};

/** Chart 6: all-India monthly rejection trend (IC month) — rejected Nos. as bars, rejection % as a line. */
const SleeperRejectionTrend = ({ data }) => {
    const chartData = data.map(m => ({ ...m, label: fmtMonth(m.month) }));
    return (
        <div className="sppq-card sppq-trend">
            <div className="sppq-card-head">
                <span className="sppq-card-icon" style={{ background: '#dc26261a', color: '#dc2626' }}><i className="fa-solid fa-chart-line"></i></span>
                <div>
                    <div className="sppq-card-title">Monthly Rejection Trend</div>
                    <div className="sppq-card-sub">All plants, by IC month: rejected Nos. (bars) and rejection % (line)</div>
                </div>
            </div>
            <div style={{ height: 340 }}>
                {chartData.length === 0 ? (
                    <div className="sppq-empty">
                        <i className="fa-solid fa-chart-line"></i>
                        <strong>No data yet</strong>
                        <span>No IC was issued in this period.</span>
                    </div>
                ) : (
                    <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={chartData} margin={{ top: 24, right: 8, left: 4, bottom: 4 }} barCategoryGap="30%">
                            <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#eef2f7" />
                            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }} />
                            <YAxis yAxisId="qty" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} tickFormatter={fmtQty} />
                            <YAxis yAxisId="pct" orientation="right" axisLine={false} tickLine={false} domain={[0, (max) => Math.max(0.5, Math.ceil(max * 20) / 10)]}
                                tick={{ fontSize: 11, fill: '#94a3b8' }} tickFormatter={(v) => `${Number(v).toFixed(2)}%`} />
                            <Tooltip content={<TrendTooltip />} wrapperStyle={{ zIndex: 20, outline: 'none' }} cursor={{ fill: 'rgba(37, 99, 235, 0.06)' }} />
                            <Legend verticalAlign="top" align="right" height={28} iconType="circle" wrapperStyle={{ fontSize: 12, fontWeight: 600 }} />
                            <Bar yAxisId="qty" dataKey="rejected" name="Rejected (Nos.)" fill="#fda4af" radius={[8, 8, 0, 0]} maxBarSize={64}>
                                <LabelList dataKey="rejected" position="insideTop" formatter={fmtQty} style={{ fontSize: 11, fontWeight: 700, fill: '#9f1239' }} />
                            </Bar>
                            <Line yAxisId="pct" type="monotone" dataKey="rejectionPercent" name="Rejection %" stroke="#dc2626" strokeWidth={2.5}
                                dot={{ r: 4, fill: '#fff', strokeWidth: 2 }} activeDot={{ r: 6 }}>
                                <LabelList dataKey="rejectionPercent" position="top" formatter={fmtPct} style={{ fontSize: 11, fontWeight: 700, fill: '#dc2626' }} />
                            </Line>
                        </ComposedChart>
                    </ResponsiveContainer>
                )}
            </div>
        </div>
    );
};

export default SleeperRejectionTrend;
