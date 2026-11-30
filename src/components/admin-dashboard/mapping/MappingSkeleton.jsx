import React from 'react';

export default function MappingSkeleton({ rows = 5 }) {
  return (
    <div className="mm-skel" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="mm-skel-row" />)}
    </div>
  );
}
