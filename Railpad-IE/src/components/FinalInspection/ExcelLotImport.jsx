import React, { useRef, useState } from 'react';
import { buildLotTemplate } from '../../utils/finalInspectionExcel/buildTemplate';
import { readLotUpload } from '../../utils/finalInspectionExcel/readUpload';

/**
 * Per-lot Excel template download / upload for Rail Pad final inspection.
 * Download: the lot's current values (saved + unsaved) in one workbook, one sheet per tab.
 * Upload: copies every cell to its field exactly (empty cell = empty field) after a preview; nothing is sent
 * to the server until the IE presses the existing Save.
 *
 * Props:
 *   identity   { callNo, lotNo, railpadType, specVersion, lotSize }
 *   getDraft   () => current lot draft { visualData, weightData, physicalData, elecData, specData, periodicData }
 *   isNCRGRSP, isT55_2023
 *   onApply    (draft) => void   puts the uploaded values into the lot's tabs
 *   notify     (message, type) => void
 *   disabled   true when the lot cannot be edited
 */
const ExcelLotImport = ({ identity, getDraft, isNCRGRSP, isT55_2023, onApply, notify, disabled }) => {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);   // result of readLotUpload

  const lot = () => ({ identity, draft: getDraft(), isNCRGRSP, isT55_2023 });
  // "LOT-1" / "Lot 1" already say lot; a bare "1" becomes "Lot 1"
  const lotName = /^lot/i.test(String(identity.lotNo)) ? identity.lotNo : `Lot ${identity.lotNo}`;

  const handleDownload = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { blob, fileName } = await buildLotTemplate(lot());
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify(`Template downloaded for ${lotName}`, 'success');
    } catch {
      notify('Could not create the Excel template. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';               // same file can be chosen again
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) {
      notify('Please choose the .xlsx template downloaded for this lot.', 'error');
      return;
    }
    setBusy(true);
    try {
      const result = await readLotUpload(await file.arrayBuffer(), lot());
      if (!result.ok && !result.errors.length) {
        notify(result.error, 'error');
      } else {
        setPreview(result);
      }
    } catch {
      notify('Could not read the Excel file.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleApply = () => {
    if (!preview?.ok) return;
    onApply(preview.draft);
    setPreview(null);
    notify(`${lotName} filled from Excel – review the tabs and press Save`, 'success');
  };

  const btn = (primary) => ({
    padding: '8px 14px',
    borderRadius: 8,
    border: primary ? '1px solid #2563eb' : '1px solid #cbd5e1',
    background: primary ? '#2563eb' : '#ffffff',
    color: primary ? '#ffffff' : '#1e293b',
    fontWeight: 600,
    fontSize: 13,
    cursor: busy || disabled ? 'not-allowed' : 'pointer',
    opacity: busy || disabled ? 0.6 : 1,
    minHeight: 40,
  });

  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <button type="button" style={btn(false)} onClick={handleDownload} disabled={busy}>
          Download Template
        </button>
        <button type="button" style={btn(true)} onClick={() => fileRef.current?.click()} disabled={busy || disabled}>
          {busy ? 'Please wait…' : 'Upload Excel'}
        </button>
        <input ref={fileRef} type="file" accept=".xlsx" style={{ display: 'none' }} onChange={handleFile} />
      </div>

      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: 16 }}
          onClick={() => setPreview(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: '#ffffff', borderRadius: 12, width: '100%', maxWidth: 520, maxHeight: '85vh', overflowY: 'auto', boxShadow: '0 10px 30px rgba(15,23,42,0.18)', padding: 20 }}
          >
            <h3 style={{ margin: '0 0 4px', fontSize: 17, color: '#0f172a' }}>
              {preview.ok ? `Fill ${lotName} from Excel?` : 'The Excel has errors'}
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: '#64748b' }}>
              {preview.ok
                ? 'Every tab of this lot will match the file. Empty cells become empty fields.'
                : preview.error}
            </p>

            <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden', marginBottom: 12 }}>
              {preview.sections.map((s) => (
                <div key={s.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', fontSize: 13, borderBottom: '1px solid #f1f5f9' }}>
                  <span style={{ color: '#334155' }}>{s.name}</span>
                  <span style={{ color: '#0f172a', fontWeight: 600 }}>{s.filled} of {s.total} filled</span>
                </div>
              ))}
            </div>

            {preview.ok && preview.cleared > 0 && (
              <div style={{ background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', borderRadius: 8, padding: '8px 12px', fontSize: 13, marginBottom: 12 }}>
                {preview.cleared} value{preview.cleared === 1 ? '' : 's'} on screen will become empty (left blank in the file).
              </div>
            )}

            {preview.errors.length > 0 && (
              <ul style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: 8, padding: '8px 12px 8px 28px', fontSize: 12, margin: '0 0 12px', maxHeight: 200, overflowY: 'auto' }}>
                {preview.errors.slice(0, 50).map((er) => <li key={er}>{er}</li>)}
                {preview.errors.length > 50 && <li>…and {preview.errors.length - 50} more</li>}
              </ul>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" style={btn(false)} onClick={() => setPreview(null)}>
                {preview.ok ? 'Cancel' : 'Close'}
              </button>
              {preview.ok && (
                <button type="button" style={btn(true)} onClick={handleApply}>
                  Apply to lot
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ExcelLotImport;
