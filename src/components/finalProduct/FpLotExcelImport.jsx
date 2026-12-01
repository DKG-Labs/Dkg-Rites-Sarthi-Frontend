import React, { useRef, useState } from 'react';
import ConfirmDialog from '../common/ConfirmDialog';
import Notification from '../Notification';
import { buildFpLotTemplate, fpLotIdentity } from '../../utils/fpExcel/fpBuildTemplate';
import { readFpLotUpload } from '../../utils/fpExcel/fpReadUpload';
import { lotSampleSizes, readLot, writeLot } from '../../utils/fpExcel/fpLotDrafts';
import { loadFpDrafts } from '../../utils/fpExcel/fpServerLoad';

/**
 * ERC Final Inspection – one Excel per lot for Visual & Dimensional, Hardness, Toe Load, Weight, Deflection,
 * Inclusion & Microstructure and Chemical. Download: the lot's current values. Upload: copies every cell exactly
 * (empty cell = empty field) after a preview, into the same drafts the sub-module pages use; nothing is sent to the
 * server until each page's existing save.
 *
 * Before either, the saved (server) data of the call is loaded into the drafts the pages have not loaded yet.
 *
 * Props: callNo, lotNo, heatNo, ercType, lotSize, customSampleSizes (of the call), allLots [{ lotNo, lotSize }], onApplied
 */
const FpLotExcelImport = ({ callNo, lotNo, heatNo, ercType, lotSize, customSampleSizes, allLots, onApplied }) => {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [toast, setToast] = useState(null);

  const notify = (message, type = 'success') => setToast({ message, type, id: Date.now() });
  const call = String(callNo || '').trim();
  const lotName = /^lot/i.test(String(lotNo)) ? lotNo : `Lot ${lotNo}`;
  const sizes = () => lotSampleSizes(lotSize, customSampleSizes?.[lotNo]);
  const loadSaved = () => loadFpDrafts(call, allLots || [{ lotNo, lotSize }], customSampleSizes || {});

  const handleDownload = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await loadSaved();
      const { blob, fileName } = await buildFpLotTemplate({
        identity: fpLotIdentity({ callNo: call, lotNo, heatNo, ercType, lotSize }),
        sizes: sizes(),
        lot: readLot(call, lotNo),
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify(`Template downloaded for ${lotName}`);
    } catch {
      notify('Could not load the saved data or create the Excel template. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) { notify('Please choose the .xlsx lot template.', 'error'); return; }
    setBusy(true);
    try {
      await loadSaved(); // so the upload never hides saved data of other lots
      const result = await readFpLotUpload(await file.arrayBuffer(), { sizes: sizes(), lot: readLot(call, lotNo) });
      if (!result.ok && !result.errors.length) notify(result.error, 'error');
      else setPreview(result);
    } catch {
      notify('Could not load the saved data or read the Excel file. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleApply = () => {
    if (!preview?.ok) { setPreview(null); return; }
    writeLot(call, lotNo, preview.lot);
    setPreview(null);
    onApplied?.();
    notify(`${lotName} filled from Excel – open each test page to review and save`);
  };

  const details = preview && (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
        {preview.sections.map(s => (
          <div key={s.name} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '7px 12px', fontSize: 13, borderBottom: '1px solid #f1f5f9' }}>
            <span style={{ color: '#334155' }}>{s.name}</span>
            <span style={{ color: '#0f172a', fontWeight: 600 }}>{s.filled} of {s.total} filled</span>
          </div>
        ))}
      </div>
      {preview.ok && preview.cleared > 0 && (
        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', borderRadius: 8, padding: '7px 12px', fontSize: 13 }}>
          {preview.cleared} value{preview.cleared === 1 ? '' : 's'} on screen will become empty (left blank in the file).
        </div>
      )}
      {preview.errors.length > 0 && (
        <ul style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: 8, padding: '7px 12px 7px 28px', fontSize: 12, margin: 0, maxHeight: 180, overflowY: 'auto' }}>
          {preview.errors.slice(0, 50).map(er => <li key={er}>{er}</li>)}
          {preview.errors.length > 50 && <li>…and {preview.errors.length - 50} more</li>}
        </ul>
      )}
    </div>
  );

  const btn = (primary) => ({
    padding: '6px 10px',
    borderRadius: 8,
    border: primary ? '1px solid #2563eb' : '1px solid #cbd5e1',
    background: primary ? '#2563eb' : '#ffffff',
    color: primary ? '#ffffff' : '#1e293b',
    fontWeight: 600,
    fontSize: 12,
    minHeight: 36,
    cursor: busy ? 'not-allowed' : 'pointer',
    opacity: busy ? 0.6 : 1,
  });

  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'center' }}>
        <button type="button" style={btn(false)} onClick={handleDownload} disabled={busy}>Download</button>
        <button type="button" style={btn(true)} onClick={() => fileRef.current?.click()} disabled={busy}>
          {busy ? 'Please wait…' : 'Upload'}
        </button>
        <input ref={fileRef} type="file" accept=".xlsx" style={{ display: 'none' }} onChange={handleFile} />
      </div>

      <ConfirmDialog
        open={!!preview}
        tone={preview?.ok ? 'primary' : 'warning'}
        title={preview?.ok ? `Fill ${lotName} from Excel?` : 'The Excel has errors'}
        message={preview?.ok ? 'All test pages of this lot will match the file. Empty cells become empty fields.' : preview?.error}
        details={details}
        confirmText={preview?.ok ? 'Apply to lot' : 'Close'}
        cancelText="Cancel"
        onConfirm={handleApply}
        onCancel={() => setPreview(null)}
      />

      {toast && (
        <Notification key={toast.id} message={toast.message} type={toast.type} autoClose onClose={() => setToast(null)} />
      )}
    </>
  );
};

export default FpLotExcelImport;
