import {
    mapCompactionRecords,
    mapSteamCuringRecords,
    mapWireTensionRecords,
} from '../../../utils/shiftMappingUtils.js';
import {
    cellText,
    datePart,
    EMPTY_CELL,
    fixed,
    fmtDate,
    fmtDateTimeText,
    fmtTime,
    timePart,
} from './shiftAnnexureUtils.js';

/*
 * RITES "Process Inspection Order for Sleeper - Activity Report" (Sleeper A B C Shift Reports.xlsx).
 * One table of 10 columns: Sr. No. | Activity (Check Points) | 8 observation columns (1st..8th Hour).
 * Check points run down the rows; each observation (one entry, in entry order) fills the next hour column.
 */
export const OBSERVATION_COLUMNS = 8;
export const GRID_COLUMNS = OBSERVATION_COLUMNS + 2;
export const TABLE_HEAD = [
    { content: 'Sr. No.' },
    { content: 'Activity (Check Points)' },
    { content: 'Observations', colSpan: OBSERVATION_COLUMNS },
];

export const ROW_SECTION = 'section';
export const ROW_SUBHEAD = 'subhead';
export const ROW_DATA = 'data';
export const ROW_NOTE = 'note';

const LEFT = 'left';
const BLANK = { content: '' };
// RITES Report 8 lists four sample rows when no cube was tested
const EMPTY_CUBE_ROWS = 4;

const list = (value) => (Array.isArray(value) ? value : []);
const has = (value) => value !== null && value !== undefined && value !== '';
// Entries in the order they were saved (ids grow with each entry), which is the hourly sequence
const byEntryOrder = (rows) => [...list(rows)].sort((a, b) => (Number(a?.id) || 0) - (Number(b?.id) || 0));
const notCaptured = () => null;

const ordinal = (n) => {
    const tens = n % 100;
    if (tens >= 11 && tens <= 13) return `${n}th`;
    return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
};

const chunk = (rows, size) => {
    const chunks = [];
    for (let i = 0; i < rows.length; i += size) chunks.push(rows.slice(i, i + size));
    return chunks.length > 0 ? chunks : [[]];
};

const dateTime = (date, time) => {
    const d = fmtDate(date);
    const t = fmtTime(time);
    if (d === EMPTY_CELL) return t;
    return t === EMPTY_CELL ? d : `${d} ${t}`;
};

// ---- Values shown the way the duty screens show them ----
const arrangementText = (value) => {
    if (value === true) return 'OK';
    if (value === false) return 'Not OK';
    return null;
};

// Same derivation as the wire tensioning screen's "Load / Wire"
const loadPerWire = (r) => {
    const load = parseFloat(r.finalLoad);
    const wires = parseFloat(r.wiresPerSleeper);
    return Number.isFinite(load) && wires > 0 ? fixed(load / wires, 2) : null;
};

// A SCADA compaction entry is a single reading, so it is both the minimum and the maximum
const rpm = (bound) => (r) => (has(r[bound]) ? r[bound] : r.v1V4Rpm);
const duration = (r) => r.duration;

const defectiveSleeperText = (d) => {
    const sleeper = d.sleeperNo || `${d.benchGangNo || ''}${d.sequenceNo || ''}`;
    const reasons = [d.visualReason && `V: ${d.visualReason}`, d.dimReason && `D: ${d.dimReason}`].filter(Boolean);
    return reasons.length > 0 ? `${sleeper} (${reasons.join(', ')})` : sleeper;
};
// Both checks All OK: the form still saves every checked sleeper (blank reasons), so none is rejected
const isAllOk = (v) => String(v || '').trim().toLowerCase() === 'all ok';
const defectiveSleepers = (r) => (isAllOk(r.visualCheck) && isAllOk(r.dimCheck)
    ? 'Nil'
    : list(r.defectiveSleepers).map(defectiveSleeperText).filter(Boolean).join('; '));

// Batch weighment: one observation per weighed batch (SCADA then manual, as the duty screen lists them);
// "Adjusted" is the batch declaration's moisture-adjusted reference weight
const batchObservations = (sheet) => byEntryOrder(sheet.batchWeighment).flatMap((session) => {
    const records = [...list(session.scadaRecords), ...list(session.manualRecords)];
    return records.map((record) => ({
        session,
        record,
        detail: list(session.batchDetails).find((d) => String(d.batchNo) === String(record.batchNo)) || {},
    }));
});
const adjustedActual = (material) => ({ detail, record }) => `${cellText(detail[`${material}Ref`])} / ${cellText(record[`${material}Actual`])}`;

// ---- Row builders ----
const sectionRow = (no, title) => ({
    kind: ROW_SECTION,
    cells: [{ content: String(no) }, { content: title, colSpan: GRID_COLUMNS - 1, align: LEFT }],
});

const hourHeadRow = (offset) => ({
    kind: ROW_SUBHEAD,
    cells: [BLANK, BLANK, ...Array.from({ length: OBSERVATION_COLUMNS }, (_, i) => ({ content: `${ordinal(offset + i + 1)} Hour` }))],
});

const dataRow = (label, values) => ({
    kind: ROW_DATA,
    cells: [BLANK, { content: label, align: LEFT }, ...values.map((v) => ({ content: v }))],
});

const spanRow = (label, value) => ({
    kind: ROW_DATA,
    cells: [BLANK, { content: label, align: LEFT }, { content: cellText(value), colSpan: OBSERVATION_COLUMNS }],
});

// Check points down, observations across in blocks of eight hours
const hourlyRows = (observations, checkPoints) => chunk(observations, OBSERVATION_COLUMNS).flatMap((block, index) => [
    hourHeadRow(index * OBSERVATION_COLUMNS),
    ...checkPoints.map(([label, value]) => dataRow(label, Array.from(
        { length: OBSERVATION_COLUMNS },
        (_, i) => (block[i] ? cellText(value(block[i])) : EMPTY_CELL),
    ))),
]);

// ---- Report 3: moisture analysis, one block per entry ----
const MOISTURE_CATEGORIES = [
    'Design A/C', 'Design W/C', 'Cement [L]', 'CA1 (20) [A]', 'CA2 (10) [B]', 'FA [C]', 'Water [D]', 'Admix (Kg/m\u00B3) [E]',
];
const moistureValues = {
    'Approved Design': (m) => [m.designAC, m.designWC, m.designCement, m.designCA1, m.designCA2, m.designFA, m.designWater, m.designAdmix],
    'Actual Batch': (m) => [m.acRatio, m.wcRatio, m.actualCement, m.actualCA1, m.actualCA2, m.actualFA, m.actualWater, m.actualAdmix],
    // The moisture screen adopts weights for the aggregates and water only
    'Adopted Wt.': (m) => [null, null, null, m.wtAdoptedCa1, m.wtAdoptedCa2, m.wtAdoptedFa, m.adjustedWaterWt, null],
};
const moistureBlock = (m) => [
    spanRow('Mix Design', m.approvedMixDesign),
    spanRow('Date & Time', has(m.entryDate) || has(m.entryTime) ? dateTime(m.entryDate, m.entryTime) : null),
    spanRow('Shift', m.shift),
    spanRow('Batch No.', m.batchNo),
    { kind: ROW_SUBHEAD, cells: [BLANK, { content: 'Category', align: LEFT }, ...MOISTURE_CATEGORIES.map((c) => ({ content: c }))] },
    ...Object.entries(moistureValues).map(([label, values]) => dataRow(label, values(m).map(cellText))),
    spanRow('Remark', null),
];
const moistureRows = (sheet) => {
    const entries = byEntryOrder(sheet.moistureAnalysis);
    return (entries.length > 0 ? entries : [{}]).flatMap(moistureBlock);
};

// ---- Report 8: steam cube testing log, one row per tested cube ----
const CUBE_HEAD = [
    'Sample No.', 'Batch No. & Date of Casting', 'Cube Number', 'Date & Time of Declaration', 'Age of Cube (Hrs)',
    'Concrete grade', 'Weight', 'Load', 'Strength', 'Result',
];
const cubeObservations = (sheet) => byEntryOrder(sheet.steamCubeTesting).flatMap((test, index) => {
    const cubes = list(test.cubeDetails);
    return (cubes.length > 0 ? cubes : [{}]).map((cube) => ({ sample: index + 1, test, cube }));
});
const cubeRow = ({ sample, test, cube }) => ({
    kind: ROW_DATA,
    cells: [
        sample,
        `${cellText(test.batchNo)} / ${fmtDate(test.dateOfCasting)}`,
        cube.cubeNo,
        null, // declaration date & time is not part of the testing record
        cube.ageHours,
        test.concreteGrade,
        cube.weightKgs,
        cube.loadKn,
        cube.strength,
        test.result,
    ].map((v) => ({ content: cellText(v) })),
});
const cubeRows = (sheet) => {
    const observations = cubeObservations(sheet);
    const rows = observations.length > 0
        ? observations.map(cubeRow)
        : Array.from({ length: EMPTY_CUBE_ROWS }, (_, i) => cubeRow({ sample: i + 1, test: {}, cube: {} }));
    return [
        { kind: ROW_SUBHEAD, cells: CUBE_HEAD.map((content) => ({ content })) },
        ...rows,
        { kind: ROW_NOTE, cells: [{ content: 'Steam Cube Testing - Historical Logs of Test done in this Shift', colSpan: GRID_COLUMNS }] },
    ];
};

/**
 * The reports in the RITES daily arrangement (Report 3, 1, 2, 4, 5, 6, 7, 8), numbered in that order.
 * Hourly reports give observations(sheet) + checkPoints [label, value]; the others build their own rows.
 * Check points the duty forms do not capture yet (Drawing No., mould sleeper category, tensioning casting
 * date) print "-".
 */
export const SHIFT_REPORTS = [
    {
        key: 'moistureAnalysis', report: 3,
        title: 'Aggregate moisture content check using moisture sensor @ CC for casting of 01 bench in every Hour',
        count: (s) => list(s.moistureAnalysis).length,
        rows: moistureRows,
    },
    {
        key: 'mouldPreparation', report: 1,
        title: 'Cleaning & application of mould oil in moulds & Placement of HTS wire @ 01 No. bench having 08 moulds in every Hour',
        observations: (s) => byEntryOrder(s.mouldPreparation),
        checkPoints: [
            ['Time', (r) => fmtTime(r.preparationTime || timePart(r.createdDate))],
            ['Batch No.', (r) => r.batchNo],
            ['Bench No./Gang No.', (r) => r.benchNo],
            ['Sleeper category', notCaptured],
            ['Drawing No.', notCaptured],
            ['Cleaning of Mould', (r) => r.mouldCleaned],
            ['Application of Mould oil', (r) => r.oilApplied],
            ['Remark', (r) => r.remarks],
        ],
    },
    {
        key: 'htsWire', report: 2,
        title: 'Placement of HTS wire @ 01 Nos. bench having 08 moulds in every Hour',
        observations: (s) => byEntryOrder(s.htsWire),
        checkPoints: [
            ['Time of Observation', (r) => fmtTime(r.placementTime || timePart(r.createdDate))],
            ['Batch No.', (r) => r.batchNo],
            ['Shed No./Gang No.', (r) => r.benchNo],
            ['Sleeper category', (r) => r.sleeperType],
            ['Drawing No.', notCaptured],
            ['No of Wires', (r) => r.noOfWiresUsed],
            ['HTS wire dia', (r) => r.htsWireDiaMm],
            ['HTS wire Lay length', (r) => r.layLengthMm],
            ['Observed weight', (r) => r.observedWeightKgM],
            ['Arrangement', (r) => arrangementText(r.arrangementOk)],
            ['Status', (r) => r.overallStatus],
            ['Remark', (r) => r.remarks],
        ],
    },
    {
        key: 'wireTensioning', report: 2,
        title: 'Tensioning of HTS Wire',
        observations: (s) => mapWireTensionRecords(byEntryOrder(s.wireTensioning)),
        checkPoints: [
            ['Date of Casting', (r) => (has(r.date) ? fmtDate(r.date) : null)],
            ['Batch Number', (r) => r.batchNo],
            ['Bench No.', (r) => r.benchNo],
            ['Time of Tensioning', (r) => fmtTime(r.time)],
            ['Sleeper Category', (r) => r.sleeperType],
            ['Drawing No.', notCaptured],
            ['No. of Wires', (r) => r.wiresPerSleeper],
            ['Final Load (in KN)', (r) => r.finalLoad],
            ['Load Per Wire (in KN)', loadPerWire],
            ['Remark', notCaptured],
        ],
    },
    {
        key: 'batchWeighment', report: 4,
        title: 'Batching & Mixing of concrete in weigh batcher @ CC for casting of 01 bench in every Hour',
        observations: batchObservations,
        checkPoints: [
            ['Sensor', ({ session }) => session.moistureSensorStatus],
            ['Sand Type', ({ session }) => session.sandType],
            ['Moisture Analysis', ({ session }) => session.moistureAnalysis],
            ['Date of casting', ({ session, record }) => fmtDate(record.date || session.entryDate)],
            ['Batch No.', ({ record }) => record.batchNo],
            ['CA1 Adjusted / Actual Wt.', adjustedActual('ca1')],
            ['CA2 Adjusted / Actual Wt.', adjustedActual('ca2')],
            ['FA Adjusted / Actual Wt.', adjustedActual('fa')],
            ['Cement Adjusted / Actual Wt.', adjustedActual('cement')],
            ['Water Adjusted / Actual Vol', adjustedActual('water')],
            ['Admixture Adjusted / Actual Vol', adjustedActual('admixture')],
            ['Remark', ({ session }) => session.remarks],
        ],
    },
    {
        key: 'compaction', report: 5,
        title: 'Placement and compaction of concrete including checking of a vibrator with Tachometer @ 01 No. bench having 08 moulds in every Hour',
        observations: (s) => mapCompactionRecords(byEntryOrder(s.compaction)),
        checkPoints: [
            ['Date of casting', (r) => fmtDate(r.date)],
            ['Batch No.', (r) => r.batchNo],
            ['Bench No.', (r) => r.benchNo],
            ['Time of Casting', (r) => fmtTime(r.time)],
            ['Min RPM', rpm('minRpm')],
            ['Max RPM', rpm('maxRpm')],
            ['Min Duration (Sec)', duration],
            ['Max Duration (Sec)', duration],
            ['Remark', notCaptured],
        ],
    },
    {
        // Temperatures only: the duty screen's OK / NOT OK rule is not printed
        key: 'steamCuring', report: 6,
        title: 'Checking of Steam Curing arrangement @ 01 No. Steam Chamber in every Hour',
        observations: (s) => mapSteamCuringRecords(byEntryOrder(s.steamCuring)),
        checkPoints: [
            ['Date & Time', (r) => dateTime(r.date, r.time)],
            ['Batch No.', (r) => r.batchNo],
            ['Chamber No.', (r) => r.chamberNo],
            ['Concrete grade', (r) => r.grade],
            ['Time of LBC', (r) => fmtDateTimeText(r.lbcTime)],
            ['Stage of Steam curing', (r) => r.curingStage],
            ['Temperature', (r) => r.temperature],
            ['Remark', notCaptured],
        ],
    },
    {
        key: 'demoulding', report: 7,
        title: 'Checking of de-molding of sleepers and Visual and dimension of mould and bench @ 01 No. bench in every Hour',
        observations: (s) => byEntryOrder(s.demoulding),
        checkPoints: [
            ['Inspection Date & Time', (r) => dateTime(r.inspectionDate || datePart(r.createdDate), r.inspectionTime || timePart(r.createdDate))],
            ['Date of casting', (r) => fmtDate(r.castingDate)],
            ['Batch No.', (r) => r.batchNo],
            ['Bench No./Gang No.', (r) => r.benchNo],
            ['Sleeper Type', (r) => r.sleeperType],
            ['Process status', (r) => r.processStatus],
            ['Visual check', (r) => r.visualCheck],
            ['Dimension check', (r) => r.dimCheck],
            ['Rejected Sleeper Number & Reason of Rejection', defectiveSleepers],
            ['Overall findings/Remarks', (r) => r.overallRemarks],
            ['Remark', notCaptured],
        ],
    },
    {
        key: 'steamCubeTesting', report: 8,
        title: 'Checking of Steam Cubes @ 01 No. Steam Cube in every Hour',
        count: (s) => cubeObservations(s).length,
        rows: cubeRows,
    },
];

const reportCount = (report, sheet) => (report.count ? report.count(sheet) : report.observations(sheet).length);
const reportRows = (report, sheet) => (report.rows ? report.rows(sheet) : hourlyRows(report.observations(sheet), report.checkPoints));

/** The sections of one sheet, numbered 1..n in RITES order: the single source for the screen and the PDF. */
export const buildSheetSections = (sheet) => SHIFT_REPORTS.map((report, index) => {
    const safe = sheet || {};
    return {
        key: report.key,
        no: index + 1,
        report: report.report,
        title: report.title,
        rows: [sectionRow(index + 1, report.title), ...reportRows(report, safe)],
        isEmpty: reportCount(report, safe) === 0,
    };
});

/** Every row of the sheet's table, sections included, in print order. */
export const buildSheetRows = (sheet) => buildSheetSections(sheet).flatMap((section) => section.rows);

export const sheetRecordCount = (sheet) => SHIFT_REPORTS.reduce((total, report) => total + reportCount(report, sheet || {}), 0);
