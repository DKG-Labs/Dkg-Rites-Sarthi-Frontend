import { useState } from 'react';
import ConfirmDialog from '../common/ConfirmDialog';
import { getMonthlyUploadFile } from '../../services/ercMonthlyReportService';
import { fmtSize } from './MonthlyReportUploadModal';

/*
 * Files already downloaded in this browser tab, by product + version id. A version's file never changes
 * (a new upload is a new version), so a repeat download is served from memory instead of Azure.
 * Small cap (files are ≤ 5 MB); cleared on page reload.
 */
const fileCache = new Map();
const CACHE_MAX = 5;

const fmtIst = (v) => (v ? new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–');

const saveBlob = (blob, name) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * Uploaded report of the month: file details, download, version history, delete (RITES Admin).
 * No inline preview: the file is fetched from Azure only when the user clicks Download.
 */
const UploadedReportView = ({ product, data, notify, onDelete }) => {
  const { active, history, canUpload } = data;
  const [busyId, setBusyId] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const isPdf = active?.fileType === 'PDF';

  const download = async (row) => {
    if (busyId !== null) return; // one download at a time: repeat clicks are ignored
    setBusyId(row.id);
    try {
      const key = `${product}:${row.id}`;
      let blob = fileCache.get(key);
      if (!blob) {
        blob = await getMonthlyUploadFile(product, row.id, true);
        fileCache.set(key, blob);
        if (fileCache.size > CACHE_MAX) fileCache.delete(fileCache.keys().next().value); // drop the oldest
      }
      saveBlob(blob, row.fileName);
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
          <button type="button" className="emr-btn emr-btn-primary" disabled={busyId !== null} onClick={() => download(active)}>
            <i className={`fa-solid ${busyId === active.id ? 'fa-spinner fa-spin' : 'fa-download'}`} /> {busyId === active.id ? 'Downloading…' : 'Download'}
          </button>
        </div>
      </div>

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
                        <button type="button" className="emr-icon-btn" aria-label={`Download version ${h.versionNo}`} disabled={busyId !== null} onClick={() => download(h)}><i className="fa-solid fa-download" /></button>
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
