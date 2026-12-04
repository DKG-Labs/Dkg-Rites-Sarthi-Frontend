import React, { useEffect, useMemo, useState } from 'react';
import { apiService } from '../../services/api';
import { useShift } from '../../context/ShiftContext';

/**
 * IE (shift duty) – read-only view of the plant's Mandatory Documents / Instrument / Gauge
 * calibration register, as submitted by the sleeper vendor (vendor_calibration_header/detail,
 * keyed by plant id). Shows due-date status per item and the combined certificate document.
 */

const CATEGORY_ORDER = { Document: 0, Instrument: 1, Gauge: 2 };
const CATEGORY_COLOR = { Document: '#b45309', Instrument: '#0369a1', Gauge: '#7c3aed' };

const fmt = (d) => {
    if (!d) return '—';
    const [y, m, day] = String(d).split('-');
    return day ? `${day}-${m}-${y}` : d;
};

const daysUntil = (d) => {
    if (!d) return null;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return Math.round((new Date(d) - today) / 86400000);
};

const statusOf = (row) => {
    const left = daysUntil(row.calibrationDueDate);
    if (left === null) return { label: '—', bg: '#f1f5f9', color: '#475569' };
    if (left < 0) return { label: `Expired ${-left}d ago`, bg: '#fef2f2', color: '#b91c1c' };
    if (left <= (row.notificationDays ?? 30)) return { label: `Due in ${left}d`, bg: '#fff7ed', color: '#c2410c' };
    return { label: 'Valid', bg: '#ecfdf5', color: '#047857' };
};

/** data:…;base64,… → blob: URL (large PDFs can't be shown from a data: URL in an iframe). */
const toBlobUrl = (dataUrl) => {
    const [meta, b64] = dataUrl.split(',');
    const mime = (meta.match(/data:([^;]+)/) || [])[1] || 'application/pdf';
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    return { url: URL.createObjectURL(new Blob([bytes], { type: mime })), mime };
};

const th = { padding: '10px 12px', fontSize: '11px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.03em', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', whiteSpace: 'nowrap' };
const td = { padding: '10px 12px', fontSize: '13px', color: '#1e293b', borderBottom: '1px solid #f1f5f9', verticalAlign: 'top' };

const IECalibrationView = ({ plantId }) => {
    const { dutyUnit: shiftUnit } = useShift();
    const dutyUnit = plantId || shiftUnit;
    const [headers, setHeaders] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [filter, setFilter] = useState('All');
    const [showDoc, setShowDoc] = useState(false);

    useEffect(() => {
        if (!dutyUnit) return;
        setLoading(true);
        setError(null);
        apiService.getSleeperPlantCalibration(dutyUnit)
            .then(res => setHeaders(res?.responseData || []))
            .catch(err => setError(err.message || 'Failed to load calibration records.'))
            .finally(() => setLoading(false));
    }, [dutyUnit]);

    const rows = useMemo(() => headers
        .flatMap(h => (h.details || []).map(d => ({ ...d, category: h.category })))
        .sort((a, b) => (CATEGORY_ORDER[a.category] ?? 9) - (CATEGORY_ORDER[b.category] ?? 9) || (a.id || 0) - (b.id || 0)),
    [headers]);

    const certificate = headers.find(h => h.certificateFilePath)?.certificateFilePath || '';
    const doc = useMemo(() => (certificate ? toBlobUrl(certificate) : null), [certificate]);
    useEffect(() => () => { if (doc) URL.revokeObjectURL(doc.url); }, [doc]);

    const counts = useMemo(() => rows.reduce((acc, r) => {
        const s = statusOf(r).label;
        if (s.startsWith('Expired')) acc.expired++;
        else if (s.startsWith('Due')) acc.due++;
        else acc.valid++;
        return acc;
    }, { valid: 0, due: 0, expired: 0 }), [rows]);

    const visible = rows.filter(r => {
        if (filter === 'All') return true;
        const s = statusOf(r).label;
        if (filter === 'Expired') return s.startsWith('Expired');
        if (filter === 'Due Soon') return s.startsWith('Due');
        return r.category === filter;
    });

    const lastUpdated = headers.map(h => h.updatedDate || h.createdDate).filter(Boolean).sort().pop();

    if (!dutyUnit) return <div style={{ padding: '2rem', textAlign: 'center', color: '#dc2626' }}>⚠️ No duty unit selected.</div>;
    if (loading) return <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>Loading calibration register…</div>;
    if (error) return <div style={{ padding: '2rem', textAlign: 'center', color: '#dc2626' }}>⚠️ {error}</div>;

    return (
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                <div>
                    <h3 style={{ margin: 0, fontSize: '18px', color: '#13343b' }}>Mandatory Documents / Instrument / Gauge List</h3>
                    <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#64748b' }}>
                        Registered by vendor for plant <strong>{dutyUnit}</strong>
                        {lastUpdated && <> · last updated {fmt(String(lastUpdated).slice(0, 10))}</>}
                    </p>
                </div>
                {doc && (
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <button onClick={() => setShowDoc(v => !v)} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #0369a1', background: showDoc ? '#0369a1' : '#fff', color: showDoc ? '#fff' : '#0369a1', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>
                            📄 {showDoc ? 'Hide Certificate' : 'View Certificate'}
                        </button>
                        <a href={doc.url} download={`calibration-certificates-${dutyUnit.replace(/[^a-zA-Z0-9]/g, '')}${doc.mime.includes('zip') ? '.zip' : '.pdf'}`} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', color: '#334155', fontWeight: 600, fontSize: '13px', textDecoration: 'none' }}>
                            ⬇ Download
                        </a>
                    </div>
                )}
            </div>

            {rows.length === 0 ? (
                <div style={{ padding: '40px', textAlign: 'center', color: '#64748b', border: '1px dashed #cbd5e1', borderRadius: '12px' }}>
                    The vendor has not registered calibration details for this plant yet.
                </div>
            ) : (
                <>
                    {showDoc && doc && (
                        doc.mime.includes('pdf')
                            ? <iframe title="Calibration certificates" src={doc.url} style={{ width: '100%', height: '70vh', border: '1px solid #e2e8f0', borderRadius: '12px', marginBottom: '16px' }} />
                            : <div style={{ padding: '16px', marginBottom: '16px', background: '#f8fafc', borderRadius: '12px', fontSize: '13px', color: '#475569' }}>This certificate is a ZIP file and can't be previewed. Use Download to open it.</div>
                    )}

                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                        {[
                            ['All', `All (${rows.length})`],
                            ['Document', 'Documents'], ['Instrument', 'Instruments'], ['Gauge', 'Gauges'],
                            ['Due Soon', `Due Soon (${counts.due})`], ['Expired', `Expired (${counts.expired})`],
                        ].map(([key, label]) => (
                            <button key={key} onClick={() => setFilter(key)} style={{
                                padding: '6px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                                border: `1px solid ${filter === key ? '#0369a1' : '#e2e8f0'}`,
                                background: filter === key ? '#e0f2fe' : '#fff',
                                color: key === 'Expired' && counts.expired ? '#b91c1c' : filter === key ? '#0369a1' : '#475569',
                            }}>{label}</button>
                        ))}
                    </div>

                    <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '1200px' }}>
                            <thead>
                                <tr>
                                    {['#', 'Category', 'Name of Document / Instrument / Gauge', 'Make Model', 'Capacity / Range', 'Serial No / Id no', 'Calibrated By / Authority', 'Certificate No', 'Calibration Date', 'Due Date', 'Status', 'Master Equipment Details', 'NABL Accreditation'].map(h => <th key={h} style={th}>{h}</th>)}
                                </tr>
                            </thead>
                            <tbody>
                                {visible.map((r, i) => {
                                    const st = statusOf(r);
                                    return (
                                        <tr key={r.id || i}>
                                            <td style={td}>{i + 1}</td>
                                            <td style={{ ...td, fontWeight: 700, color: CATEGORY_COLOR[r.category] || '#334155' }}>{r.category}</td>
                                            <td style={{ ...td, fontWeight: 600, minWidth: '260px' }}>{r.instrumentName}</td>
                                            <td style={td}>{r.makeModel || '—'}</td>
                                            <td style={td}>{r.capacity || '—'}</td>
                                            <td style={td}>{r.serialNumber || '—'}</td>
                                            <td style={td}>{r.certifyingLabName || '—'}</td>
                                            <td style={td}>{r.calibrationCertificateNo || '—'}</td>
                                            <td style={{ ...td, whiteSpace: 'nowrap' }}>{fmt(r.calibrationDate)}</td>
                                            <td style={{ ...td, whiteSpace: 'nowrap' }}>{fmt(r.calibrationDueDate)}</td>
                                            <td style={td}><span style={{ padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 700, background: st.bg, color: st.color, whiteSpace: 'nowrap' }}>{st.label}</span></td>
                                            <td style={td}>{r.masterEquipNoCertValidity || '—'}</td>
                                            <td style={td}>{r.masterEquipNablDetails || '—'}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </div>
    );
};

export default IECalibrationView;
