// Forging die condition, recorded hour-wise in the Process Static Periodic Check (like the 8 Hr Grid, 100%).
// Shared by the Static Check page (entry) and the Process Dashboard (at least one hour recorded before
// Shift Completed / Finish Inspection).

export const DIE_CHECK_OPTIONS = [
  { value: 'OK', label: 'OK' },
  { value: 'NOT OK', label: 'Not OK' },
  { value: 'NO PRODUCTION', label: 'No Production' }
];

const HOURS = 8;

/** localStorage key of one line's hourly grid for a call and shift. */
export const dieCheckStorageKey = (callNo, lineKey, shift) => `processDieCheck_${callNo}_${lineKey}_${shift}`;

/** The IE checks the die in some hours only (e.g. 1–2 per shift): at least one hour must be recorded. */
export const isDieGridComplete = (hourly = []) =>
  Array.from({ length: HOURS }, (_, i) => hourly[i]).some(v => DIE_CHECK_OPTIONS.some(o => o.value === v));

/** Die in good condition: no hour marked NOT OK. */
export const dieGridOk = (hourly = []) => !hourly.includes('NOT OK');

/** Saved grid of a line (empty when the Static Check was not filled in this browser). */
export const readDieGrid = (callNo, lineKey, shift) => {
  try {
    return JSON.parse(localStorage.getItem(dieCheckStorageKey(callNo, lineKey, shift)) || '[]');
  } catch {
    return [];
  }
};

/** localStorage key of a line's full Static Check payload, saved by the dashboard at Shift Completed / Finish. */
export const staticPayloadKey = (callNo, lineKey, shift) => `processStaticPayload_${callNo}_${lineKey}_${shift}`;

export const readStaticPayload = (callNo, lineKey, shift) => {
  try {
    return JSON.parse(localStorage.getItem(staticPayloadKey(callNo, lineKey, shift)) || 'null');
  } catch {
    return null;
  }
};
