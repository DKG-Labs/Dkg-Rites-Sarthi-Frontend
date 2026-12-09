import React from 'react';
import { formatNos } from './productionStatusFormat';

const CARDS = [
  { key: 'produced', label: 'Total Production', hint: 'in the selected period' },
  { key: 'accepted', label: 'Accepted & IC Issued', hint: 'Final IC, in the selected period' },
  { key: 'pending', label: 'Pending for IC', hint: 'production − accepted, 1 April (FY) to the To date' },
  { key: 'eligible', label: 'Eligible for IC', hint: 'production − accepted, 1 April (FY) to the To date' },
];

/** Four KPI cards (Nos.) from backend figures; skeleton while loading. */
export default function ProductionKpis({ kpis, loading }) {
  return (
    <div className="ps-kpis">
      {CARDS.map((c) => (
        <div key={c.key} className="ps-kpi">
          <span className="ps-kpi-label">{c.label}</span>
          {loading || !kpis
            ? <span className="ps-skeleton ps-skeleton--kpi" />
            : <strong className="ps-kpi-value">{formatNos(kpis[c.key])} <small>Nos.</small></strong>}
          <span className="ps-kpi-hint">{c.hint}</span>
        </div>
      ))}
    </div>
  );
}
