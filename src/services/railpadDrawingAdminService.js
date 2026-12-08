/**
 * Rail Pad drawing masters – Admin / Super Admin APIs (backend checks the role from the login).
 * family = PAD_TYPE | GRSP | CGRSP | NCRGRSP | NCRGRSP_PART
 */
import { API_BASE_URL, getAuthHeaders } from './apiConfig';

const ADMIN = `${API_BASE_URL}/api/admin/railpad-drawings`;

const call = async (url, options = {}) => {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders(), ...(options.headers || {}) },
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok || json?.responseStatus?.statusCode !== 0) {
    throw new Error(json?.responseStatus?.message || json?.message || 'Request failed');
  }
  return json.responseData;
};

/** Everything incl. inactive rows: { padTypes, grsp, cgrsp, ncrgrsp (with parts), productionList }. */
export const fetchRailpadDrawings = () => call(`${API_BASE_URL}/api/railpad/drawings`);

export const addRailpadDrawing = (family, body) => call(`${ADMIN}/${family}`, { method: 'POST', body: JSON.stringify(body) });

export const editRailpadDrawing = (family, id, body) => call(`${ADMIN}/${family}/${id}`, { method: 'PUT', body: JSON.stringify(body) });

export const setRailpadDrawingActive = (family, id, active) =>
  call(`${ADMIN}/${family}/${id}/active?active=${active}`, { method: 'PATCH' });

export const fetchRailpadDrawingHistory = ({ family = '', page = 0, size = 100 } = {}) => {
  const params = new URLSearchParams({ page, size });
  if (family) params.set('family', family);
  return call(`${ADMIN}/history?${params.toString()}`);
};
