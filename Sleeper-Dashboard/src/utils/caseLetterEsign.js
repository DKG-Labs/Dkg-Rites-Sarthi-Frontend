import { prepareCaseLetterForSign, saveSignedCaseLetter } from '../services/caseLetterService';

/** Stages whose case letter is saved only after the IE's digital signature (process calls EP / RPP are not e-signed). */
export const CASE_LETTER_ESIGN_STAGES = ['ER', 'EF', 'SF', 'RPF'];

// Signature box (pt): bottom-right, 25 pt from the right edge and 40 pt from the bottom of the smallest signed page
const SIGN_W = 170;
const SIGN_H = 36;
const SIGN_RIGHT = 25;
const SIGN_BOTTOM = 40;

const signBoxFor = (minPageWidth, minPageHeight) => {
  const x = Math.floor(minPageWidth - SIGN_W - SIGN_RIGHT);
  if (x < 0 || minPageHeight < SIGN_BOTTOM + SIGN_H) {
    throw new Error(`A page in the case letter is too small for the signature (${Math.round(minPageWidth)} x ${Math.round(minPageHeight)} pt). Re-upload that document as an A4 PDF.`);
  }
  return { cood: `${x},${SIGN_BOTTOM}`, size: `${SIGN_W},${SIGN_H}` };
};

const istTimestamp = () => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}+05:30`;
};

// Same pkiNetworkSign request as the IC e-sign; `pages` = "1,2,…" (all but the IC pages)
const buildSignRequest = (pdfBase64, pages, box) => `
  <request>
    <command>pkiNetworkSign</command>
    <ts>${istTimestamp()}</ts>
    <txn>${Math.random().toString(16).slice(2, 10).toUpperCase()}</txn>
    <certificate>
      <attribute name='CN'></attribute><attribute name='O'></attribute><attribute name='OU'></attribute>
      <attribute name='T'></attribute><attribute name='E'></attribute><attribute name='SN'></attribute>
      <attribute name='CA'></attribute><attribute name='TC'>SG</attribute><attribute name='AP'>1</attribute>
    </certificate>
    <file><attribute name='type'>pdf</attribute></file>
    <pdf><page>${pages}</page><cood>${box.cood}</cood><size>${box.size}</size></pdf>
    <data>${pdfBase64}</data>
  </request>`.replace(/>\s+</g, '><').trim();

// Sends the request to the local signing bridge (public/abc.js) and waits for its result event for this id
const signWithBridge = (xml, id, fileName) => new Promise((resolve, reject) => {
  if (typeof window.abc !== 'function') {
    reject(new Error('Digital signature bridge (abc.js) not found.'));
    return;
  }
  const onStatus = (event) => {
    const { status, message, signedData, certificateNo } = event.detail || {};
    if (certificateNo !== id || status === 'info') return;
    window.removeEventListener('pki-status', onStatus);
    if (status === 'success' && signedData) resolve(signedData);
    else reject(Object.assign(new Error(message || 'Digital signature was not applied.'), { shownByBridge: true }));
  };
  window.addEventListener('pki-status', onStatus);
  window.abc(xml, id, fileName);
});

/**
 * Quick check, before the slow merge / upload, that the signing app is running and a DSC certificate is visible
 * (the USB token is plugged in). Rejects with a clear message so the IE can fix it in seconds, not after minutes.
 */
export const checkSigningToken = async () => {
  if (typeof window.getPKICertificates !== 'function') {
    throw new Error('Digital signature bridge (abc.js) not found. Reload the page and try again.');
  }
  try {
    await window.getPKICertificates();
  } catch (err) {
    // Only an unreachable signing app stops the save. Any answer from it (e.g. PE-02 on the certificate-list
    // request, which some bridge versions reject) means it is running: the sign request then asks for the token / PIN.
    const why = String(err?.message || '');
    if (/failed to fetch|networkerror|network error|load failed|not responding/i.test(why)) {
      throw new Error('The digital signature app is not running. Start the USB token / signing app, then save again.');
    }
  }
};

const base64ToPdfFile = (base64, fileName) => {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], fileName, { type: 'application/pdf' });
};

/**
 * Merge + compress (server) → IE digital signature on every page except the Inspection Certificate's →
 * store the signed PDF unchanged. `formData` is the one built for the normal save (files + call fields).
 * Returns the save response ({ status, data }).
 */
export const esignAndSaveCaseLetter = (formData, hooks = {}) => runEsignSave(formData, hooks).catch((err) => {
  if (err?.shownByBridge || err?.cancelled) throw err; // bridge showed its own toast / the IE cancelled
  if (hooks.signal?.aborted) throw Object.assign(new Error('Save cancelled.'), { cancelled: true });
  // Show the backend's message (e.g. invalid PDF) instead of the generic axios text
  throw new Error(err?.response?.data?.message || err.message || 'Could not e-sign and save the case letter.');
});

const runEsignSave = async (formData, { onStep = () => {}, onUploadProgress, signal } = {}) => {
  const callNo = formData.get('callNo');
  // Hold-to-cancel: stop between steps; nothing is stored until the last step
  const checkCancel = () => { if (signal?.aborted) throw Object.assign(new Error('Save cancelled.'), { cancelled: true }); };
  // signPages: every page except the Inspection Certificate's, wherever the IC sits in the merge order
  onStep('upload');
  const { pdfBase64, signPages, minPageWidth, minPageHeight } = await prepareCaseLetterForSign(formData, (e) => {
    onUploadProgress?.(e);
    if (e?.total && e.loaded >= e.total) onStep('compress'); // upload done → server merges and compresses
  }, signal);
  checkCancel();
  if (!pdfBase64 || !signPages.length) {
    throw new Error('There are no pages other than the Inspection Certificate to sign.');
  }
  const pages = signPages.join(',');
  const fileName = `Case_Letter_${String(callNo).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
  // Token checked only now, when the document is ready to sign (quick: fails in seconds if not plugged in)
  onStep('token');
  await checkSigningToken();
  checkCancel();
  onStep('sign');
  const signed = await signWithBridge(buildSignRequest(pdfBase64, pages, signBoxFor(minPageWidth, minPageHeight)), `CASE_LETTER_${callNo}`, fileName);

  const out = new FormData();
  out.append('file', base64ToPdfFile(signed, fileName));
  ['callNo', 'icNumber', 'moduleType', 'stage', 'uploadedBy'].forEach(k => out.append(k, formData.get(k) || ''));
  out.append('mergedDocCount', String(formData.getAll('files').length));
  checkCancel(); // a signature that arrives after Cancel is dropped, never stored
  onStep('store');
  return saveSignedCaseLetter(out);
};
