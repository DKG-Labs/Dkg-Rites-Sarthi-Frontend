import React, { useEffect, useMemo, useState } from 'react';
import { getRailpadItp, itpObservation } from '../../utils/railpadItp';
import { saveRailpadItpEdits } from '../../services/railpadItpObservationService';

/**
 * IE edit of the Rail Pad ITP Observation column (one text box per ITP row, keyed by S.No.).
 * Saving a text equal to the system text resets that row.
 */
const RailpadItpEditModal = ({ open, data, ncr, edits, onClose, onSaved, onNotify }) => {
  const rows = useMemo(() => (data ? getRailpadItp(ncr).tests.filter(t => !t.section)
    .map(t => ({ rowKey: t.sno, label: `${t.sno} ${t.param}`, system: itpObservation(t, data, ncr) })) : []), [data, ncr]);
  const [texts, setTexts] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setTexts(Object.fromEntries(rows.map(r => [r.rowKey, edits[r.rowKey] ?? r.system])));
  }, [open, rows, edits]);

  if (!open) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveRailpadItpEdits(data.callNo, rows.map(r => {
        const text = (texts[r.rowKey] || '').trim();
        return { rowKey: r.rowKey, observation: text === String(r.system || '').trim() ? '' : text };
      }));
      onNotify('ITP observations saved.', 'success');
      onSaved();
    } catch (err) {
      onNotify(err.message || 'Could not save ITP observations.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="itp-edit-overlay" onClick={saving ? undefined : onClose}>
      <div className="itp-edit-modal" role="dialog" aria-label="Edit ITP observations" onClick={(e) => e.stopPropagation()}>
        <div className="itp-edit-head">
          <div className="itp-edit-title">Edit Observations</div>
          <div className="itp-edit-sub">{data?.callNo} · Rail Pad Final Inspection</div>
        </div>
        <div className="itp-edit-body">
          {rows.map(r => (
            <div key={r.rowKey} className="itp-edit-row">
              <label htmlFor={`rp-itp-${r.rowKey}`}>
                {r.label}
                {edits[r.rowKey] !== undefined && <span className="itp-edit-tag">Edited</span>}
              </label>
              <textarea
                id={`rp-itp-${r.rowKey}`}
                rows={3}
                value={texts[r.rowKey] || ''}
                onChange={(e) => setTexts(prev => ({ ...prev, [r.rowKey]: e.target.value }))}
              />
              <button type="button" className="itp-edit-link" onClick={() => setTexts(prev => ({ ...prev, [r.rowKey]: r.system }))}>
                Reset to system text
              </button>
            </div>
          ))}
        </div>
        <div className="itp-edit-foot">
          <button type="button" className="itp-edit-btn" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className="itp-edit-btn primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : 'Save Observations'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default RailpadItpEditModal;
