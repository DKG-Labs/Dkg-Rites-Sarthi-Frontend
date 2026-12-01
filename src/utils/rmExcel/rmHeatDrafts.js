/*
 * Read / write one heat's Visual, Dimensional and Material Test values in the same browser drafts the
 * sub-module pages use (keys and shapes copied from VisualInspectionPage, RawMaterialDimensionalPage,
 * MaterialTestingPage), so an Excel upload looks exactly like values typed on those pages.
 */
import { VISUAL_DEFECTS, DIM_SAMPLES, MATERIAL_SAMPLES, MATERIAL_FIELDS } from './rmTemplateLayout';

const KEYS = {
  visual: 'visual_inspection_draft_data',
  dimensional: 'dimensional_check_draft_data',
  material: 'material_testing_draft_data',
};

const shiftSuffix = () => {
  const shift = sessionStorage.getItem('inspectionShift');
  return shift ? `_${shift}` : '';
};

const read = (key) => {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
};

/** Draft as stored: shift key first, then plain key (same order the pages use). */
const readDraft = (base, callNo) => read(`${base}_${callNo}${shiftSuffix()}`) || read(`${base}_${callNo}`);

const emptyVisual = () => ({
  selectedDefects: VISUAL_DEFECTS.reduce((a, d) => { a[d] = false; return a; }, {}),
  defectCounts: VISUAL_DEFECTS.reduce((a, d) => { a[d] = ''; return a; }, {}),
  otherRemarks: '',
  allDefectsRemark: '',
});
const emptyDim = () => ({ dimSamples: Array.from({ length: DIM_SAMPLES }, () => ({ diameter: '' })) });
const emptySample = () => MATERIAL_FIELDS.reduce((a, [k]) => { a[k] = ''; return a; }, {});
const emptyMaterial = () => ({ samples: Array.from({ length: MATERIAL_SAMPLES }, emptySample) });

const up = (h) => String(h || '').trim().toUpperCase();

/**
 * Current values of one heat. Visual is keyed by heat no. as given; Dimensional / Material by upper-case heat no.
 * @param {string} callNo
 * @param {string} heatNo
 * @param {number} heatIndex position of the heat (pages fall back to it for old array-format drafts)
 */
export const readHeat = (callNo, heatNo, heatIndex = 0) => {
  const v = readDraft(KEYS.visual, callNo);
  const d = readDraft(KEYS.dimensional, callNo)?.heatDimData;
  const m = (() => { const x = readDraft(KEYS.material, callNo); return x?.materialData || x; })();
  // Pages and the dashboard restore key heats in UPPER CASE; older drafts may use the heat no. as given
  const pick = (store, key) => {
    if (!store) return null;
    if (Array.isArray(store)) return store[heatIndex] || null;
    return store[up(key)] || store[key] || null;
  };
  const visual = pick(v, heatNo);
  const dimensional = pick(d, up(heatNo));
  const material = pick(m, up(heatNo));
  return {
    visual: { ...emptyVisual(), ...(visual || {}) },
    dimensional: { ...emptyDim(), ...(dimensional || {}) },
    material: { ...emptyMaterial(), ...(material || {}) },
  };
};

/** Write one heat into the three drafts, keeping every other heat's values as they are. */
export const writeHeat = (callNo, heatNo, heatIndex, heat) => {
  const sfx = shiftSuffix();

  // Visual: { [HEATNO]: {...} } – UPPER CASE like the page's edit handlers and the dashboard restore
  // (old array drafts are converted to the keyed form; a duplicate as-given key is dropped)
  const vKey = `${KEYS.visual}_${callNo}${sfx}`;
  let v = readDraft(KEYS.visual, callNo);
  if (!v || Array.isArray(v)) v = {};
  if (heatNo !== up(heatNo)) delete v[heatNo];
  v[up(heatNo)] = heat.visual;
  localStorage.setItem(vKey, JSON.stringify(v));

  // Dimensional: { heatDimData: { [HEATNO]: {...} } }
  const dKey = `${KEYS.dimensional}_${callNo}${sfx}`;
  const dRaw = readDraft(KEYS.dimensional, callNo) || {};
  const dims = (dRaw.heatDimData && !Array.isArray(dRaw.heatDimData)) ? dRaw.heatDimData : {};
  dims[up(heatNo)] = heat.dimensional;
  localStorage.setItem(dKey, JSON.stringify({ ...dRaw, heatDimData: dims }));

  // Material: { materialData: { [HEATNO]: {...} } } – the page writes both the shift and the plain key
  const mRaw = readDraft(KEYS.material, callNo) || {};
  const mats = (mRaw.materialData && !Array.isArray(mRaw.materialData)) ? mRaw.materialData : {};
  mats[up(heatNo)] = heat.material;
  const mPayload = JSON.stringify({ ...mRaw, materialData: mats });
  localStorage.setItem(`${KEYS.material}_${callNo}${sfx}`, mPayload);
  localStorage.setItem(`${KEYS.material}_${callNo}`, mPayload);

  // Dashboard statuses listen for this
  window.dispatchEvent(new Event('rm:statusRefresh'));
  return heatIndex;
};
