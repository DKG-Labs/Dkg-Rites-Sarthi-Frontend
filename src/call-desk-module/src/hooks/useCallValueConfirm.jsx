import React, { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import ConfirmDialog from '../../../components/common/ConfirmDialog';

/** Backend asks to confirm assigning a ≥ ₹50 lakh call to a non-regular IE (call value rule). */
export const CALL_VALUE_CONFIRM = 'CALL_VALUE_CONFIRM';
export const isCallValueConfirm = (res) => res?.responseStatus?.errorType === CALL_VALUE_CONFIRM;
/** CM bulk assign reports this per call (message ends with the backend warning text). */
export const isCallValueConfirmMessage = (message) => typeof message === 'string' && message.includes('is not Regular. Assign anyway?');

/**
 * Shared confirm for every Call Desk assign path (verify, remap, CM assign).
 * ask(message, onConfirm): shows the styled dialog; onConfirm re-sends the request with overrideConfirmed: true.
 * Rendered in a portal above the remap modals (they use z-index up to 9999 and close on overlay click).
 */
export default function useCallValueConfirm() {
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);

  const ask = useCallback((message, onConfirm) => setPending({ message, onConfirm }), []);

  const handleConfirm = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await pending.onConfirm();
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  const dialog = pending ? createPortal(
    <div style={{ position: 'relative', zIndex: 10050 }} onClick={(e) => e.stopPropagation()}>
      <ConfirmDialog
        open
        tone="warning"
        title="High-value call – IE is not Regular"
        message={String(pending.message || '').split('\n').map((line, i) => (
          <React.Fragment key={i}>{i > 0 && <br />}{line}</React.Fragment>
        ))}
        details="Calls of ₹50 lakh or more (incl. GST) normally go to Regular IEs. Your confirmation is saved in the call history."
        confirmText="Assign anyway"
        busy={busy}
        onConfirm={handleConfirm}
        onCancel={() => !busy && setPending(null)}
      />
    </div>,
    document.body
  ) : null;

  return { ask, dialog };
}
