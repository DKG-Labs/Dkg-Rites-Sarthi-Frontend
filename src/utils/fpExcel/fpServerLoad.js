/*
 * ERC Final Inspection – load saved (server) data into the sub-module drafts before an Excel download / upload.
 *
 * Five pages (Visual & Dimensional, Hardness, Toe Load, Weight, Deflection) read the server only when they have no
 * draft yet; for those, a missing draft is built here exactly as the page builds it on first open.
 * Inclusion and Chemical always merge the server under the draft (non-empty draft values win, or the whole draft for
 * lots filled from the lot Excel); the same merge is applied here, so the draft equals what the page would show.
 * The mapping below mirrors the pages' own load code – keep both in step if a page's mapping changes.
 */
import {
  getHardnessTestsByCall,
  getToeLoadTestsByCall,
  getWeightTestsByCall,
  getApplicationDeflectionByCallNo,
  getDimensionalInspectionByCallNo,
  getDepthOfDecarburizationByCall,
  getInclusionRatingByCall,
  getMicrostructureTestByCall,
  getFreedomFromDefectsTestByCall,
  getChemicalAnalysisByCall,
  getLadleValuesByCall,
} from '../../services/finalInspectionSubmoduleService';
import { getVisualInspectionByCallNo, getDimensionalInspectionFlatByCallNo } from '../../services/finalVisualDimensionalService';
import { getDimensionWeightAQL, getHardnessToeLoadAQL } from '../is2500Calculations';

const read = (k) => { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch { return null; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const rows = (res) => res?.responseData || [];
const str = (v) => (v != null ? String(v) : '');
const num = (v) => (v === '' || v === null || v === undefined || isNaN(v) ? 0 : Number(v));
const filled = (v) => v !== '' && v !== null && v !== undefined;
const emptyIncl = () => ({ A: '', AType: '', B: '', BType: '', C: '', CType: '', D: '', DType: '' });

/** Sample values (samplingNo 1 / 2) into fixed-size arrays, as the hardness / toe / weight pages do. */
const fillSamples = (target, key, record, n1, n2) => {
  [[1, `${key}1st`, n1], [2, `${key}2nd`, n2]].forEach(([no, k, n]) => {
    const list = (record.samples || []).filter(s => s.samplingNo === no).sort((a, b) => a.sampleNo - b.sampleNo);
    if (!list.length) return;
    target[k] = Array(n).fill('');
    list.forEach(s => { if (s.sampleNo > 0 && s.sampleNo <= n) target[k][s.sampleNo - 1] = s.sampleValue ? String(s.sampleValue) : ''; });
  });
};

const samplesTest = async (callNo, lots, draftKey, key, fetcher, aqlOf) => {
  const res = await fetcher(callNo);
  const merged = {};
  lots.forEach(l => {
    const q = aqlOf(l);
    merged[l.lotNo] = { [`${key}1st`]: Array(q.n1).fill(''), [`${key}2nd`]: Array(q.n2).fill(''), remarks: '' };
  });
  rows(res).forEach(r => {
    const l = lots.find(x => x.lotNo === r.lotNo);
    if (!l || !merged[r.lotNo]) return;
    const q = aqlOf(l);
    fillSamples(merged[r.lotNo], key, r, q.n1, q.n2);
    merged[r.lotNo].remarks = r.remarks || '';
  });
  save(`${draftKey}${callNo}`, merged);
};

const visualDim = async (callNo, lots, dwAql) => {
  const [vRes, dRes] = await Promise.all([getVisualInspectionByCallNo(callNo), getDimensionalInspectionFlatByCallNo(callNo)]);
  const merged = {};
  const blank = ['visualR1', 'visualR2', 'visualRemark', 'dimMainGo1', 'dimMainNoGo1', 'dimFallGo1', 'dimFallNoGo1', 'dimFlatGo1',
    'dimFlatNoGo1', 'dimMainGo2', 'dimMainNoGo2', 'dimFallGo2', 'dimFallNoGo2', 'dimFlatGo2', 'dimFlatNoGo2', 'dimRemark'];
  lots.forEach(l => { merged[l.lotNo] = Object.fromEntries(blank.map(k => [k, ''])); });
  const lotOf = (no) => lots.find(l => String(l.lotNo) === String(no));

  rows(vRes).forEach(r => {
    const m = merged[r.lotNo];
    if (!m) return;
    const l = lotOf(r.lotNo);
    if (r.firstSampleRejected != null) m.visualR1 = String(r.firstSampleRejected);
    const r1 = r.firstSampleRejected != null ? Number(r.firstSampleRejected) : null;
    const q = l ? dwAql(l) : null;
    const is2ndReq = q && r1 !== null ? r1 > q.ac1 && r1 < q.re1 : false;
    if (is2ndReq && r.secondSampleRejected != null) m.visualR2 = String(r.secondSampleRejected);
    else m.visualR2 = r.secondSampleRejected > 0 ? String(r.secondSampleRejected) : '';
    m.visualRemark = r.remarks || '';
  });

  rows(dRes).forEach(r => {
    const m = merged[r.lotNo];
    if (!m) return;
    const or = (a, b) => (a != null ? String(a) : str(b));
    m.dimMainGo1 = or(r.firstSampleMainBoxGo, r.firstSampleGoGaugeFail);
    m.dimMainNoGo1 = or(r.firstSampleMainBoxNoGo, r.firstSampleNoGoFail);
    m.dimFallGo1 = str(r.firstSampleFallingGo);
    m.dimFallNoGo1 = str(r.firstSampleFallingNoGo);
    m.dimFlatGo1 = or(r.firstSampleFlatBearingGo, r.firstSampleFlatBearingFail);
    m.dimFlatNoGo1 = str(r.firstSampleFlatBearingNoGo);
    const l = lotOf(r.lotNo);
    const r1 = num(m.dimMainGo1) + num(m.dimMainNoGo1) + num(m.dimFallGo1) + num(m.dimFallNoGo1) + num(m.dimFlatGo1) + num(m.dimFlatNoGo1);
    const q = l ? dwAql(l) : null;
    if (q && r1 > q.ac1 && r1 < q.re1) {
      m.dimMainGo2 = or(r.secondSampleMainBoxGo, r.secondSampleGoGaugeFail);
      m.dimMainNoGo2 = or(r.secondSampleMainBoxNoGo, r.secondSampleNoGoFail);
      m.dimFallGo2 = str(r.secondSampleFallingGo);
      m.dimFallNoGo2 = str(r.secondSampleFallingNoGo);
      m.dimFlatGo2 = or(r.secondSampleFlatBearingGo, r.secondSampleFlatBearingFail);
      m.dimFlatNoGo2 = str(r.secondSampleFlatBearingNoGo);
    } else {
      const pos = (v) => (v > 0 ? String(v) : '');
      m.dimMainGo2 = pos(r.secondSampleMainBoxGo);
      m.dimMainNoGo2 = pos(r.secondSampleMainBoxNoGo);
      m.dimFallGo2 = pos(r.secondSampleFallingGo);
      m.dimFallNoGo2 = pos(r.secondSampleFallingNoGo);
      m.dimFlatGo2 = pos(r.secondSampleFlatBearingGo);
      m.dimFlatNoGo2 = pos(r.secondSampleFlatBearingNoGo);
    }
    m.dimRemark = r.remarks || '';
  });
  save(`visualDimensionalData_${callNo}`, merged);
};

const deflection = async (callNo, lots) => {
  const [dRes, fRes] = await Promise.all([getDimensionalInspectionByCallNo(callNo), getApplicationDeflectionByCallNo(callNo)]);
  const merged = {};
  lots.forEach(l => {
    merged[l.lotNo] = { dimGo1: '', dimNoGo1: '', dimFlat1: '', dimGo2: '', dimNoGo2: '', dimFlat2: '', dimRemarks: '',
      deflectionR1: '', deflectionR2: '', deflectionRemarks: '' };
  });
  const first = (r, no) => (r.samples || []).filter(s => s.samplingNo === no)[0];
  rows(dRes).forEach(r => {
    const m = merged[r.lotNo];
    if (!m) return;
    [[1, '1'], [2, '2']].forEach(([no, sfx]) => {
      const s = first(r, no);
      if (!s) return;
      m[`dimGo${sfx}`] = str(s.goGaugeFailed);
      m[`dimNoGo${sfx}`] = str(s.noGoGaugeFailed);
      m[`dimFlat${sfx}`] = str(s.flatnessFailed);
    });
    m.dimRemarks = r.remarks || '';
  });
  rows(fRes).forEach(r => {
    const m = merged[r.lotNo];
    if (!m) return;
    const s1 = first(r, 1);
    const s2 = first(r, 2);
    if (s1) m.deflectionR1 = str(s1.noOfSamplesFailed);
    if (s2) m.deflectionR2 = str(s2.noOfSamplesFailed);
    m.deflectionRemarks = r.remarks || '';
  });
  save(`deflectionTestData_${callNo}`, merged);
};

const inclusion = async (callNo, lots, hAql) => {
  const [dec, inc, mic, def] = await Promise.all([
    getDepthOfDecarburizationByCall(callNo), getInclusionRatingByCall(callNo),
    getMicrostructureTestByCall(callNo), getFreedomFromDefectsTestByCall(callNo),
  ]);
  const merged = {};
  lots.forEach(l => {
    const g = Math.max(6, Math.ceil(hAql(l).n1 * 0.05));
    merged[l.lotNo] = {
      microstructure1st: Array(g).fill(''), microstructure2nd: Array(g).fill(''),
      decarb1st: Array(g).fill(''), decarb2nd: Array(g).fill(''),
      inclusion1st: Array(g).fill(null).map(emptyIncl), inclusion2nd: Array(g).fill(null).map(emptyIncl),
      defects1st: Array(g).fill(''), defects2nd: Array(g).fill(''),
      microstructureRemarks: '', decarbRemarks: '', inclusionRemarks: '', defectsRemarks: '',
    };
  });
  const each = (res, remarkKey, fn) => rows(res).forEach(t => {
    const m = t.lotNo && merged[t.lotNo];
    if (!m) return;
    m[remarkKey] = t.remarks || '';
    (t.samples || []).forEach(s => { if (s.samplingNo === 1 || s.samplingNo === 2) fn(m, s, s.samplingNo === 1 ? '1st' : '2nd'); });
  });
  each(dec, 'decarbRemarks', (m, s, k) => { m[`decarb${k}`][s.sampleNo - 1] = s.sampleValue || ''; });
  each(inc, 'inclusionRemarks', (m, s, k) => {
    m[`inclusion${k}`][s.sampleNo - 1] = Object.fromEntries(['A', 'B', 'C', 'D'].flatMap(t => [
      [t, s[`sampleValue${t}`] || ''],
      [`${t}Type`, s[`sampleValue${t}`] && s[`sampleType${t}`] ? s[`sampleType${t}`] : ''],
    ]));
  });
  each(mic, 'microstructureRemarks', (m, s, k) => { m[`microstructure${k}`][s.sampleNo - 1] = s.sampleType || ''; });
  each(def, 'defectsRemarks', (m, s, k) => { m[`defects${k}`][s.sampleNo - 1] = s.sampleType || ''; });

  // Draft values win where filled (same rule as the page)
  const persisted = read(`inclusionRatingData_${callNo}`) || {};
  Object.keys(persisted).forEach(lotNo => {
    const m = merged[lotNo];
    const p = persisted[lotNo];
    if (!m || !p) return;
    if (p.__excel) { merged[lotNo] = { ...m, ...p }; return; } // filled from the lot Excel: taken as it is
    ['microstructure1st', 'microstructure2nd', 'decarb1st', 'decarb2nd', 'defects1st', 'defects2nd'].forEach(k => {
      (p[k] || []).forEach((v, i) => { if (filled(v)) m[k][i] = v; });
    });
    ['inclusion1st', 'inclusion2nd'].forEach(k => {
      (p[k] || []).forEach((s, i) => {
        if (!s || typeof s !== 'object' || !m[k][i]) return;
        ['A', 'B', 'C', 'D', 'AType', 'BType', 'CType', 'DType'].forEach(f => {
          if (!filled(s[f])) return;
          if (f.endsWith('Type') && !filled(s[f.replace('Type', '')])) return;
          m[k][i][f] = s[f];
        });
      });
    });
    ['microstructureRemarks', 'decarbRemarks', 'inclusionRemarks', 'defectsRemarks'].forEach(k => { if (p[k]) m[k] = p[k]; });
  });
  save(`inclusionRatingData_${callNo}`, merged);
};

const chemical = async (callNo) => {
  const [cRes, lRes] = await Promise.all([getChemicalAnalysisByCall(callNo), getLadleValuesByCall(callNo)]);
  const persisted = read(`chemicalAnalysisData_${callNo}`) || {};
  const prevValues = persisted.chemValues || {};
  const prevRemarks = persisted.remarks || {};
  const excelLots = persisted.excelLots || {};
  const data = cRes?.responseData || cRes?.data || [];
  let chemValues = prevValues;
  let remarks = prevRemarks;
  if (Array.isArray(data) && data.length) {
    const chemMap = {};
    const remarksMap = {};
    data.forEach(c => {
      chemMap[c.lotNo] = { c: c.carbonPercent, si: c.siliconPercent, mn: c.manganesePercent, s: c.sulphurPercent, p: c.phosphorusPercent };
      remarksMap[c.lotNo] = c.remarks || '';
    });
    chemValues = { ...chemMap };
    Object.keys(prevValues).forEach(lotNo => {
      if (excelLots[lotNo]) {
        chemValues[lotNo] = { ...prevValues[lotNo] };
      } else if (chemValues[lotNo]) {
        Object.keys(prevValues[lotNo] || {}).forEach(el => {
          if (prevValues[lotNo][el] !== '' && prevValues[lotNo][el] !== undefined) chemValues[lotNo][el] = prevValues[lotNo][el];
        });
      } else {
        chemValues[lotNo] = prevValues[lotNo];
      }
    });
    remarks = { ...remarksMap };
    Object.keys(prevRemarks).forEach(lotNo => {
      if (excelLots[lotNo] || (prevRemarks[lotNo] !== '' && prevRemarks[lotNo] !== undefined)) remarks[lotNo] = prevRemarks[lotNo];
    });
  }
  save(`chemicalAnalysisData_${callNo}`, { chemValues, remarks, ladleValues: rows(lRes).length ? rows(lRes) : (persisted.ladleValues || []), excelLots });
};

/**
 * Make sure every sub-module draft of the call holds the saved data.
 * @param {string} callNo
 * @param {{ lotNo: string, lotSize: number }[]} lots  all lots of the call
 * @param {object} customSizes                        fpCustomSampleSizes of the call
 */
export const loadFpDrafts = async (callNo, lots, customSizes = {}) => {
  const hAql = (l) => getHardnessToeLoadAQL(Number(l.lotSize || l.offeredQty) || 0, customSizes[l.lotNo]);
  const dwAql = (l) => getDimensionWeightAQL(Number(l.lotSize || l.offeredQty) || 0, customSizes[l.lotNo]);
  const missing = (k) => !read(`${k}${callNo}`);
  const jobs = [
    missing('visualDimensionalData_') && visualDim(callNo, lots, dwAql),
    missing('hardnessTestData_') && samplesTest(callNo, lots, 'hardnessTestData_', 'hardness', getHardnessTestsByCall, hAql),
    missing('toeLoadTestData_') && samplesTest(callNo, lots, 'toeLoadTestData_', 'toe', getToeLoadTestsByCall, hAql),
    missing('weightTestData_') && samplesTest(callNo, lots, 'weightTestData_', 'weight', getWeightTestsByCall, dwAql),
    missing('deflectionTestData_') && deflection(callNo, lots),
    inclusion(callNo, lots, hAql),
    chemical(callNo),
  ].filter(Boolean);
  await Promise.all(jobs);
};
