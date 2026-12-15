/*
 * Rail Pad final inspection – Excel layout for one lot.
 * Single description of every sheet / table / row / column and the lot-draft field it maps to,
 * used by both the template download and the upload, so the two can never drift apart.
 *
 * A cell binding is a path into the lot draft
 *   { visualData, weightData, physicalData, elecData, specData, periodicData }
 * e.g. ['physicalData', 'hardness', 'compoundA', 0].
 * kind: 'num' (must be a number), 'nums' (1–5 numbers, comma separated), 'text', 'date' (YYYY-MM-DD).
 * fixed: value the screen does not let the IE change – shown locked in the template, ignored on upload.
 */

export const TEMPLATE_VERSION = 1;
/** Header of the first table on the first sheet in the matrix layout – files without it are the old row layout. */
export const LAYOUT_MARK = 'Check';

/** Row labels as on screen: regular samples S1..Sp, marginal (double sampling) M1..Mn */
const sampleLabels = (total, primary) =>
  Array.from({ length: total }, (_, i) => (i < primary ? `S${i + 1}` : `M${i - primary + 1}`));

/** Table of rows × columns where each row is an array index and each column a field (or the value itself). */
const grid = ({ title, unit, base, rows, primary, cols, kind = 'num', labels, head = 'Sample' }) => ({
  title,
  unit,
  head,
  columns: cols.map(c => c.label),
  rows: (labels || sampleLabels(rows, primary)).map((label, i) => ({
    label,
    cells: cols.map(c => ({ path: [...base, ...(c.at ? c.at(i) : [i, ...(c.key ? [c.key] : [])])], kind: c.kind || kind, fixed: !!c.fixed })),
  })),
});

/**
 * Matrix table: parameters as rows, samples (S1..Sp, M1..Mn) as columns.
 * rows: [{ label, at: i => path, kind?, n? }] – n limits the samples a row has (cells after it are blank, not inputs).
 */
const matrix = ({ title, unit, base, n, primary, rows, kind = 'num' }) => ({
  title,
  unit,
  head: 'Parameter / Sample',
  columns: sampleLabels(n, primary),
  rows: rows.map(r => ({
    label: r.label,
    cells: Array.from({ length: n }, (_, i) => (i < (r.n ?? n) ? { path: [...base, ...r.at(i)], kind: r.kind || kind, fixed: false } : null)),
  })),
});

/** Column start (1-based Excel column) of each table column, honouring spans (merged cells). */
export const columnStarts = (table) => {
  let c = 2;
  return table.columns.map((_, i) => { const at = c; c += table.spans?.[i] || 1; return at; });
};

/**
 * Sheets for a lot, following the same tab rules as the screen.
 * @param {{ isNCRGRSP: boolean, isT55_2023: boolean, weightN1: number, weightN2: number }} opts
 */
const AGE_LABEL = { before: 'Before ageing', after: 'After ageing', initial: 'Initial', final: 'Final' };

export const buildLayout = ({ isNCRGRSP, isT55_2023, weightN1, weightN2 }) => {
  const sheets = [];

  const wRows = Math.max(weightN1 || 0, weightN2 || 0);
  const WEIGHT_BLOCK = 16; // samples per row band, as in the matrix sheet
  const weightBlocks = Array.from({ length: Math.ceil(wRows / WEIGHT_BLOCK) }, (_, b) => {
    const from = b * WEIGHT_BLOCK;
    const count = Math.min(WEIGHT_BLOCK, wRows - from);
    const row = (label, key, n) => ({
      label,
      cells: Array.from({ length: count }, (_, j) => (from + j < n ? { path: ['weightData', key, from + j], kind: 'num', fixed: false } : null)),
    });
    return {
      title: `Weight Test (double sampling) (g)  –  ${weightN1 === weightN2 ? `n = ${weightN1} per sample` : `n1 = ${weightN1}, n2 = ${weightN2}`}`,
      noTitle: b > 0,
      joinNext: b < Math.ceil(wRows / WEIGHT_BLOCK) - 1, // next band follows with no blank row
      head: 'Sample no.',
      columns: Array.from({ length: count }, (_, j) => String(from + j + 1)),
      rows: [row(`1st sample (n = ${weightN1})`, 'samples1', weightN1), row(`2nd sample (n = ${weightN2})`, 'samples2', weightN2)],
    };
  });
  sheets.push({
    name: 'Visual & Dimensional',
    tables: [
      {
        title: 'Visual & Dimensional Check',
        head: 'Check',
        columns: ['Sample size', 'Defectives found', 'Reason'],
        spans: [1, 1, 8],
        // sample sizes come from the lot's sampling plan (read-only on screen): locked, not read from the upload
        rows: [['Visual', 'visualN', 'dv', 'visualReason'], ['Dimensional', 'dimN', 'dd', 'dimReason']].map(([label, n, d, reason]) => ({
          label,
          cells: [
            { path: ['visualData', n], kind: 'num', fixed: true },
            { path: ['visualData', d], kind: 'num', fixed: false },
            { path: ['visualData', reason], kind: 'text', fixed: false },
          ],
        })),
      },
      ...weightBlocks,
    ],
  });

  sheets.push({
    name: 'Physical & Ageing',
    tables: [
      // up to 5 readings per sample, comma separated (as on screen: H1,H2,H3,H4,H5)
      matrix({ title: "Hardness Shore 'A'", base: ['physicalData', 'hardness'], n: 15, primary: 5, kind: 'nums',
        rows: [{ label: 'Compound A', at: i => ['compoundA', i] }, { label: 'Compound B', at: i => ['compoundB', i] }] }),
      ...[
        ['Tensile Strength', 'kg/cm²', 'tensile', 15, 5, 'before', 'after'],
        ['Elongation at Break', '%', 'elongation', 15, 5, 'before', 'after'],
        ['Relaxed Modulus at 100% Elongation', undefined, 'modulus', 9, 3, 'before', 'after'],
        ['Compression Set (50% Compression)', 'mm', 'compression', 9, 3, 'initial', 'final'],
        ['Tension Set (50% Stretch)', 'mm', 'tension', 9, 3, 'initial', 'final'],
      ].map(([title, unit, key, n, primary, a, b]) => matrix({ title, unit, base: ['physicalData', key], n, primary,
        rows: [a, b].map(k => ({ label: AGE_LABEL[k], at: i => [k, i] })) })),
      grid({ title: 'Load Compression Test', unit: 'kN / mm', base: ['physicalData', 'loadTest'], head: 'Step',
        labels: Array.from({ length: 8 }, (_, i) => `Step ${i + 1}`),
        cols: [
          { label: 'Load', at: i => ['loads', i] },
          ...['pad1', 'pad2', 'mPad1', 'mPad2', 'mPad3', 'mPad4'].flatMap(p => {
            const name = p.startsWith('m') ? `M${p.slice(4)}` : `S${p.slice(3)}`;
            return [
              { label: `${name} Left`, at: i => [p, i, 'left'] },
              { label: `${name} Right`, at: i => [p, i, 'right'] },
            ];
          }),
        ] }),
      grid({ title: 'Resilience Test', base: ['physicalData', 'resilience'], rows: 3, primary: 3,
        cols: [1, 2, 3, 4, 5, 6].map(n => ({ label: `Impact ${n}`, key: `i${n}` })) }),
    ],
  });

  sheets.push({
    name: 'Electrical & Chemical',
    tables: [
      matrix({ title: 'Electrical Resistance Test', base: ['elecData', 'resistance'], n: 9, primary: 3,
        rows: [['Before – Forward', 'bF'], ['Before – Reverse', 'bR'], ['After – Forward', 'aF'], ['After – Reverse', 'aR']]
          .map(([label, k]) => ({ label, at: i => [i, k] })) }),
      ...['compoundA', 'compoundB'].map(c => matrix({
        title: `Specific Gravity – Compound ${c.slice(-1)}`, unit: 'g', base: ['elecData', 'sg', c], n: 9, primary: 3,
        rows: [['Weight in air', 'air'], ['Weight in water', 'water']].map(([label, k]) => ({ label, at: i => [i, k] })),
      })),
      ...['compoundA', 'compoundB'].map(c => matrix({
        title: `Ash Content – Compound ${c.slice(-1)}`, unit: 'g', base: ['elecData', 'ash', c], n: 9, primary: 3,
        rows: [['Crucible', 'crucible'], ['Sample', 'sample'], ['Ash', 'ash']].map(([label, k]) => ({ label, at: i => [i, k] })),
      })),
      matrix({ title: 'Ozone Test', base: ['elecData', 'ozone'], n: 1, primary: 1,
        rows: [['Initial length', 'initial'], ['Stretched length', 'stretched'], ['Observation', 'obs', 'text']]
          .map(([label, k, kind]) => ({ label, kind, at: i => [i, k] })) }),
    ],
  });

  if (!isNCRGRSP) {
    sheets.push({
      name: 'Dynamic & Durability',
      tables: [
        matrix({ title: 'Adhesion', base: ['specData', 'adhesion'], n: 6, primary: 2, rows: [{ label: 'Value', at: i => [i] }] }),
        grid({ title: 'Secant Stiffness', unit: 'kN', base: ['specData', 'secant'], rows: 6, primary: 2,
          cols: ['s20', 's90'].flatMap(s => ['a', 'b', 'c', 'd'].map(k => ({
            label: `${s === 's20' ? '20 kN' : '90 kN'} ${k.toUpperCase()}`, at: i => [i, s, k],
          }))) }),
      ],
    });
  } else {
    sheets.push({
      name: 'NCRGRSP Test',
      tables: [
        matrix({ title: 'NCRGRSP Adhesion', base: ['specData', 'ncrgrsp', 'adhesion'], n: 6, primary: 2,
          rows: [['Peel', 'peel'], ['H-Pull', 'hpull']].map(([label, k]) => ({ label, at: i => [i, k] })) }),
        matrix({ title: 'NCRGRSP Breaking Load', base: ['specData', 'ncrgrsp', 'breaking'], n: 15, primary: 5,
          rows: [{ label: 'Value', at: i => [i] }] }),
        matrix({ title: 'NCRGRSP Nylon Cord', base: ['specData', 'ncrgrsp', 'nylonCord'], n: 9, primary: 3,
          rows: [['Denier', 'denier'], ['EPI', 'epi'], ['Thickness', 'thickness'], ['Load at break', 'loadAtBreak'],
            ['Elongation', 'elongation'], ['Twists', 'twists']].map(([label, k]) => ({ label, at: i => [i, k] })) }),
      ],
    });
  }

  if (!isT55_2023) {
    const PERIODIC = [['tga', 'TGA'], ['durability', 'Durability'], ['abrasion', 'Abrasion']];
    const samples = (key, title, cols) =>
      grid({ title: `${title} – samples`, base: ['periodicData', key, 'samples'], labels: [1, 2, 3, 4, 5].map(n => `Sample ${n}`), cols });
    sheets.push({
      name: 'Periodic Testing',
      colWidth: 16,
      periodic: true,
      tables: [
        {
          title: 'Periodic Test Details',
          head: 'Test',
          columns: ['Date of last test', 'Qty produced since last test'],
          rows: PERIODIC.map(([key, label]) => ({
            label,
            cells: [
              { path: ['periodicData', key, 'dateOfLastTest'], kind: 'date', fixed: false },
              { path: ['periodicData', key, 'qtyProduced'], kind: 'num', fixed: false },
            ],
          })),
        },
        samples('tga', 'TGA', [
          { label: 'Lot No', key: 'lotNo', kind: 'text' }, { label: 'Sample No', key: 'sampleNo', kind: 'text' },
          { label: 'Sample weight', key: 'weight' }, { label: 'Temp range', key: 'tempRange', kind: 'text' },
          { label: 'Polymer content', key: 'polymer' },
        ]),
        samples('durability', 'Durability', [
          { label: 'Lot No', key: 'lotNo', kind: 'text' }, { label: 'Initial thickness', key: 'initialThick' },
          { label: 'Final thickness', key: 'finalThick' }, { label: 'Initial load (compression)', key: 'initialLoad' },
          { label: 'Final load (compression)', key: 'finalLoad' },
        ]),
        samples('abrasion', 'Abrasion', [
          { label: 'Lot No', key: 'lotNo', kind: 'text' }, { label: 'Sample No', key: 'sampleNo', kind: 'text' },
          { label: 'Initial mass', key: 'initialMass' }, { label: 'Final mass', key: 'finalMass' },
          { label: 'Relative loss', key: 'relativeLoss' },
        ]),
      ],
    });
  }

  return sheets;
};

/** Read a value at a path (undefined when any step is missing). */
export const getAt = (obj, path) => path.reduce((o, k) => (o == null ? undefined : o[k]), obj);

/** Write a value at a path, creating arrays / objects on the way. */
export const setAt = (obj, path, value) => {
  let o = obj;
  for (let i = 0; i < path.length - 1; i++) {
    const k = path[i];
    if (o[k] == null || typeof o[k] !== 'object') o[k] = typeof path[i + 1] === 'number' ? [] : {};
    o = o[k];
  }
  o[path[path.length - 1]] = value;
};
