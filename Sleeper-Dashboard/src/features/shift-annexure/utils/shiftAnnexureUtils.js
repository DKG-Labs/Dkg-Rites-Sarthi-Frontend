import { formatToIST } from '../../../utils/helpers.js';

// Same shift codes as the Start Duty form
export const SHIFT_OPTIONS = [
    { value: 'A', label: 'Shift A' },
    { value: 'B', label: 'Shift B' },
    { value: 'C', label: 'Shift C' },
    { value: 'General', label: 'General' },
];
export const ALL_SHIFTS = 'ALL';
export const DEFAULT_RANGE_DAYS = 7;
// Kept equal to the backend's sleeper.shift-annexure.max-range-days, which validates again
export const MAX_RANGE_DAYS = 31;
export const EMPTY_CELL = '-';
export const VIEW_SINGLE = 'single';
export const VIEW_STACKED = 'stacked';
// Sheet wording shared by the screen and the PDF, from the RITES Sleeper A B C Shift Reports format.
// The daily report shows both specifications, as that format asks ("IRS-T-39-2021 / IRS-T-45-2021").
export const SHEET_TITLE = 'Process Inspection Order for Sleeper - Activity Report';
export const LETTER_REFERENCE = 'Letter No-2024/RS(G)/779/12(E3482675) Date-03.03.2025';
export const SPECIFICATION = 'Specification - IRS-T-39-2021 / IRS-T-45-2021';
export const SIGNATURE_LABEL = 'Signature of Inspecting Official';
export const SIGNATURE_ORG = 'Quality Assurance Division, RITES Ltd.';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]|$)/;
const ISO_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/;
const API_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const DMY_DASH = /^(\d{2})-(\d{2})-(\d{4})$/;
const TIME_TEXT = /^(\d{1,2}):(\d{1,2})/;

const pad2 = (n) => String(n).padStart(2, '0');
const hasValue = (v) => v !== null && v !== undefined;

// ---- Dates: plain strings and UTC arithmetic, so the device time zone never shifts a day ----
const isoToUtcMs = (iso) => {
    const m = ISO_DATE.exec(String(iso ?? ''));
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
};
const utcMsToIso = (ms) => (Number.isNaN(ms) ? '' : new Date(ms).toISOString().slice(0, 10));

export const todayIstIso = () => formatToIST(null, 'iso_date');

export const isValidIsoDate = (iso) => {
    const ms = isoToUtcMs(iso);
    return !Number.isNaN(ms) && utcMsToIso(ms) === iso;
};

export const addDaysIso = (iso, days) => utcMsToIso(isoToUtcMs(iso) + days * MS_PER_DAY);

export const isoToApi = (iso) => {
    const m = ISO_DATE.exec(String(iso ?? ''));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};

export const apiToIso = (apiDate) => {
    const m = API_DATE.exec(String(apiDate ?? ''));
    return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
};

// Inclusive number of days, as the backend counts them
export const rangeDays = (fromIso, toIso) => Math.round((isoToUtcMs(toIso) - isoToUtcMs(fromIso)) / MS_PER_DAY) + 1;

// A reversed range is swapped instead of rejected (same as the Railpad annexure)
export const normalizeRange = (fromIso, toIso) => (fromIso && toIso && fromIso > toIso
    ? { fromDate: toIso, toDate: fromIso }
    : { fromDate: fromIso, toDate: toIso });

export const validateRange = (fromIso, toIso, maxDays = MAX_RANGE_DAYS) => {
    if (!isValidIsoDate(fromIso) || !isValidIsoDate(toIso)) return 'Select both From and To dates.';
    if (fromIso > toIso) return 'From date must not be after To date.';
    if (rangeDays(fromIso, toIso) > maxDays) return `Date range must not exceed ${maxDays} days.`;
    return '';
};

export const defaultRange = (todayIso = todayIstIso()) => ({
    fromDate: addDaysIso(todayIso, -DEFAULT_RANGE_DAYS),
    toDate: todayIso,
});

// ---- Shifts ----
export const shiftCodesFor = (shiftFilter) => (shiftFilter === ALL_SHIFTS || !shiftFilter
    ? SHIFT_OPTIONS.map((o) => o.value)
    : [shiftFilter]);

export const shiftLabel = (code) => {
    const text = String(code ?? '').trim();
    const option = SHIFT_OPTIONS.find((o) => o.value.toUpperCase() === text.toUpperCase());
    return option ? option.label : (text || EMPTY_CELL);
};

// One sheet per date + shift + location (RITES: separate report per date, shift and shed)
export const sheetKey = (sheet) => `${sheet?.shiftDate}|${sheet?.shift}|${sheet?.location ?? ''}`;

// ---- Plants: same parsing as the Start Duty form (array names are whitespace-collapsed, legacy names kept) ----
const collapse = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

const unitOptionsFromCompanies = (companies) => {
    const byUnit = new Map();
    companies.forEach((comp) => {
        const companyName = collapse(comp?.companyName);
        if (!companyName) return;
        (comp.unitNames || []).map(collapse).filter(Boolean).forEach((unit) => {
            // A later company wins, as in the Start Duty form's unit -> vendor map
            byUnit.set(unit, { value: unit, label: unit, vendorCode: comp.vendorCode || '', companyName });
        });
    });
    return Array.from(byUnit.values());
};

const unitOptionsFromLegacy = (mapping) => {
    const companyUnitMap = mapping.companyUnitMap || {};
    const units = new Set([
        ...(Array.isArray(mapping.unitNames) ? mapping.unitNames : []),
        ...Object.values(companyUnitMap).flat(),
    ]);
    const singleCompany = Array.isArray(mapping.companyNames) && mapping.companyNames.length === 1 ? mapping.companyNames[0] : '';
    return Array.from(units).filter(Boolean).map((unit) => {
        const mapped = mapping.unitVendorMap?.[unit];
        const vendorCode = (mapped && typeof mapped === 'object' && mapped.vendorCode) || mapping.vendorCode || '';
        const owner = Object.keys(companyUnitMap).find((c) => (companyUnitMap[c] || []).includes(unit));
        return { value: unit, label: unit, vendorCode, companyName: owner || mapping.companyName || singleCompany };
    });
};

export const buildUnitOptions = (mapping) => {
    if (Array.isArray(mapping)) return unitOptionsFromCompanies(mapping);
    if (mapping && typeof mapping === 'object') return unitOptionsFromLegacy(mapping);
    return [];
};

// Duty plant when it is one of the mapped plants, else the only plant, else none
export const pickDefaultPlant = (plants, dutyStarted, dutyUnit) => {
    if (dutyStarted && dutyUnit && plants.some((p) => p.value === dutyUnit)) return dutyUnit;
    return plants.length === 1 ? plants[0].value : '';
};

export const validateFilters = (plant, fromIso, toIso) => {
    if (!plant) return 'Select a plant.';
    if (!plant.vendorCode) return `No vendor code is mapped to ${plant.value}.`;
    return validateRange(fromIso, toIso);
};

export const buildRequest = (plant, range, shiftFilter) => ({
    plantId: plant.value,
    vendorCode: plant.vendorCode,
    fromDate: isoToApi(range.fromDate),
    toDate: isoToApi(range.toDate),
    shifts: shiftCodesFor(shiftFilter),
});

// ---- Cell formatting ----
export const cellText = (value) => {
    if (!hasValue(value)) return EMPTY_CELL;
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    const text = String(value).trim();
    return text === '' || text === '\u2014' || text === '\u2013' ? EMPTY_CELL : text;
};

export const fmtDate = (value) => {
    if (Array.isArray(value)) return value.length >= 3 ? `${pad2(value[2])}/${pad2(value[1])}/${value[0]}` : EMPTY_CELL;
    const text = cellText(value);
    const iso = ISO_DATE_PREFIX.exec(text);
    if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
    const dmy = DMY_DASH.exec(text);
    return dmy ? `${dmy[1]}/${dmy[2]}/${dmy[3]}` : text;
};

export const fmtTime = (value) => {
    if (Array.isArray(value)) return value.length >= 2 ? `${pad2(value[0])}:${pad2(value[1])}` : EMPTY_CELL;
    if (value && typeof value === 'object') {
        return hasValue(value.hour) ? `${pad2(value.hour)}:${pad2(value.minute ?? 0)}` : EMPTY_CELL;
    }
    const text = cellText(value);
    const dateTime = ISO_DATE_TIME.exec(text);
    if (dateTime) return `${dateTime[4]}:${dateTime[5]}`;
    const time = TIME_TEXT.exec(text);
    return time ? `${pad2(time[1])}:${pad2(time[2])}` : text;
};

// Free-text times (e.g. time of LBC) stay as entered unless they are ISO date-times
export const fmtDateTimeText = (value) => {
    const text = cellText(value);
    const m = ISO_DATE_TIME.exec(text);
    return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : text;
};

// Date / time part of an ISO created-date, the duty screens' fallback when no entry date/time was saved
export const datePart = (dateTime) => (typeof dateTime === 'string' ? dateTime.split('T')[0] : '');
export const timePart = (dateTime) => (typeof dateTime === 'string' ? dateTime.substring(11, 16) : '');

// Fixed decimals only where the duty screens also round (totals, averages, load per wire)
export const fixed = (value, decimals) => {
    const n = typeof value === 'number' ? value : parseFloat(value);
    return Number.isFinite(n) ? n.toFixed(decimals) : EMPTY_CELL;
};

const PDF_REPLACEMENTS = [
    [/[\u2010-\u2015\u2212]/g, '-'],
    [/[\u2018\u2019\u201A\u2032]/g, "'"],
    [/[\u201C\u201D\u201E\u2033]/g, '"'],
    [/\u2026/g, '...'],
    [/[\u00A0\u2007\u202F\t]/g, ' '],
    [/\u2022/g, '-'],
];

// jsPDF's standard fonts cover Latin-1 only, so anything else is replaced instead of printing as garbage
export const toPdfText = (value) => PDF_REPLACEMENTS
    .reduce((text, [pattern, to]) => text.replace(pattern, to), String(value ?? ''))
    .replace(/[^\n\x20-\x7E\xA1-\xFF]/g, '?');

const fileSafe = (s) => String(s ?? '').replace(/[^A-Za-z0-9-]+/g, '_').replace(/^_+|_+$/g, '');

export const buildFileName = (meta, sheets) => {
    const single = sheets[0];
    const location = single?.location ? `_${single.location}` : '';
    const scope = sheets.length === 1
        ? `${apiToIso(single.shiftDate) || single.shiftDate}_Shift_${single.shift}${location}`
        : `${meta.fromDate}_to_${meta.toDate}`;
    return `Sleeper_Process_Annexure_${fileSafe(meta.plant)}_${fileSafe(scope)}.pdf`;
};
