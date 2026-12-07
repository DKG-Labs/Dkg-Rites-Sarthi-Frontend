/**
 * Call value rule (≥ ₹50 lakh incl. GST needs a Regular IE) – Call Desk API.
 */
import { API_BASE_URL, getAuthHeaders } from '../../../services/apiConfig';

/** Product of a call number, same rule as the backend (SR/SP/SF Sleeper, RR/RP/RF Rail Pad, else ERC). */
export const productOfCall = (callNo = '') => {
  const u = String(callNo).trim().toUpperCase();
  if (/^S[RPF]/.test(u)) return 'SLEEPER';
  if (/^R[RPF]/.test(u)) return 'RAIL_PAD';
  return 'ERC';
};

/** Call value incl. GST + mapped IEs with their Regular flag. */
export const fetchCallValueInfo = async (callNo) => {
  const params = new URLSearchParams({ product: productOfCall(callNo), callNo });
  const response = await fetch(`${API_BASE_URL}/api/call-value/info?${params.toString()}`, {
    headers: getAuthHeaders(),
  });
  const json = await response.json();
  if (!response.ok || json?.responseStatus?.statusCode !== 0) {
    throw new Error(json?.responseStatus?.message || 'Could not load call value');
  }
  return json.responseData;
};

/** ₹ in Indian grouping, no decimals; '-' when not available. */
export const formatRupees = (value) =>
  value === null || value === undefined || value === ''
    ? '-'
    : `₹${Math.round(Number(value)).toLocaleString('en-IN')}`;

/** A row parked by the call value rule (not an override note). */
export const isParkedCall = (call) => typeof call?.parkReason === 'string' && call.parkReason.startsWith('Parked');
