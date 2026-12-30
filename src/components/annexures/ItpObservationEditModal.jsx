import React, { useEffect, useMemo, useState } from 'react';
import { saveItpObservationEdits } from '../../services/itpObservationService';
import './ItpObservationEditModal.css';

// Row labels of the ERC ITP Observation column (Part A raw material, Part C finished product; key partB)
const LABELS = {
  partA: {
    visual: '(a) Visual', chemical: '(b) Chemical composition', inclusion: '(c) Inclusion rating', grainSize: '(d) Grain size',
    decarb: '(e) Decarburization', dimension: '(f) Section / Dia', hardness: '(g) Hardness', marking: '(h) Marking'
  },
  partB: {
    visual: '(a) Visual', dimension: '(b) Dimensions', chemical: '(c) Chemical composition', hardness: '(d) Hardness',
    decarb: '(e) Depth of decarburization', microstructure: '(f) Microstructure', inclusion: '(g) Inclusion rating',
    deflection: '(h) Application & deflection', toeLoad: '(i) Toe load', weight: '(j) Weight', fatigue: '(k) Fatigue',
    stress: '(l) Stress', protection: '(m) Protection', packing: '(n) Packing', marking: '(o) Marking'
  }
};

/** Rows that can be edited for the ITP stage: Part A (ER) or Part C + RM IC and process statements (EF). */
const editableRows = (system = {}) => {
  const rows = [];
  ['partA', 'partB'].forEach(part => Object.keys(system[part] || {}).forEach(key =>
    rows.push({ rowKey: `${part}.${key}`, label: `${part === 'partA' ? 'Part A' : 'Part C'} ${LABELS[part]?.[key] || key}` })));
  if (system.processStatement !== undefined) rows.unshift({ rowKey: 'processStatement', label: 'Part B Process inspection (process IC + result)' });
  if (system.rmIcStatement !== undefined) rows.unshift({ rowKey: 'rmIcStatement', label: 'Part A Raw material IC statement' });
  return rows;
};

const valueOf = (obs = {}, rowKey) => {
  if (rowKey === 'rmIcStatement' || rowKey === 'processStatement') return obs[rowKey] || '';
  const [part, key] = rowKey.split('.');
  return obs[part]?.[key] || '';
};

/**
 * IE edit of the ERC ITP Observation column. Each text box starts with the current text; saving a text equal to
 * the system text resets that row. Raw material (ER) and final (EF) are saved separately by stage.
 */
const ItpObservationEditModal = ({ open, data, onClose, onSaved, onNotify }) => {
  const rows = useMemo(() => editableRows(data?.systemObservations), [data]);
  const [texts, setTexts] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setTexts(Object.fromEntries(rows.map(r => [r.rowKey, valueOf(data?.observations, r.rowKey)])));
  }, [open, rows, data]);

  if (!open) return null;
  const edited = new Set(data?.editedRows || []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const observations = rows.map(r => {
        const text = (texts[r.rowKey] || '').trim();
        return { rowKey: r.rowKey, observation: text === valueOf(data.systemObservations, r.rowKey).trim() ? '' : text };
      });
      await saveItpObservationEdits(data.caseNo, data.itpStage, observations);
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
          <div>
            <div className="itp-edit-title">Edit Observations</div>
            <div className="itp-edit-sub">{data?.caseNo} · {{ EF: 'Final Inspection', EP: 'Process Inspection' }[data?.itpStage] || 'Raw Material Inspection'}</div>
          </div>
        </div>
        <div className="itp-edit-body">
          {rows.length === 0 && <div className="itp-edit-empty">No observations to edit for this ITP.</div>}
          {rows.map(r => (
            <div key={r.rowKey} className="itp-edit-row">
              <label htmlFor={`itp-${r.rowKey}`}>
                {r.label}
                {edited.has(r.rowKey) && <span className="itp-edit-tag">Edited</span>}
              </label>
              <textarea
                id={`itp-${r.rowKey}`}
                rows={3}
                value={texts[r.rowKey] || ''}
                onChange={(e) => setTexts(prev => ({ ...prev, [r.rowKey]: e.target.value }))}
              />
              <button type="button" className="itp-edit-link"
                onClick={() => setTexts(prev => ({ ...prev, [r.rowKey]: valueOf(data.systemObservations, r.rowKey) }))}>
                Reset to system text
              </button>
            </div>
          ))}
        </div>
        <div className="itp-edit-foot">
          <button type="button" className="itp-edit-btn" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className="itp-edit-btn primary" onClick={handleSave} disabled={saving || rows.length === 0}>
            {saving ? 'Saving…' : 'Save Observations'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ItpObservationEditModal;
