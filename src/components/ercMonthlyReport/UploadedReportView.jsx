import { useEffect, useState } from 'react';
import ConfirmDialog from '../common/ConfirmDialog';
import { getMonthlyUploadFile } from '../../services/ercMonthlyReportService';
import { fmtSize } from './MonthlyReportUploadModal';

const fmtIst = (v) => (v ? new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–');

const saveBlob = (blob, name) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** Uploaded report of the month: preview (PDF), download, version history, delete (RITES Admin). */
const UploadedReportView = ({ product, data, notify, onDelete }) => {
  const { active, history, canUpload } = data;
  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const isPdf = active?.fileType === 'PDF';

  useEffect(() => {
    if (!active || !isPdf) { setPreviewUrl(null); return undefined; }
    let url = null;
    let alive = true;
    setPreviewing(true);
    getMonthlyUploadFile(product, active.id)
      .then((blob) => { if (alive) { url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' })); setPreviewUrl(url); } })
      .catch(() => { if (alive) setPreviewUrl(null); })
      .finally(() => { if (alive) setPreviewing(false); });
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [product, active, isPdf]);

  const download = async (row) => {
    setBusyId(row.id);
    try {
      saveBlob(await getMonthlyUploadFile(product, row.id, true), row.fileName);
      notify('File downloaded');
    } catch (e) {
      notify(e.message || 'Download failed. Please try again.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(toDelete.id);
      notify(`Version ${toDelete.versionNo} deleted`);
      setToDelete(null);
    } catch (e) {
      notify(e.message || 'Delete failed. Please try again.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  if (!active) return null;

  return (
    <div className="emr-uploaded">
      <div className="emr-uploaded-meta">
        <i className={`fa-solid ${isPdf ? 'fa-file-pdf' : 'fa-file-powerpoint'} emr-file-icon`} />
        <div className="emr-uploaded-text">
          <strong>{active.fileName}</strong>
          <span>Version {active.versionNo} · {fmtSize(active.fileSize)} · uploaded by {active.uploadedBy} on {fmtIst(active.uploadedAt)}</span>
          {active.remarks && <span className="emr-remarks">{active.remarks}</span>}
        </div>
        <div className="emr-actions">
          {previewUrl && <a className="emr-btn emr-open-pdf" href={previewUrl} target="_blank" rel="noreferrer"><i className="fa-solid fa-up-right-from-square" /> Open</a>}
          <button type="button" className="emr-btn emr-btn-primary" disabled={busyId === active.id} onClick={() => download(active)}>
            <i className="fa-solid fa-download" /> Download
          </button>
        </div>
      </div>

      {isPdf ? (
        previewing ? <div className="emr-skeleton emr-preview-skel" />
          : previewUrl ? <iframe className="emr-preview" title={`Uploaded report ${active.fileName}`} src={previewUrl} />
            : <div className="emr-empty"><i className="fa-regular fa-file" /> Preview not available – use Download</div>
      ) : (
        <div className="emr-empty"><i className="fa-regular fa-file-powerpoint" /> PowerPoint files can't be previewed here – use Download</div>
      )}

      <div className="emr-history">
        <h4>Version history</h4>
        <div className="emr-table-card emr-table-scroll">
          <table className="emr-table">
            <thead>
              <tr><th>Version</th><th>File</th><th>Uploaded by</th><th>Uploaded on</th><th>Status</th><th aria-label="Actions" /></tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id}>
                  <td>v{h.versionNo}</td>
                  <td className="emr-cell-file">{h.fileName}<small>{h.fileType} · {fmtSize(h.fileSize)}</small></td>
                  <td>{h.uploadedBy}</td>
                  <td>{fmtIst(h.uploadedAt)}</td>
                  <td>
                    {h.deleted ? <span className="emr-chip emr-chip-muted" title={`by ${h.deletedBy} on ${fmtIst(h.deletedAt)}`}>Deleted</span>
                      : h.active ? <span className="emr-chip">Shown</span> : <span className="emr-chip emr-chip-muted">Older</span>}
                  </td>
                  <td className="emr-row-actions">
                    {!h.deleted && (
                      <>
                        <button type="button" className="emr-icon-btn" aria-label={`Download version ${h.versionNo}`} disabled={busyId === h.id} onClick={() => download(h)}><i className="fa-solid fa-download" /></button>
                        {canUpload && <button type="button" className="emr-icon-btn emr-icon-danger" aria-label={`Delete version ${h.versionNo}`} onClick={() => setToDelete(h)}><i className="fa-solid fa-trash-can" /></button>}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={!!toDelete}
        tone="danger"
        busy={deleting}
        title={`Delete version ${toDelete?.versionNo ?? ''}?`}
        message={toDelete?.active ? 'The previous version will be shown for this month. The record stays in history.' : 'The record stays in history.'}
        confirmText="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
};

export default UploadedReportView;
