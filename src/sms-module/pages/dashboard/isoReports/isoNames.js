/** ISO reports: distinct IE names (from rows' `ieName`, each may already be "A, B") joined with ", " */
export const ieNamesOf = (rows) =>
  [...new Set((rows || []).flatMap((r) => String(r?.ieName || '').split(',').map((s) => s.trim()).filter(Boolean)))].join(', ');

/** Dotted placeholder when no name is known, so the printed line stays fillable by hand */
export const nameOrDots = (name, dots = '........................................') => name || dots;
