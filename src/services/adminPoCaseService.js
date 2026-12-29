import { API_BASE_URL, getAuthHeaders } from './apiConfig';

const BASE = `${API_BASE_URL}/api/admin/po-case`;

const handle = async (res) => {
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.success === false) {
    throw new Error(body?.message || `Request failed (${res.status})`);
  }
  return body?.data;
};

export const listPoCases = async ({ q = '', filter = 'all', page = 0, size = 20, signal } = {}) => {
  const params = new URLSearchParams({
    q: q || '',
    filter: filter || 'all',
    page: String(page),
    size: String(size),
  });
  return handle(await fetch(`${BASE}?${params.toString()}`, { headers: getAuthHeaders(), signal }));
};

export const getPoCaseDetails = async (poHeaderId) =>
  handle(await fetch(`${BASE}/${encodeURIComponent(poHeaderId)}`, { headers: getAuthHeaders() }));

export const updatePoCaseNo = async (poHeaderId, caseNo, remarks = '') =>
  handle(
    await fetch(`${BASE}/${encodeURIComponent(poHeaderId)}`, {
      method: 'PUT',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ caseNo, remarks }),
    })
  );
