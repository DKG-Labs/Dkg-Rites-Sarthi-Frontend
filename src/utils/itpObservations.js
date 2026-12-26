/**
 * ITP "Observation" column text, worded as per RITES ERC ITP (QA/WR/MECH):
 * each row says OK / Partially OK / Not OK in the ITP's own sentence, filled from saved inspection results.
 * Values the system does not record are left as '....' for the IE to write by hand.
 * Part A (raw material, ER calls) ← RM chemical-analysis + dimensional-check annexure data.
 * Part B (finished product, EF calls) ← final annexure data.
 */

const BLANK = '....';
const OK = 'OK', PART = 'PART', NOT = 'NOT';

const pagesOf = (res) => res?.pages || [];
const rowsOf = (res) => res?.rows || [];
const pageRows = (res) => pagesOf(res).flatMap(p => p?.rows || []);
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
const distinct = (vals) => [...new Set(vals.filter(v => v !== null && v !== undefined && String(v).trim() !== '').map(v => String(v).trim()))];

/** Result word → OK / PART / NOT; null when it says nothing (blank, N/A, second sampling…). */
const verdictOf = (v) => {
    const s = String(v ?? '').trim().toLowerCase();
    if (!s) return null;
    if (s.includes('partial')) return PART;
    if (/not|reject|fail/.test(s)) return NOT;
    if (/ok|accept|satisf|pass/.test(s)) return OK;
    return null;
};

/** Overall verdict of many results: all OK → OK, all Not OK → NOT, mixed → PART, none → ''. */
const overall = (vals) => {
    const vs = vals.map(verdictOf).filter(Boolean);
    if (!vs.length) return '';
    if (vs.includes(PART) || (vs.includes(OK) && vs.includes(NOT))) return PART;
    return vs.includes(NOT) ? NOT : OK;
};

/** Lots/heats whose own result is Not OK, e.g. "Lot 12, Lot 14". */
const failedOf = (rows, resultKey, idKeys = ['lotNo', 'heatNo']) => distinct(rows
    .filter(r => verdictOf(r?.[resultKey]) === NOT)
    .map(r => idKeys.map(k => r?.[k]).find(Boolean))).join(', ');

// Product analysis limits = ladle range ± permissible variation (ITP Part A (b) / Part B (c))
const CHEM_LIMITS = [
    { el: 'C', lo: 0.47, hi: 0.63 },
    { el: 'Mn', lo: 0.76, hi: 1.04 },
    { el: 'Si', lo: 1.45, hi: 2.05 },
    { el: 'S', lo: null, hi: 0.035 },
    { el: 'P', lo: null, hi: 0.035 }
];
const limitText = ({ lo, hi }) => (lo === null ? `${hi} max` : `${lo} – ${hi}`);

/** "Heat H: C 0.65% against 0.47 – 0.63%" for every element out of limits. */
const chemFailures = (rows, keys, idKey) => rows.flatMap(r => CHEM_LIMITS
    .map(l => ({ ...l, v: num(r?.[keys[l.el]]) }))
    .filter(l => l.v !== null && ((l.lo !== null && l.v < l.lo) || l.v > l.hi))
    .map(l => `${r?.[idKey] ? `${r[idKey]}: ` : ''}${l.el} ${l.v}% against ${limitText(l)}%`));

/** Not OK values of a numeric limit, e.g. "Heat H: 0.18". */
const limitFailures = (rows, key, isBad, idKey = 'heatNo') => rows
    .filter(r => num(r?.[key]) !== null && isBad(num(r[key])))
    .map(r => `${r?.[idKey] ? `${r[idKey]}: ` : ''}${num(r[key])}`);

/* ----------------------------- Part A ----------------------------- */

export const buildRawMaterialObservations = (chem, dim) => {
    const rows = rowsOf(chem);
    const dimRows = rowsOf(dim);
    if (!rows.length && !dimRows.length) return {};
    const okA1 = 'Witnessed and found within specified limits (Test report attached as Annexure-I).';

    const visual = {
        [OK]: 'Bars checked visually & offered lot found reasonably free from specified surface defects.',
        [PART]: `Bars checked visually & offered lot found reasonably free from specified surface defects except discarded length (${BLANK}) having one or more visual surface defects.`,
        [NOT]: `Offered lot rejected due to one or more visual surface defects (${failedOf(rows, 'freedomFromDefects', ['heatNo']) || BLANK}).`
    }[overall(rows.map(r => r?.freedomFromDefects))] || '';

    const chemFails = chemFailures(rows, { C: 'carbon', Mn: 'manganese', Si: 'silicon', S: 'sulphur', P: 'phosphorus' }, 'heatNo');
    const chemical = !rows.length ? '' : chemFails.length
        ? `Rejected: ${chemFails.join('; ')} (Test report attached as Annexure-I).`
        : 'Witnessed and results of representative samples found within specified permissible limits (Test report attached as Annexure-I).';

    const incFails = rows.filter(r => (String(r?.inclusion ?? '').match(/\d+(\.\d+)?/g) || []).some(v => parseFloat(v) > 2.0))
        .map(r => `${r?.heatNo ? `${r.heatNo}: ` : ''}${r.inclusion}`);
    const inclusion = !rows.some(r => r?.inclusion) ? '' : incFails.length
        ? `Rejected in inclusion rating: ${incFails.join('; ')} against 2.0 max (Test report attached as Annexure-I).`
        : okA1;

    const grainFails = limitFailures(rows, 'grainSize', v => v < 6);
    const grainSize = !rows.some(r => num(r?.grainSize) !== null) ? '' : grainFails.length
        ? `Rejected in grain size: ${grainFails.join('; ')} against 6 or finer (Test report attached as Annexure-I).`
        : okA1;

    const decarbFails = limitFailures(rows, 'decarb', v => v > 0.15);
    const decarb = !rows.some(r => num(r?.decarb) !== null) ? '' : decarbFails.length
        ? `Rejected in depth of decarburization: ${decarbFails.join('; ')} mm against 0.15 mm max (Report attached as Annexure-I).`
        : 'Witnessed and found within specified limits and report attached (Annexure-I).';

    const dimVerdict = overall(dimRows.map(r => r?.status || (num(r?.defectCount) > 0 ? 'Not OK' : 'OK')));
    const dimension = {
        [OK]: 'Checked and found within specified limits and report attached (Annexure-II).',
        [PART]: `Bars diameter found within specified limits in accepted material and total bar length ${BLANK} (meter) rejected due to diameter (Report attached as Annexure-II).`,
        [NOT]: `Rejected in section dia (${failedOf(dimRows, 'status', ['heatNo']) || BLANK}) against the specified value (Report attached as Annexure-II).`
    }[dimVerdict] || '';

    const hardness = rows.some(r => num(r?.hardness) !== null)
        ? 'Checked and found within specified limits and report attached (Annexure-I).' : '';

    const colour = distinct([chem?.colorCode]).join(', ') || BLANK;
    const marking = `Colour code ${colour} observed at the end of each bar. Correlated with Heat No. & found matching, stacked heat wise. `
        + 'Bars found in bundled condition with packing strips & binding wire, mfg logo metal tag found with marking details; correlated with MTC, Invoice & found matching.';

    return { visual, chemical, inclusion, grainSize, decarb, dimension, hardness, marking };
};

/* ----------------------------- Part B ----------------------------- */

/** Standard ITP wording for a witnessed final test (Part B (d)–(j)). */
const testText = (verdict, testName, annexure, failed) => ({
    [OK]: `Test witnessed, found satisfactory (Report attached lot wise as ${annexure}).`,
    [PART]: `Test witnessed, found satisfactory in accepted material; ${testName} not found within specified limits in ${failed || BLANK} (Report attached lot wise as ${annexure}).`,
    [NOT]: `Test witnessed and ${testName} not found within specified limits${failed ? ` (${failed})` : ''} (Report attached lot wise as ${annexure}).`
}[verdict] || '');

const GAUGES = [
    ['Box Gauge', ['mainBoxGo', 'mainBoxNoGo']],
    ['Falling Gauge', ['fallingGo', 'fallingNoGo']],
    ['Flat Bearing Area', ['flatBearingGo', 'flatBearingNoGo']]
];

/** Packing sum from the lot quantity: standard bags of 50 + one non-standard bag for the remainder. */
const packingText = (qty) => {
    const total = Math.round(num(qty) || 0);
    const bags = Math.floor(total / 50), rest = total % 50;
    const std = `Standard packing: 50 nos ERC × ${total ? bags : BLANK} bags = ${total ? bags * 50 : BLANK} nos ERC.`;
    const non = `Non-standard packing: ${total ? rest : BLANK} nos ERC × ${total ? (rest ? 1 : 0) : BLANK} bag = ${total ? rest : BLANK} nos ERC.`;
    return `${std} ${non} (Report attached lot wise as Annexure-III)`;
};

export const buildFinalObservations = ({
    chem, inclusion, hardness, toeLoad, weight, dimension, deflection, micro = [], decarbTests = [], freedom = []
} = {}, lotQty) => {
    const incPages = pagesOf(inclusion);
    const incRows = pageRows(inclusion);
    // Own-table results (status per lot) first; inclusion-annexure columns only as fallback
    const ownOr = (list, key) => (Array.isArray(list) && list.length
        ? list.map(t => ({ lotNo: t?.lotNo, heatNo: t?.heatNo, result: t?.status }))
        : incRows.map(r => ({ lotNo: r?.lotNo, heatNo: r?.heatNo, result: r?.[key] })));
    const freedomRows = ownOr(freedom, 'freedomResult');
    const decarbRows = ownOr(decarbTests, 'decarbResult');
    const microRows = ownOr(micro, 'microstructureResult');
    const dimPages = pagesOf(dimension);
    const dimRows = pageRows(dimension);
    const chemRows = rowsOf(chem);

    const visual = {
        [OK]: 'Found free from any significant visual defect.',
        [PART]: 'Found free from any significant visual defect in accepted material.',
        [NOT]: `Rejected visually; defect details: ${failedOf(freedomRows, 'result') || BLANK}.`
    }[overall(freedomRows.map(r => r.result))] || '';

    const failedGauges = GAUGES.filter(([, keys]) => dimRows.some(r => keys.some(k => verdictOf(r?.[k]) === NOT))).map(([g]) => g).join(' / ') || BLANK;
    const dimensionText = {
        [OK]: 'Checked with RDSO approved gauges and found within specified limits (Report attached lot wise as Annexure-IX).',
        [PART]: `ERC clips dimensions found within specified limits in accepted material; partially rejected in ${failedGauges} (Report attached lot wise as Annexure-IX).`,
        [NOT]: `Rejected in ${failedGauges} (Report attached lot wise as Annexure-IX).`
    }[overall([...dimPages.map(p => p?.status), ...dimRows.map(r => r?.status)])] || '';

    const chemFails = chemFailures(chemRows, { C: 'carbonPercent', Mn: 'manganesePercent', Si: 'siliconPercent', S: 'sulphurPercent', P: 'phosphorusPercent' }, 'lotNo');
    const chemVerdict = chemFails.length
        ? (chemRows.length > distinct(chemFails.map(f => f.split(':')[0])).length ? PART : NOT)
        : overall(chemRows.map(r => r?.acceptedOrRejected)) || (chemRows.length ? OK : '');
    const chemical = {
        [OK]: 'Witnessed and found within specified limits. Report attached (lot wise as Annexure-VI).',
        [PART]: `Witnessed and found within specified limits in accepted material; rejected chemically: ${chemFails.join('; ') || BLANK}. Report attached (lot wise as Annexure-VI).`,
        [NOT]: `Rejected chemically: ${chemFails.join('; ') || BLANK}. Report attached (lot wise as Annexure-VI).`
    }[chemVerdict] || '';

    const hardRows = pageRows(hardness);
    const toeRows = pageRows(toeLoad);
    const wtRows = pageRows(weight);
    const adPages = pagesOf(deflection);

    const lots = distinct([...incPages, ...dimPages, ...pagesOf(hardness), ...pagesOf(toeLoad), ...pagesOf(weight), ...adPages, ...chemRows]
        .map(x => x?.lotNo)).join(', ');

    return {
        visual,
        dimension: dimensionText,
        chemical,
        hardness: testText(overall(hardRows.map(r => r?.status)), 'hardness', 'Annexure-VIII', failedOf(hardRows, 'status')),
        decarb: testText(overall(decarbRows.map(r => r.result)), 'depth of decarburization', 'Annexure-VII', failedOf(decarbRows, 'result')),
        microstructure: testText(overall(microRows.map(r => r.result)), 'microstructure', 'Annexure-VII', failedOf(microRows, 'result')),
        inclusion: testText(overall(incPages.map(p => p?.overallStatus)), 'inclusion rating', 'Annexure-VII', failedOf(incPages, 'overallStatus')),
        deflection: testText(overall(adPages.map(p => p?.status || p?.testResult)), 'application & deflection', 'Annexure-X', failedOf(adPages, 'status')),
        toeLoad: testText(overall(toeRows.map(r => r?.status)), 'toe load', 'Annexure-XI', failedOf(toeRows, 'status')),
        weight: testText(overall(wtRows.map(r => r?.status)), 'weight of ERC', 'Annexure-XV', failedOf(wtRows, 'status')),
        fatigue: 'Not Applicable',
        stress: 'Not Applicable',
        protection: 'Found satisfactory.',
        packing: packingText(lotQty),
        marking: `${lots || BLANK} as declared by vendor (Report attached lot wise as Annexure-III).`
    };
};

/** Part A statement on a Final call (ITP Part B condition 3): one line for the whole page. */
export const rmIcStatement = ({ rmIcNo, rmIcDate, bookNo, setNo } = {}) =>
    `Raw material inspected vide RM IC No. ${rmIcNo || BLANK} dated ${rmIcDate || BLANK}, Book No. ${bookNo || BLANK}, Set No. ${setNo || BLANK}.`;

/** Part B (process) response on a Final call when all process inspection was OK (ITP condition "If all OK"). */
export const PROCESS_OK_RESPONSE = 'ERC checked as per PIO & Found satisfactory.';

/**
 * Part B (process) observation on a Final call: the process IC(s) linked to the final call, then the "all OK"
 * response. The IE edits it to the partially OK / not OK response when that applies.
 * @param ics [{ icNo, icDate, bookNo, setNo }]
 */
export const processIcStatement = (ics = []) => {
    const list = ics.length ? ics : [{}];
    const lines = list.map(ic => `Process IC No. ${ic.icNo || BLANK} dated ${ic.icDate || BLANK}, Book No. ${ic.bookNo || BLANK}, Set No. ${ic.setNo || BLANK}`);
    return `Process inspected vide ${lines.join('; ')}. ${PROCESS_OK_RESPONSE}`;
};
