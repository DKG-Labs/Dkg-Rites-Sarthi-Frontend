import { API_BASE_URL, getAuthHeaders } from './apiConfig';

// Super Admin – edit any vendor's ERC inventory (one TC with all its heats)
const BASE = `${API_BASE_URL}/api/super-admin/inventory`;

const handle = async (res) => {
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.success === false) throw new Error(body?.message || `Request failed (${res.status})`);
  return body?.data;
};

const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')).toString();

export const listInventoryVendors = async (q = '', signal) =>
  handle(await fetch(`${BASE}/vendors?${qs({ q: q.trim() })}`, { headers: getAuthHeaders(), signal }));

export const listVendorTcs = async ({ vendorCode, q = '', page = 0, size = 30, signal }) =>
  handle(await fetch(`${BASE}/tcs?${qs({ vendorCode, q: q.trim(), page, size })}`, { headers: getAuthHeaders(), signal }));

export const getVendorTc = async (vendorCode, tcNumber) =>
  handle(await fetch(`${BASE}/tc?${qs({ vendorCode, tcNumber })}`, { headers: getAuthHeaders() }));

export const updateVendorTc = async (payload) =>
  handle(await fetch(`${BASE}/tc`, {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  }));

export const deleteVendorTc = async (vendorCode, tcNumber, remarks) =>
  handle(await fetch(`${BASE}/tc/delete`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ vendorCode, tcNumber, remarks: remarks.trim() }),
  }));

export const getVendorTcHistory = async (vendorCode, tcNumber) =>
  handle(await fetch(`${BASE}/history?${qs({ vendorCode, tcNumber })}`, { headers: getAuthHeaders() }));

/** Opens the TC PDF (existing inventory endpoint) in a new tab. */
export const openTcDocument = async (vendorCode, tcNumber) => {
  const res = await fetch(`${API_BASE_URL}/api/vendor/inventory/tc-file?${qs({ vendorCode, tcNumber })}`, { headers: getAuthHeaders() });
  if (!res.ok) throw new Error((await res.text().catch(() => '')) || 'TC document not found.');
  const url = URL.createObjectURL(await res.blob());
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};
