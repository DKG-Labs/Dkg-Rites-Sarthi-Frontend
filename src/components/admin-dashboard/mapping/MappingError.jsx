import React from 'react';

export default function MappingError({ message, onRetry }) {
  return (
    <div className="mm-msg mm-err" role="alert">
      <span>{message}</span>
      {onRetry && <button type="button" className="mm-btn mm-sec mm-sm" onClick={onRetry}>Retry</button>}
    </div>
  );
}
