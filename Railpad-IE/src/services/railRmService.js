import { getBaseUrl } from './apiConfig';

const base = () => `${getBaseUrl()}/railpad/raw-material`;

const unwrap = async (res, fallback) => {
  let body = null;
  try { body = await res.json(); } catch { /* empty */ }
  if (!res.ok || (body?.responseStatus && body.responseStatus.statusCode !== 0)) {
    throw new Error(body?.responseStatus?.message || body?.message || fallback);
  }
  return body?.responseData ?? body;
};

const qs = (params) => {
  const u = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') u.append(k, v); });
  return u.toString();
};

/** Rail Pad Raw Material (Incoming / Consumption / Ledger) – Process IE side. */
export const railRmService = {
  list: async (params) => unwrap(await fetch(`${base()}/entries?${qs(params)}`), 'Failed to load entries'),
  action: async (id, action, remarks, user) => unwrap(await fetch(`${base()}/entries/${id}/action`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, remarks, user })
  }), 'Failed to update entry'),
  summary: async (params) => unwrap(await fetch(`${base()}/summary?${qs(params)}`), 'Failed to load summary'),
  ledger: async (params) => unwrap(await fetch(`${base()}/ledger?${qs(params)}`), 'Failed to load ledger'),
  openDoc: async (id) => {
    const res = await fetch(`${base()}/doc/${id}`);
    if (!res.ok) throw new Error('Document not available');
    const blob = await res.blob();
    window.open(URL.createObjectURL(blob), '_blank');
  },
};

export const RM_SUB_TYPES = {
  virgin: ['Natural Rubber', 'RSS1', 'RSS2', 'RSS3', 'SBR', 'PBR'],
  carbon: ['N-765', 'N-330', 'N-650', 'N-326', 'N-110'],
  silica: ['Silica'],
  nylon: ['1680/2', '1260/2'],
  chemical: ['Activator', 'Accelerator', 'Antioxidant', 'Plasticizer'],
};
