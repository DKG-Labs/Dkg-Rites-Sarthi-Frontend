/**
 * Process calls (ERC EP / Rail Pad RPP) auto-withdraw – admin APIs.
 */
import { API_BASE_URL, getAuthHeaders } from './apiConfig';

const BASE = `${API_BASE_URL}/api/admin/process-call-auto-withdraw`;

const get = async (url) => {
  const response = await fetch(url, { headers: getAuthHeaders() });
  const json = await response.json().catch(() => ({}));
  if (!response.ok || json?.responseStatus?.statusCode !== 0) {
    throw new Error(json?.responseStatus?.message || json?.message || 'Request failed');
  }
  return json.responseData;
};

/** Calls the next daily run would withdraw (nothing changes). */
export const fetchAutoWithdrawPreview = () => get(`${BASE}/preview`);

/** Auto-withdraw log rows between two dates (yyyy-MM-dd), newest first; returns a Spring page. */
export const fetchAutoWithdrawLogs = ({ from, to, page = 0, size = 200 }) => {
  const params = new URLSearchParams({ page, size });
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  return get(`${BASE}/logs?${params.toString()}`);
};
