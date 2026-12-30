import { getBaseUrl } from './apiConfig';

/**
 * Rail Pad plant calibration register (Mandatory Documents / Instrument / Gauge list), registered by the vendor
 * per plant in the rail_calibration_* tables (/api/railpad/calibration); files are in Azure Blob and streamed by the
 * backend. Read-only for the IE; the backend matches the plant id with and without a leading ':'.
 */
const authHeaders = () => {
  const token = localStorage.getItem('authToken') || localStorage.getItem('token') || '';
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/** fetch with a timeout, so a hung request never freezes the screen (FRONTEND_DESIGN_RULES §1.10). */
const fetchWithTimeout = async (url, options = {}, timeoutMs = 30000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('The server took too long to respond. Please try again.');
    throw new Error('Could not reach the server. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }
};

const errorOf = async (res, fallback) => {
  const body = await res.json().catch(() => null);
  return new Error(body?.responseStatus?.message || `${fallback} (HTTP ${res.status})`);
};

/** Plant id of a call row. */
export const plantIdOf = (call = {}) => String(call.plantId || call.plant_id || call.unit || '').trim();

/** The plant's register { plantId, certificateFilePath, certificateFileName, items: [...] }, or null when not registered. */
export const getPlantCalibration = async (plantId) => {
  const id = String(plantId || '').trim();
  if (!id) return null;
  const res = await fetchWithTimeout(`${getBaseUrl()}/railpad/calibration?plantId=${encodeURIComponent(id)}`, { headers: authHeaders() });
  if (!res.ok) throw await errorOf(res, 'Failed to load the plant calibration register');
  return (await res.json())?.responseData || null;
};

/** One saved file of the plant's register (combined certificates or an item PDF) as a Blob. */
export const getCalibrationFile = async (plantId, path) => {
  const url = `${getBaseUrl()}/railpad/calibration/file?plantId=${encodeURIComponent(plantId)}&path=${encodeURIComponent(path)}`;
  const res = await fetchWithTimeout(url, { headers: authHeaders() }, 120000);
  if (!res.ok) throw await errorOf(res, 'Could not open the calibration file');
  return res.blob();
};

// Register item the Firms Approval row is filled from (name as in the vendor's mandatory list)
export const FIRMS_APPROVAL_ITEM = 'RDSO Approval of the Firm for Rail Pad Mfg';

/**
 * Call-document PDFs from the register: Firms Approval (item PDF of the RDSO firm approval), Gauge Approval
 * (item PDF of the gauge entry) and the combined calibration certificate. Missing / non-PDF files come back null.
 */
export const calibrationDocBlobs = async (register) => {
  if (!register) return {};
  const items = register.items || [];
  const paths = {
    FIRMS_APPROVAL: items.find(i => i.itemName === FIRMS_APPROVAL_ITEM)?.itemCertificateFilePath,
    GAUGE_APPROVAL: items.find(i => i.category === 'Gauge' && i.itemCertificateFilePath)?.itemCertificateFilePath,
    CALIBRATION_CERT: register.certificateFilePath
  };
  const entries = await Promise.all(Object.entries(paths).map(async ([key, path]) => {
    if (!path || !/\.pdf$/i.test(path)) return [key, null];
    try {
      return [key, await getCalibrationFile(register.plantId, path)];
    } catch {
      return [key, null];
    }
  }));
  return Object.fromEntries(entries);
};
