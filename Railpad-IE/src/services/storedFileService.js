import { getBaseUrl } from './apiConfig';

/*
 * Stored files (IC, annexures, PO PDFs …) saved as Azure blob URLs cannot be opened by the browser any more:
 * public access on the storage account is off. They are read through the backend with the login token.
 */
export const isAzureBlobUrl = (url) => typeof url === 'string' && /^https:\/\/[^/]+\.blob\.core\.windows\.net\//i.test(url.trim());

const authHeaders = () => {
  const token = localStorage.getItem('railpad_token') || localStorage.getItem('authToken') || localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/** Blob of a stored file, read by the backend. */
export const fetchStoredFile = async (url) => {
  const res = await fetch(`${getBaseUrl()}/stored-file?url=${encodeURIComponent(String(url).trim())}`, { headers: authHeaders() });
  if (!res.ok) throw new Error(res.status === 404 ? 'The file was not found in storage.' : `Could not open the file (${res.status}).`);
  return res.blob();
};
