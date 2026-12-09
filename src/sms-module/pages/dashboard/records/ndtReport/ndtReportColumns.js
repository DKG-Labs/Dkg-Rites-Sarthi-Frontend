import dayjs from 'dayjs';

const num = (v) => (v === null || v === undefined ? '-' : v);

/** Leaf columns in display order; `group` makes the two-row header. Used by the table and both exports. */
export const NDT_LEAF_COLUMNS = [
  { key: 'date', label: 'Date', value: (r) => dayjs(r.date).format('D-MMM-YY') },
  { key: 'ieName', label: 'IE', value: (r) => r.ieName || '-' },
  { key: 'shift', label: 'Shift', value: (r) => r.shift || '-', shiftOnly: true },
  { key: 'manufacturer', label: 'Manufacturer', value: (r) => r.manufacturer || '-' },
  { key: 'ndtStation', label: 'NDT Station', value: (r) => r.ndtStation || '-' },
  { key: 'railGrade', label: 'Rail Grade', value: (r) => r.railGrade || '-' },
  { key: 'railSection', label: 'Rail Section', value: (r) => r.railSection || '-' },
  { key: 'railLength', label: 'Length of Rail Tested', value: (r) => r.railLength || '-' },
  { key: 'railsTested', label: 'No. of Rails Tested On-Line', value: (r) => num(r.railsTested), numeric: true },
  { key: 'utMarkedSuspected', label: 'No. of Rails Marked Suspected (UTNP)', value: (r) => num(r.utMarkedSuspected), numeric: true },
  { key: 'recycled', label: 'No. of Rails Recycled', value: (r) => num(r.recycled), numeric: true },
  { key: 'utRejected', label: 'No. of Rails Rejected (UTR)', value: (r) => num(r.utRejected), numeric: true },
  { key: 'ectSuspected', label: 'No. of ECT Suspected Rails', value: (r) => num(r.ectSuspected), numeric: true },
  { key: 'bodyStraightnessA', label: 'A', group: 'Body Straightness', value: (r) => num(r.bodyStraightnessA), numeric: true },
  { key: 'bodyStraightnessA1', label: 'A+0.1', group: 'Body Straightness', value: (r) => num(r.bodyStraightnessA1), numeric: true },
  { key: 'bodyStraightnessMarked', label: 'Marked', group: 'Body Straightness', value: (r) => num(r.bodyStraightnessMarked), numeric: true },
  { key: 'pmgMarked', label: 'PMG Marked', value: (r) => num(r.pmgMarked), numeric: true },
  { key: 'aiSurfaceDefect', label: 'Surface Defect Marked', group: 'AI Analysis', value: (r) => num(r.aiSurfaceDefect), numeric: true },
  { key: 'aiDimensionalVariation', label: 'Dimensional Variation Detected', group: 'AI Analysis', value: (r) => num(r.aiDimensionalVariation), numeric: true },
  { key: 'aiHeatNoOcr', label: 'Heat Number Detected by OCR', group: 'AI Analysis', value: (r) => num(r.aiHeatNoOcr), numeric: true },
];

export const leafColumns = (view) => NDT_LEAF_COLUMNS.filter((c) => !(c.shiftOnly && view === 'DAY'));

/** Flat label for exports, e.g. "Body Straightness – A". */
export const exportLabel = (c) => (c.group ? `${c.group} – ${c.label}` : c.label);
