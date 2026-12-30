import React, { useEffect, useRef, useState } from 'react';

/**
 * Press and hold to confirm (mouse, touch, or Space / Enter held down). The button fills while held;
 * letting go early resets it, so a long save is never cancelled by a stray click.
 */
const HoldToCancelButton = ({ onConfirm, label = 'Hold to cancel', holdMs = 1500, disabled = false }) => {
  const [progress, setProgress] = useState(0);
  const frame = useRef(null);
  const startedAt = useRef(null);
  const done = useRef(false);

  const stop = () => {
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = null;
    startedAt.current = null;
    if (!done.current) setProgress(0);
  };

  const tick = (now) => {
    const p = Math.min(1, (now - startedAt.current) / holdMs);
    setProgress(p);
    if (p >= 1) {
      done.current = true;
      frame.current = null;
      onConfirm?.();
      return;
    }
    frame.current = requestAnimationFrame(tick);
  };

  const start = () => {
    if (disabled || done.current || frame.current) return;
    startedAt.current = performance.now();
    frame.current = requestAnimationFrame(tick);
  };

  useEffect(() => () => { if (frame.current) cancelAnimationFrame(frame.current); }, []);

  const holding = progress > 0 && progress < 1;
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={`${label} (press and hold)`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); start(); }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } }}
      onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') stop(); }}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        position: 'relative', overflow: 'hidden', width: '100%', minHeight: '40px', padding: '10px 16px',
        border: '1px solid #fecaca', borderRadius: '8px', background: '#ffffff', color: '#b91c1c',
        fontSize: '13px', fontWeight: 500, cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1,
        userSelect: 'none', WebkitUserSelect: 'none', touchAction: 'none'
      }}
    >
      {/* Fill grows left to right while held */}
      <span aria-hidden="true" style={{
        position: 'absolute', inset: 0, width: `${progress * 100}%`, background: '#fee2e2', pointerEvents: 'none'
      }} />
      <span style={{ position: 'relative' }}>
        {progress >= 1 ? 'Cancelling…' : holding ? 'Keep holding…' : label}
      </span>
    </button>
  );
};

export default HoldToCancelButton;
