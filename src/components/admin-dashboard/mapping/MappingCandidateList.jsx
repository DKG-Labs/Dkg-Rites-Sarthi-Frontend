import React, { useEffect, useMemo, useState } from 'react';
import { useDebounced } from './useMappingRequest';
import { formatRoles } from './mappingConstants';

const mappedIds = (items) => new Set(items.filter((i) => i.mapped).map((i) => i.id));

/** Right side of the workspace: tick / pick what the selected entity is mapped to, then save. */
export default function MappingCandidateList({ data, onSave, onError }) {
  const [selected, setSelected] = useState(() => mappedIds(data.items));
  const [remarks, setRemarks] = useState('');
  const [filter, setFilter] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const query = useDebounced(filter, 200).trim().toLowerCase();

  useEffect(() => { setSelected(mappedIds(data.items)); setSaveError(''); }, [data]);

  const items = useMemo(
    () => data.items.filter((i) => !query || `${i.label} ${i.detail || ''} ${formatRoles(i.detail) || ''}`.toLowerCase().includes(query)),
    [data.items, query],
  );
  const isDirty = useMemo(() => {
    const now = mappedIds(data.items);
    return now.size !== selected.size || [...selected].some((id) => !now.has(id));
  }, [data.items, selected]);

  const toggle = (id, checked) => {
    setSaveError('');
    setSelected((prev) => {
      if (data.singleChoice) return new Set(checked ? [id] : []);
      const next = new Set(prev);
      if (checked) next.add(id); else next.delete(id);
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveError('');
    try {
      await onSave([...selected], remarks.trim());
      setRemarks('');
    } catch (e) {
      setSaveError(e.message || 'Mapping not saved.');
      onError(e.message || 'Mapping not saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mm-card">
      <h3>{data.anchorLabel} <span className="mm-rio">{data.anchorRio || 'No RIO'}</span></h3>
      <p className="mm-sub">{data.note}</p>
      <input className="mm-input" style={{ marginBottom: 8 }} value={filter} aria-label="Filter list"
        placeholder="Filter this list" onChange={(e) => setFilter(e.target.value)} />
      <div className="mm-list">
        {items.map((i) => {
          const bad = data.anchorRio && i.rio && i.rio !== data.anchorRio;
          const hint = i.mapped ? 'Currently mapped' : i.mappedTo ? `Mapped to ${i.mappedTo} – will be replaced` : '';
          return (
            <label key={i.id} className={selected.has(i.id) ? 'on' : ''}>
              <input type={data.singleChoice ? 'radio' : 'checkbox'} name="mm-cand" checked={selected.has(i.id)}
                onChange={(e) => toggle(i.id, e.target.checked)} />
              <span className="g">
                {i.label}
                {i.detail && <small>{formatRoles(i.detail)}</small>}
                {hint && <small>{hint}</small>}
              </span>
              <span className={`mm-rio ${bad ? 'bad' : ''}`}>{i.rio || 'No RIO'}</span>
            </label>
          );
        })}
        {!items.length && <div className="mm-empty">Nothing to map here. Check the RIO of this entry or clear the filter.</div>}
      </div>
      {data.singleChoice && selected.size > 0 && (
        <button type="button" className="mm-btn mm-sec mm-sm" style={{ marginTop: 8 }} onClick={() => setSelected(new Set())}>Clear selection</button>
      )}
      <div className="mm-field" style={{ marginTop: 12 }}>
        <label htmlFor="mm-remarks">Reason / remarks (kept in the audit trail)</label>
        <input id="mm-remarks" className="mm-input" value={remarks} maxLength={500} onChange={(e) => setRemarks(e.target.value)} />
      </div>
      {saveError && <div className="mm-msg mm-err" role="alert">{saveError}</div>}
      <div className="mm-row" style={{ marginTop: 12, marginBottom: 0 }}>
        <div className="fit">
          <button type="button" className="mm-btn" disabled={saving || !isDirty} onClick={handleSave}>
            {saving ? 'Saving…' : 'Save mapping'}
          </button>
        </div>
        <div className="fit">
          <button type="button" className="mm-btn mm-sec" disabled={saving || !isDirty}
            onClick={() => { setSelected(mappedIds(data.items)); setSaveError(''); }}>Reset</button>
        </div>
      </div>
    </div>
  );
}
