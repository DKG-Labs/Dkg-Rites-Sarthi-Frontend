/**
 * Global search: true when the search text appears in ANY value of the row
 * (call no., IC no., case no., PO, vendor, status, dates, nested objects ...), case-insensitive.
 * Several words must all match somewhere in the row ("ER-2611 kalimata").
 */
const collectText = (value, out, depth) => {
  if (value == null || depth > 3) return;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    out.push(String(value).toLowerCase());
  } else if (Array.isArray(value)) {
    value.forEach(v => collectText(v, out, depth + 1));
  } else if (typeof value === 'object') {
    Object.values(value).forEach(v => collectText(v, out, depth + 1));
  }
};

export const matchesGlobalSearch = (row, term) => {
  const words = String(term || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const texts = [];
  collectText(row, texts, 0);
  const haystack = texts.join(' | ');
  return words.every(w => haystack.includes(w));
};
