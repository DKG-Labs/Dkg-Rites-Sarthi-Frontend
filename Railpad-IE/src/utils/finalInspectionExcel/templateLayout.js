/*
 * Rail Pad final inspection – Excel layout for one lot.
 * Single description of every sheet / table / row / column and the lot-draft field it maps to,
 * used by both the template download and the upload, so the two can never drift apart.
 *
 * A cell binding is a path into the lot draft
 *   { visualData, weightData, physicalData, elecData, specData, periodicData }
 * e.g. ['physicalData', 'hardness', 'compoundA', 0].
 * kind: 'num' (must be a number), 'text', 'date' (YYYY-MM-DD).
 * fixed: value the screen does not let the IE change – shown locked in the template, ignored on upload.
 */

export const TEMPLATE_VERSION = 1;

/** Row labels as on screen: regular samples S1..Sp, marginal (double sampling) M1..Mn */
const sampleLabels = (total, primary) =>
  Array.from({ length: total }, (_, i) => (i < primary ? `S${i + 1}` : `M${i - primary + 1}`));

/** Table of rows × columns where each row is an array index and each column a field (or the value itself). */
const grid = ({ title, unit, base, rows, primary, cols, kind = 'num', labels }) => ({
  title,
  unit,
  columns: cols.map(c => c.label),
  rows: (labels || sampleLabels(rows, primary)).map((label, i) => ({
    label,
    cells: cols.map(c => ({ path: [...base, ...(c.at ? c.at(i) : [i, ...(c.key ? [c.key] : [])])], kind: c.kind || kind, fixed: !!c.fixed })),
  })),
});

/** Two parallel arrays as two columns (e.g. before / after ageing). */
const pair = ({ title, unit, base, rows, primary, a, b }) => grid({
  title, unit, base, rows, primary,
  cols: [
    { label: a.label, at: i => [a.key, i] },
    { label: b.label, at: i => [b.key, i] },
  ],
});

/** Label / value list for single fields. */
const fields = (title, items) => ({
  title,
  columns: ['Value'],
  rows: items.map(([label, path, kind = 'num', fixed = false]) => ({ label, cells: [{ path, kind, fixed }] })),
});

/**
 * Sheets for a lot, following the same tab rules as the screen.
 * @param {{ isNCRGRSP: boolean, isT55_2023: boolean, weightN1: number, weightN2: number }} opts
 */
export const buildLayout = ({ isNCRGRSP, isT55_2023, weightN1, weightN2 }) => {
  const sheets = [];

  const wRows = Math.max(weightN1 || 0, weightN2 || 0);
  sheets.push({
    name: 'Visual & Dimensional',
    tables: [
      fields('Visual & Dimensional Check', [
        // sample sizes come from the lot's sampling plan (read-only on screen): locked, not read from the upload
        ['Visual – sample size', ['visualData', 'visualN'], 'num', true],
        ['Visual – defectives found', ['visualData', 'dv']],
        ['Visual – reason', ['visualData', 'visualReason'], 'text'],
        ['Dimensional – sample size', ['visualData', 'dimN'], 'num', true],
        ['Dimensional – defectives found', ['visualData', 'dd']],
        ['Dimensional – reason', ['visualData', 'dimReason'], 'text'],
      ]),
      grid({
        title: 'Weight Test (double sampling)', unit: 'g', base: ['weightData'],
        labels: Array.from({ length: wRows }, (_, i) => `Sample ${i + 1}`),
        cols: [
          { label: `1st sample (n = ${weightN1})`, at: i => ['samples1', i] },
          { label: `2nd sample (n = ${weightN2})`, at: i => ['samples2', i] },
        ],
      }),
    ],
  });

  sheets.push({
    name: 'Physical & Ageing',
    tables: [
      grid({ title: "Hardness Shore 'A'", base: ['physicalData', 'hardness'], rows: 15, primary: 5,
        cols: [{ label: 'Compound A', at: i => ['compoundA', i] }, { label: 'Compound B', at: i => ['compoundB', i] }] }),
      pair({ title: 'Tensile Strength', unit: 'kg/cm²', base: ['physicalData', 'tensile'], rows: 15, primary: 5,
        a: { label: 'Before ageing', key: 'before' }, b: { label: 'After ageing', key: 'after' } }),
      pair({ title: 'Elongation at Break', unit: '%', base: ['physicalData', 'elongation'], rows: 15, primary: 5,
        a: { label: 'Before ageing', key: 'before' }, b: { label: 'After ageing', key: 'after' } }),
      pair({ title: 'Relaxed Modulus at 100% Elongation', base: ['physicalData', 'modulus'], rows: 9, primary: 3,
        a: { label: 'Before ageing', key: 'before' }, b: { label: 'After ageing', key: 'after' } }),
      pair({ title: 'Compression Set (50% Compression)', unit: 'mm', base: ['physicalData', 'compression'], rows: 9, primary: 3,
        a: { label: 'Initial', key: 'initial' }, b: { label: 'Final', key: 'final' } }),
      pair({ title: 'Tension Set (50% Stretch)', unit: 'mm', base: ['physicalData', 'tension'], rows: 9, primary: 3,
        a: { label: 'Initial', key: 'initial' }, b: { label: 'Final', key: 'final' } }),
      grid({ title: 'Load Compression Test', unit: 'kN / mm', base: ['physicalData', 'loadTest'],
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
      grid({ title: 'Electrical Resistance Test', base: ['elecData', 'resistance'], rows: 9, primary: 3,
        cols: [
          { label: 'Before – Forward', key: 'bF' }, { label: 'Before – Reverse', key: 'bR' },
          { label: 'After – Forward', key: 'aF' }, { label: 'After – Reverse', key: 'aR' },
        ] }),
      ...['compoundA', 'compoundB'].map(c => grid({
        title: `Specific Gravity – Compound ${c.slice(-1)}`, unit: 'g', base: ['elecData', 'sg', c], rows: 9, primary: 3,
        cols: [{ label: 'Weight in air', key: 'air' }, { label: 'Weight in water', key: 'water' }],
      })),
      ...['compoundA', 'compoundB'].map(c => grid({
        title: `Ash Content – Compound ${c.slice(-1)}`, unit: 'g', base: ['elecData', 'ash', c], rows: 9, primary: 3,
        cols: [{ label: 'Crucible', key: 'crucible' }, { label: 'Sample', key: 'sample' }, { label: 'Ash', key: 'ash' }],
      })),
      grid({ title: 'Ozone Test', base: ['elecData', 'ozone'], rows: 1, primary: 1,
        cols: [
          { label: 'Initial length', key: 'initial' }, { label: 'Stretched length', key: 'stretched' },
          { label: 'Observation', key: 'obs', kind: 'text' },
        ] }),
    ],
  });

  if (!isNCRGRSP) {
    sheets.push({
      name: 'Dynamic & Durability',
      tables: [
        grid({ title: 'Adhesion', base: ['specData', 'adhesion'], rows: 6, primary: 2, cols: [{ label: 'Value' }] }),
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
        grid({ title: 'NCRGRSP Adhesion', base: ['specData', 'ncrgrsp', 'adhesion'], rows: 6, primary: 2,
          cols: [{ label: 'Peel', key: 'peel' }, { label: 'H-Pull', key: 'hpull' }] }),
        grid({ title: 'NCRGRSP Breaking Load', base: ['specData', 'ncrgrsp', 'breaking'], rows: 15, primary: 5, cols: [{ label: 'Value' }] }),
        grid({ title: 'NCRGRSP Nylon Cord', base: ['specData', 'ncrgrsp', 'nylonCord'], rows: 9, primary: 3,
          cols: [
            { label: 'Denier', key: 'denier' }, { label: 'EPI', key: 'epi' }, { label: 'Thickness', key: 'thickness' },
            { label: 'Load at break', key: 'loadAtBreak' }, { label: 'Elongation', key: 'elongation' }, { label: 'Twists', key: 'twists' },
          ] }),
      ],
    });
  }

  if (!isT55_2023) {
    const periodic = (key, title, cols) => [
      fields(`${title} – details`, [
        ['Date of last test', ['periodicData', key, 'dateOfLastTest'], 'date'],
        ['Qty produced since last test', ['periodicData', key, 'qtyProduced']],
      ]),
      grid({ title: `${title} – samples`, base: ['periodicData', key, 'samples'], labels: [1, 2, 3, 4, 5].map(n => `Sample ${n}`), cols }),
    ];
    sheets.push({
      name: 'Periodic Testing',
      periodic: true,
      tables: [
        ...periodic('tga', 'TGA', [
          { label: 'Lot No', key: 'lotNo', kind: 'text' }, { label: 'Sample No', key: 'sampleNo', kind: 'text' },
          { label: 'Sample weight', key: 'weight' }, { label: 'Temp range', key: 'tempRange', kind: 'text' },
          { label: 'Polymer content', key: 'polymer' },
        ]),
        ...periodic('durability', 'Durability', [
          { label: 'Lot No', key: 'lotNo', kind: 'text' }, { label: 'Initial thickness', key: 'initialThick' },
          { label: 'Final thickness', key: 'finalThick' }, { label: 'Initial load (compression)', key: 'initialLoad' },
          { label: 'Final load (compression)', key: 'finalLoad' },
        ]),
        ...periodic('abrasion', 'Abrasion', [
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
