import React, { useEffect, useState } from 'react';
import { API_BASE_URL, getAuthHeaders } from '../../../services/apiConfig';
import SleeperItpAnnexure from './SleeperItpAnnexure';
import SleeperRmAnnexures from './SleeperRmAnnexures';
import SleeperFiAnnexures from './SleeperFiAnnexures';

/**
 * RB view of a Sleeper call's ITP & annexures: the same sheets the IE sees in the call's
 * Annexures pop-up, read-only, with print / save as PDF.
 */

const TURNOUT_KEYS = ['turnout', 'pnc', 'point', 'crossing', 't-45', 't45', 'irs-t-45', '1 in 12', '1 in 8.5', 'rt-9790', 'rt-4218', 'rt-4865'];

const TABS = [
    { id: 'itp', title: 'Inspection & Test Plan', sub: 'PSC Sleeper – IRS T-39 / T-45', sheet: '.sleeper-itp-doc' },
    { id: 'rm', title: 'General Shift – RM', sub: 'Annexures A – H', sheet: '.sleeper-rm-annexures' },
    { id: 'fi', title: 'Final Inspection', sub: 'Annexures 1 – 4', sheet: '.sleeper-fi-annexures' },
];

const printSheet = (selector, title) => {
    const el = document.querySelector(selector);
    if (!el) return;
    const w = window.open('', '_blank');
    if (!w) return;
    const styles = [...document.querySelectorAll('style, link[rel="stylesheet"]')].map((n) => n.outerHTML).join('');
    w.document.write(`<html><head><title>${title}</title>${styles}<style>@page{size:A4;margin:10mm}body{margin:0;background:#fff}</style></head><body>${el.outerHTML}</body></html>`);
    w.document.close();
    w.onload = () => { w.focus(); w.print(); };
};

const SleeperCallAnnexuresModal = ({ isOpen, onClose, callNo, record }) => {
    const [tab, setTab] = useState('itp');
    const [state, setState] = useState({ loading: true, data: null, error: '' });

    useEffect(() => {
        if (!isOpen || !callNo) return undefined;
        const ctrl = new AbortController();
        fetch(`${API_BASE_URL}/api/sleeper-call-annexure?callNo=${encodeURIComponent(callNo)}`, { headers: getAuthHeaders(), signal: ctrl.signal })
            .then(async (res) => {
                const body = await res.json().catch(() => null);
                if (!res.ok) throw new Error(body?.responseStatus?.message || `Request failed (${res.status})`);
                setState({ loading: false, data: body?.responseData || null, error: '' });
            })
            .catch((e) => { if (!ctrl.signal.aborted) setState({ loading: false, data: null, error: e?.message || 'Could not load annexures' }); });
        return () => ctrl.abort();
    }, [isOpen, callNo]);

    if (!isOpen) return null;

    const c = state.data?.call || {};
    const sleeperType = c.sleeper_type || record?.productType || record?.sleeperType || '';
    const turnout = TURNOUT_KEYS.some((k) => String(sleeperType).toLowerCase().includes(k));
    const itpCall = {
        callNo,
        sleeperType,
        drawingNo: (String(sleeperType).match(/RT-\d+/i) || [sleeperType])[0],
        bookNo: record?.bookNo,
        setNo: record?.setNo,
        caseNo: record?.caseNo,
        inspectionDate: c.desired_inspection_date,
        placeOfInspection: record?.vendorName || record?.vendor || c.plant_id,
        qtyOffered: c.total_offered,
    };
    const active = TABS.find((t) => t.id === tab);

    return (
        <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 10050, background: 'rgba(15,23,42,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
            <div onClick={(e) => e.stopPropagation()} style={{ width: '96vw', maxWidth: 1240, maxHeight: '94vh', background: '#fff', borderRadius: 16, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                <div style={{ padding: '12px 16px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', flexShrink: 0 }}>
                    <div>
                        <div style={{ fontWeight: 800, fontSize: 18, color: '#0f172a' }}>ITP &amp; Annexures – <span style={{ color: '#4338ca' }}>{callNo}</span></div>
                        <div style={{ fontSize: 12, color: '#64748b' }}>{sleeperType || 'PSC Sleeper'}</div>
                    </div>
                    <button type="button" onClick={onClose} title="Close" style={{ width: 34, height: 34, borderRadius: '50%', border: '1px solid #e2e8f0', background: '#fff', cursor: 'pointer', fontSize: 18 }}>×</button>
                </div>
                <div style={{ padding: '10px 16px', display: 'flex', gap: 10, borderBottom: '1px solid #e2e8f0', overflowX: 'auto', alignItems: 'center', flexShrink: 0, minHeight: 64, background: '#fff' }}>
                    {TABS.map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setTab(t.id)}
                            style={{ textAlign: 'left', padding: '8px 14px', borderRadius: 10, cursor: 'pointer', minWidth: 200, height: 'auto', minHeight: 48, lineHeight: 1.3, flexShrink: 0, display: 'block', border: tab === t.id ? '2px solid #166534' : '1px solid #cbd5e1', background: tab === t.id ? '#f0fdf4' : '#fff' }}
                        >
                            <div style={{ fontWeight: 800, fontSize: 13, color: tab === t.id ? '#166534' : '#334155' }}>{t.title}</div>
                            <div style={{ fontSize: 11, color: '#64748b' }}>{t.sub}</div>
                        </button>
                    ))}
                    <div style={{ flex: 1 }} />
                    <button
                        type="button"
                        disabled={state.loading || !!state.error}
                        onClick={() => printSheet(active.sheet, `${active.title}_${callNo}`)}
                        style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#166534', color: '#fff', fontWeight: 700, cursor: 'pointer', flexShrink: 0, height: 'auto', lineHeight: 1.3 }}
                    >
                        Print / Save PDF
                    </button>
                </div>
                <div style={{ flex: 1, overflowY: 'auto', padding: 14, background: '#f1f5f9' }}>
                    {state.loading && <div style={{ padding: 60, textAlign: 'center', color: '#64748b' }}>Loading inspection records of {callNo}…</div>}
                    {state.error && <div style={{ padding: 40, textAlign: 'center', color: '#b91c1c', fontWeight: 600 }}>{state.error}</div>}
                    {!state.loading && !state.error && (
                        <div style={{ background: '#fff', borderRadius: 10, padding: tab === 'itp' ? 0 : 12 }}>
                            {tab === 'itp' && <SleeperItpAnnexure call={itpCall} annexure={state.data} />}
                            {tab === 'rm' && <SleeperRmAnnexures annexure={state.data} />}
                            {tab === 'fi' && (
                                <SleeperFiAnnexures
                                    annexure={state.data}
                                    turnout={turnout}
                                    specification={`Specification - ${turnout ? 'IRS-T-45-2021' : 'IRS-T-39-2021'}`}
                                />
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default SleeperCallAnnexuresModal;
