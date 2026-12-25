// IE-edited Rail Pad (RPF) ITP observations — own API and tables, separate from ERC.
import { getBaseUrl } from './apiConfig';

const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('authToken') || ''}` });
const base = (callNo) => `${getBaseUrl()}/railpad-itp-observations/${encodeURIComponent(callNo)}`;

/** { rowKey (ITP S.No.): observation } of a call's edited rows; {} when none or on error. */
export const getRailpadItpEdits = async (callNo) => {
  if (!callNo) return {};
  try {
    const res = await fetch(base(callNo), { headers: headers() });
    if (!res.ok) return {};
    const body = await res.json();
    return Object.fromEntries((body?.responseData || []).map(r => [r.rowKey, r.observation]));
  } catch {
    return {};
  }
};

/** Saves [{ rowKey, observation }]; blank text resets a row to the system text. */
export const saveRailpadItpEdits = async (callNo, observations) => {
  const res = await fetch(base(callNo), { method: 'PUT', headers: headers(), body: JSON.stringify(observations) });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.responseStatus?.message || 'Could not save ITP observations');
  }
  return res.json();
};
