import { useEffect, useRef, useState } from 'react';
import ConfirmDialog from '../common/ConfirmDialog';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ACCEPT = '.pdf,.ppt,.pptx';
const ALLOWED = ['pdf', 'ppt', 'pptx'];
const extOf = (name = '') => name.split('.').pop().toLowerCase();
export const fmtSize = (b) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** Upload a modified monthly report (PDF / PPT / PPTX, max 5 MB). Replacing an existing one asks first. */
const MonthlyReportUploadModal = ({ open, monthLabel, hasActive, onUpload, onClose }) => {
  const [file, setFile] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setFile(null); setRemarks(''); setError(''); setConfirm(false);
    const onKey = (e) => { if (e.key === 'Escape' && !saving) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const pick = (f) => {
    if (!f) return;
    if (!ALLOWED.includes(extOf(f.name))) { setFile(null); setError('Only PDF or PPT/PPTX files can be uploaded.'); return; }
    if (f.size > MAX_UPLOAD_BYTES) { setFile(null); setError(`File is ${fmtSize(f.size)}; the limit is 5 MB.`); return; }
    setError(''); setFile(f);
  };

  const save = async () => {
    setConfirm(false);
    setSaving(true);
    try {
      await onUpload(file, remarks.trim());
    } catch (e) {
      setError(e.message || 'Upload failed. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="emr-modal-backdrop" onMouseDown={() => !saving && onClose()}>
      <div className="emr-modal" role="dialog" aria-modal="true" aria-labelledby="emr-upload-title" onMouseDown={(e) => e.stopPropagation()}>
        <div className="emr-modal-head">
          <div>
            <h3 id="emr-upload-title">Upload report – {monthLabel}</h3>
            <p>PDF or PPT/PPTX, up to 5 MB{hasActive ? '. Replaces the shown report; older versions stay in history' : ''}</p>
          </div>
          <button type="button" className="emr-icon-btn" aria-label="Close" disabled={saving} onClick={onClose}><i className="fa-solid fa-xmark" /></button>
        </div>

        <div
          className={`emr-drop ${drag ? 'emr-drop-over' : ''}`}
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click(); }}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]); }}
        >
          <i className={`fa-solid ${file ? (extOf(file.name) === 'pdf' ? 'fa-file-pdf' : 'fa-file-powerpoint') : 'fa-cloud-arrow-up'}`} />
          {file ? (
            <span><strong>{file.name}</strong><small>{fmtSize(file.size)} · click to change</small></span>
          ) : (
            <span><strong>Choose a file</strong><small>or drag it here</small></span>
          )}
          <input ref={inputRef} type="file" accept={ACCEPT} hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        </div>

        <label className="emr-field">
          Remarks <span>(optional)</span>
          <textarea rows={3} maxLength={500} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="What was changed" />
        </label>

        {error && <div className="emr-form-error"><i className="fa-solid fa-circle-exclamation" /> {error}</div>}

        <div className="emr-modal-foot">
          <button type="button" className="emr-btn" disabled={saving} onClick={onClose}>Cancel</button>
          <button type="button" className="emr-btn emr-btn-primary" disabled={!file || saving} onClick={() => (hasActive ? setConfirm(true) : save())}>
            <i className={`fa-solid ${saving ? 'fa-spinner fa-spin' : 'fa-upload'}`} /> {saving ? 'Uploading' : 'Upload'}
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirm}
        title="Replace the uploaded report?"
        message={`The new file will be shown for ${monthLabel}. The current one stays in version history.`}
        confirmText="Replace"
        onConfirm={save}
        onCancel={() => setConfirm(false)}
      />
    </div>
  );
};

export default MonthlyReportUploadModal;
