/* Pure helpers for the Production Status report (no React, no API). */

/** RB dashboard product name -> backend product code. */
export const PRODUCT_CODE = { ERC: 'ERC', Sleeper: 'SLEEPER', 'Rail Pad': 'RAILPAD' };

export const ENTRY_TYPES = ['Production', 'Acceptance'];

/** Product type filter label per product; drawing no. exists for Rail Pad only. */
export const TYPE_LABEL = { ERC: 'ERC Type', SLEEPER: 'Sleeper Category', RAILPAD: 'Rail Pad Type' };
export const HAS_DRAWING = { SLEEPER: true, RAILPAD: true };
export const EMPTY_FILTERS = { zone: [], productType: [], drawingNo: [], q: '' }; // selects are multi-select

const istToday = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Default range: 1st of the current month to today (IST), as yyyy-MM-dd. */
export const defaultRange = () => {
  const today = istToday();
  return { from: iso(new Date(today.getFullYear(), today.getMonth(), 1)), to: iso(today) };
};

/** yyyy-MM-dd -> DD/MM/YYYY. */
export const formatDate = (value) => {
  if (!value) return '-';
  const [y, m, d] = String(value).slice(0, 10).split('-');
  return d && m && y ? `${d}/${m}/${y}` : String(value);
};

/** Indian grouping, whole Nos. */
export const formatNos = (value) => Math.round(Number(value) || 0).toLocaleString('en-IN');

// wrap: combined lists of a plant (comma-separated types / drawings / railways) wrap instead of one long line
export const SUMMARY_COLUMNS = [
  { key: 'plantName', label: 'Manufacturing Plant', text: true },
  { key: 'productType', label: 'Product Type', text: true, wrap: true },
  { key: 'drawingNo', label: 'Drawing No.', text: true, wrap: true },
  { key: 'railway', label: 'Zonal Rly', text: true, wrap: true },
  { key: 'produced', label: 'Total Production (Nos.)' },
  { key: 'accepted', label: 'Accepted & IC Issued (Nos.)' },
  { key: 'pending', label: 'Pending for IC (Nos.)' },
];

/** Summary columns with the product's type label; Drawing No. for Sleeper and Rail Pad. */
export const summaryColumns = (product) => SUMMARY_COLUMNS
  .filter((c) => c.key !== 'drawingNo' || HAS_DRAWING[product])
  .map((c) => (c.key === 'productType' ? { ...c, label: TYPE_LABEL[product] } : c));

export const DETAIL_COLUMNS = [
  { key: 'date', label: 'Date', format: formatDate, text: true },
  { key: 'entryType', label: 'Entry Type', text: true },
  { key: 'shift', label: 'Shift', text: true },
  { key: 'poNo', label: 'PO Number', text: true },
  { key: 'productType', label: 'Product Type', text: true },
  { key: 'drawingNo', label: 'Drawing Number', text: true },
  { key: 'qtyProduced', label: 'Quantity Produced (Nos.)' },
  { key: 'qtyAccepted', label: 'Quantity Accepted (Nos.)' },
  { key: 'icNo', label: 'IC Number', text: true },
];

/** Cell text for tables and exports: numbers in Nos., blanks as '-'. */
export const cellText = (col, row) => {
  const v = row[col.key];
  if (col.format) return col.format(v);
  if (!col.text) return formatNos(v);
  return v === null || v === undefined || v === '' ? '-' : String(v);
};

/** Sort rows by a column; text columns alphabetically, others numerically. */
export const sortRows = (rows, { key, dir }) => {
  if (!key) return rows;
  const col = [...SUMMARY_COLUMNS, ...DETAIL_COLUMNS].find((c) => c.key === key);
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (col?.text) return sign * String(a[key] ?? '').localeCompare(String(b[key] ?? ''));
    return sign * ((Number(a[key]) || 0) - (Number(b[key]) || 0));
  });
};
