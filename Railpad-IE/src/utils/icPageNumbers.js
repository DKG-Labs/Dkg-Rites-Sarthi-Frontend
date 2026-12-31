/**
 * Page numbers of an Inspection Certificate with `total` pages (IC pages + photo page), for page `idx` (0-based):
 * page 1 shows "Contains N-1 Continuation Sheets"; page k > 1 shows its own sheet no. (k-1).
 * "Page X of N" on every page when the IC has more than one page.
 */
export const icPageNumbers = (idx, total) => ({
  continuationSheets: idx === 0 ? Math.max(0, total - 1) : idx,
  pageLabel: total > 1 ? `Page ${idx + 1} of ${total}` : '',
});
