/*
 * ERC Final Inspection – read / write one lot in the drafts the sub-module pages already keep in localStorage.
 * Each page stores { [lotNo]: {...} } per call; Chemical stores { chemValues, remarks, ladleValues } keyed by lot inside.
 */
import { getDimensionWeightAQL, getHardnessToeLoadAQL } from '../is2500Calculations';

const FP_SUBMODULES = [
  { key: 'visualDimensionalData_', part: 'vd' },
  { key: 'hardnessTestData_', part: 'hardness' },
  { key: 'toeLoadTestData_', part: 'toe' },
  { key: 'weightTestData_', part: 'weight' },
  { key: 'deflectionTestData_', part: 'defl' },
  { key: 'inclusionRatingData_', part: 'incl' },
  { key: 'chemicalAnalysisData_', part: 'chem' },
];

const load = (k) => {
  try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch { return null; }
};

/** Sample sizes of a lot, computed the same way as the sub-module pages. */
export const lotSampleSizes = (lotSize, customSize) => {
  const hq = getHardnessToeLoadAQL(Number(lotSize) || 0, customSize);
  const wq = getDimensionWeightAQL(Number(lotSize) || 0, customSize);
  return {
    hardness: { n1: hq.n1 || 0, n2: hq.n2 || 0 },
    weight: { n1: wq.n1 || 0, n2: wq.n2 || 0 },
    general: Math.max(6, Math.ceil((hq.n1 || 0) * 0.05)),
  };
};

/** The lot's current values from every sub-module draft (empty object where a page has no data for it). */
export const readLot = (callNo, lotNo) => {
  const lot = {};
  FP_SUBMODULES.forEach(({ key, part }) => {
    const d = load(`${key}${callNo}`) || {};
    lot[part] = part === 'chem'
      ? { values: { ...(d.chemValues?.[lotNo] || {}) }, remarks: d.remarks?.[lotNo] ?? '' }
      : JSON.parse(JSON.stringify(d[lotNo] || {}));
  });
  return lot;
};

/** Write the lot back into every sub-module draft; other lots are left untouched. */
export const writeLot = (callNo, lotNo, lot) => {
  FP_SUBMODULES.forEach(({ key, part }) => {
    const k = `${key}${callNo}`;
    const d = load(k) || {};
    if (part === 'chem') {
      d.chemValues = { ...(d.chemValues || {}), [lotNo]: lot.chem.values };
      d.remarks = { ...(d.remarks || {}), [lotNo]: lot.chem.remarks };
      d.ladleValues = d.ladleValues || [];
      // Chemical and Inclusion pages merge saved data under the draft on every open; the flag tells them this lot's
      // draft is complete, so values the Excel left empty stay empty instead of coming back from the server.
      d.excelLots = { ...(d.excelLots || {}), [lotNo]: true };
    } else {
      d[lotNo] = { ...(d[lotNo] || {}), ...lot[part], ...(part === 'incl' ? { __excel: true } : {}) };
    }
    localStorage.setItem(k, JSON.stringify(d));
  });
};
