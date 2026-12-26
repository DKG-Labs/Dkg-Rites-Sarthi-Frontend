// IC inspection photo (one per IC): shown on page 2 of the IC; E-SIGN IC needs it saved first.
import { getBaseUrl } from './apiConfig';

const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('authToken') || ''}` });

/** Saved photo of the IC, or null. imageSrc is a full URL usable in <img>. */
export const getIcPhoto = async (icNumber) => {
  if (!icNumber) return null;
  try {
    const res = await fetch(`${getBaseUrl()}/ic-photo?icNumber=${encodeURIComponent(icNumber)}`, { headers: headers() });
    if (!res.ok) return null;
    const photo = (await res.json())?.responseData;
    return photo ? { ...photo, imageSrc: `${getBaseUrl().replace(/\/api$/, '')}${photo.imageUrl}` } : null;
  } catch {
    return null;
  }
};

/** Saves / replaces the IC photo: { icNumber, product, callNo, base64Data?, remarks, latitude, longitude, capturedAt }. */
export const saveIcPhoto = async (payload) => {
  const res = await fetch(`${getBaseUrl()}/ic-photo`, { method: 'POST', headers: headers(), body: JSON.stringify(payload) });
  const body = await res.json().catch(() => null);
  if (!res.ok || body?.responseStatus?.statusCode > 0) {
    throw new Error(body?.responseStatus?.message || 'Could not save the inspection image');
  }
  return body?.responseData;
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
