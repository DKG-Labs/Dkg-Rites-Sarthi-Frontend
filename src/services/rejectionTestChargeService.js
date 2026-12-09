/**
 * Rejection Test Charges Service
 * IE enters the actual test charges (Rs, before GST) for a fully rejected call.
 * IBS rejection charge = (material value x slab rate % + test charges) x 1.18.
 * Kept identical in ERC, Sleeper and Rail Pad IE apps (only the base-URL import differs).
 */
import { API_BASE_URL } from './apiConfig';

const endpoint = () => `${(API_BASE_URL || '').replace(/\/api\/?$/, '')}/api/rejection-test-charges`;

const authHeaders = () => {
  const token = localStorage.getItem('token') || localStorage.getItem('authToken') || localStorage.getItem('jwtToken') || '';
  return {
    'Content-Type': 'application/json',
    ...(token && { Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}` }),
  };
};

/** Saves test charges for a call. productType: ERC / SLEEPER / RAILPAD. Throws with the server message on failure. */
export const saveRejectionTestCharges = async ({ callNumber, productType, testCharges }) => {
  const res = await fetch(endpoint(), {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ callNumber, productType, testCharges }),
  });
  const body = await res.json().catch(() => ({}));
  const code = body?.responseStatus?.statusCode;
  if (!res.ok || (code !== undefined && code !== 0)) {
    throw new Error(body?.responseStatus?.message || body?.message || 'Could not save test charges.');
  }
  return body?.responseData;
};
