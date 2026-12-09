import { API_BASE_URL, getAuthHeaders, handleResponse } from './apiConfig';
import { cachedRequest } from '../utils/requestCache';

const BASE = `${API_BASE_URL}/api/production-status`;
const SUMMARY_TTL_MS = 60 * 1000;

const get = async (path, params, signal) => {
  const url = new URL(`${BASE}${path}`);
  Object.entries(params).forEach(([k, v]) => {
    [].concat(v).forEach((one) => { // arrays (multi-select) repeat the param
      if (one !== undefined && one !== null && one !== '') url.searchParams.append(k, one);
    });
  });
  const res = await handleResponse(await fetch(url.toString(), { headers: getAuthHeaders(), signal }));
  return res?.responseData;
};

/**
 * Plant-wise summary { plants, total, options } for product SLEEPER | RAILPAD | ERC, dates yyyy-MM-dd and filters
 * zone / productType / drawingNo / q (cached 60 s per user).
 */
export const getProductionSummary = (params) =>
  cachedRequest('productionStatusSummary', () => get('/summary', params), params, { ttlMs: SUMMARY_TTL_MS });

/** One plant: { kpis, rows, totalRows, page, size, options } with filters and server-side paging. */
export const getPlantDetail = (params, signal) => get('/plant', params, signal);

const EXPORT_PAGE_SIZE = 200;

/** All filtered rows of a plant for Excel / PDF (pages of 200, read one after another). */
export const getAllPlantRows = async (params) => {
  const first = await getPlantDetail({ ...params, page: 0, size: EXPORT_PAGE_SIZE });
  const rows = [...(first?.rows || [])];
  const pages = Math.ceil((first?.totalRows || 0) / EXPORT_PAGE_SIZE);
  for (let page = 1; page < pages; page += 1) {
    const next = await getPlantDetail({ ...params, page, size: EXPORT_PAGE_SIZE });
    rows.push(...(next?.rows || []));
  }
  return rows;
};
