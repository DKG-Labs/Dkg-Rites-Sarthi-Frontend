import { API_BASE_URL, getAuthHeaders } from './apiConfig';

// Admin -> Mapping Management (/api/mapping-mgmt). Every function returns responseData or throws the backend message.
const BASE = `${API_BASE_URL}/api/mapping-mgmt`;

const handle = async (res) => {
  const body = await res.json().catch(() => ({}));
  const status = body?.responseStatus;
  if (!res.ok || (status && status.statusCode !== 0)) {
    throw new Error(status?.message || body?.message || `Request failed (${res.status})`);
  }
  return body?.responseData;
};

const get = async (path, params = {}, signal) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') p.append(k, String(v));
  });
  return handle(await fetch(`${BASE}${path}?${p}`, { headers: getAuthHeaders(), signal }));
};

const post = async (path, body) =>
  handle(await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }));

/** { total, completed, percent, counts, categories[], byRio[], byProduct[], minProcessIes } */
export const getMappingSummary = (signal) => get('/summary', {}, signal);

/** Page of rows: { content: [{ category, product, id, name, sub, rio, assigned[], status, reason, conflictLinks[] }], total, page, size } */
export const getMappingRegister = ({ category, product, status, rio, q, page = 0, size = 20 }, signal) =>
  get('/register', { category, product, status, rio, q, page, size }, signal);

export const getMappingConflicts = ({ category, product, page = 0, size = 20 }, signal) =>
  get('/conflicts', { category, product, page, size }, signal);

/** Workspace left list: { content: [{ id, label, rio, mappedCount }] } */
export const getMappingAnchors = ({ category, product, side, q, page = 0, size = 50 }, signal) =>
  get('/anchors', { category, product, side, q, page, size }, signal);

/** Workspace right list: { anchorLabel, anchorRio, singleChoice, note, items: [{ id, label, rio, mapped, mappedTo }] } */
export const getMappingCandidates = ({ category, product, side, anchorId }, signal) =>
  get('/candidates', { category, product, side, anchorId }, signal);

export const saveMapping = ({ category, product, side, anchorId, targetIds, remarks }) =>
  post('/save', { category, product, side, anchorId, targetIds, remarks });

export const deactivateMapping = ({ category, product, a, b, remarks }) =>
  post('/deactivate', { category, product, a, b, remarks });

/** 360° view: { type, id, title, fields: [{ label, values[] }] } */
export const getMappingEntity = ({ type, id, product }, signal) => get('/entity', { type, id, product }, signal);

export const getMappingEntityOptions = ({ type, product, q }, signal) => get('/entity-options', { type, product, q }, signal);

export const getMappingAudit = ({ category, entity, page = 0, size = 20 }, signal) =>
  get('/audit', { category, entity, page, size }, signal);
