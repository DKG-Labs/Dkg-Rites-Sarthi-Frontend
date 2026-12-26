import React from 'react';
import { AnnexureSheet, Line, NoData, RecordTag, SANS, T, Td, Th, U } from './sleeperAnnexureParts';
import { fmtDate, num } from './sleeperAnnexureUtils';

/**
 * General Shift raw-material annexures A–H of a Sleeper call, reproduced page by page in the
 * layout of the approved RITES annexure document (pages 1–8 of 17). Each test record found for
 * the call fills one copy of the form; with no record the blank form is printed.
 */

const pad = (rows, n) => [...rows, ...Array(Math.max(0, n - rows.length)).fill(null)];
const each = (list) => (list.length ? list : [null]);
const Tag = ({ t, i, n, ctx }) => (
    t ? (n > 1 ? <RecordTag>Record {i + 1} of {n} · Date of testing {fmtDate(t.test_date ?? t.entry_date)}{t.shift ? ` · Shift ${t.shift}` : ''}</RecordTag> : null)
        : <NoData text={`No record by the plant's IEs between ${fmtDate(ctx?.rmFromDate)} and ${fmtDate(ctx?.lastCastDate)}.`} />
);
const H = ({ children, style }) => <div style={{ textAlign: 'center', fontWeight: 700, fontSize: 15, ...style }}>{children}</div>;
const Std = ({ children }) => <div style={{ textAlign: 'center', fontSize: 12 }}>{children}</div>;

/* ---------- Annexure-A ---------- */
const AnnexureA = ({ list, ctx, ie }) => each(list).map((t, i) => {
    const obs = t?.observations || [];
    const nc = obs.find((o) => Number(o.needle_reading) >= 5 && Number(o.needle_reading) <= 7);
    const pct = nc ? Number(nc.percent_water_added) : null;
    const water = pct !== null && t?.sample_weight ? (pct * Number(t.sample_weight)) / 100 : null;
    const rows = pad(obs, 3);
    return (
        <AnnexureSheet key={t?.id ?? 'a'} page={1} code="Annexure-A" ieName={ie}>
            <Tag t={t} i={i} n={list.length} ctx={ctx} />
            <div style={{ color: '#2f5597', fontFamily: 'Calibri, Arial, sans-serif', fontSize: 15, margin: '10px 0 12px' }}>NORMAL CONSISTENCY OF</div>
            <div style={{ color: '#2f5597', fontFamily: 'Calibri, Arial, sans-serif', fontSize: 15, fontWeight: 700 }}>SPECIAL CEMENT FOR INITIAL AND FINAL SETTING TIME</div>
            <Std>[ IS: 4031( Part-IV ) -1988 ]</Std>
            <Line label="Consignment of Cement" sep=":" value={t?.consignment_no} labelWidth={150} />
            <Line label="Room Temperature" sep=":" value={t?.room_temp} unit="oC" labelWidth={150} />
            <Line label="Weight of Sample taken" value={t?.sample_weight} unit="gms" labelWidth={150} />
            <T>
                <tr>
                    <Th>S.<br />No.</Th><Th>% of<br />Water<br />added</Th><Th>Volume of<br />Water<br />added<br />in ml.</Th><Th>Time<br />of<br />adding<br />water</Th>
                    <Th>Reading<br />Time</Th><Th>Needle reading<br />in mm from<br />bottom of the<br />mould</Th><Th>Normal<br />consistency<br />%<br />(Minimum)</Th><Th style={{ width: '25%' }}>Remarks</Th>
                </tr>
                {rows.map((o, k) => (
                    <tr key={k} style={{ height: 52 }}>
                        <Td style={{ textAlign: 'right' }}>{`${k + 1}.`}</Td><Td>{o?.percent_water_added}</Td><Td>{o?.volume}</Td><Td>{o?.time_of_adding}</Td>
                        <Td>{o?.reading_time}</Td><Td>{o?.needle_reading}</Td><Td>{o && o === nc ? num(pct) : ''}</Td>
                        {k === 0 && <Td rowSpan={rows.length} style={{ textAlign: 'left' }}>Needle reading between 5 to 7 mm from bottom of the mould indicates Normal Consistency.</Td>}
                    </tr>
                ))}
            </T>
            <div style={{ fontSize: 14 }}>∴Normal Consistency = <U v={pct === null ? null : num(pct)} w={200} /> %</div>
            <div style={{ fontSize: 14 }}>Quantity of water to be added for making paste of special cement for determination of initial and final setting time is 85 % of the normal consistency.</div>
            <div style={{ fontSize: 14 }}>∴ Quantity of water to be added = 85 % of <U v={water === null ? null : num(water)} /> ml = <U v={water === null ? null : num(0.85 * water)} w={60} /> ml.</div>
        </AnnexureSheet>
    );
});

/* ---------- Annexure-B ---------- */
const AnnexureB = ({ list, ctx, ie }) => each(list).map((t, i) => {
    const rows = pad(t?.observations || [], 20);
    return (
        <AnnexureSheet key={t?.id ?? 'b'} page={2} code="ANNEXURE-B" ieName={ie}>
            <Tag t={t} i={i} n={list.length} ctx={ctx} />
            <H>INITIAL AND FINAL SETTING OF SPECIAL CEMENT</H>
            <Std>[ IS: 4031 ( Part-V ) -1988 ]</Std>
            <Line label="Consignment of Cement" value={t?.consignment_no} />
            <Line label="Room Temperature" value={t?.room_temp} unit="oC" />
            <Line label="Weight of sample taken" value={t?.weight} unit="gms" />
            <div style={{ height: 14 }} />
            <Line label="Normal consistency" value={t?.normal_consistency} unit="%" />
            <Line label="Quantity of water added" value={t?.water_added} unit="ml" />
            <Line label="Time of adding water" value={t?.time_of_adding_water} unit="minutes" />
            <Line label="Mould ready for needling at" value={t?.mould_ready_at} />
            <T>
                <tr>
                    <Th style={{ textAlign: 'left' }}>S.<br />No.</Th><Th style={{ textAlign: 'left' }}>Reading Time<br />at</Th>
                    <Th style={{ textAlign: 'left' }}>Reading of needle from bottom<br />of the mould in mm</Th><Th style={{ textAlign: 'left' }}>Spot of needle for final<br />setting time</Th>
                    <Th style={{ textAlign: 'left', width: '25%' }}>Remarks</Th>
                </tr>
                {rows.map((o, k) => (
                    <tr key={k}>
                        <Td style={{ textAlign: 'left' }}>{k + 1}</Td><Td>{o?.reading_time}</Td><Td>{o?.needle_penetration}</Td><Td>{o?.final_spot}</Td>
                        {k === 0 && (
                            <Td rowSpan={rows.length} style={{ textAlign: 'left', fontSize: 14, lineHeight: 1.6 }}>
                                <div>Initial Setting Time</div><div>is <U v={t?.initial_setting_time} w={70} /> minutes.</div>
                                <div style={{ marginBottom: 18 }}>Specified 120 mins preferably but not more than 150 mins</div>
                                <div>Final Setting Time</div><div>is <U v={t?.final_setting_time} w={70} /> minutes.</div>
                                <div>&gt; 600 minutes &nbsp; OK</div><div>&lt; 600 minutes &nbsp; NOT OK</div>
                            </Td>
                        )}
                    </tr>
                ))}
            </T>
            <div style={{ fontSize: 12 }}>Initial Setting Time &nbsp;&nbsp;= <U v={t?.initial_setting_time} w={60} /> minutes</div>
            <div style={{ fontSize: 12 }}>Final Setting Time &nbsp;&nbsp;&nbsp;= <U v={t?.final_setting_time} w={60} /> minutes</div>
        </AnnexureSheet>
    );
});

/* ---------- Annexure-C ---------- */
const AnnexureC = ({ list, ctx, ie }) => each(list).map((t, i) => {
    const rows = pad(t?.cubes || [], 4);
    const P = t?.normal_consistency;
    const water = P !== undefined && P !== null && P !== '' ? ((Number(P) + 3) / 4) * 8 : null;
    return (
        <AnnexureSheet key={t?.id ?? 'c'} page={3} code="ANNEXURE-C" ieName={ie}>
            <Tag t={t} i={i} n={list.length} ctx={ctx} />
            <H>7 DAYS COMPRESSIVE STRENGTH OF<br />CEMENT MORTAR CUBES WITH STANDARD SAND</H>
            <Std>[ IS: 4031( Part - 6 ) -1988 ]</Std>
            <H style={{ fontSize: 13 }}>&amp;</H>
            <H><span>SOUNDNESS OF CEMENT</span> <span style={{ fontWeight: 400 }}>[IS: 4031 (Part-3)-1988]</span></H>
            <H>A: 7 Days Compressive Strength of Cement Mortar Cubes with Standard Cement</H>
            <div style={{ fontSize: 12 }}>
                <div>Consignment of Cement : <U v={t?.consignment_no} w={240} /></div>
                <div>Room Temperature &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: <U v={t?.room_temp} w={240} />oC</div>
            </div>
            <div style={{ fontSize: 14, marginTop: 10, lineHeight: 1.5 }}>
                <div>Normal Consistency (P) &nbsp;&nbsp;&nbsp;: <U v={P} w={130} /> % (See Normal Consistency test)</div>
                <div style={{ paddingLeft: 30 }}>(i) &nbsp;&nbsp;Standard sand &nbsp;&nbsp;= 600 gms.</div>
                <div style={{ paddingLeft: 62 }}>(3 parts, one part of each grade)</div>
                <div style={{ paddingLeft: 30 }}>(ii) &nbsp;Cement 1 part &nbsp;&nbsp;= <U v={null} w={150} /> 200 gms.</div>
                <div style={{ paddingLeft: 62 }}>Total &nbsp;&nbsp;&nbsp;&nbsp;= <U v={null} w={150} /> 800 gms.</div>
                <div>∴ Water required for the preparation of mortar cubes in ml.</div>
                <div style={{ paddingLeft: 210 }}>= ( <u>P</u> + 3) x total weight of sample<br /><span style={{ paddingLeft: 26 }}>4</span></div>
                <div style={{ paddingLeft: 210 }}>= ( <u>P</u> + 3) x 800<br /><span style={{ paddingLeft: 26 }}>4</span></div>
                <div style={{ paddingLeft: 210 }}>= <U v={t?.water_required ?? (water === null ? null : num(water))} w={150} /> ml</div>
            </div>
            <T>
                <tr>
                    <Th rowSpan={2}>S.<br />No.</Th><Th colSpan={2}>Mortar cube casting</Th><Th colSpan={2}>Mortar cube testing</Th>
                    <Th rowSpan={2}>Load<br />In KN</Th><Th rowSpan={2}>Strength in<br />N/mm²</Th><Th rowSpan={2}>Minimum<br />Strength in<br />N/mm²</Th><Th rowSpan={2}>Remarks</Th>
                </tr>
                <tr><Th>Date</Th><Th>Time</Th><Th>Date</Th><Th>Time</Th></tr>
                {rows.map((c, k) => (
                    <tr key={k}>
                        <Td>{k + 1}</Td><Td>{c ? fmtDate(c.cast_date) : ''}</Td><Td>{c?.cast_time}</Td><Td>{c ? fmtDate(c.test_date) : ''}</Td><Td>{c?.test_time}</Td>
                        <Td>{c ? num(c.load_kn) : ''}</Td><Td>{c ? num(c.strength_nmm2) : ''}</Td><Td>{k === 0 ? t?.min_strength : ''}</Td>
                        {k === 0 && <Td rowSpan={rows.length} style={{ textAlign: 'left' }}>&lt;37.5 N/mm² NOT OK<br />&gt; 37.5 N/mm² OK.{t?.cube_result ? <><br /><b>{t.cube_result}</b></> : null}</Td>}
                    </tr>
                ))}
            </T>
            <div style={{ fontWeight: 700, fontSize: 14, marginTop: 14 }}>B: Soundness of cement</div>
            <div style={{ fontSize: 12 }}>Expansion of Le Chatelier apparatus needles:<U v={t?.soundness} w={80} /> (not more than 5 mm){t?.soundness_result ? <b> — {t.soundness_result}</b> : null}</div>
        </AnnexureSheet>
    );
});

/* ---------- Annexure-D ---------- */
const AnnexureD = ({ list, ctx, ie }) => each(list).map((t, i) => {
    const times = t ? [t.sample_time1, t.sample_time2, t.sample_time3] : [null, null, null];
    const ok = t?.specific_surface_fm ? (Number(t.specific_surface_fm) > 3700 ? 'OK' : 'NOT OK') : null;
    return (
        <AnnexureSheet key={t?.id ?? 'd'} page={4} code="ANNEXURE-D" ieName={ie}>
            <Tag t={t} i={i} n={list.length} ctx={ctx} />
            <div style={{ textAlign: 'center', fontFamily: SANS, fontWeight: 700, fontSize: 12.5 }}>SPECIFIC SURFACE OF SPECIAL CEMENT<br />WITH THE HELP OF BLAINE&apos;S AIR PERMEABILITY APPARATUS</div>
            <div style={{ textAlign: 'center', fontSize: 12, margin: '10px 0 4px' }}>[ IS: 4031 ( Part-II ) -1988 ]</div>
            <Line label="Consignment of Cement" value={t?.consignment_no} />
            <Line label="Room Temperature" value={t?.room_temp} unit="0C" />
            <Line label="Weight of Sample taken" value={t?.weight} unit="gms." />
            <Line label="Liquid falling time of standard cement (Ts)" value={t?.standard_time_ts} unit="Seconds" labelWidth={290} />
            <Line label="Specific surface of the standard cement (Fs)" value={t?.standard_surface_fs} unit="cm² /gm" labelWidth={290} />
            <T>
                <tr><Th style={{ width: '10%' }}>S. No.</Th><Th style={{ width: '32%' }}>Liquid falling time of sample<br />cement</Th><Th style={{ width: '18%' }}>Average Time<br />(T)</Th><Th>Remarks</Th></tr>
                {times.map((v, k) => (
                    <tr key={k} style={{ height: 36 }}>
                        <Td style={{ fontSize: 15 }}>{`${k + 1}.`}</Td><Td>{v}</Td>
                        {k === 0 && <><Td rowSpan={3}>{t ? num(t.avg_time) : ''}</Td><Td rowSpan={3}>{t?.result}</Td></>}
                    </tr>
                ))}
            </T>
            <div style={{ fontSize: 12, marginTop: 14 }}>Specific Surface of sample Cement (Fm) &nbsp;&nbsp;= &nbsp;Fs x √( T / Ts ) &nbsp;cm²/ gm</div>
            <div style={{ fontSize: 12, paddingLeft: 228, marginTop: 8 }}>= <U v={t ? num(t.specific_surface_fm) : null} w={110} /> cm²/gm</div>
            <div style={{ fontSize: 12, paddingLeft: 50 }}>∴ Specific Surface &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;= <U v={t ? num(t.specific_surface_fm) : null} w={220} /> cm²/gm</div>
            <div style={{ fontSize: 12 }}>&gt; 3700 cm²/ gm. OK &nbsp; / &lt; 3700 cm²/ gm. NOT OK{ok ? <b> — {ok}</b> : null}</div>
        </AnnexureSheet>
    );
});

/* ---------- Annexure-E ---------- */
const MOIST_ROWS = [
    ['A.', 'Wt. of wet Sample', 'Gms.', 'wt_wet_sample'],
    ['B.', 'Wt. of dried Sample', 'Gms', 'wt_dried_sample'],
    ['C.', 'Wt. of Moisture Sample (A - B)', '%', 'wt_moisture_sample'],
    ['D.', <>Moisture<br />= C x 100/B</>, '%', 'moisture_percent'],
    ['E.', 'Absorption', '%', 'absorption_percent'],
    ['F.', <>Free Moisture<br />= (D - E)</>, '%', 'free_moisture_percent'],
    ['G.', 'Batch wt. (Dry)', 'Kgs.', 'batch_wt_dry'],
    ['H.', <>Free Moisture<br />= G x F/100</>, 'Kgs.', 'free_moisture_kg'],
    ['', <>Adjusted wt.<br />= (G + H)</>, 'Kgs.', 'adjusted_weight'],
    ['', 'Wt. Adopted', 'Kgs.', 'adopted_weight'],
];
const AnnexureE = ({ list, ctx, ie }) => each(list).map((t, i) => {
    const sec = (type) => (t?.sections || []).find((s) => String(s.section_type || '').toUpperCase() === type) || {};
    const ca1 = sec('CA1'); const ca2 = sec('CA2'); const fa = sec('FA');
    const sans = { fontFamily: SANS, fontSize: 12 };
    return (
        <AnnexureSheet key={t?.id ?? 'e'} page={5} code={<span style={{ fontFamily: SANS }}>ANNEXURE-E</span>} ieName={ie}>
            {t ? (list.length > 1 && <RecordTag>Record {i + 1} of {list.length}{t.batch_no ? ` · Batch ${t.batch_no}` : ''}{t.entry_time ? ` · ${t.entry_time}` : ''}</RecordTag>)
                : <NoData text={`No moisture analysis for the casting days ${fmtDate(ctx?.firstCastDate)} – ${fmtDate(ctx?.lastCastDate)}.`} />}
            <div style={{ textAlign: 'center', fontFamily: SANS, fontWeight: 700, fontSize: 14, marginTop: 10 }}>MOISTURE ANALYSIS</div>
            <div style={{ textAlign: 'center', fontFamily: SANS, fontSize: 11 }}>[ IS: 383-1970 ]</div>
            <div style={{ display: 'flex', fontFamily: SANS, fontWeight: 700, fontSize: 12 }}>
                <span style={{ width: 170 }}>Date <span style={{ fontWeight: 400 }}>{t ? fmtDate(t.entry_date) : ''}</span></span>
                <span>Shift <span style={{ fontWeight: 400 }}>{t?.shift || ''}</span></span>
            </div>
            <T style={{ margin: 0 }}>
                <tr>
                    <Th style={sans}>S.<br />No.</Th><Th style={sans}>Description</Th><Th style={sans}>Units</Th>
                    <Th style={sans}>CA₁</Th><Th style={sans}>CA₂</Th><Th style={sans}>FA</Th><Th style={{ ...sans, width: '38%' }}>Remarks</Th>
                </tr>
                {MOIST_ROWS.map(([n, d, u, k], r) => (
                    <tr key={r} style={{ height: 34 }}>
                        <Td style={sans}>{n || ' '}</Td><Td style={{ ...sans, textAlign: 'left' }}>{d}</Td><Td style={sans}>{u}</Td>
                        <Td style={sans}>{t ? num(ca1[k]) : ''}</Td><Td style={sans}>{t ? num(ca2[k]) : ''}</Td><Td style={sans}>{t ? num(fa[k]) : ''}</Td>
                        {r === 0 && <Td rowSpan={MOIST_ROWS.length} style={{ ...sans, textAlign: 'left', verticalAlign: 'top' }}>{t?.approved_mix_design ? `Mix design: ${t.approved_mix_design}` : ' '}{t?.batch_no ? <><br />Batch No.: {t.batch_no}</> : null}</Td>}
                    </tr>
                ))}
            </T>
            <div style={{ fontFamily: SANS, fontSize: 14, marginTop: 14 }}>W/C Ratio &nbsp;&nbsp;&nbsp;= {t ? num(t.wc_ratio, 3) : ''}</div>
            <div style={{ fontFamily: SANS, fontSize: 14 }}>A/C Ratio &nbsp;&nbsp;&nbsp;&nbsp;= {t ? num(t.ac_ratio, 3) : ''}</div>
            <div style={{ fontFamily: SANS, fontSize: 12 }}>If aggregates are wet, absorption is to be deducted. Similarly if aggregates are dry, absorption is to be added.</div>
        </AnnexureSheet>
    );
});

/* ---------- Annexure-F ---------- */
const FLAKY_SIZES = { 20: [['20', '16'], ['16', '12.5'], ['12.5', '10']], 10: [['12.5', '10'], ['10', '6.3']] };
const sameSize = (a, b) => Number(a) === Number(b);
const FlakyTable = ({ size, t }) => {
    const rows = (t?.rows || []).filter((r) => String(r.category || '').toUpperCase().includes(String(size)));
    const find = (p, r) => rows.find((x) => sameSize(x.passing_size, p) && sameSize(x.retained_size, r));
    const tot = (k) => (rows.length ? num(rows.reduce((a, x) => a + (Number(x[k]) || 0), 0)) : '');
    const idx = size === 20 ? (t?.combined_index_20mm ?? t?.combined_index20mm) : (t?.combined_index_10mm ?? t?.combined_index10mm);
    const res = size === 20 ? (t?.result_20mm ?? t?.result20mm) : (t?.result_10mm ?? t?.result10mm);
    const sans = { fontFamily: SANS, fontSize: 11 };
    return (
        <>
            <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 11.5, marginTop: 14 }}>COMBINED FLAKINESS AND ELONGATION INDEX OF {size} MM AGGREGATE<br />IS:383.2016[CL:5.3]&amp;IS:2386(P1):1970</div>
            <T style={{ margin: 0 }}>
                <tr style={{ verticalAlign: 'top' }}>
                    <Th style={sans}>Passing<br />through IS<br />sieve(mm)</Th><Th style={sans}>Retained on I.S.<br />sieve in (mm)</Th>
                    <Th style={sans}>Weight of<br />sample (at least<br />200 nos. (gm)<br />[A]</Th><Th style={sans}>Wt of<br />passed<br />material<br />on<br />Thickness gauge<br />[B]</Th>
                    <Th style={sans}>Wt of Retained<br />material on<br />Thickness gauge [C]<br />= A-B</Th><Th style={sans}>Wt of Retained<br />material on<br />Length gauge [D]</Th>
                </tr>
                {FLAKY_SIZES[size].map(([p, r]) => {
                    const x = find(p, r);
                    return (
                        <tr key={p}>
                            <Td style={sans}>{p}</Td><Td style={sans}>{r}</Td><Td style={sans}>{x ? num(x.weight_samplea) : ''}</Td><Td style={sans}>{x ? num(x.weight_passedb) : ''}</Td>
                            <Td style={sans}>{x ? num(x.weight_retainedc) : ''}</Td><Td style={sans}>{x ? num(x.weight_retained_lengthd) : ''}</Td>
                        </tr>
                    );
                })}
                <tr>
                    <Td style={sans}>{' '}</Td><Td style={sans}>Total Weight</Td><Td style={sans}>{tot('weight_samplea')}</Td><Td style={sans}>{tot('weight_passedb')}</Td>
                    <Td style={sans}>{tot('weight_retainedc')}</Td><Td style={sans}>{tot('weight_retained_lengthd')}</Td>
                </tr>
                <tr><Td colSpan={6} style={sans}>Combined FLAKINESS AND ELONGATION = [{'{B/A}+{D/C}'}]*100%{idx !== undefined && idx !== null ? <b> = {num(idx)} %</b> : null}</Td></tr>
                <tr><Td colSpan={3} style={sans}>{res || ' '}</Td><Td colSpan={3} style={{ ...sans, fontWeight: 700, fontSize: 14 }}>&lt;40%, Hence ok</Td></tr>
            </T>
        </>
    );
};
const AggValues = ({ label, rows }) => (rows.length === 0 ? null : (
    <div style={{ fontFamily: SANS, fontSize: 11, marginTop: 4 }}>
        {label}: {rows.map((t) => `${fmtDate(t.test_date)} — Crushing ${num(t.crushing_value)}%, Impact ${num(t.impact_value)}%, Abrasion ${num(t.abrasion_value)}%`).join('; ')}
    </div>
));
const AnnexureF = ({ list, agg10, agg20, ctx, ie }) => each(list).map((t, i) => (
    <AnnexureSheet key={t?.id ?? 'f'} page={6} code="ANNEXURE-F" ieName={ie}>
        <Tag t={t} i={i} n={list.length} ctx={ctx} />
        <FlakyTable size={20} t={t} />
        <FlakyTable size={10} t={t} />
        <div style={{ fontFamily: SANS, fontSize: 11, marginTop: 14, lineHeight: 1.35 }}>
            <div><b>A: DETERMINATION OF CRUSHING VALUE [</b> IS: 2386 (Part-IV) -1970]</div>
            <div>Aggregate crushing value= (B/A) x100</div>
            <div style={{ paddingLeft: 40 }}>Where, B= Weight of fraction passing appropriate sieve,<br />A= Weight of surface dry sample, when carried out as per provision of para: 2.4 IS:2386(Pt. IV)</div>
            <div style={{ marginTop: 8 }}><b>B: DETERMINATION OF IMPACT VALUE [</b> IS: 2386 ( Part-IV ) -1970 ]</div>
            <div>Aggregate crushing value= (B/A) x100</div>
            <div style={{ paddingLeft: 40 }}>Where, B= Weight of fraction passing 2.36mm IS sieve,<br />A= Weight of oven dry sample, when carried out as per provision of para: 4.4 IS:2386(Pt. IV)</div>
            <div style={{ marginTop: 8 }}><b>C: DETERMINATION OF ABRASION VALUE [</b> IS: 2386 ( Part-IV ) -1970 ]</div>
            <div>Aggregate crushing value= (B/A) x100</div>
            <div style={{ paddingLeft: 40 }}>Where, B= Weight of fraction passing 1.7mm IS sieve,<br />A= Weight of oven dry sample, when carried out as per provision of para: 5.2 of IS:2386(Pt. IV)</div>
        </div>
        {i === 0 && <><AggValues label="20 mm aggregate" rows={agg20} /><AggValues label="10 mm aggregate" rows={agg10} /></>}
    </AnnexureSheet>
));

/* ---------- Annexure-H ---------- */
const AnnexureH = ({ list, ctx, ie }) => each(list).map((t, i) => {
    const rows = pad(t?.readings || [], 14);
    const sans = { fontFamily: SANS, fontSize: 10.5 };
    const hd = { ...sans, fontWeight: 700 };
    return (
        <AnnexureSheet key={t?.id ?? 'h'} page={7} code={<span style={{ fontFamily: SANS }}>Annexure-H</span>} ieName={ie}>
            <Tag t={t} i={i} n={list.length} ctx={ctx} />
            <div style={{ fontFamily: SANS, fontSize: 14, margin: '14px 0 0 12px', lineHeight: 1.35 }}>
                <div>Description: SGCI insert to RDSO/T-6901&amp; specification IRS/T-46 (1996)</div>
                <div style={{ display: 'flex' }}><span style={{ width: 300 }}>SGCI &nbsp;Supplier: <b>{t?.supplier || ''}</b></span><span>RDSO Approval of supplier valid up to <U v={null} w={80} /></span></div>
                <div style={{ paddingLeft: 40 }}>Gauge Employed: Gauge and fixtures conforming to <U v={t?.type} w={100} /></div>
            </div>
            <T>
                <tr>
                    <Th rowSpan={2} style={hd}>SL.<br />No.</Th><Th rowSpan={2} style={hd}>Heat<br />No.</Th><Th rowSpan={2} style={hd}>Pattern<br />No.</Th><Th colSpan={3} style={hd}>Jig</Th>
                    <Th rowSpan={2} style={hd}>Length of<br />head</Th><Th rowSpan={2} style={hd}>Thickness<br />of stem</Th><Th rowSpan={2} style={hd}>Hole dia</Th><Th rowSpan={2} style={hd}>Width of<br />head</Th>
                    <Th rowSpan={2} style={hd}>Top<br />radius</Th><Th rowSpan={2} style={hd}>Gating<br />position</Th><Th rowSpan={2} style={hd}>Square<br />gauge</Th><Th rowSpan={2} style={hd}>Wt in<br />Kg.</Th>
                </tr>
                <tr><Th style={hd}>G</Th><Th style={hd}>G1</Th><Th style={hd}>G2</Th></tr>
                {rows.map((r, k) => {
                    const dim = r ? (String(r.dimensional_not_ok || '').trim() ? 'NOT OK' : 'OK') : '';
                    return (
                        <tr key={k} style={{ height: 26 }}>
                            <Td style={{ ...sans, textAlign: 'left' }}>{k + 1}</Td><Td style={sans}>{r?.heat_no}</Td><Td style={sans}>{r?.pattern_no}</Td>
                            <Td style={sans}>{dim}</Td><Td style={sans}>{dim}</Td><Td style={sans}>{dim}</Td>
                            <Td style={sans}>{dim}</Td><Td style={sans}>{dim}</Td><Td style={sans}>{dim}</Td><Td style={sans}>{dim}</Td><Td style={sans}>{dim}</Td>
                            <Td style={sans}>{dim}</Td><Td style={sans}>{dim}</Td><Td style={sans}>{r ? num(r.weight, 3) : ''}</Td>
                        </tr>
                    );
                })}
            </T>
            <div style={{ fontFamily: SANS, fontSize: 14, paddingLeft: 50, lineHeight: 1.5 }}>
                <div>No. of Inserts Checked <U v={t?.checked} />. No. of Inserts passed <U v={t?.accepted} />.</div>
                <div>No. of Inserts rejected <U v={t?.rejected} />. Rejection Rate : <b>{t?.rejection_pct !== undefined && t?.rejection_pct !== null ? `${num(t.rejection_pct)} %` : ''}</b></div>
            </div>
        </AnnexureSheet>
    );
});

/* ---------- Annexure-G (landscape) ---------- */
const SIEVES = [['20 mm', '20mm'], ['10 mm', '10mm'], ['4.75 mm', '4.75mm'], ['2.36 mm', '2.36mm'], ['1.18 mm', '1.18mm'], ['600 µ', '0.60mm'], ['300 µ', '0.30mm'], ['150 µ', '0.15mm']];
const normSieve = (s) => String(s || '').toLowerCase().replace(/\s/g, '').replace('0.6mm', '0.60mm').replace('0.3mm', '0.30mm').replace('600µ', '0.60mm').replace('300µ', '0.30mm').replace('150µ', '0.15mm');
const AnnexureG = ({ list, ctx, ie }) => each(list).map((t, i) => {
    const rows = t?.rows || [];
    const at = (sec, sieve) => rows.find((r) => String(r.section_type || '').toUpperCase().replace(/\s/g, '').startsWith(sec) && normSieve(r.sieve_size) === sieve);
    const sans = { fontFamily: SANS, fontSize: 10.5 };
    const mix = [Number(t?.mix_ca1), Number(t?.mix_ca2), Number(t?.mix_fa)];
    return (
        <AnnexureSheet key={t?.id ?? 'g'} page={8} landscape code={<span style={{ fontFamily: SANS }}>ANNEXURE-G</span>} ieName={ie}>
            <Tag t={t} i={i} n={list.length} ctx={ctx} />
            <div style={{ textAlign: 'center', fontFamily: SANS, fontWeight: 700, fontSize: 14 }}>COMBINED GRANULOMETRIC CURVE &nbsp;(M60) <span style={{ fontWeight: 400, fontSize: 12, marginLeft: 20 }}>[ IS: 383-1970 ]</span></div>
            <div style={{ display: 'flex', fontFamily: SANS, fontWeight: 700, fontSize: 12 }}>
                <span style={{ width: '33%' }}>Date <span style={{ fontWeight: 400 }}>{t ? fmtDate(t.test_date) : ''}</span></span>
                <span style={{ width: '33%' }}>Time</span><span>Next Due on</span>
            </div>
            <T style={{ margin: 0 }}>
                <tr>
                    <Th style={sans}>{' '}</Th>
                    <Th colSpan={4} style={{ ...sans, textAlign: 'left' }}>Wt. of CA₁ (20 mm) = {t?.wt_ca1 ?? ''} &nbsp;&nbsp; gms.</Th>
                    <Th colSpan={4} style={{ ...sans, textAlign: 'left' }}>Wt. of CA₂ (10 mm) = {t?.wt_ca2 ?? ''} &nbsp;&nbsp; gms.</Th>
                    <Th colSpan={4} style={{ ...sans, textAlign: 'left' }}>Wt. of FA (Sand) = {t?.wt_fa ?? ''} &nbsp;&nbsp; gms.</Th>
                    <Th colSpan={3} style={sans}>Combined<br />Passing</Th><Th rowSpan={2} style={sans}>Combined<br />Passing %</Th><Th rowSpan={2} style={sans}>Grading<br />Range</Th>
                </tr>
                <tr>
                    <Th style={sans}>Sieve<br />Size</Th>
                    {['CA1', 'CA2', 'FA'].map((s) => (
                        <React.Fragment key={s}>
                            <Th style={sans}>Wt.<br />Retained{s === 'CA1' ? <><br />grams</> : null}</Th><Th style={sans}>Cum.<br />Wt.<br />Retained</Th><Th style={sans}>%<br />retained</Th><Th style={sans}>%<br />Passing</Th>
                        </React.Fragment>
                    ))}
                    <Th style={sans}>CA₁<br />%</Th><Th style={sans}>CA₂<br />%</Th><Th style={sans}>FA<br />%</Th>
                </tr>
                <tr>{['', ...Array.from({ length: 17 }, (_, k) => k + 1)].map((n, k) => <Th key={k} style={sans}>{n === '' ? ' ' : n}</Th>)}</tr>
                {SIEVES.map(([label, key]) => {
                    const cells = ['CA1', 'CA2', 'FA'].map((s) => at(s, key));
                    const comb = cells.map((c, k) => (c && Number.isFinite(mix[k]) && c.pct_passing !== null && c.pct_passing !== undefined ? (Number(c.pct_passing) * mix[k]) / 100 : null));
                    const total = comb.some((x) => x !== null) ? comb.reduce((a, x) => a + (x || 0), 0) : null;
                    return (
                        <tr key={key} style={{ height: 30 }}>
                            <Td style={{ ...sans, textAlign: 'left' }}>{label}</Td>
                            {cells.map((c, k) => (
                                <React.Fragment key={k}>
                                    <Td style={sans}>{c ? num(c.wt_retained) : ''}</Td><Td style={sans}>{c ? num(c.cumm_wt_retained) : ''}</Td>
                                    <Td style={sans}>{c ? num(c.pct_retained) : ''}</Td><Td style={sans}>{c ? num(c.pct_passing) : ''}</Td>
                                </React.Fragment>
                            ))}
                            {comb.map((x, k) => <Td key={`c${k}`} style={sans}>{x === null ? '' : num(x)}</Td>)}
                            <Td style={sans}>{total === null ? '' : num(total)}</Td><Td style={sans}>{' '}</Td>
                        </tr>
                    );
                })}
            </T>
        </AnnexureSheet>
    );
});

const SleeperRmAnnexures = ({ annexure, ieName }) => {
    const rm = annexure?.rm || {};
    const ctx = annexure?.context;
    const L = (k) => (Array.isArray(rm[k]) ? rm[k] : []);
    return (
        <div className="sleeper-rm-annexures" style={{ background: '#f1f5f9', padding: 12 }}>
            <AnnexureA list={L('normalConsistency')} ctx={ctx} ie={ieName} />
            <AnnexureB list={L('settingTime')} ctx={ctx} ie={ieName} />
            <AnnexureC list={L('sevenDayStrength')} ctx={ctx} ie={ieName} />
            <AnnexureD list={L('specificSurface')} ctx={ctx} ie={ieName} />
            <AnnexureE list={L('moisture')} ctx={ctx} ie={ieName} />
            <AnnexureF list={L('flakiness')} agg10={L('aggregate10mm')} agg20={L('aggregate20mm')} ctx={ctx} ie={ieName} />
            <AnnexureH list={L('sgci')} ctx={ctx} ie={ieName} />
            <AnnexureG list={L('granulometric')} ctx={ctx} ie={ieName} />
        </div>
    );
};

export default SleeperRmAnnexures;
