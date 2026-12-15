import { API_BASE_URL, getAuthHeaders } from './apiConfig';

// Super Admin – update a call's case letter by uploading the document directly
const BASE = `${API_BASE_URL}/api/super-admin/case-letter`;

const handle = async (res) => {
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.success === false) throw new Error(body?.message || `Request failed (${res.status})`);
  return body?.data;
};

const enc = (s) => encodeURIComponent(String(s || '').trim());

export const getCaseLetterAdmin = async (callNo) =>
  handle(await fetch(`${BASE}/${enc(callNo)}`, { headers: getAuthHeaders() }));

export const replaceCaseLetter = async (callNo, files, remarks) => {
  const fd = new FormData();
  files.forEach(f => fd.append('files', f));
  fd.append('remarks', remarks.trim());
  // no Content-Type: the browser sets the multipart boundary
  const headers = getAuthHeaders();
  delete headers['Content-Type'];
  return handle(await fetch(`${BASE}/${enc(callNo)}/replace`, { method: 'POST', headers, body: fd }));
};

/** Opens one version of the call's case letter in a new tab. */
export const openCaseLetterVersion = async (callNo, docId) => {
  const res = await fetch(`${BASE}/${enc(callNo)}/version/${docId}`, { headers: getAuthHeaders() });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.message || 'Case letter not found.');
  }
  const url = URL.createObjectURL(await res.blob());
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};
