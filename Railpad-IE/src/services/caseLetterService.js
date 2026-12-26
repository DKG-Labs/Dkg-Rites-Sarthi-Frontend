import { getBaseUrl } from './apiConfig';

const getAuthHeaders = () => {
  const token = localStorage.getItem('authToken') || localStorage.getItem('token') || '';
  return {
    Authorization: token ? `Bearer ${token}` : ''
  };
};

/**
 * Fetch document metadata and status for a call
 */
export const fetchCaseLetterMetadata = async (callNo, moduleType = 'RAILPAD') => {
  if (!callNo) throw new Error('Call number is required');
  const baseUrl = getBaseUrl();
  const res = await fetch(`${baseUrl}/case-letter/metadata/${encodeURIComponent(callNo)}?moduleType=${encodeURIComponent(moduleType)}`, {
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch metadata: ${res.statusText}`);
  }
  return await res.json();
};

/**
 * Fetch info of latest saved Case Letter
 */
export const fetchSavedCaseLetterInfo = async (callNo) => {
  if (!callNo) throw new Error('Call number is required');
  const baseUrl = getBaseUrl();
  const res = await fetch(`${baseUrl}/case-letter/info/${encodeURIComponent(callNo)}`, {
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch case letter info: ${res.statusText}`);
  }
  return await res.json();
};

/**
 * Send ordered files to backend for merging and receive merged PDF Blob for preview
 */
export const mergePreviewCaseLetter = async (formData) => {
  const baseUrl = getBaseUrl();
  const res = await fetch(`${baseUrl}/case-letter/merge-preview`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: formData
  });
  if (!res.ok) {
    throw new Error(`Failed to preview merged PDF: ${res.statusText}`);
  }
  return await res.blob();
};

/**
 * Merge, compress and save Case Letter to Azure Blob Storage
 */
export const saveCaseLetter = async (formData) => {
  const baseUrl = getBaseUrl();
  const res = await fetch(`${baseUrl}/case-letter/save`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: formData
  });
  if (!res.ok) {
    throw new Error(`Failed to save Case Letter: ${res.statusText}`);
  }
  return await res.json();
};

/**
 * Case letters of the Process calls this call was raised against
 * -> [{ stage: 'RAW_MATERIAL' | 'PROCESS', callNo, icNumber, fileName, uploadedAt }]
 */
export const fetchLinkedCaseLetters = async (callNo) => {
  if (!callNo) return [];
  const res = await fetch(`${getBaseUrl()}/case-letter/linked/${encodeURIComponent(callNo)}`, {
    headers: getAuthHeaders()
  });
  if (!res.ok) throw new Error(`Failed to fetch linked case letters: ${res.statusText}`);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
};

/**
 * View saved Case Letter PDF from Azure Blob Storage
 */
export const viewSavedCaseLetterPdf = async (callNo) => {
  if (!callNo) throw new Error('Call number is required');
  const baseUrl = getBaseUrl();
  const res = await fetch(`${baseUrl}/case-letter/view/${encodeURIComponent(callNo)}`, {
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    throw new Error(`Failed to view saved Case Letter: ${res.statusText}`);
  }
  return await res.blob();
};

/**
 * Download saved Case Letter PDF
 */
export const downloadSavedCaseLetterPdf = (callNo) => {
  if (!callNo) return;
  const baseUrl = getBaseUrl();
  const url = `${baseUrl}/case-letter/download/${encodeURIComponent(callNo)}`;
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.download = `Case_Letter_${callNo}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

/**
 * Download saved Case Letter PDF or trigger onNotFound callback if not found
 */
export const downloadOrNotifyCaseLetter = async (callNo, options = {}) => {
  const onNotFound = typeof options === 'function' ? options : options?.onNotFound;
  const onStart = typeof options === 'object' ? options?.onStart : null;
  const onSuccess = typeof options === 'object' ? options?.onSuccess : null;
  const onError = typeof options === 'object' ? options?.onError : null;

  if (!callNo) {
    if (onNotFound) onNotFound('Case letter not found for this call no');
    return { success: false, message: 'Case letter not found for this call no' };
  }

  if (onStart) onStart();

  try {
    const info = await fetchSavedCaseLetterInfo(callNo);
    if (info && info.exists && info.data) {
      const blob = await viewSavedCaseLetterPdf(callNo);
      const url = window.URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      const fileName = info.data.originalFileName || info.data.blobFileName || `Case_Letter_${callNo}.pdf`;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
      if (onSuccess) onSuccess(info.data);
      return { success: true, data: info.data };
    } else {
      if (onNotFound) onNotFound('Case letter not found for this call no');
      return { success: false, message: 'Case letter not found for this call no' };
    }
  } catch (err) {
    console.warn('Failed to fetch/download case letter:', err);
    if (onError) onError(err);
    else if (onNotFound) onNotFound('Case letter not found for this call no');
    return { success: false, error: err };
  }
};

/**
 * Delete saved Case Letter for a call
 */
export const deleteSavedCaseLetter = async (callNo) => {
  if (!callNo) throw new Error('Call number is required');
  const baseUrl = getBaseUrl();
  const res = await fetch(`${baseUrl}/case-letter/delete/${encodeURIComponent(callNo)}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    throw new Error(`Failed to delete case letter: ${res.statusText}`);
  }
  return await res.json();
};



// JSON body of a case-letter call; throws with the backend's message on failure
const postForm = async (path, formData) => {
  const res = await fetch(`${getBaseUrl()}/case-letter/${path}`, { method: 'POST', headers: getAuthHeaders(), body: formData });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.message || `Request failed: ${res.statusText}`);
  return body;
};

/**
 * E-sign step 1: merge + compress the case letter exactly as saving does (nothing stored).
 * -> { pdfBase64, totalPages, icPages }
 */
export const prepareCaseLetterForSign = async (formData) => (await postForm('prepare-sign', formData))?.data || {};

/** E-sign step 2: store the digitally signed case letter as received (no merge / compression). */
export const saveSignedCaseLetter = (formData) => postForm('save-signed', formData);
