/*
 * ERC Monthly Report – column definitions shared by the screen tables and the Excel / PDF export.
 * value(row) returns the raw value; fmt: 'num' (Indian grouping), 'pct' (2 decimals + %), text otherwise.
 */

const pct = (rej, insp) => (insp > 0 ? (rej * 100) / insp : 0);

export const PLANT_COLUMNS = [
  { key: 'manufacturer', label: 'Name of ERC Plant / Unit', value: r => r.manufacturer || '-' },
  { key: 'rio', label: 'RIO', value: r => r.rio || '-' },
  { key: 'fyInspected', label: 'FY Inspected (Nos.)', group: 'fy', fmt: 'num', value: r => r.fyInspected || 0 },
  { key: 'fyAccepted', label: 'FY Accepted (Nos.)', group: 'fy', fmt: 'num', value: r => r.fyAccepted || 0 },
  { key: 'fyRejected', label: 'FY Rejected (Nos.)', group: 'fy', fmt: 'num', value: r => r.fyRejected || 0 },
  { key: 'fyRejectionPct', label: 'FY % Rejection', group: 'fy', fmt: 'pct', value: r => pct(r.fyRejected || 0, r.fyInspected || 0) },
  { key: 'processInspected', label: 'Month Inspected (Nos.)', group: 'month', fmt: 'num', value: r => r.processInspected || 0 },
  { key: 'processAccepted', label: 'Month Accepted (Nos.)', group: 'month', fmt: 'num', value: r => r.processAccepted || 0 },
  { key: 'processRejectedQty', label: 'Month Rejected (Nos.)', group: 'month', fmt: 'num', value: r => r.processRejectedQty || 0 },
  { key: 'processRejectionPct', label: 'Month % Rejection', group: 'month', fmt: 'pct', value: r => pct(r.processRejectedQty || 0, r.processInspected || 0) },
  { key: 'qtyUnderProcess', label: 'Qty under Process – as of today (Nos.)', fmt: 'num', value: r => r.qtyUnderProcess || 0 },
];

export const DEFECT_COLUMNS = [
  { key: 'manufacturer', label: 'Name of ERC Plant / Unit', value: r => r.manufacturer || '-' },
  { key: 'inspected', label: 'Inspected (Nos.)', fmt: 'num', value: r => r.inspected || 0 },
  { key: 'accepted', label: 'Accepted (Nos.)', fmt: 'num', value: r => r.accepted || 0 },
  { key: 'rejected', label: 'Rejected (Nos.)', fmt: 'num', value: r => r.rejected || 0 },
  { key: 'rejectionPct', label: '% Rejection', fmt: 'pct', value: r => r.rejectionPct || 0 },
  { key: 'rodDia', label: 'Rod Dia.', fmt: 'num', defect: true, value: r => r.rodDia || 0 },
  { key: 'cutBarLength', label: 'Length of cut bars', fmt: 'num', defect: true, value: r => r.cutBarLength || 0 },
  { key: 'shearedEdges', label: 'Sheared edges deformed / damaged', fmt: 'num', defect: true, value: r => r.shearedEdges || 0 },
  { key: 'surfaceDefects', label: 'Surface defects', fmt: 'num', defect: true, value: r => r.surfaceDefects || 0 },
  { key: 'turningLength', label: 'Turning length', fmt: 'num', defect: true, value: r => r.turningLength || 0 },
  { key: 'turningDiameter', label: 'Turning diameter', fmt: 'num', defect: true, value: r => r.turningDiameter || 0 },
  { key: 'mpi', label: 'MPI', fmt: 'num', defect: true, value: r => r.mpi || 0 },
  { key: 'dimension', label: 'Non-conformance of dimension of ERC', fmt: 'num', defect: true, value: r => r.dimension || 0 },
  { key: 'forgingEmbossing', label: 'Embossing die failure + Improper forging + Die impression', fmt: 'num', defect: true, value: r => r.forgingEmbossing || 0 },
  { key: 'marking', label: 'Marking defect', fmt: 'num', defect: true, value: r => r.marking || 0 },
  { key: 'hardness', label: 'Hardness (40 to 44 HRC)', fmt: 'num', defect: true, value: r => r.hardness || 0 },
  { key: 'others', label: 'Others', fmt: 'num', defect: true, value: r => r.others || 0 },
];

export const fmtNum = (v) => Math.round(Number(v) || 0).toLocaleString('en-IN');
export const fmtPct = (v) => `${(Number(v) || 0).toFixed(2)}%`;
export const fmtCell = (col, row) => {
  const v = col.value(row);
  if (col.fmt === 'num') return fmtNum(v);
  if (col.fmt === 'pct') return fmtPct(v);
  return v;
};

/** Plant-wise totals (FY and month) for the total row and the KPI cards. */
export const plantTotals = (rows) => {
  const t = rows.reduce((a, r) => {
    ['fyInspected', 'fyAccepted', 'fyRejected', 'processInspected', 'processAccepted', 'processRejectedQty', 'qtyUnderProcess']
      .forEach(k => { a[k] = (a[k] || 0) + (Number(r[k]) || 0); });
    return a;
  }, {});
  return { manufacturer: 'Total', rio: '', ...t };
};

/** Top 10 by month inspected (lakhs) and top 10 lowest month % rejection (plants with inspection only). */
export const topProducers = (rows) => [...rows]
  .filter(r => (r.processInspected || 0) > 0)
  .sort((a, b) => b.processInspected - a.processInspected)
  .slice(0, 10)
  .map(r => ({ name: r.manufacturer, value: Math.round((r.processInspected / 100000) * 100) / 100 }));

export const lowestRejection = (rows) => [...rows]
  .filter(r => (r.processInspected || 0) > 0)
  .map(r => ({ name: r.manufacturer, value: Math.round(pct(r.processRejectedQty || 0, r.processInspected) * 100) / 100 }))
  .sort((a, b) => a.value - b.value)
  .slice(0, 10);
