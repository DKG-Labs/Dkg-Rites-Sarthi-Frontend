import { API_BASE_URL, getAuthHeaders, handleResponse } from './apiConfig';

/** Unit-wise (place of inspection) process inspection for the month; FY cumulative up to the month end. */
export const getPlantWise = async (month) => {
  const url = new URL(`${API_BASE_URL}/api/erc-monthly-report/plants`);
  url.searchParams.append('month', month);
  const response = await fetch(url.toString(), { headers: getAuthHeaders() });
  const res = await handleResponse(response);
  return res?.responseData || [];
};

/** Firm-wise defect-wise rejection for the month: { rows, total }. */
export const getDefectWise = async (month) => {
  const url = new URL(`${API_BASE_URL}/api/erc-monthly-report/defects`);
  url.searchParams.append('month', month);
  const response = await fetch(url.toString(), { headers: getAuthHeaders() });
  const res = await handleResponse(response);
  return res?.responseData || { rows: [], total: null };
};

/* ---------- uploaded (modified) monthly reports – RITES Admin uploads, Railway Board / Admin view ---------- */
const UPLOAD_BASE = `${API_BASE_URL}/api/monthly-report/upload`;
const authOnly = () => {
  const { Authorization } = getAuthHeaders();
  return Authorization ? { Authorization } : {};
};

/** { active, history, canUpload } for the month. */
export const getMonthlyUpload = async (product, year, month) => {
  const url = new URL(UPLOAD_BASE);
  Object.entries({ product, year, month }).forEach(([k, v]) => url.searchParams.append(k, v));
  const res = await handleResponse(await fetch(url.toString(), { headers: getAuthHeaders() }));
  return res?.responseData || { active: null, history: [], canUpload: false };
};

/** Months (1-12) of the calendar year that have an uploaded report. */
export const getUploadedMonths = async (product, year) => {
  const url = new URL(`${UPLOAD_BASE}/status`);
  url.searchParams.append('product', product);
  url.searchParams.append('year', year);
  const res = await handleResponse(await fetch(url.toString(), { headers: getAuthHeaders() }));
  return res?.responseData || [];
};

export const uploadMonthlyReport = async ({ product, year, month, file, remarks }) => {
  const url = new URL(UPLOAD_BASE);
  Object.entries({ product, year, month }).forEach(([k, v]) => url.searchParams.append(k, v));
  const body = new FormData();
  body.append('file', file);
  if (remarks) body.append('remarks', remarks);
  const res = await handleResponse(await fetch(url.toString(), { method: 'POST', headers: authOnly(), body }));
  return res?.responseData;
};

/** File of one version as a Blob (download=true → attachment). */
export const getMonthlyUploadFile = async (product, id, download = false) => {
  const url = new URL(`${UPLOAD_BASE}/${id}/file`);
  url.searchParams.append('product', product);
  url.searchParams.append('download', download);
  const response = await fetch(url.toString(), { headers: authOnly() });
  if (!response.ok) await handleResponse(response);
  return response.blob();
};

export const deleteMonthlyUpload = async (product, id) => {
  const url = new URL(`${UPLOAD_BASE}/${id}`);
  url.searchParams.append('product', product);
  const res = await handleResponse(await fetch(url.toString(), { method: 'DELETE', headers: getAuthHeaders() }));
  return res?.responseData;
};
