/*
 * RITES: "Separate Report has to be made for Separate Date, Shift & Shed". The backend returns one sheet per
 * date + shift; each is split here into one sheet per location (Line / Shed) as each stage saved it.
 */

// Where each stage keeps the Line / Shed it was recorded at (field names from the response DTOs)
const LOCATION_OF = {
    batchWeighment: (r) => r.location || r.lineNo,
    mouldPreparation: (r) => r.lineShedNo,
    htsWire: (r) => r.lineShedNo,
    wireTensioning: (r) => r.location,
    compaction: (r) => r.location,
    steamCuring: (r) => r.location,
    steamCube: (r) => r.lineNo || r.shedNo,
    steamCubeTesting: (r) => r.location,
    demoulding: (r) => r.lineShedNo,
};

// Moisture analysis is done once at the concrete plant for the shift and has no location,
// so it belongs on every location sheet of that shift
const SHIFT_WIDE_STAGES = ['moistureAnalysis'];

// Records saved without a location ("N/A" is the duty forms' placeholder) share one sheet
export const NO_LOCATION = '';
const PLACEHOLDERS = new Set(['', '-', 'N/A', 'NA']);

const list = (value) => (Array.isArray(value) ? value : []);

export const normalizeLocation = (value) => {
    const text = String(value ?? '').replace(/\s+/g, ' ').trim();
    return PLACEHOLDERS.has(text.toUpperCase()) ? NO_LOCATION : text;
};

// Line I, Line II, ... Shed I, Shed II; records without a location last
const byLocation = (a, b) => {
    if (a.location === b.location) return 0;
    if (a.location === NO_LOCATION) return 1;
    if (b.location === NO_LOCATION) return -1;
    return a.location.localeCompare(b.location, undefined, { numeric: true, sensitivity: 'base' });
};

const emptyLocationSheet = (sheet, location) => ({
    ...Object.fromEntries([...Object.keys(LOCATION_OF), ...SHIFT_WIDE_STAGES].map((key) => [key, []])),
    shiftDate: sheet.shiftDate,
    shift: sheet.shift,
    location,
});

/** One sheet per location of a date + shift sheet; a shift with only shift-wide records keeps one sheet. */
export const splitSheetByLocation = (sheet) => {
    const byLoc = new Map();
    const sheetFor = (location) => {
        if (!byLoc.has(location)) byLoc.set(location, emptyLocationSheet(sheet, location));
        return byLoc.get(location);
    };
    Object.entries(LOCATION_OF).forEach(([key, locationOf]) => {
        list(sheet?.[key]).forEach((record) => sheetFor(normalizeLocation(locationOf(record)))[key].push(record));
    });
    if (byLoc.size === 0) sheetFor(NO_LOCATION);
    const sheets = Array.from(byLoc.values()).sort(byLocation);
    sheets.forEach((s) => SHIFT_WIDE_STAGES.forEach((key) => { s[key] = list(sheet?.[key]); }));
    return sheets;
};

export const splitSheetsByLocation = (sheets) => list(sheets).flatMap(splitSheetByLocation);
