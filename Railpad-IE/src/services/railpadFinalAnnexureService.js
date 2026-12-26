// RPF (Rail Pad final call) annexures — one backend GET per annexure (/api/railpad-annexures/*), like ERC.
import { getBaseUrl } from './apiConfig';

// Annexure id (utils/railpadFinalAnnexures.js) → backend endpoint
const ENDPOINT = {
  itp: 'itp',
  'polymer-content': 'polymer-content',
  composition: 'composition',
  visual: 'visual',
  dimension: 'dimension',
  hardness: 'physical',
  resilience: 'resilience',
  adhesion: 'adhesion',
  'nylon-cord': 'nylon-cord-weight',
  weight: 'nylon-cord-weight'
};
export const endpointOf = (annexureId) => ENDPOINT[annexureId] || 'polymer-content';

export const callNoOf = (call = {}) => call.requestId || call.call_no || call.callNo || '';
const icNoOf = (call = {}) => call.certificateNo || call.icNumber || call.icNo || call.ic_number || '';

/** Raw response of one annexure endpoint: { callNo, padType, lots, header, tests } */
export const getRailpadAnnexure = async (endpoint, call) => {
  const icNumber = icNoOf(call);
  const query = icNumber ? `?icNumber=${encodeURIComponent(icNumber)}` : '';
  const response = await fetch(`${getBaseUrl()}/railpad-annexures/${endpoint}/${encodeURIComponent(callNoOf(call))}${query}`, {
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('authToken') || ''}` }
  });
  if (!response.ok) throw new Error('Failed to fetch Rail Pad annexure data');
  const data = await response.json();
  return data.responseData || {};
};

/** Merges loaded annexure responses into the screen's shape: lots, tests, tests grouped by lot, header. */
export const mergeAnnexureResponses = (responses = []) => {
  const loaded = responses.filter(Boolean);
  if (!loaded.length) return null;
  const tests = Object.assign({}, ...loaded.map(r => r.tests || {}));
  // Show the vendor's lot numbers from the call: a tested lot keeps its number when the call has it,
  // otherwise it takes the call's lot in the same position (tests saved as "Lot 1", "Lot 2" …)
  const testLots = [...new Set(loaded.flatMap(r => r.lots || []).map(String))];
  const callLots = loaded.map(r => r.callLots).find(c => c?.length) || [];
  const lotNames = Object.fromEntries(testLots.map((lot, i) => [lot, callLots.includes(lot) ? lot : (callLots[i] || lot)]));
  const byLot = Object.fromEntries(Object.entries(tests).map(([key, rows]) =>
    [key, Object.fromEntries((rows || []).filter(r => r?.lotNo).map(r => [lotNames[String(r.lotNo)] || String(r.lotNo), r]))]));
  return {
    callNo: loaded[0].callNo,
    ibsCaseNo: loaded.map(r => r.ibsCaseNo).find(Boolean) || '',
    lotNames,
    padType: loaded.map(r => r.padType).find(Boolean) || '',
    drawingNo: loaded.map(r => r.drawingNo).find(Boolean) || '',
    lots: testLots.map(lot => lotNames[lot]),
    header: Object.assign({}, ...loaded.map(r => r.header || {})),
    offeredQtyNos: loaded.map(r => r.offeredQtyNos).find(Boolean) || 0,
    tests,
    byLot
  };
};

/** { userId: name } for process record created_by ids (Annexure-A footer); {} on error. */
export const getRailpadUserNames = async (ids = []) => {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (!unique.length) return {};
  try {
    const res = await fetch(`${getBaseUrl()}/railpad-annexures/user-names?ids=${unique.map(encodeURIComponent).join(',')}`, {
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('authToken') || ''}` }
    });
    if (!res.ok) return {};
    return (await res.json()).responseData || {};
  } catch {
    return {};
  }
};
