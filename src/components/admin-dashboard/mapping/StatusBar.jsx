import React from 'react';
import { STATUSES, STATUS_LABEL } from './mappingConstants';

/** Horizontal bar split by status counts: counts = { completed, pending, partial, conflict }. */
export default function StatusBar({ counts = {} }) {
  const parts = STATUSES.filter((s) => (counts[s] || 0) > 0);
  return (
    <div className="mm-bar" role="img"
      aria-label={STATUSES.map((s) => `${STATUS_LABEL[s]} ${counts[s] || 0}`).join(', ')}>
      {parts.map((s) => (
        <i key={s} className={`mm-bg-${s}`} style={{ flex: counts[s] }} title={`${STATUS_LABEL[s]} ${counts[s]}`} />
      ))}
    </div>
  );
}
