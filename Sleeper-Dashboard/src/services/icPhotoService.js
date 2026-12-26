// IC inspection photo (one per IC): shown on page 2 of the IC; E-SIGN IC needs it saved first.
import { api, API_BASE_URL } from './api';

// The api client's interceptor already returns the response body ({ responseStatus, responseData })
const dataOf = (body) => body?.responseData ?? body?.data?.responseData ?? null;

/** Saved photo of the IC, or null. imageSrc is a full URL usable in <img>. */
export const getIcPhoto = async (icNumber) => {
  if (!icNumber) return null;
  try {
    const res = await api.get('/ic-photo', { params: { icNumber } });
    const photo = dataOf(res);
    return photo ? { ...photo, imageSrc: `${API_BASE_URL.replace(/\/api$/, '')}${photo.imageUrl}` } : null;
  } catch {
    return null;
  }
};

/** Saves / replaces the IC photo: { icNumber, product, callNo, base64Data?, remarks, latitude, longitude, capturedAt }. */
export const saveIcPhoto = async (payload) => {
  try {
    const res = await api.post('/ic-photo', payload);
    return dataOf(res);
  } catch (err) {
    throw new Error(err?.response?.data?.responseStatus?.message || 'Could not save the inspection image');
  }
};

// Not-yet-saved photo, kept in the browser until Save Changes stores it (survives a refresh), then removed
const draftKey = (icNumber) => `icPhotoDraft_${icNumber}`;

export const loadIcPhotoDraft = (icNumber) => {
  try {
    return icNumber ? JSON.parse(localStorage.getItem(draftKey(icNumber)) || 'null') : null;
  } catch {
    return null;
  }
};

export const saveIcPhotoDraft = (icNumber, photo) => {
  if (!icNumber) return;
  try {
    // keep only what is needed to restore and save it (stamped image, remark, location, time)
    const { base64Data, remarks, latitude, longitude, capturedAt } = photo || {};
    localStorage.setItem(draftKey(icNumber), JSON.stringify({ base64Data, src: base64Data, imageSrc: base64Data, remarks, latitude, longitude, capturedAt }));
  } catch (e) {
    console.warn('Could not keep the inspection image draft (storage full?)', e);
  }
};

export const clearIcPhotoDraft = (icNumber) => {
  if (icNumber) localStorage.removeItem(draftKey(icNumber));
};
