import React, { useEffect, useMemo, useState } from 'react';
import ShiftAnnexureSheet from '../../features/shift-annexure/components/ShiftAnnexureSheet';
import '../../features/shift-annexure/components/ShiftAnnexureModal.css';
import { getShiftAnnexureSheets } from '../../features/shift-annexure/services/shiftAnnexureService';
import { isoToApi } from '../../features/shift-annexure/utils/shiftAnnexureUtils';
import { AnnexureSheet, NoData, RecordTag, SANS, T, Td, Th } from './sleeperAnnexureParts';
import { fmtDate, num } from './sleeperAnnexureUtils';

/**
 * Final inspection annexures of a Sleeper call, in the layout of the approved RITES annexure
 * document (pages 9–17 of 17):
 *  Annexure-1 Process inspection, Annexure-2 General dimension report (1% of offered),
 *  Annexure-3 Visual, FTC & critical dimension report, Annexure-4 Steam cube, water cube, SBT, MR & MF.
 */

const SHIFTS = ['A', 'B', 'C', 'General'];
const sans = { fontFamily: SANS, fontSize: 10.5 };
const hd = { ...sans, fontWeight: 700 };

const up = (v) => String(v ?? '').trim().toUpperCase();
const isOk = (v) => ['OK', 'PASS', 'PASSED', 'ACCEPTED', 'YES', 'TRUE'].includes(up(v));
const mark = (v) => (v === undefined || v === null || String(v).trim() === '' ? '' : (isOk(v) ? 'OK' : String(v)));
const fill = (n) => Array.from({ length: Math.max(0, n) }, (_, k) => k);
const Title = ({ children }) => <div style={{ textAlign: 'center', fontWeight: 700, fontSize: 14, textDecoration: 'underline', margin: '0 0 6px' }}>{children}</div>;
const Banner = ({ cols, children }) => <tr><Td colSpan={cols} style={{ ...hd, fontSize: 12 }}>{children}</Td></tr>;

/** Sleepers of one module grouped by batch: [{ batch, cast, sleepers: [{ no, date, result, reason, vals }] }] */
const groupSleepers = (rows) => {
    const out = new Map();
    rows.forEach((r) => {
        const bk = `${r.batch_number}|${r.casting_date}`;
        if (!out.has(bk)) out.set(bk, { batch: r.batch_number, cast: r.casting_date, sleepers: new Map() });
        const g = out.get(bk);
        if (!g.sleepers.has(r.result_id)) g.sleepers.set(r.result_id, { no: r.sleeper_no, date: r.test_date, result: r.result, reason: r.rejection_reason, vals: {} });
        if (r.parameter_name) g.sleepers.get(r.result_id).vals[r.parameter_name] = r.parameter_result;
    });
    return [...out.values()].map((g) => ({ ...g, sleepers: [...g.sleepers.values()] }));
};
const remarkOf = (s) => (up(s.result) === 'REJECTED' ? (s.reason || 'Rejected') : '');

/* ---------- Annexure-1: process inspection ---------- */
// Register records of this call only (call → sleeper type → batch no. → casting date): a record is kept when its
// sleeper type matches the call's (if it has one) and its batch no. is one of the call's batches —
// cast on the record's own casting date when it has one (steam cube tests), else on the sheet's date.
// A sheet left with no record of the call is dropped.
const REGISTER_STAGES = ['moistureAnalysis', 'mouldPreparation', 'htsWire', 'wireTensioning', 'compaction',
    'steamCuring', 'steamCube', 'steamCubeTesting', 'demoulding'];
const recordDate = (r) => {
    const v = r?.castingDate ?? r?.dateOfCasting;
    if (!v) return null;
    const s = String(v).trim();
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    return dmy ? `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}` : null;
};
// Same sleeper type / drawing ignoring case, spaces and punctuation; a blank type on either side matches
const typeKey = (v) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const sameType = (a, b) => { const x = typeKey(a); const y = typeKey(b); return !x || !y || x === y || x.includes(y) || y.includes(x); };
const onlyCallBatches = (sheets, sheetDate, keys, callType) => (sheets || []).map((sheet) => {
    const isCall = (batchNo, date, type) => keys.has(`${String(batchNo ?? '').trim().toUpperCase()}|${date || sheetDate}`) && sameType(type, callType);
    const out = { ...sheet };
    let kept = 0;
    REGISTER_STAGES.forEach((stage) => {
        out[stage] = (sheet[stage] || []).filter((r) => isCall(r?.batchNo, recordDate(r), r?.sleeperType));
        kept += out[stage].length;
    });
    // Batch weighment: one session holds several batches; keep the call's batches of each session
    out.batchWeighment = (sheet.batchWeighment || [])
        .map((w) => ({ ...w, batchDetails: (w.batchDetails || []).filter((d) => isCall(d?.batchNo)) }))
        .filter((w) => w.batchDetails.length > 0 || isCall(w?.batchNo));
    kept += out.batchWeighment.length;
    return kept ? out : null;
}).filter(Boolean);

const Annexure1 = ({ annexure, specification, ieName }) => {
    const ctx = annexure?.context;
    // Register only for the casting dates of this call's batches (not every day between the first and last cast)
    // cast_date arrives as 'yyyy-mm-dd…' or epoch millis (same inputs fmtDate accepts)
    const isoOf = (v) => {
        if (typeof v === 'number') {
            const d = new Date(v);
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        }
        return String(v || '').slice(0, 10);
    };
    const castDates = [...new Set((annexure?.batches || []).map((b) => isoOf(b.cast_date)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
    const castKey = castDates.join(',');
    // The call's own batches: "batchNo|yyyy-mm-dd" (casting date)
    const callBatchKeys = new Set((annexure?.batches || []).map((b) => `${String(b.batch_no ?? '').trim().toUpperCase()}|${isoOf(b.cast_date)}`));
    const canLoad = Boolean(ctx?.plantId && castDates.length);
    const [state, setState] = useState({ loading: canLoad, sheets: [], error: '' });

    useEffect(() => {
        if (!canLoad) return undefined;
        const ctrl = new AbortController();
        // One request per casting date (from = to = that date); the dates' sheets in date order
        Promise.all(castDates.map((d) => getShiftAnnexureSheets(
            { plantId: ctx.plantId, vendorCode: ctx.vendorCode, fromDate: isoToApi(d), toDate: isoToApi(d), shifts: SHIFTS }, ctrl.signal)))
            .then((perDate) => setState({ loading: false, sheets: perDate.flatMap((sheets, i) => onlyCallBatches(sheets, castDates[i], callBatchKeys, annexure?.call?.sleeper_type)), error: '' }))
            .catch((e) => { if (!ctrl.signal.aborted) setState({ loading: false, sheets: [], error: e?.message || 'Could not load the process register' }); });
        return () => ctrl.abort();
    }, [canLoad, ctx?.plantId, ctx?.vendorCode, castKey]); // eslint-disable-line react-hooks/exhaustive-deps

    const batches = annexure?.batches || [];
    const defects = annexure?.fi?.demouldingDefects || [];
    const drg = annexure?.call?.sleeper_type;
    const rows = batches.map((b) => {
        const d = defects.filter((x) => String(x.batch_no) === String(b.batch_no));
        const vis = d.filter((x) => x.visual_reason).map((x) => `${x.sleeper_no}: ${x.visual_reason}`);
        const dem = d.filter((x) => x.dim_reason || (!x.visual_reason && x.sleeper_no)).map((x) => `${x.sleeper_no}${x.dim_reason ? `: ${x.dim_reason}` : ''}`);
        const remarks = [...new Set(d.map((x) => x.overall_remarks).filter(Boolean))].join('; ');
        const offered = Number(b.total_casted || 0) - Number(b.previously_offered || 0);
        return { b, vis, dem, remarks, offered };
    });

    return (
        <>
            <AnnexureSheet page={9} landscape ieName={ieName} sign>
                <Title>PROCESS INSPECITON &nbsp;(Annexure-1)</Title>
                <T style={{ margin: 0 }}>
                    <tr>
                        <Th rowSpan={2} style={sans}>Date</Th><Th rowSpan={2} style={sans}>Batch No</Th><Th rowSpan={2} style={sans}>Batch Qty</Th><Th rowSpan={2} style={sans}>Drg. No.</Th>
                        <Th rowSpan={2} style={sans}>No. of<br />Sleepers</Th><Th colSpan={6} style={sans}>Deficiency Observed</Th><Th rowSpan={2} style={sans}>Remarks</Th>
                    </tr>
                    <tr>
                        <Th style={sans}>Visual</Th><Th style={sans}>Mould Preparation (Cleaning, Oil in<br />Mould, Placement of HTS wire)</Th><Th style={sans}>Stressing of<br />HTS wire</Th>
                        <Th style={sans}>Concrete<br />Placement</Th><Th style={sans}>Checking of Steam<br />Curing Arrgt.</Th><Th style={sans}>Demoulding</Th>
                    </tr>
                    {rows.map(({ b, vis, dem, remarks, offered }) => (
                        <tr key={`${b.batch_no}-${b.cast_date}`}>
                            <Td style={sans}>{fmtDate(b.cast_date)}</Td><Td style={sans}>{b.batch_no}</Td><Td style={sans}>{num(b.total_casted)}</Td><Td style={sans}>{drg}</Td>
                            <Td style={sans}>{num(offered)}</Td><Td style={{ ...sans, textAlign: 'left' }}>{vis.join(', ') || 'Nil'}</Td>
                            <Td style={sans}>{' '}</Td><Td style={sans}>{' '}</Td><Td style={sans}>{' '}</Td><Td style={sans}>{' '}</Td>
                            <Td style={{ ...sans, textAlign: 'left' }}>{dem.join(', ') || 'Nil'}</Td><Td style={{ ...sans, textAlign: 'left' }}>{remarks || ' '}</Td>
                        </tr>
                    ))}
                    {fill(28 - rows.length).map((k) => <tr key={`f${k}`} style={{ height: 15 }}>{fill(12).map((c) => <Td key={c} style={sans}>{' '}</Td>)}</tr>)}
                </T>
            </AnnexureSheet>
            {state.loading && <NoData text="Loading process inspection register of the casting days…" />}
            {state.error && <NoData text={state.error} />}
            {state.sheets.map((s) => (
                <div key={`${s.shiftDate}-${s.shift}-${s.location || ''}`} style={{ marginBottom: 16 }}>
                    <ShiftAnnexureSheet sheet={s} meta={{ value: ctx?.plantId }} specification={specification} />
                </div>
            ))}
        </>
    );
};

/* ---------- Annexure-2: general dimensions (1% of offered) ---------- */
const Annexure2 = ({ rows, batchQty, drg, sej }) => {
    const groups = useMemo(() => groupSleepers(rows), [rows]);
    const v = (s, name) => mark(s.vals[name]);
    const cols = sej ? 12 : 18;
    const used = groups.reduce((a, g) => a + g.sleepers.length, 0);
    return (
        <AnnexureSheet page={sej ? 10 : 12} landscape sign>
            <Title>DIMENSION REPORT{sej ? ' (Annexure-2)' : ''}</Title>
            <T style={{ margin: 0 }}>
                <Banner cols={cols}>GENERAL DIMENSION OF PSC SLEEPERS(DRG NO:{drg || '____'}) CHECKED DURING FINAL INSPECTION (1% of Offered Qty)</Banner>
                {sej ? (
                    <>
                        <tr>
                            <Th rowSpan={2} style={sans}>Date</Th><Th rowSpan={2} style={sans}>Batch No</Th><Th rowSpan={2} style={sans}>Batch Qty</Th><Th rowSpan={2} style={sans}>No. of<br />Sample</Th>
                            <Th rowSpan={2} style={{ ...sans, width: '14%' }}>SLR No</Th><Th rowSpan={2} style={sans}>Depth Guage</Th><Th colSpan={2} style={sans}>Width Guage</Th>
                            <Th rowSpan={2} style={sans}>Sleeper Length</Th><Th rowSpan={2} style={sans}>Wind Guage</Th><Th rowSpan={2} style={sans}>Position of HTS<br />Wires</Th><Th rowSpan={2} style={sans}>Remarks</Th>
                        </tr>
                        <tr><Th style={sans}>Top</Th><Th style={sans}>Bottom</Th></tr>
                    </>
                ) : (
                    <>
                        <tr>
                            <Th rowSpan={2} style={sans}>Date</Th><Th rowSpan={2} style={sans}>Batch<br />No</Th><Th rowSpan={2} style={sans}>Batch<br />Qty</Th><Th rowSpan={2} style={sans}>No. of<br />Sample</Th>
                            <Th rowSpan={2} style={{ ...sans, width: '11%' }}>SLR No</Th><Th colSpan={3} style={sans}>Depth Guage</Th><Th colSpan={2} style={sans}>Width Guage</Th><Th style={sans}>Sleeper</Th>
                            <Th colSpan={2} style={sans}>Camber at Rail Seat</Th><Th colSpan={2} style={sans}>Wind Guage</Th><Th style={sans}>Position of</Th><Th rowSpan={2} style={sans}>Remarks</Th>
                        </tr>
                        <tr>
                            <Th style={sans}>End</Th><Th style={sans}>Rail Seat</Th><Th style={sans}>Center</Th><Th style={sans}>Top</Th><Th style={sans}>Bottom</Th><Th style={sans}>Length</Th>
                            <Th style={sans}>PRK Side</Th><Th style={sans}>RT Side</Th><Th style={sans}>PRK Side</Th><Th style={sans}>RT Side</Th><Th style={sans}>HTS Wires</Th>
                        </tr>
                    </>
                )}
                {groups.map((g) => g.sleepers.map((s, k) => {
                    const lead = k === 0 ? (
                        <>
                            <Td rowSpan={g.sleepers.length} style={sans}>{fmtDate(s.date)}</Td><Td rowSpan={g.sleepers.length} style={sans}>{g.batch}</Td>
                            <Td rowSpan={g.sleepers.length} style={sans}>{batchQty(g.batch)}</Td><Td rowSpan={g.sleepers.length} style={sans}>{g.sleepers.length}</Td>
                        </>
                    ) : null;
                    return sej ? (
                        <tr key={`${g.batch}-${s.no}`}>
                            {lead}<Td style={{ ...sans, fontWeight: 700 }}>{s.no}</Td><Td style={sans}>{v(s, 'Depth of Sleeper')}</Td><Td colSpan={2} style={sans}>{v(s, 'Width of Sleeper')}</Td>
                            <Td style={sans}>{v(s, 'Length of Sleeper')}</Td><Td style={sans}>{v(s, 'Wind Gauge')}</Td><Td style={sans}>{v(s, 'Position of HTS Wires')}</Td>
                            <Td style={{ ...sans, textAlign: 'left' }}>{[remarkOf(s), s.vals['Camber Check'] && !isOk(s.vals['Camber Check']) ? `Camber: ${s.vals['Camber Check']}` : ''].filter(Boolean).join('; ') || ' '}</Td>
                        </tr>
                    ) : (
                        <tr key={`${g.batch}-${s.no}`}>
                            {lead}<Td style={{ ...sans, fontWeight: 700 }}>{s.no}</Td><Td colSpan={3} style={sans}>{v(s, 'Depth of Sleeper')}</Td><Td colSpan={2} style={sans}>{v(s, 'Width of Sleeper')}</Td>
                            <Td style={sans}>{v(s, 'Length of Sleeper')}</Td><Td colSpan={2} style={sans}>{v(s, 'Camber Check')}</Td><Td colSpan={2} style={sans}>{v(s, 'Wind Gauge')}</Td>
                            <Td style={sans}>{v(s, 'Position of HTS Wires')}</Td><Td style={{ ...sans, textAlign: 'left' }}>{remarkOf(s) || ' '}</Td>
                        </tr>
                    );
                }))}
                {fill(30 - used).map((k) => <tr key={`f${k}`} style={{ height: 15 }}>{fill(cols).map((c) => <Td key={c} style={sans}>{' '}</Td>)}</tr>)}
            </T>
        </AnnexureSheet>
    );
};

/* ---------- Annexure-3: visual (100%), FTC (100%) & critical dimensions (10%) ---------- */
const Annexure3 = ({ critical, visual, batchQty, drg, sej }) => {
    const groups = useMemo(() => {
        const crit = groupSleepers(critical);
        const vis = groupSleepers(visual);
        const visBy = new Map();
        vis.forEach((g) => g.sleepers.forEach((s) => visBy.set(`${g.batch}|${s.no}`, s)));
        // Critical-sample sleepers, plus every sleeper rejected in visual / FTC
        const map = new Map(crit.map((g) => [g.batch, { ...g, sleepers: [...g.sleepers] }]));
        vis.forEach((g) => g.sleepers.filter((s) => up(s.result) === 'REJECTED').forEach((s) => {
            if (!map.has(g.batch)) map.set(g.batch, { batch: g.batch, cast: g.cast, sleepers: [] });
            const m = map.get(g.batch);
            if (!m.sleepers.some((x) => x.no === s.no)) m.sleepers.push({ ...s, vals: {}, visualOnly: true });
        }));
        return { list: [...map.values()], visBy, sample: (b) => (crit.find((g) => g.batch === b)?.sleepers.length ?? 0) };
    }, [critical, visual]);
    const cols = sej ? 10 : 16;
    const used = groups.list.reduce((a, g) => a + g.sleepers.length, 0);
    const two = (s, name) => (s.visualOnly ? '' : mark(s.vals[name]));
    return (
        <AnnexureSheet page={sej ? 11 : 13} landscape sign>
            <Title>DIMENSION REPORT{sej ? ' (Annexure-3)' : ''}</Title>
            <T style={{ margin: 0 }}>
                <Banner cols={cols}>VISUAL(100%), FTC (100%){sej ? '' : ', DISTANCE B/W OUTER MOST INSERTS (100%)'} &amp; CRITICAL DIMENSION (10% of Offered Qty) OF PSC SLEEPERS(DRG NO:{drg || '____'}) CHECKED DURING FINAL INSPECTION</Banner>
                {sej ? (
                    <>
                        <tr>
                            <Th rowSpan={2} style={sans}>Date</Th><Th rowSpan={2} style={sans}>Batch No</Th><Th rowSpan={2} style={sans}>Batch Qty</Th><Th rowSpan={2} style={sans}>No. of<br />Sample</Th>
                            <Th rowSpan={2} style={{ ...sans, width: '16%' }}>SLR No</Th><Th colSpan={2} style={sans}>Dowel Position Guage</Th><Th rowSpan={2} style={sans}>Visual</Th><Th rowSpan={2} style={sans}>FTC</Th><Th rowSpan={2} style={sans}>Remarks</Th>
                        </tr>
                        <tr><Th style={sans}>PRK Side</Th><Th style={sans}>RT Side</Th></tr>
                    </>
                ) : (
                    <>
                        <tr>
                            <Th rowSpan={2} style={sans}>Date</Th><Th rowSpan={2} style={sans}>Batch No</Th><Th rowSpan={2} style={sans}>Batch Qty</Th><Th rowSpan={2} style={sans}>No. of<br />Sample</Th>
                            <Th rowSpan={2} style={{ ...sans, width: '12%' }}>SLR No</Th><Th colSpan={2} style={sans}>Toe Gap</Th><Th colSpan={2} style={sans}>Distance b/w</Th><Th colSpan={2} style={sans}>Slope at Rail Seat</Th>
                            <Th rowSpan={2} style={sans}>Visual</Th><Th rowSpan={2} style={sans}>FTC</Th><Th rowSpan={2} style={sans}>Distance b/w<br />outer Insterts</Th><Th rowSpan={2} style={sans}>Remarks</Th>
                        </tr>
                        <tr>{fill(3).map((k) => <React.Fragment key={k}><Th style={sans}>PRK Side</Th><Th style={sans}>RT Side</Th></React.Fragment>)}</tr>
                    </>
                )}
                {groups.list.map((g) => g.sleepers.map((s, k) => {
                    const vs = groups.visBy.get(`${g.batch}|${s.no}`);
                    const visual = vs ? mark(vs.vals['Visual Checking']) : '';
                    const ftc = vs ? mark(vs.vals['FTC Checking']) : '';
                    const remark = [remarkOf(s), vs && up(vs.result) === 'REJECTED' && vs !== s ? vs.reason : '', !s.visualOnly && s.vals['Position of HTS Wires'] && !isOk(s.vals['Position of HTS Wires']) ? `HTS position: ${s.vals['Position of HTS Wires']}` : '']
                        .filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join('; ');
                    const lead = k === 0 ? (
                        <>
                            <Td rowSpan={g.sleepers.length} style={sans}>{fmtDate(s.date)}</Td><Td rowSpan={g.sleepers.length} style={sans}>{g.batch}</Td>
                            <Td rowSpan={g.sleepers.length} style={sans}>{batchQty(g.batch)}</Td><Td rowSpan={g.sleepers.length} style={sans}>{groups.sample(g.batch)}</Td>
                        </>
                    ) : null;
                    return sej ? (
                        <tr key={`${g.batch}-${s.no}`}>
                            {lead}<Td style={{ ...sans, fontWeight: 700 }}>{s.no}</Td><Td colSpan={2} style={sans}>{two(s, 'Toe Gap')}</Td>
                            <Td style={sans}>{visual}</Td><Td style={sans}>{ftc}</Td><Td style={{ ...sans, textAlign: 'left' }}>{remark || ' '}</Td>
                        </tr>
                    ) : (
                        <tr key={`${g.batch}-${s.no}`}>
                            {lead}<Td style={{ ...sans, fontWeight: 700 }}>{s.no}</Td><Td colSpan={2} style={sans}>{two(s, 'Toe Gap')}</Td><Td colSpan={2} style={sans}>{two(s, 'Distance Between Inserts')}</Td>
                            <Td colSpan={2} style={sans}>{two(s, 'Slope Gauge')}</Td><Td style={sans}>{visual}</Td><Td style={sans}>{ftc}</Td><Td style={sans}>{' '}</Td>
                            <Td style={{ ...sans, textAlign: 'left' }}>{remark || ' '}</Td>
                        </tr>
                    );
                }))}
                {fill(20 - used).map((k) => <tr key={`f${k}`} style={{ height: 18 }}>{fill(cols).map((c) => <Td key={c} style={sans}>{' '}</Td>)}</tr>)}
            </T>
        </AnnexureSheet>
    );
};

/* ---------- Annexure-4: steam cube (page 16) ---------- */
const SteamPage = ({ t, i, n }) => {
    const cubes = [...(t?.cubes || [])];
    while (cubes.length < 8) cubes.push(null);
    const it = { fontStyle: 'italic', fontFamily: SANS, fontSize: 14 };
    return (
        <AnnexureSheet page={16} landscape>
            <div style={{ textAlign: 'right', fontSize: 13 }}>Name &amp; signature of IE</div>
            <Title>STEAM CUBE, WATER CUBE TEST, SBT, MR &amp; MF TEST (Annexure-4)</Title>
            {t && n > 1 && <RecordTag>Record {i + 1} of {n}</RecordTag>}
            {!t && <NoData text="No steam cube test recorded for the offered batches." />}
            <div style={{ display: 'flex', ...it }}>
                <span style={{ width: '30%' }}>Batch no: <b style={{ fontStyle: 'normal' }}>{t?.batch_no || ''}</b></span>
                <span style={{ width: '40%' }}>Date of Casting: <b style={{ fontStyle: 'normal' }}>{t ? fmtDate(t.date_of_casting) : ''}</b></span>
                <span>Shift: <b style={{ fontStyle: 'normal' }}>{t?.shift || ''}</b></span>
            </div>
            <T style={{ margin: 0 }}>
                <tr style={{ height: 40 }}><Td style={{ ...sans, textAlign: 'left', width: '9%' }}>Steam Chamber No.</Td><Td colSpan={2} style={sans}>{t?.chamber_no || ' '}</Td>{fill(7).map((k) => <Td key={k} colSpan={2} style={sans}>{' '}</Td>)}</tr>
                {fill(3).map((r) => (
                    <tr key={r}>
                        {r === 0 && <Td rowSpan={3} style={{ ...sans, verticalAlign: 'top' }}>Bench No.</Td>}
                        {fill(16).map((c) => <Td key={c} style={sans}>{r === 0 && c === 0 ? (t?.sample_id || ' ') : ' '}</Td>)}
                    </tr>
                ))}
                <tr style={{ height: 26 }}><Td style={{ ...sans, textAlign: 'left' }}>Time of L.B.C</Td><Td colSpan={2} style={sans}>{t?.lbc_time || ' '}</Td>{fill(7).map((k) => <Td key={k} colSpan={2} style={sans}>{' '}</Td>)}</tr>
            </T>
            <div style={{ fontFamily: SANS, fontSize: 12, margin: '12px 0 4px' }}>RELEASE CUBE STRENGTH (STEAM CURED) <span style={{ fontSize: 9 }}>to be tested by Lab in-charge and Railway Supervisor</span></div>
            <T style={{ margin: 0 }}>
                <tr style={{ height: 40 }}>
                    {['Cube No.', 'Date of Testing', 'Time     (in Hrs.)', <>Age<br />(in Hrs.)</>, <>Weight<br />(in Kgs)</>, <>Load<br />(in KN)</>, <>N/mm<sup>2</sup></>, 'Remarks'].map((h, k) => <Th key={k} style={{ ...sans, textAlign: 'left' }}>{h}</Th>)}
                </tr>
                {cubes.map((c, k) => (
                    <tr key={k}>
                        <Td style={sans}>{c?.cube_no}</Td><Td style={sans}>{c ? fmtDate(c.date_of_testing) : ''}</Td><Td style={sans}>{c?.time}</Td><Td style={sans}>{c ? num(c.age_hours) : ''}</Td>
                        <Td style={sans}>{c ? num(c.weight_kgs, 3) : ''}</Td><Td style={sans}>{c ? num(c.load_kn) : ''}</Td><Td style={sans}>{c ? num(c.strength) : ''}</Td>
                        {k === 0 ? <Td rowSpan={cubes.length} style={sans}>{t ? <>Avg {num(t.avg_strength)} N/mm²<br /><b>{t.result || ''}</b></> : ' '}</Td> : null}
                    </tr>
                ))}
            </T>
        </AnnexureSheet>
    );
};

/* ---------- Annexure-4 contd.: water cube, flexural strength, SBT (page 17) ---------- */
const WaterPage = ({ t, i, n, mor, mr, ieName }) => {
    const cubes = t?.cubes || [];
    const sample = (s) => {
        const list = cubes.filter((c) => up(c.sample_number).replace(/\s/g, '') === s || up(c.sample_number).endsWith(s.slice(1)));
        return [...list, null, null, null].slice(0, 3);
    };
    const s1 = sample('S1'); const s2 = sample('S2');
    const small = { ...sans, fontSize: 10, textAlign: 'center', fontWeight: 700, background: '#f1f5f9', verticalAlign: 'middle', padding: '4px 5px' };
    const head = { ...sans, fontSize: 11, textAlign: 'center', fontWeight: 700, background: '#f1f5f9', verticalAlign: 'middle', padding: '4px 5px' };
    const section = { fontFamily: SANS, fontSize: 13, fontWeight: 700, letterSpacing: 0.3, lineHeight: 1.4, display: 'block', margin: '18px 0 6px', paddingBottom: 3, borderBottom: '2px solid #000' };
    const sbt = [...mr, null, null, null].slice(0, Math.max(3, mr.length));
    const beams = [...mor, null, null].slice(0, Math.max(2, mor.length));
    const det = (x) => (x?.details || [])[0] || {};
    return (
        <AnnexureSheet page={17} landscape ieName={ieName} sign>
            {t && n > 1 && <RecordTag>Record {i + 1} of {n} · Batch {t.batch_number}</RecordTag>}
            <div style={{ ...section, marginTop: 6 }}>WATER CUBE STRENGTH (WATER CURING){t ? <span style={{ fontSize: 11, fontWeight: 400, marginLeft: 16 }}>Batch {t.batch_number} · Cast {fmtDate(t.casting_date)} · fck {t.fck_target ?? '-'}</span> : null}</div>
            <T style={{ margin: 0 }}>
                <tr>
                    <Th style={small}>Sample No</Th><Th style={small}>Cube No.</Th><Th style={small}>Date of<br />Testing</Th><Th style={small}>Time<br />(in Hrs.)</Th>
                    <Th style={small}>Age<br />(in days)</Th><Th style={small}>Weight<br />(in Kgs)</Th><Th style={small}>Load<br />(in KN)</Th><Th style={small}>Strength<br />(N/mm²)</Th>
                    <Th style={small}>Test Result (Average<br />of the strength of Three<br />Cubes (N/mm²)</Th>
                    <Th style={small}>Mean of two test results of<br />two samples X &gt; fck<br />(N/mm²)<br />X = (S1+S2)/2</Th>
                    <Th style={small}>Minimum of two test<br />results of two samples<br />Y &gt; (fck -5) &nbsp;N/mm²</Th>
                    <Th style={{ ...small, padding: 0 }}>
                        <div style={{ padding: '2px 4px' }}>X ≥ (fck + 3)Y ≥ (fck -3)<br />then Test 1 Sleeper</div>
                        <div style={{ borderTop: '1px solid #000', padding: '2px 4px' }}>(fck-3)&gt;Y&gt;(fck-5) then<br />Test 2 Sleepers</div>
                        <div style={{ borderTop: '1px solid #000', padding: '2px 4px' }}>X&lt;fck &amp;/OR Y&lt; (fck-5)<br />Rejected</div>
                    </Th>
                </tr>
                {[['S1', s1, t?.s1_avg], ['S2', s2, t?.s2_avg]].map(([label, list, avg], si) => list.map((c, k) => (
                    <tr key={`${label}${k}`}>
                        {k === 0 && <Td rowSpan={3} style={{ ...small, verticalAlign: 'top' }}>{label}</Td>}
                        <Td style={sans}>{c ? (c.cube_id || c.cube_index) : ''}</Td><Td style={sans}>{c ? fmtDate(c.testing_date) : ''}</Td><Td style={sans}>{' '}</Td>
                        <Td style={sans}>{c ? t?.age_days : ''}</Td><Td style={sans}>{c ? num(c.weight_kg, 3) : ''}</Td><Td style={sans}>{c ? num(c.load_kn) : ''}</Td><Td style={sans}>{c ? num(c.strength_nmm2) : ''}</Td>
                        {k === 0 && <Td rowSpan={3} style={sans}>{t ? num(avg) : ' '}</Td>}
                        {si === 0 && k === 0 && (
                            <>
                                <Td rowSpan={6} style={sans}>{t ? num(t.avg_x) : ' '}</Td><Td rowSpan={6} style={sans}>{t ? num(t.min_y) : ' '}</Td>
                                <Td rowSpan={6} style={sans}>{t ? <><b>{t.final_test_result || ''}</b>{t.mr_samples_required ? <><br />MR samples: {t.mr_samples_required}</> : null}</> : ' '}</Td>
                            </>
                        )}
                    </tr>
                )))}
            </T>

            <div style={section}>FLEXURAL STRENGTH</div>
            <T style={{ margin: 0 }}>
                <tr>{['Beam No.', 'Date of Testing', 'Age ( in days )', 'Load ( in KN )', <>Strength ( in N/mm<sup>2</sup> )</>, 'Remarks'].map((h, k) => <Th key={k} style={head}>{h}</Th>)}</tr>
                {beams.map((b, k) => (
                    <tr key={k}>
                        <Td style={sans}>{b?.sample_identification_number}</Td><Td style={sans}>{b ? fmtDate(b.testing_date) : ''}</Td><Td style={sans}>{' '}</Td>
                        <Td style={sans}>{b ? num(b.load_kn) : ''}</Td><Td style={sans}>{b ? num(b.strength) : ''}</Td><Td style={sans}>{b?.result || b?.remarks}</Td>
                    </tr>
                ))}
            </T>

            <div style={section}>STATIC BENDING TEST</div>
            <T style={{ margin: 0 }}>
                <tr>
                    <Th rowSpan={3} style={head}>Sleeper No.</Th><Th rowSpan={3} style={head}>Date of Testing</Th>
                    <Th colSpan={2} style={head}>CENTRE</Th><Th colSpan={2} style={head}>MR</Th><Th colSpan={2} style={head}>MF</Th>
                    <Th rowSpan={3} style={head}>Remarks</Th>
                </tr>
                <tr>{['Top', 'Bottom', 'I', 'II', 'I', 'II'].map((h, k) => <Th key={k} style={head}>{h}</Th>)}</tr>
                <tr>{fill(6).map((k) => <Th key={k} style={head}>(KN)</Th>)}</tr>
                {sbt.map((x, k) => (
                    <tr key={k}>
                        <Td style={sans}>{x?.sleeper_no}</Td><Td style={sans}>{x ? fmtDate(x.date_of_testing) : ''}</Td>
                        <Td style={sans}>{x ? num(det(x).ct) : ''}</Td><Td style={sans}>{x ? num(det(x).cb) : ''}</Td>
                        <Td style={sans}>{x ? num(det(x).rs1) : ''}</Td><Td style={sans}>{x ? num(det(x).rs2) : ''}</Td>
                        <Td style={sans}>{' '}</Td><Td style={sans}>{' '}</Td><Td style={sans}>{x?.test_result}</Td>
                    </tr>
                ))}
            </T>
        </AnnexureSheet>
    );
};

const SleeperFiAnnexures = ({ annexure, specification, ieName }) => {
    const fi = annexure?.fi || {};
    const dims = fi.dimensions || [];
    const drg = annexure?.call?.sleeper_type;
    const sej = /4149|SEJ|EXPANSION/i.test(String(drg || ''));
    const qty = new Map((annexure?.batches || []).map((b) => [String(b.batch_no), b.total_casted]));
    const batchQty = (b) => num(qty.get(String(b)));
    const steam = fi.steamCube || [];
    const water = fi.waterCube || [];
    const each = (l) => (l.length ? l : [null]);
    return (
        <div className="sleeper-fi-annexures" style={{ background: '#f1f5f9', padding: 12 }}>
            <Annexure1 annexure={annexure} specification={specification} ieName={ieName} />
            <Annexure2 rows={dims.filter((r) => Number(r.module_id) === 3)} batchQty={batchQty} drg={drg} sej={sej} />
            <Annexure3 critical={dims.filter((r) => Number(r.module_id) === 2)} visual={dims.filter((r) => Number(r.module_id) === 1)} batchQty={batchQty} drg={drg} sej={sej} />
            {each(steam).map((t, i) => <SteamPage key={t?.id ?? 's'} t={t} i={i} n={steam.length} />)}
            {each(water).map((t, i) => <WaterPage key={t?.id ?? 'w'} t={t} i={i} n={water.length} mor={i === 0 ? fi.mor || [] : []} mr={i === 0 ? fi.mr || [] : []} ieName={ieName} />)}
        </div>
    );
};

export default SleeperFiAnnexures;
