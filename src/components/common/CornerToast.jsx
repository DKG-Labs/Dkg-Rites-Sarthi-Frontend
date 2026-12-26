import React, { useEffect } from 'react';

const TONES = {
  error: { color: '#dc2626', label: 'Error' },
  success: { color: '#16a34a', label: 'Done' },
  info: { color: '#2563eb', label: 'Info' }
};

/**
 * Toast fixed in the top-right corner of the screen (above modals). Closes itself after `duration` ms
 * (errors stay until closed). Fits a 375px screen.
 */
const CornerToast = ({ message, tone = 'info', onClose, duration = 5000 }) => {
  useEffect(() => {
    if (!message || tone === 'error' || !onClose) return undefined;
    const t = setTimeout(onClose, duration);
    return () => clearTimeout(t);
  }, [message, tone, onClose, duration]);

  if (!message) return null;
  const { color, label } = TONES[tone] || TONES.info;
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} style={{
      position: 'fixed', top: 16, right: 16, zIndex: 20000, width: 'min(380px, calc(100vw - 32px))',
      display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 12px 12px 16px', boxSizing: 'border-box',
      background: '#ffffff', border: '1px solid #e2e8f0', borderLeft: `3px solid ${color}`, borderRadius: 10,
      boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)', fontSize: 13, lineHeight: 1.5, color: '#0f172a'
    }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, color }}>{label}</div>
        <div style={{ color: '#334155', overflowWrap: 'anywhere' }}>{message}</div>
      </div>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Close notification" style={{
          border: 'none', background: 'transparent', color: '#64748b', cursor: 'pointer',
          width: 28, height: 28, borderRadius: 6, fontSize: 16, lineHeight: 1, flexShrink: 0
        }}>×</button>
      )}
    </div>
  );
};

export default CornerToast;
