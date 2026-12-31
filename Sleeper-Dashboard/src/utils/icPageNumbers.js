/**
 * Page numbers of an Inspection Certificate with `total` pages (IC pages + photo page), for page `idx` (0-based):
 * page 1 shows "Contains N-1 Continuation Sheets"; page k > 1 shows only its own sheet no.: "k-1 Continuation Sheet".
 * "Page X of N" on every page when the IC has more than one page.
 */
export const icPageNumbers = (idx, total) => {
  const n = idx === 0 ? Math.max(0, total - 1) : idx;
  return {
    continuationSheets: n,
    continuationLabel: continuationLabelOf(idx, n),
    pageLabel: total > 1 ? `Page ${idx + 1} of ${total}` : '',
  };
};

/** Page 1: "Contains 2 Continuation Sheets"; a later page: just its sheet no., "1 Continuation Sheet". */
export const continuationLabelOf = (idx, n) => (idx === 0
  ? `Contains ${n} Continuation ${n === 1 ? 'Sheet' : 'Sheets'}`
  : `${n} Continuation Sheet`);
