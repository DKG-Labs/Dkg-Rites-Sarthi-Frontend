import React, { useEffect, useRef, useState } from 'react';
import { stampGeoOnImage } from '../../utils/geoStamp';

const MAX_REMARK = 200;
const MAX_SIDE = 1600; // px; keeps the saved JPEG small

// Downscale the chosen photo to a JPEG data URL
const toJpeg = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error('Could not read the image'));
  reader.onload = () => {
    const img = new Image();
    img.onerror = () => reject(new Error('Not a valid image'));
    img.onload = () => {
      const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});

const nowIst = () => new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });

// Line icons (16px, 1.5 stroke) — no emoji in the interface
const Icon = ({ d }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
const CameraIcon = () => <Icon d={<><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>} />;
const UploadIcon = () => <Icon d={<><path d="M12 15V4" /><path d="m7 9 5-5 5 5" /><path d="M5 20h14" /></>} />;

const CSS = `
.icp-overlay { position: fixed; inset: 0; z-index: 100000; display: flex; align-items: center; justify-content: center;
  padding: 16px; background: rgba(17, 24, 39, 0.4); }
.icp-dialog { display: flex; flex-direction: column; width: 100%; max-width: 520px; max-height: 92vh; overflow: hidden;
  background: #fff; border: 1px solid rgba(17, 24, 39, 0.1); border-radius: 12px;
  box-shadow: 0 12px 32px -12px rgba(17, 24, 39, 0.22); font-family: inherit; color: #111827; }
.icp-head { padding: 20px 24px 4px; }
.icp-title { margin: 0; font-size: 16px; font-weight: 600; }
.icp-sub { margin: 4px 0 0; font-size: 13px; line-height: 1.5; color: #6b7280; }
.icp-body { flex: 1; overflow-y: auto; padding: 16px 24px 20px; display: flex; flex-direction: column; gap: 20px; }
.icp-field-label { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 6px;
  font-size: 13px; font-weight: 500; color: #374151; }
.icp-req { color: #b91c1c; margin-left: 2px; }
.icp-count { font-size: 12px; font-weight: 400; color: #9ca3af; font-variant-numeric: tabular-nums; }
.icp-drop { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 16px; border: 1px dashed rgba(17, 24, 39, 0.22); border-radius: 8px; background: #fafafa; }
.icp-drop-text { font-size: 13px; color: #6b7280; }
.icp-row { display: flex; gap: 8px; flex-wrap: wrap; }
.icp-shot { display: flex; gap: 14px; align-items: flex-start; }
.icp-thumb { width: 152px; height: 114px; flex: none; border-radius: 6px; border: 1px solid rgba(17, 24, 39, 0.12);
  background: #f3f4f6; object-fit: cover; }
.icp-meta { display: flex; flex-direction: column; gap: 4px; min-width: 0; font-size: 12.5px; color: #4b5563; }
.icp-meta strong { font-weight: 500; color: #111827; }
.icp-links { display: flex; gap: 16px; margin-top: 6px; }
.icp-link { padding: 0; border: 0; background: none; font: inherit; font-size: 13px; color: #1d4ed8; cursor: pointer; }
.icp-link:hover { text-decoration: underline; }
.icp-value { font-size: 13px; color: #111827; }
.icp-value.muted { color: #6b7280; }
.icp-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; }
.icp-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 36px; padding: 0 14px;
  font: inherit; font-size: 13px; font-weight: 500; border-radius: 8px; cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease; }
.icp-btn.primary { color: #fff; background: #1d4ed8; border: 1px solid #1d4ed8; }
.icp-btn.primary:hover { background: #1e40af; }
.icp-btn.secondary { color: #1f2937; background: #fff; border: 1px solid rgba(17, 24, 39, 0.16); }
.icp-btn.secondary:hover { background: #f6f7f9; }
.icp-btn:focus-visible, .icp-link:focus-visible { outline: 2px solid #93c5fd; outline-offset: 2px; }
.icp-textarea { width: 100%; box-sizing: border-box; min-height: 80px; padding: 8px 12px; font: inherit; font-size: 13px;
  line-height: 1.5; color: #111827; border: 1px solid rgba(17, 24, 39, 0.16); border-radius: 8px; resize: vertical; }
.icp-textarea:focus { outline: none; border-color: #1d4ed8; box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.12); }
.icp-textarea.invalid { border-color: #b91c1c; }
.icp-error { margin: 0; font-size: 12.5px; color: #b91c1c; }
.icp-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 24px; border-top: 1px solid rgba(17, 24, 39, 0.08); background: #fafafa; }
@media (max-width: 480px) {
  .icp-overlay { padding: 0; align-items: flex-end; }
  .icp-dialog { max-height: 96vh; border-radius: 12px 12px 0 0; }
  .icp-head { padding: 16px 16px 4px; }
  .icp-body { padding: 12px 16px 16px; }
  .icp-foot { padding: 12px 16px; }
  .icp-foot .icp-btn, .icp-drop .icp-btn { flex: 1; }
  .icp-shot { flex-direction: column; }
  .icp-thumb { width: 100%; height: auto; aspect-ratio: 4 / 3; }
}
`;

/**
 * Pop-up to capture or upload the single IC inspection photo with a mandatory remark and the device's
 * latitude / longitude. Returns the pending photo via onDone; it is saved with Save Changes.
 */
const IcPhotoUploadModal = ({ open, initial, onClose, onDone }) => {
  const [photo, setPhoto] = useState(null); // { src, base64Data? }
  const [remarks, setRemarks] = useState('');
  const [geo, setGeo] = useState({ latitude: null, longitude: null, status: 'idle' }); // idle | wait | ok | denied | none
  const [capturedAt, setCapturedAt] = useState('');
  const [error, setError] = useState('');
  const [triedSubmit, setTriedSubmit] = useState(false);
  const cameraRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setPhoto(initial ? { src: initial.imageSrc || initial.src, base64Data: initial.base64Data, raw: initial.raw } : null);
    setRemarks(initial?.remarks || '');
    setGeo({ latitude: initial?.latitude ?? null, longitude: initial?.longitude ?? null, status: initial?.latitude != null ? 'ok' : 'idle' });
    setCapturedAt(initial?.capturedAt || '');
    setError('');
    setTriedSubmit(false);
  }, [open, initial]);

  if (!open) return null;

  const captureLocation = () => {
    if (!navigator.geolocation) { setGeo(g => ({ ...g, status: 'none' })); return; }
    setGeo(g => ({ ...g, status: 'wait' }));
    navigator.geolocation.getCurrentPosition(
      (pos) => setGeo({ latitude: +pos.coords.latitude.toFixed(6), longitude: +pos.coords.longitude.toFixed(6), status: 'ok' }),
      () => setGeo(g => ({ ...g, status: 'denied' })),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const onPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = await toJpeg(file);
      setPhoto({ src: data, base64Data: data, raw: data }); // raw = unstamped original
      setCapturedAt(nowIst());
      setError('');
      captureLocation();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDone = async () => {
    setTriedSubmit(true);
    if (!photo?.src) { setError('Capture or upload the lot photo'); return; }
    if (!remarks.trim()) { setError('Enter a remark for the image'); return; }
    // A new photo gets latitude / longitude and IST time burned in, always from the unstamped original
    // (so reopening the pop-up never stamps twice; an already saved photo has no original and is kept as is)
    let base64Data = photo.base64Data;
    if (photo.raw) {
      try {
        base64Data = await stampGeoOnImage(photo.raw, { latitude: geo.latitude, longitude: geo.longitude });
      } catch {
        // keep the unstamped photo; the location is still saved with it
      }
    }
    onDone({ ...photo, base64Data, src: base64Data || photo.src, imageSrc: base64Data || photo.src,
      remarks: remarks.trim(), latitude: geo.latitude, longitude: geo.longitude, capturedAt });
  };

  const geoValue = {
    idle: <span className="icp-value muted">Recorded with the photo</span>,
    wait: <span className="icp-value muted">Locating…</span>,
    ok: <span className="icp-value icp-mono">{geo.latitude}, {geo.longitude}</span>,
    denied: <span className="icp-value muted">Location access denied · <button type="button" className="icp-link" onClick={captureLocation}>Try again</button></span>,
    none: <span className="icp-value muted">Not available on this device</span>
  }[geo.status];

  return (
    <div className="icp-overlay" onClick={onClose}>
      <style>{CSS}</style>
      <div className="icp-dialog" role="dialog" aria-modal="true" aria-labelledby="icp-title" onClick={(e) => e.stopPropagation()}>
        <div className="icp-head">
          <h2 id="icp-title" className="icp-title">Lot photo with Inspecting Engineer</h2>
          <p className="icp-sub">Photo of the inspected material, printed on the next page of the IC above your signature.</p>
        </div>

        <div className="icp-body">
          <div>
            <div className="icp-field-label"><span>Photo<span className="icp-req">*</span></span></div>
            {photo?.src ? (
              <div className="icp-shot">
                <img className="icp-thumb" src={photo.src} alt="Inspection" />
                <div className="icp-meta">
                  <span><strong>Taken</strong> {capturedAt || 'Saved image'}</span>
                  <span><strong>Location</strong> {geo.status === 'ok' ? <span className="icp-mono">{geo.latitude}, {geo.longitude}</span> : 'Not recorded'}</span>
                  <div className="icp-links">
                    <button type="button" className="icp-link" onClick={() => cameraRef.current?.click()}>Retake</button>
                    <button type="button" className="icp-link" onClick={() => fileRef.current?.click()}>Choose another</button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="icp-drop">
                <span className="icp-drop-text">Take a photo on site or upload one (landscape only)</span>
                <div className="icp-row">
                  <button type="button" className="icp-btn secondary" onClick={() => cameraRef.current?.click()}><CameraIcon />Take photo</button>
                  <button type="button" className="icp-btn secondary" onClick={() => fileRef.current?.click()}><UploadIcon />Upload</button>
                </div>
              </div>
            )}
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onPick} />
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPick} />
          </div>

          <div>
            <div className="icp-field-label"><span>Location</span></div>
            <div aria-live="polite">{geoValue}</div>
          </div>

          <div>
            <label htmlFor="ic-photo-remark" className="icp-field-label">
              <span>Remark<span className="icp-req">*</span></span>
              <span className="icp-count">{remarks.length}/{MAX_REMARK}</span>
            </label>
            <textarea id="ic-photo-remark" className={`icp-textarea${triedSubmit && !remarks.trim() ? ' invalid' : ''}`}
              maxLength={MAX_REMARK} value={remarks} onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Accepted lot stacked for dispatch, marking visible" />
          </div>

          {error && <p role="alert" className="icp-error">{error}</p>}
        </div>

        <div className="icp-foot">
          <button type="button" className="icp-btn secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="icp-btn primary" onClick={handleDone}>Add to IC</button>
        </div>
      </div>
    </div>
  );
};

export default IcPhotoUploadModal;
