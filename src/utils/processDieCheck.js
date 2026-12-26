// Forging die condition, recorded hour-wise in the Process Static Periodic Check (like the 8 Hr Grid, 100%).
// Shared by the Static Check page (entry) and the Process Dashboard (saves it at Shift Completed / Finish Inspection).

// Hours left empty mean no production (register remark "No Production" when every hour is empty)
export const DIE_CHECK_OPTIONS = [
  { value: 'OK', label: 'OK' },
  { value: 'NOT OK', label: 'Not OK' }
];

/** Die in good condition: no hour marked NOT OK. */
export const dieGridOk = (hourly = []) => !hourly.includes('NOT OK');

/** localStorage key of a line's full Static Check payload, saved by the dashboard at Shift Completed / Finish. */
export const staticPayloadKey = (callNo, lineKey, shift) => `processStaticPayload_${callNo}_${lineKey}_${shift}`;

export const readStaticPayload = (callNo, lineKey, shift) => {
  try {
    return JSON.parse(localStorage.getItem(staticPayloadKey(callNo, lineKey, shift)) || 'null');
  } catch {
    return null;
  }
};
