import React from 'react';

/** Max length of an IE remark per inspection photo (fits 2 lines under the photo in the case-letter PDF). */
export const PHOTO_REMARK_MAX = 200;

/** Photos (1-based numbers) that still have no remark — every photo needs one before saving / completing. */
export const photosMissingRemark = (images = []) =>
  (images || []).map((img, i) => (String(img?.remarks || '').trim() ? null : i + 1)).filter(Boolean);

/** Remark box under one inspection photo: mandatory, max 200 characters, light theme, full width (works at 375px). */
const PhotoRemarkInput = ({ value = '', index, onChange }) => {
  const empty = !String(value).trim();
  return (
    <div style={{ marginTop: '6px' }}>
      <label htmlFor={`photo-remark-${index}`} style={{ display: 'block', fontSize: '11.5px', fontWeight: 600, color: '#475569', marginBottom: '3px' }}>
        Remark for photo #{index + 1} <span style={{ color: '#ef4444' }}>*</span>
      </label>
      <textarea
        id={`photo-remark-${index}`}
        rows={2}
        maxLength={PHOTO_REMARK_MAX}
        value={value}
        placeholder="What does this photo show?"
        onChange={(e) => onChange(e.target.value)}
        style={{
          width: '100%', boxSizing: 'border-box', padding: '6px 8px', fontSize: '12.5px', lineHeight: 1.4,
          fontFamily: 'inherit', color: '#0f172a', background: '#fff', resize: 'vertical',
          border: `1px solid ${empty ? '#f59e0b' : '#cbd5e1'}`, borderRadius: '8px'
        }}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: empty ? '#b45309' : '#94a3b8' }}>
        <span>{empty ? 'Remark is required' : ''}</span>
        <span>{String(value).length}/{PHOTO_REMARK_MAX}</span>
      </div>
    </div>
  );
};

export default PhotoRemarkInput;
