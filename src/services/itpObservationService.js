// IE-edited ITP observations (stage ER = raw material, EF = final). Edited text replaces the system text.
import { API_BASE_URL, getAuthHeaders } from './apiConfig';

const base = (callNo) => `${API_BASE_URL}/api/itp-observations/${encodeURIComponent(callNo)}`;

const readError = async (res, fallback) => {
  const body = await res.json().catch(() => null);
  return body?.responseStatus?.message || body?.message || fallback;
};

/** { rowKey: observation } of a call's edited rows for a stage; {} when none or on error. */
export const getItpObservationEdits = async (callNo, stage) => {
  if (!callNo || !stage) return {};
  try {
    const res = await fetch(`${base(callNo)}?stage=${encodeURIComponent(stage)}`, { headers: getAuthHeaders() });
    if (!res.ok) return {};
    const body = await res.json();
    return Object.fromEntries((body?.responseData || []).map(r => [r.rowKey, r.observation]));
  } catch {
    return {};
  }
};

/** Saves edited rows [{ rowKey, observation }]; blank text resets a row to the system text. */
export const saveItpObservationEdits = async (callNo, stage, observations) => {
  const res = await fetch(base(callNo), {
    method: 'PUT',
    headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ stage, observations })
  });
  if (!res.ok) throw new Error(await readError(res, 'Could not save ITP observations'));
  return res.json();
};
