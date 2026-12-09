import { getBaseUrl, getDefaultHeaders } from './apiConfig';

// Rail Pad drawing masters (pad types, GRSP / CGRSP / NCRGRSP drawings, NCRGRSP catalog) – backend GET /api/railpad/drawings
export const railpadDrawingService = {
  getAll: async () => {
    const response = await fetch(`${getBaseUrl()}/railpad/drawings`, { headers: getDefaultHeaders() });
    if (!response.ok) throw new Error('Failed to load Rail Pad drawings');
    const json = await response.json();
    return json?.responseData;
  }
};
