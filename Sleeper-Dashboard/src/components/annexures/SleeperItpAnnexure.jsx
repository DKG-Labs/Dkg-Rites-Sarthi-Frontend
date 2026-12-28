import React from 'react';

/**
 * RITES Inspection & Test Plan – Prestressed Concrete Sleeper to IRS T-39/2021 / T-45/2021
 * (DOC. NO: QA/ER/GEN-51, Issue 01, effective 17.11.2025), reproduced in the layout of the
 * approved Word document. Call fields and observed values are filled from the call.
 */

const TURNOUT_KEYS = ['turnout', 'pnc', 'point', 'crossing', 't-45', 't45', 'irs-t-45', '1 in 12', '1 in 8.5', 'rt-9790', 'rt-4218', 'rt-4865'];
const isTurnoutCall = (call) => {
    const s = `${call?.sleeperType || ''} ${call?.sleeperCategory || ''} ${call?.drawingNo || ''} ${call?.productType || ''} ${call?.product_type || ''}`.toLowerCase();
    return TURNOUT_KEYS.some((k) => s.includes(k));
};

const SERIF = '"Times New Roman", Times, serif';
const SANS = 'Arial, Helvetica, sans-serif';
const RED = '#000';
const BLUE = '#0b3fd6';
const B = '1px solid #000';
const td = { border: B, padding: '3px 5px', verticalAlign: 'top', fontFamily: SERIF, fontSize: '12.5px', color: '#000', lineHeight: 1.3 };
const obsTd = { ...td, color: RED, textAlign: 'center' };
const A = ({ children }) => <span style={{ color: BLUE, textDecoration: 'underline' }}>{children}</span>;
const Red = ({ children }) => <span style={{ color: RED }}>{children}</span>;

const blank = (v) => v === undefined || v === null || String(v).trim() === '' || v === '-';
const val = (...v) => v.find((x) => !blank(x)) ?? '';

const uniq = (arr) => [...new Set(arr.filter((x) => !blank(x)))];
const passFail = (rows, key) => {
    const vals = rows.map((r) => String(r[key] || '').toUpperCase()).filter(Boolean);
    if (vals.length === 0) return null;
    const bad = vals.filter((v) => v.includes('FAIL') || v.includes('REJECT') || v === 'NOT OK').length;
    return `${vals.length} tested, ${vals.length - bad} passed${bad ? `, ${bad} failed` : ''}`;
};

/** Values observed in the call's records, shown in the Observations column. */
const observed = (annexure) => {
    if (!annexure) return {};
    const rm = annexure.rm || {};
    const fi = annexure.fi || {};
    const dims = fi.dimensions || [];
    const results = (m) => {
        const seen = new Map();
        dims.filter((d) => Number(d.module_id) === m).forEach((d) => seen.set(d.result_id, d));
        const list = [...seen.values()];
        const rej = list.filter((d) => String(d.result).toUpperCase() === 'REJECTED');
        return list.length ? `${list.length} checked, ${rej.length} rejected${rej.length ? ` (${rej.map((d) => d.sleeper_no).join(', ')})` : ''}` : null;
    };
    const htsIc = uniq([...(rm.htsWire || []).map((t) => t.rites_ic_number), ...(rm.htsWireReceipts || []).map((t) => t.rites_ic_number)]);
    const sgciIc = uniq([...(rm.sgci || []).map((t) => t.rites_ic), ...(rm.sgciReceipts || []).map((t) => t.rites_ic_number)]);
    // Dimension verdict from the critical (module 2) and non-critical (module 3) checks
    const dimCheck = (m) => {
        const bySleeper = new Map();
        dims.filter((d) => Number(d.module_id) === m).forEach((d) => {
            if (!bySleeper.has(d.result_id)) bySleeper.set(d.result_id, { result: String(d.result || '').toUpperCase(), failed: new Set() });
            const v = String(d.parameter_result ?? '').trim().toUpperCase();
            if (d.parameter_name && v && !['OK', 'PASS', 'PASSED', 'ACCEPTED', 'YES', 'TRUE'].includes(v)) bySleeper.get(d.result_id).failed.add(d.parameter_name);
        });
        const list = [...bySleeper.values()];
        const rejected = list.filter((x) => x.result === 'REJECTED' || x.failed.size > 0);
        return { checked: list.length, rejected: rejected.length, params: [...new Set(rejected.flatMap((x) => [...x.failed]))] };
    };
    const dc = dimCheck(2);
    const dn = dimCheck(3);
    const checked = dc.checked + dn.checked;
    const rejectedCount = dc.rejected + dn.rejected;
    const reasons = [dc.rejected && `Rejected in Critical- ${dc.params.join(', ') || 'critical dimension'}`, dn.rejected && `Rejected in Non-critical- ${dn.params.join(', ') || 'non-critical dimension'}`].filter(Boolean).join(', ');
    const dimVerdict = checked === 0 ? null
        : rejectedCount === 0 ? { kind: 'OK', text: 'Checked with Calibrated Gauges / measuring instrument and found within specified limits.' }
            : rejectedCount < checked ? { kind: 'PARTIAL', text: `Sleeper Dimensions found within specified limits observed in accepted material. Reason for Rejection: ${reasons}.` }
                : { kind: 'NOT_OK', text: `Reason for Rejection: ${reasons}.` };
    const crit = results(2);
    const non = results(3);
    return {
        htsIc: htsIc.join(', '),
        sgciIc: sgciIc.join(', '),
        hts: (rm.htsWire || []).map((t) => t.nominal_weight).filter((x) => !blank(x)).join(', '),
        water: (rm.water || []).map((w) => `pH ${w.ph_value ?? '-'} / TDS ${w.tds_result ?? '-'}`).join('; '),
        steam: passFail(fi.steamCube || [], 'result'),
        dim: [crit && `Critical: ${crit}`, non && `Non-critical: ${non}`].filter(Boolean).join('; '),
        dimVerdict,
        mr: passFail(fi.mr || [], 'test_result'),
        mf: passFail(fi.mf || [], 'mr_result'),
        visual: results(1),
        water28: passFail(fi.waterCube || [], 'final_test_result'),
    };
};

const Live = ({ children }) => (children ? <div style={{ marginTop: 4, color: '#000', fontWeight: 700 }}>{children}</div> : null);

const PageHeader = ({ page, total, turnout }) => (
    <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 14 }}>
        <tbody>
            <tr>
                <td style={{ border: B, width: '21%', padding: '4px 6px', verticalAlign: 'top' }}>
                    <img src="/riteslogo.png" alt="RITES" style={{ height: 34, display: 'block' }} />
                    <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 15 }}>राइट्स लिमिटेड</div>
                    <div style={{ fontFamily: SANS, fontSize: 13 }}>(गुणवत्ता आश्वासन प्रभाग)</div>
                    <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 13 }}>RITES LTD</div>
                    <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 13 }}>(QA DIVISION)</div>
                </td>
                <td style={{ border: B, width: '37%', textAlign: 'center', verticalAlign: 'middle', padding: '4px 6px' }}>
                    <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 14 }}>निरीक्षण एवं जाँच योजना</div>
                    <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 18, textDecoration: 'underline' }}>INSPECTION &amp; TEST PLAN</div>
                    <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 14 }}>PRESTRESSED CONCRETE SLEEPER</div>
                    <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 14 }}>TO IRS {turnout ? 'T-45/2021' : 'T-39/2021'}</div>
                </td>
                <td style={{ border: B, padding: '4px 6px', verticalAlign: 'top', fontFamily: SANS, fontSize: 12, fontWeight: 700, lineHeight: 1.45 }}>
                    <div>दस्तावेज संख्या DOC. NO: QA/ER/GEN-51</div>
                    <div>निर्गत संख्या ISSUE NO: 01</div>
                    <div>पृष्ठ संख्या PAGE NO: {page} of {total}</div>
                    <div>प्रभावी तारीख EFFECTIVE DATE: 17.11.2025</div>
                    <div>द्वारा अनुमोदित APPROVED BY: समूह महाप्रबंधक– GGMI/ER</div>
                </td>
            </tr>
        </tbody>
    </table>
);

const Item = ({ n, hi, en, children }) => (
    <div style={{ display: 'grid', gridTemplateColumns: '34px 1fr', marginBottom: 10, fontFamily: SERIF, fontSize: 15 }}>
        <div>{n}.</div>
        <div>
            <div style={{ fontFamily: SANS }}>{hi}</div>
            <div style={{ display: 'grid', gridTemplateColumns: '175px 1fr' }}>
                <div>{en}</div>
                <div>{children}</div>
            </div>
        </div>
    </div>
);

const SBT_ROWS = [
    ['Check Rail', 50, 60, 250, 480], ['Level Crossing', 65, 60, 230, 370], ['Switch Expansion Joint', 88, 51, 147, 333],
    ['Turnouts', 65, 85, '-', 160], ['Broad Gauge , Bridge Approach & Guard Rail', 60, 52.5, 230, 370], ['22.5T Axle Load', 60, 60, 235, 430],
    ['Wider Base', 68, 60, 280, 535], ['Wider base Curve,BAS,LC,GR.', 68, 60, 280, 535],
];

const CALIBRATION = [
    ['(a)', 'Compression testing machine for concrete', '15cm concrete cube testing machine (2000 KN capacity): Once in 3 Months', 'XI'],
    ['(b)', 'Compression testing machine for cement', 'Cement mortar cube testing machine (500KN capacity): Once in 6 Months', 'XI'],
    ['(c)', 'Static Bending Test', 'Sleeper Static Bend Test machine (1000KN capacity) : Once in 3 Months', 'XI'],
    ['(d)', 'Tensioning jack', 'Pre-tensioning Jacks (500 KN capacity for single Mould bench) & (1000 KN capacity for double mould bench): Once a Month', 'XI'],
    ['(e)', 'load cell', 'Pre-tensioning load cell: Once a Month', 'XI'],
    ['(f)', 'Concrete Beam Testing Machine (100 KN capacity)', 'Concrete Beam Testing Machine (100 KN capacity): Once in 6 months', 'XI'],
    ['(g)', 'Aggregate weight batcher', 'Aggregate weight batcher: Once in a week', 'IX'],
    ['(h)', 'Cement weighing equipment', 'Cement weighing equipment: Once in a week', 'IX'],
    ['(i)', 'Water Meter', 'Water Meter: Once in a week', 'X'],
    ['(j)', 'Admixture dispenser', 'Admixture dispenser: Once in a week', 'IX'],
    ['(k)', 'Master gauges for checking correctness of dimension measuring gauges', 'Master gauges for checking correctness of dimension measuring gauges: Once in 6 months', null],
];

const NOTES = [
    ['i.', 'नमूना चयन IS: 2000-2500Pt-I Single Sampling Plan (Normal) के अनुसार किया जाएगा जब तक कि अन्यथा उल्लेख न किया गया हो।', 'Sampling shall be done according to IS:2500-2000 Pt- I Single Sampling Plan (Normal) unless mentioned otherwise.'],
    ['ii.', 'यदि क्रय आदेश में एक गुणवत्ता आश्वासन योजना (क्यूएपी) का उल्लेख किया जाता है, तो निरीक्षण के दौरान निरीक्षण करने वाले अभियंता को उसका संज्ञान लेना होगा और निरीक्षण रिकॉर्ड में भी इसका उल्लेख करना होगा।', 'In case, a quality plan is mentioned in the Purchase Order, Inspecting Engineer shall also take the same into consideration during inspection and mention the same in Inspection Records.'],
    ['iii.', 'यदि क्रय आदेश में अलग-अलग ड्राइंग / विनिर्देश का उल्लेख है, तो अभियंता को सभी आरेखण/विशिष्टताओं का संज्ञान लेना होगा।', 'In case purchase order mentions different drawing/specification, then IE has to take cognizance of all drawing/ specifications.'],
    ['iv.', 'यदि उत्पाद का वास्तविक आयाम / आकार किसी विशेष निर्दिष्ट परीक्षण पैरामीटर जैसे कि तन्यता / मोड़ परीक्षण आदि के लिए नमूना काटने की अनुमति नहीं देता है, तो उसके लिए MTC / Lab TC को संज्ञान में लिया जा सकता है इस शर्त पर कि शेष निर्दिष्ट पैरामीटर (जहां कहीं भी परीक्षण संभव हैं) का परीक्षण होगा और उसका निरीक्षण रिकॉर्ड्स / रिपोर्ट में उल्लेख किया जाएगा।', 'If actual size/shape of the product didn’t permit cutting of test sample for a particular specified test parameter like tensile/bend, etc., then MTC/Lab TC for the same may be taken into consideration, subjected to testing of remaining specified parameters (wherever testing are feasible) and the same shall be mentioned in Inspection Records/Report.'],
];

const IMPORTANT = [
    ['मूल क्रय आदेश की जाँच करें (या तो भौतिक रूप में या ऑनलाइन के माध्यम से)।', 'Check original P.O. (Either in physical form or through online)'],
    ['क्रय आदेश में उल्लिखित निरीक्षण के स्थान के अलावा कहीं और निरीक्षण न करें।', 'Do not undertake inspection elsewhere other than the place of inspection mentioned in PO.'],
    ['कॉल लेटर में उल्लिखित की गई घोषित मात्रा से कम की मात्रा होने पर निरीक्षण न करें।', 'Do not undertake inspection if quantity offered is less than quantity mentioned in call letter.'],
    ['प्रयोगशाला / इन-हाउस परीक्षण के लिए नमूने लेने के उपरांत और साइट छोड़ने से पहले, पूर्ण पेशकश की गई खेप को मुद्रांकित /सील करें।', 'Stamp/seal complete offered lot after drawing samples for lab/in-house testing and before leaving the site.'],
    ['अवलोकन को रिकॉर्ड करने के लिए चेक शीट का उपयोग करें।', 'Use check sheet to record observations.'],
    ['क्रय आदेश / विनिर्देश / ड्राइंग / क्यूएपी / क्रय आदेश के साथ अनुलग्नक तकनीकी विनिर्देश में किसी भी अस्पष्टता के मामले में, क्रेता / ग्राहक से आवश्यक स्पष्टीकरण मांगने के लिए विक्रेता के साथ-साथ सीएम को भी सूचित करें।', 'In case of any ambiguity in PO/Specification/Drawing/QAP/Technical Specification annexed with PO, the same shall be brought into the notice of vendor as well as CM for seeking necessary clarification from Purchaser/Client.'],
];


const ITP_PAGES = 7;
const ItpTableHead = () => (
    <>
        <colgroup><col style={{ width: '6%' }} /><col style={{ width: '18%' }} /><col style={{ width: '42%' }} /><col style={{ width: '15%' }} /><col style={{ width: '13%' }} /></colgroup>
        <thead>
            <tr>
                <th style={{ ...td, fontFamily: SANS, textAlign: 'left' }}>क्र.सं.<br />S.No.</th>
                <th style={{ ...td, fontFamily: SANS, textAlign: 'left' }}>पैरामीटर<br />Parameter</th>
                <th style={{ ...td, fontFamily: SANS, fontWeight: 400, textAlign: 'center' }}>निर्दिष्ट मान<br />Value Specified</th>
                <th style={{ ...td, fontFamily: SANS, fontWeight: 400, textAlign: 'left' }}><span style={{ fontSize: 15 }}>अवलोकन</span><br />Observations</th>
                <th style={{ ...td, fontFamily: SANS, fontWeight: 400, textAlign: 'left' }}>टिप्पणी<br />Remarks</th>
            </tr>
        </thead>
    </>
);
const ItpPage = ({ n, turnout, children }) => (
    <div className="sleeper-itp-sheet" style={{ background: '#fff', padding: '18px 22px', color: '#000', marginBottom: 32, border: '1px solid #e2e8f0', breakAfter: 'page' }}>
        <PageHeader page={n} total={ITP_PAGES} turnout={turnout} />
        {children}
    </div>
);

const SleeperItpAnnexure = ({ call, annexure }) => {
    const turnout = isTurnoutCall(call);
    const o = observed(annexure);
    const lot = val(call?.qtyOffered, call?.callQty, call?.offeredQty);
    const unit = val(call?.callUnit, call?.uom, 'Nos.');

    return (
        <div className="sleeper-itp-doc">
            <ItpPage turnout={turnout} n={1}>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', fontFamily: SERIF, fontSize: 15, margin: '0 0 6px 70px' }}>
                <div>CASE NO. <Red>{val(call?.caseNo)}</Red> &nbsp;CALL NO. <Red>{val(call?.callNo, call?.call_no, call?.requestId)}</Red></div>
                <div style={{ textAlign: 'center' }}>BOOK NO. <Red>{val(call?.bookNo)}</Red></div>
                <div style={{ textAlign: 'right' }}>SET NO. <Red>{val(call?.setNo)}</Red></div>
            </div>

            <div style={{ marginLeft: 22 }}>
                <Item n={1} hi="विनिर्देश/रेखाचित्र" en="Specification /Drawing:">
                    <div><A>{turnout ? <>IRS T-45 (4<sup>TH</sup> Rev. Mar. 2021) With Corr. No. 1&amp;2</> : <>IRS T-39 (6<sup>TH</sup> Rev. Mar. 2021) With Corr. No. 1</>}</A></div>
                    <div>Drg. No.-{val(call?.drawingNo) || 'RT-8746/RT-4149/RT-4186'}</div>
                </Item>
                <Item n={2} hi="निरीक्षण की तारीख" en="Date of Inspection"><span>: <Red>{val(call?.inspectionDate, call?.desiredInspectionDate)}</Red></span></Item>
                <Item n={3} hi="निरीक्षण स्थान" en="Place of Inspection"><span>: <Red>{val(call?.placeOfInspection, call?.manufacturerName)}</Red></span></Item>
                <Item n={4} hi="खेप का आकार" en="Size of lot"><span>: <Red>{lot ? `${lot} ${unit}` : ''}</Red></span></Item>
                <Item n={5} hi="नमूनों का आकार" en="Size of Sample :">As per {turnout ? 'IRS T-45' : 'IRS T-39'}, Approved QAP &amp; PIO signed between Rly &amp; RITES</Item>
                <Item n={6} hi="दस्तावेज़ सत्यापन" en="Document Verification  :">
                    <div style={{ marginTop: 18, marginLeft: -40 }}>
                        <div>a) Internal/ External test certificate for raw material (e.g. Cement, Admixture)</div>
                        <div>b) Internal test and dimensional check report</div>
                        <div>c) Calibration record of gauges, measuring instruments &amp; test equipment</div>
                        <div>d) Inspection certificate of SGCI Inserts, HTS wire etc.</div>
                        <div>e) Invoice and LR for aggregates.</div>
                    </div>
                </Item>
                <div style={{ fontFamily: SANS, fontSize: 15 }}>7. परीक्षण/जाँच (जांचकर्ता द्वारा देखा/संचालित किया जाना है)</div>
                <div style={{ fontFamily: SANS, fontSize: 15, marginLeft: 20, marginBottom: 18 }}>Tests/Checks (to be witnessed/conducted during process inspection):-</div>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <ItpTableHead />
                <tbody>
                    <tr><td style={{ ...td, fontWeight: 700 }}>A</td><td colSpan={4} style={{ ...td, fontWeight: 700 }}>Process Inspection in 3 shifts (As per Approved QAP)</td></tr>
                    <tr>
                        <td style={td}>(1)</td><td style={td}>Mould preparation</td>
                        <td style={td}>Cleaning, Preparation of Mould Oil in Moulds &amp; placement of HTS wire.</td>
                        <td style={obsTd} rowSpan={6}>Witnessed by RITES Process IE in shift as per the frequency specified vide PIO.<br /><br />Report reviewed by IC issuing authority and Inspection document summary enclosed</td>
                        <td style={{ ...td, textAlign: 'center' }} rowSpan={6}><A>Annexure-1</A> to be filled and deficient process &amp; Sleeper No. to be noted.<br /><br /><b>(01 Nos. bench having 8 Moulds)</b><br /><br />Process inspection register report to be verified</td>
                    </tr>
                    <tr><td style={td}>(2)</td><td style={td}>HTS wire</td><td style={td}>Stressing of HTS wire 3 Ply Dia. of each strand (3 mm ±0.03 mm) &amp; Lay length (72-108 mm)</td></tr>
                    <tr><td style={td}>(3)</td><td style={td}>Concrete mixing</td><td style={td}><ol style={{ margin: 0, paddingLeft: 20 }}><li>Batching &amp; Mixing of concrete in weigh batcher.</li><li>Aggregates Moisture content check using moisture sensor</li></ol></td></tr>
                    <tr><td style={td}>(4)</td><td style={td}>Concrete placement</td><td style={td}>Placement and compaction of concrete including checking of a vibrator with tachometer. (RPM: 9000±4%)</td></tr>
                    <tr>
                        <td style={td}>(5)</td><td style={td}>Checking of Steam Curing Arrangement</td>
                        <td style={{ ...td, textAlign: 'justify' }}>Checking of Steam Curing Arrangement: Typical steam curing cycle shall be of duration from 10 to 12 hours<br /><br />
                            i) Pre steaming period 2.0 hrs but not less than initial setting time.<br />
                            ii) Rate of rise in temperature shall not be more than 15°C per hour. Normally duration is 2.0-2.5 hrs depending upon ambient temperature.<br />
                            iii) Max. temperature shall be kept within 55 °C - 60°C for 3.5 hrs to 5 hours.<br />
                            iv) Cooling rate shall not exceed 15°C per hour Typical duration is 2-3 hrs<br />
                            v) Extra one hour cooling of sleepers after taking out from steam curing chamber at ambient temperature before demoulding</td>
                    </tr>
                    <tr><td style={td}>(6)</td><td style={td}>De-molding</td><td style={td}>Checking of Demolding of sleepers and visual and dimension of mould and bench.</td></tr>
                    <tr>
                        <td style={td}>(7)</td><td style={td}>Checking of Steam Cubes</td><td style={td}>≥50 N/mm2 for M-60 Grade Concrete</td>
                        <td style={obsTd}>Witnessed by RITES Process IE in shift. Report reviewed by IC issuing authority and Inspection document summary enclosed<Live>{o.steam}</Live></td>
                        <td style={td}><A>Annexure-4</A> to be filled.<br />(01 Nos. Steam chamber)</td>
                    </tr>

                </tbody>
            </table>
            </ItpPage>
            <ItpPage turnout={turnout} n={2}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <ItpTableHead />
                <tbody>
                    <tr><td style={{ ...td, fontWeight: 700 }}>B</td><td colSpan={4} style={{ ...td, fontWeight: 700 }}>General Shift</td></tr>
                    <tr>
                        <td style={td}>(1)</td><td style={td}>Cement</td>
                        <td style={td}><b><u>Each Batch/Control Unit Number (Once each batch)</u></b><br />
                            i) Specific Gravity<br />ii) Initial Setting time: 60 as per IS-12269, 120 min preferably but not more than 150 min as per IRS T-39<br />
                            iii) Final Setting time: 600 minutes max.<br />iv) Normal Consistency: Needle reading 5 to 7mm from bottom<br />
                            v) Fineness test : min 3700cm2/gm<br />vi) Soundness: Not &gt; 5.00mm<br />vii) 7 days mortar cube strength: Not &lt;37.5MPa</td>
                        <td style={obsTd}>Witnessed by RITES IE in general shift as per the frequency specified vide PIO.<br />Report reviewed by IC issuing authority and Inspection document summary enclosed</td>
                        <td style={td}>OEM TC/ Invoice to be verified.<br /><br />Process Inspection register to be attached and <A>Annexure- A to D</A> to be followed.<br /><br />As per Format- I to IV of RDSO approved QAP</td>
                    </tr>
                    <tr>
                        <td style={td} rowSpan={2}>(2)</td><td style={td} rowSpan={2}>HTS wire</td>
                        <td style={td}>HTS wire Lot Inspection: Confirms to IS-1785 Pt-1 &amp; IS-6006 and as per approved QAP</td>
                        <td style={obsTd} rowSpan={2}>RITES IC Verified<Live>{o.htsIc ? `IC No.: ${o.htsIc}` : null}</Live>Inspection witnessed by RITES IE general shift. Report reviewed by IC issuing authority and Inspection document summary enclosed</td>
                        <td style={td}>RITES IC to be verified.</td>
                    </tr>
                    <tr>
                        <td style={td}>Nominal Weight (<b>one number each day</b>): 0.166KG/M</td>
                        <td style={td}>Value to be recorded<Live>{o.hts}</Live></td>
                    </tr>
                    <tr>
                        <td style={td}>(3)</td><td style={td}>Aggregates</td>
                        <td style={td}><b><u>Lot (One Stock/Pile) Coarse &amp; Fine (Once per Lot)</u></b><br />
                            i) Crushing strength : &lt; 30%<br />ii) Impact load test : &lt;30%<br />iii) Soundness test: Shall Pass Sodium, magnesium, Sulphate accelerated soundness test.<br />
                            iv) Combined Flakiness strength &amp; Elongation Index: &lt;40%<br />v) Abrasion test : &lt; 30%<br />vi) Combined Granulometric Curve</td>
                        <td style={obsTd}>Witnessed by RITES IE general shift. Report reviewed by IC issuing authority and Inspection document summary enclosed</td>
                        <td style={td}><A>Annexure- E to G</A> to be followed and/or Register may be attached.<br />As per Formats VI to VII of RDSO approved QAP</td>
                    </tr>
                    <tr>
                        <td style={td}>(4)</td><td style={td}>Water</td>
                        <td style={td}><u>1 sample per Day</u><br />i) P<sup>H</sup> Value Test: ≥6<br />ii) TDS: max:500 mg/l accepted however in case of no alternative source available max is 2000 mg/l</td>
                        <td style={obsTd}>Witnessed by RITES IE general shift. Report reviewed by IC issuing authority and Inspection document summary enclosed</td>
                        <td style={td}>Register copy to be attached.<br />Value to be recorded<Live>{o.water}</Live></td>
                    </tr>
                    <tr>
                        <td style={td}>(5)</td><td style={td}>SGCI Inserts</td>
                        <td style={td}><b><u>Lot of 25000 Nos per week (1% of Lot)</u></b><br />i) Dimension : As per Drawing (RT-6901/RT-3705)<br />ii) Weight Test : As per Drawing (RT-6901/RT-3705)<br />iii) Hammer test: As per Drawing (RT-6901/ RT-3705)</td>
                        <td style={obsTd}>Witnessed by RITES IE general shift. Report reviewed by IC issuing authority and Inspection document summary enclosed.<br />RITES IC Verified<Live>{o.sgciIc ? `IC No.: ${o.sgciIc}` : null}</Live></td>
                        <td style={td}>Register copy to be attached.<br /><A>Annexure-H</A><br />As per Formats XVI of RDSO approved QAP<br />RITES IC to be verified.</td>
                    </tr>

                </tbody>
            </table>
            </ItpPage>
            <ItpPage turnout={turnout} n={3}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <ItpTableHead />
                <tbody>
                    <tr><td style={{ ...td, fontWeight: 700 }}>(6)</td><td colSpan={4} style={{ ...td, fontWeight: 700 }}>Final Inspection</td></tr>
                    <tr>
                        <td style={td}>(a)</td><td style={td}>Dimension</td>
                        <td style={td}><b><u>Lot : 1000 sleepers per day in 2 shift</u></b><br />i) Critical Dimension ({turnout ? '20' : '10'}% of Lot)<br />ii) Non-critical dimension ({turnout ? '5' : '1'}% of Lot)</td>
                        <td style={{ ...obsTd, textAlign: 'left' }}>
                            {o.dimVerdict ? (
                                <>
                                    <b>{o.dimVerdict.kind === 'OK' ? 'Dimensionally Ok' : o.dimVerdict.kind === 'PARTIAL' ? 'Partially Ok' : 'Dimensionally Not Ok'}</b>- {o.dimVerdict.text}
                                </>
                            ) : (
                                <>If dimensionally Ok- Checked with Calibrated Gauges / measuring instrument and found within specified limits.<br />If Partially Ok- Sleeper Dimensions found within specified limits observed in accepted material and Reason for Rejection for partially rejected material to be mentioned Example - Rejected in Critical- outer dist., toe gauge etc, Rejected in Non-critical- length, width etc<br />If dimensionally Not Ok- Reason for Rejection to be mentioned Example Rejected in Critical- outer dist., toe gauge etc, Rejected in Non-critical- length, width etc</>
                            )}
                            <br /><br />
                            <span style={{ display: 'block', textAlign: 'center' }}>Witnessed by RITES IE general shift. Report reviewed by IC issuing authority and dimension sheet enclosed.</span><Live>{o.dim}</Live></td>
                        <td style={td}>Details as per <A>Annexure-2</A> &amp; <A>Annexure-3</A> of<br /><br /><A>PIO</A></td>
                    </tr>
                    <tr>
                        <td style={td}>(b)</td><td style={td}>Modulus of rupture</td>
                        <td style={td}><b><u>(Once a week)</u></b><br />≥ 5.5 N/mm2 for M60</td>
                        <td style={obsTd}>MR testing witnessed by RITES IE general shift. Report reviewed by IC issuing authority and Inspection document summary enclosed</td>
                        <td style={td}>Details as per <A>Annexure-4</A><br />As per T-39 &amp; Cl. No. 5.3.6</td>
                    </tr>
                </tbody>
            </table>
            </ItpPage>
            <ItpPage turnout={turnout} n={4}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <ItpTableHead />
                <tbody>
                    <tr>
                        <td style={td}>(c)</td><td style={td}>Moment of Failure (MF) test (for rail seat bottom)<br /><b><u>1 Nos/2500 Sleepers</u></b></td>
                        <td style={{ ...td, fontFamily: SANS, fontSize: 10 }} rowSpan={2}>
                            <b>Static Bend Test</b>: To be done in the presence of Railway Official All the sleepers which are selected for static bend test are tested for center bottom and rail seat test.
                            <table style={{ borderCollapse: 'collapse', margin: '6px auto 0', width: '88%' }}>
                                <thead><tr>{['TYPE OF SLEEPER', 'CT', 'CB', 'MR', 'MF'].map((h) => <th key={h} style={{ border: '1px solid #9ca3af', padding: '2px 4px', fontWeight: 400, fontSize: 10 }}>{h}</th>)}</tr></thead>
                                <tbody>{SBT_ROWS.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i} style={{ border: '1px solid #9ca3af', padding: '1px 4px', textAlign: 'center', fontSize: 10 }}>{c}</td>)}</tr>)}</tbody>
                            </table>
                        </td>
                        <td style={obsTd} rowSpan={2}>MF &amp; MR testing witnessed by RITES IE general shift. Report reviewed by IC issuing authority and Inspection document summary enclosed<Live>{[o.mf && `MF: ${o.mf}`, o.mr && `MR: ${o.mr}`].filter(Boolean).join('; ')}</Live></td>
                        <td style={td} rowSpan={2}>Details as per <A>Annexure-4</A><br />(After Stabilization test to be done for Rail seat bottom &amp; Centre top only. )<br /><br />As per RDSO approved QAP Cl. No. 9</td>
                    </tr>
                    <tr>
                        <td style={td}>(d)</td><td style={td}>Moment of resistance (MR) test (for rail seat bottom, centre top, centre bottom) Testing frequency as per Table 1 of Cl.No <b><u>5.3.7.2.2 of RDSO T-39</u></b></td>
                    </tr>
                    <tr>
                        <td style={td}>(e)</td><td style={td}>Visual check and measurement of electrical resistance</td>
                        <td style={td}><b><u>100%</u></b>FTC: should pass the Test, there should not be any Visual Defects.<br /><br /><b>Note: For Defective sleeper Nos. to be noted in Annexure-2 &amp; 3</b></td>
                        <td style={obsTd}>Visual check &amp; FTC witnessed by RITES IE general shift. Eclosed inspection document summary reviewed by IC issuing authority<Live>{o.visual}</Live></td>
                        <td style={td}>Details as per <A>Annexure-2</A> &amp; <A>Annexure-3</A><br /><br />As per caluse 5.3.8.1 of RDSO T-39</td>
                    </tr>
                    <tr>
                        <td style={td}>(f)</td><td style={td}>Checking of water cured cube strength</td>
                        <td style={td}><b><u>06 Nos</u></b><br />≥60 N/mm2</td>
                        <td style={obsTd}>Water cured cube strength witnessed by RITES IE general shift. Reviewed by IC issuing authority and Inspection document summary enclosed<Live>{o.water28}</Live></td>
                        <td style={td}>Details as per <A>Annexure-4</A></td>
                    </tr>
                    <tr>
                        <td style={td}>(g)</td><td style={td}>Marking</td>
                        <td style={{ ...td, fontSize: 11 }}>Marking to be followed as per CL. No. 6 of Specification.</td>
                        <td style={obsTd}>Marking found satisfactory as per the requirement of Specification</td>
                        <td style={td}>As per Cl. No. 6</td>
                    </tr>
                </tbody>
            </table>
            </ItpPage>
            <ItpPage turnout={turnout} n={5}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <ItpTableHead />
                <tbody>
                    <tr>
                        <td style={td} rowSpan={2}>(h)</td><td style={{ ...td, fontWeight: 700 }} rowSpan={2}>Retesting</td>
                        <td style={{ ...td, textAlign: 'justify' }}><b>MR (Moment of Resistance):</b><br /><span style={{ fontSize: 11 }}>For every sleeper failed 2 more sleeper to be tested.</span><br /><br />
                            Mean of 2 test result ≥ fck +3N/mm2 or fck +0.825 x established S.D. whichever is greater. And minimum if 2 samples is ≥ fck-3N/mm2.<br /><br />
                            If 2 sample result is &lt;fck +3N/mm2 or fck +0.825 established S.D whichever is greater but ≥fck or minimum of 2 result &lt;fck-3N/mm2 but ≥ fck-5N/mm2 or both then lot rejected.</td>
                        <td style={{ ...td, color: RED }}>If MR passed- Not applicable.<br /><br />If MR failed- Two more sleeper is tested and Inspection document summary enclosed.</td>
                        <td style={td}>As per Cl. No. 5.3.7.4.1</td>
                    </tr>
                    <tr>
                        <td style={td}><b>Moment of Failure (MF) Test:</b><br /><span style={{ fontSize: 11 }}>For every sleeper failed 2 more sleeper to be tested.<br /><br />If test any sample failed in any test lot shall be rejected.</span></td>
                        <td style={{ ...td, color: RED }}>If MF passed- Not applicable.<br /><br />If MF failed- Two more sleeper is tested and Inspection document summary enclosed</td>
                        <td style={td}>As per Cl. No. 5.3.7.4.1</td>
                    </tr>

                    <tr><td style={{ ...td, fontWeight: 700 }}>(7)</td><td colSpan={3} style={{ ...td, fontWeight: 700 }}>Calibration of Equipment</td><td style={td} /></tr>
                    {CALIBRATION.map(([n, p, v, fmt], i) => (
                        <tr key={n}>
                            <td style={td}>{n}</td><td style={td}>{p}</td><td style={td}>{v}</td>
                            {(i === 0 || i === 6) && <td style={td} rowSpan={i === 0 ? 6 : 5}>Format register to be attached for the specified period.<br /><br /><Red>Calibration statement/sheet enclosed</Red></td>}
                            <td style={td}>{fmt ? `As per Formats ${fmt} of RDSO approved QAP` : ''}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            </ItpPage>

            <ItpPage turnout={turnout} n={6}>
            <div style={{ textAlign: 'right', fontFamily: SERIF, fontSize: 15, margin: '22px 10px 6px' }}>
                <div style={{ fontFamily: SANS }}>निरीक्षण अभियंता का नाम और हस्ताक्षर</div>
                <div>Name &amp; signature of IE</div>
            </div>

            <div style={{ fontFamily: SANS, fontSize: 12, fontStyle: 'italic', lineHeight: 1.4 }}>
                <div style={{ fontStyle: 'normal', fontWeight: 700, textDecoration: 'underline', fontSize: 14, marginBottom: 6 }}>ध्यान दें Note:</div>
                {NOTES.map(([n, hi, en]) => (
                    <div key={n} style={{ display: 'grid', gridTemplateColumns: '28px 1fr', marginBottom: 4 }}>
                        <div style={{ fontStyle: 'normal' }}>{n}</div><div>{hi}<br />{en}</div>
                    </div>
                ))}
            </div>

            </ItpPage>

            <ItpPage turnout={turnout} n={7}>
            <div style={{ fontFamily: SANS, fontSize: 12, lineHeight: 1.4, marginTop: 14 }}>
                <div style={{ fontWeight: 700, textDecoration: 'underline', fontSize: 13, marginBottom: 4 }}>जरूरी Important:</div>
                {IMPORTANT.map(([hi, en], i) => (
                    <div key={i} style={{ display: 'grid', gridTemplateColumns: '24px 1fr', marginBottom: 3 }}>
                        <div>{i + 1}.</div><div>{hi}<br />{en}</div>
                    </div>
                ))}
                <div style={{ marginTop: 10 }}>अस्वीकरण: चेक शीट्स केवल मार्गदर्शन के लिए हैं, निरीक्षण के समय अनुपालन के लिए पीओ आवश्यकता / विशिष्टता / आहरण आदि को निरीक्षण अभियंता द्वारा संदर्भित और अनुगमन किया जाना है ।</div>
                <div>Disclaimer: Check Sheets are for guidance only, PO requirement/ Specification/ Drawing etc. must be referred &amp; followed by I.E. for compliance at the time of inspection</div>
            </div>
            </ItpPage>
        </div>
    );
};

export default SleeperItpAnnexure;
