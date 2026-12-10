import React from 'react';

/**
 * ERC Process inspection: how the IE sealed the material (common for the call), printed on the Process IC.
 *   NA                -> "NA"
 *   IE_PLIERS         -> "IE Number Impression through Pliers : <text>"   e.g. R↑D 120
 *   RITES_HOLOGRAM    -> hologram ranges / singles, same entry format as Raw Material and Final
 */
export const PROCESS_SEALING_TYPES = [
  { value: 'NA', label: 'NA (Not Applicable)' },
  { value: 'IE_PLIERS', label: 'IE Number Impression through Pliers' },
  { value: 'RITES_HOLOGRAM', label: 'Hologram Number' },
];

export const EMPTY_PROCESS_SEALING = { sealingType: 'NA', pliersImpression: '', holograms: [{ type: 'range', from: '', to: '' }] };

/** Filled hologram entries only (what gets saved as hologram_details JSON). */
export const filledHolograms = (holograms = []) =>
  holograms.filter((h) => (h.type === 'range' ? (h.from || '').trim() && (h.to || '').trim() : (h.value || '').trim()));

/** Fields added to every lineFinalResult of the call. */
export const toSealingPayload = (sealing) => {
  const type = sealing?.sealingType || 'NA';
  return {
    sealingType: type,
    pliersImpression: type === 'IE_PLIERS' ? (sealing.pliersImpression || '').trim() : null,
    hologramDetails: type === 'RITES_HOLOGRAM' ? JSON.stringify(filledHolograms(sealing.holograms)) : null,
  };
};

/** Message when the chosen option is missing its details, else ''. */
export const sealingValidationError = (sealing) => {
  const type = sealing?.sealingType || 'NA';
  if (type === 'IE_PLIERS' && !(sealing.pliersImpression || '').trim()) return 'Enter the IE number impression (pliers), e.g. R↑D 120.';
  if (type === 'RITES_HOLOGRAM' && filledHolograms(sealing.holograms).length === 0) return 'Enter at least one hologram number or range.';
  return '';
};

const box = { background: '#fff', border: '1px solid #fde68a', borderRadius: '12px', padding: '16px', margin: '16px 0' };
const input = { padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', minWidth: 0, width: '100%', boxSizing: 'border-box' };
const smallBtn = (bg) => ({ padding: '6px 12px', fontSize: '12px', fontWeight: 600, border: 'none', borderRadius: '6px', color: '#fff', background: bg, cursor: 'pointer' });

const ProcessSealingDetails = ({ value = EMPTY_PROCESS_SEALING, onChange, disabled = false }) => {
  const sealing = { ...EMPTY_PROCESS_SEALING, ...value };
  const holograms = sealing.holograms?.length ? sealing.holograms : EMPTY_PROCESS_SEALING.holograms;
  const set = (patch) => onChange?.({ ...sealing, ...patch });
  const setHologram = (idx, field, v) => set({ holograms: holograms.map((h, i) => (i === idx ? { ...h, [field]: v } : h)) });
  const addHologram = (type) => set({ holograms: [...holograms, type === 'range' ? { type: 'range', from: '', to: '' } : { type: 'single', value: '' }] });
  const removeHologram = (idx) => set({ holograms: holograms.length > 1 ? holograms.filter((_, i) => i !== idx) : EMPTY_PROCESS_SEALING.holograms });

  return (
    <div style={box}>
      <div style={{ fontSize: '15px', fontWeight: 700, color: '#92400e' }}>Sealing Details</div>
      <div style={{ fontSize: '12px', color: '#78350f', marginBottom: '12px' }}>
        How the material was sealed for this call. It is printed on the Process IC.
      </div>

      <div role="radiogroup" aria-label="Sealing type" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
        {PROCESS_SEALING_TYPES.map((opt) => {
          const active = sealing.sealingType === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => set({ sealingType: opt.value })}
              style={{
                padding: '8px 14px', borderRadius: '8px', fontSize: '13px', fontWeight: 600, cursor: disabled ? 'not-allowed' : 'pointer',
                border: active ? '2px solid #d97706' : '1px solid #e5e7eb', background: active ? '#fffbeb' : '#fff', color: active ? '#b45309' : '#374151',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {sealing.sealingType === 'IE_PLIERS' && (
        <label style={{ display: 'block', maxWidth: '420px' }}>
          <span style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
            IE Number Impression through Pliers <span style={{ color: '#dc2626' }}>*</span>
          </span>
          <input
            type="text"
            value={sealing.pliersImpression}
            disabled={disabled}
            maxLength={100}
            placeholder="e.g. R↑D 120"
            onChange={(e) => set({ pliersImpression: e.target.value })}
            style={input}
          />
          <span style={{ display: 'block', fontSize: '12px', color: '#6b7280', marginTop: '4px' }}>
            On IC: IE Number Impression through Pliers : {sealing.pliersImpression || 'R↑D 120'}
          </span>
        </label>
      )}

      {sealing.sealingType === 'RITES_HOLOGRAM' && (
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '12px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
            <span style={{ fontSize: '14px', fontWeight: 700, color: '#166534' }}>Hologram Entries <span style={{ color: '#dc2626' }}>*</span></span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" disabled={disabled} onClick={() => addHologram('range')} style={smallBtn('#0284c7')}>+ Add Range</button>
              <button type="button" disabled={disabled} onClick={() => addHologram('single')} style={smallBtn('#16a34a')}>+ Add Single</button>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {holograms.map((h, idx) => (
              <div key={idx} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 600, color: '#166534', minWidth: '48px' }}>{h.type === 'range' ? 'Range' : 'Single'}</span>
                {h.type === 'range' ? (
                  <>
                    <input aria-label={`Hologram ${idx + 1} from`} type="text" value={h.from || ''} disabled={disabled} placeholder="From (e.g. W-0809613)"
                      onChange={(e) => setHologram(idx, 'from', e.target.value)} style={{ ...input, flex: '1 1 140px' }} />
                    <span style={{ fontSize: '12px', color: '#6b7280' }}>to</span>
                    <input aria-label={`Hologram ${idx + 1} to`} type="text" value={h.to || ''} disabled={disabled} placeholder="To (e.g. W-0809618)"
                      onChange={(e) => setHologram(idx, 'to', e.target.value)} style={{ ...input, flex: '1 1 140px' }} />
                  </>
                ) : (
                  <input aria-label={`Hologram ${idx + 1}`} type="text" value={h.value || ''} disabled={disabled} placeholder="Hologram number"
                    onChange={(e) => setHologram(idx, 'value', e.target.value)} style={{ ...input, flex: '1 1 220px' }} />
                )}
                <button type="button" disabled={disabled} aria-label={`Remove hologram ${idx + 1}`} onClick={() => removeHologram(idx)}
                  style={{ ...smallBtn('#ef4444'), padding: '6px 10px' }}>✕</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ProcessSealingDetails;
