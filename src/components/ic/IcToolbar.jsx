import React from 'react';

// Line icons (16px, 1.5 stroke), same set as the Rail Pad / Sleeper IC toolbar
const PATHS = {
  back: <><path d="M15 6l-6 6 6 6" /></>,
  edit: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  download: <><path d="M12 4v11" /><path d="m7 10 5 5 5-5" /><path d="M5 20h14" /></>,
  sign: <><path d="M4 20c3-1 5-4 6-7l7-7 3 3-7 7c-3 1-6 3-7 6" /><path d="M14 6l4 4" /></>,
  upload: <><path d="M12 16V5" /><path d="m7 10 5-5 5 5" /><path d="M5 20h14" /></>,
  check: <><path d="M5 12.5l4.5 4.5L19 7.5" /></>,
  close: <><path d="M6 6l12 12M18 6L6 18" /></>
};
const Icon = ({ name }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>
);

const CSS = `
  .ic-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 8px; }
  .ic-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .ic-btn { display: inline-flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 14px; font: inherit;
    font-size: 13.5px; font-weight: 500; border-radius: 8px; cursor: pointer; white-space: nowrap;
    transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease; }
  .ic-btn svg { flex: none; }
  .ic-btn.secondary { color: #1f2937; background: #fff; border: 1px solid rgba(17, 24, 39, 0.16); }
  .ic-btn.secondary:hover:not(:disabled) { background: #f6f7f9; border-color: rgba(17, 24, 39, 0.24); }
  .ic-btn.primary { color: #fff; background: #1d4ed8; border: 1px solid #1d4ed8; }
  .ic-btn.primary:hover:not(:disabled) { background: #1e40af; border-color: #1e40af; }
  .ic-btn.danger { color: #b91c1c; background: #fff; border: 1px solid rgba(185, 28, 28, 0.3); }
  .ic-btn.danger:hover:not(:disabled) { background: #fef2f2; }
  .ic-btn:disabled { cursor: not-allowed; color: #9ca3af; background: #f3f4f6; border-color: #e5e7eb; }
  .ic-btn:focus-visible { outline: 2px solid #93c5fd; outline-offset: 2px; }
  .ic-hint { display: flex; justify-content: flex-end; align-items: center; gap: 8px; min-height: 20px; margin-bottom: 12px;
    font-size: 12.5px; color: #6b7280; }
  .ic-hint-dot { width: 6px; height: 6px; border-radius: 3px; background: #d97706; flex: none; }
  .ic-spin { width: 14px; height: 14px; border: 2px solid currentColor; border-top-color: transparent; border-radius: 7px;
    animation: ic-spin 0.8s linear infinite; }
  @keyframes ic-spin { to { transform: rotate(360deg); } }
  @media (max-width: 640px) {
    .ic-actions { width: 100%; }
    .ic-actions .ic-btn { flex: 1 1 auto; justify-content: center; }
    .ic-hint { justify-content: flex-start; }
  }
`;

/**
 * IC page toolbar: Back, Edit / image / Export as quiet outlined buttons, one primary action (E-sign or Upload signed IC).
 * Edit mode shows image / Cancel / Save changes. `blocker` explains why the primary action is disabled.
 *
 * primary: { label, icon ('sign' | 'upload'), onClick, disabled, busy, busyLabel }
 */
const IcToolbar = ({
  onBack, isEditing, busy = false, onEdit, onSave, onCancel, onImage, hasImage, pendingPhoto,
  onExport, primary, blocker = ''
}) => {
  const imageLabel = hasImage ? 'Change image' : 'Upload image';
  return (
    <div className="no-print">
      <style>{CSS}</style>
      <div className="ic-toolbar">
        <button type="button" className="ic-btn secondary" onClick={onBack}><Icon name="back" />Back to list</button>
        <div className="ic-actions">
          {!isEditing ? (
            <>
              <button type="button" className="ic-btn secondary" onClick={onEdit} disabled={busy}><Icon name="edit" />Edit</button>
              <button type="button" className="ic-btn secondary" onClick={onImage} disabled={busy}><Icon name="camera" />{imageLabel}</button>
              <button type="button" className="ic-btn secondary" onClick={onExport} disabled={busy}><Icon name="download" />Export PDF</button>
              {primary && (
                <button type="button" className="ic-btn primary" onClick={primary.onClick} disabled={primary.disabled}
                  aria-describedby={blocker ? 'ic-primary-hint' : undefined}>
                  {primary.busy
                    ? <><span className="ic-spin" aria-hidden="true" />{primary.busyLabel || 'Please wait…'}</>
                    : <><Icon name={primary.icon || 'sign'} />{primary.label}</>}
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" className="ic-btn secondary" onClick={onImage} disabled={busy}><Icon name="camera" />{imageLabel}</button>
              <button type="button" className="ic-btn danger" onClick={onCancel} disabled={busy}><Icon name="close" />Cancel</button>
              <button type="button" className="ic-btn primary" onClick={onSave} disabled={busy}><Icon name="check" />Save changes</button>
            </>
          )}
        </div>
      </div>
      <div className="ic-hint" id="ic-primary-hint" aria-live="polite">
        {!isEditing && blocker && !primary?.busy && (<><span className="ic-hint-dot" aria-hidden="true" />{blocker}</>)}
        {isEditing && pendingPhoto && (<><span className="ic-hint-dot" aria-hidden="true" />Inspection image added · save changes to keep it</>)}
      </div>
    </div>
  );
};

export default IcToolbar;
