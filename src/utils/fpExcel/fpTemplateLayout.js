/*
 * ERC Final Inspection – Excel layout for one lot (matrix style: parameters as rows, samples as columns).
 * One description used by both the template download and the upload, so the two never drift apart.
 *
 * Cell paths point into the lot draft built by fpLotDrafts.readLot():
 *   { vd, hardness, toe, weight, defl, incl, chem }  (each = that sub-module's own data for the lot)
 * kind: 'num' | 'text' | 'list' (one of `options`).
 */

export const FP_TEMPLATE_TYPE = 'ERC_FP_LOT';
export const FP_TEMPLATE_VERSION = 1;

const BAND = 16; // samples per row band
const TYPE_OPTIONS = ['Thick', 'Thin'];
const MICRO_OPTIONS = ['Tempered Martensite', 'Not Tempered Martensite'];
const DEFECT_OPTIONS = ['OK', 'NOT OK'];

const cell = (path, kind = 'num', options) => ({ path, kind, ...(options ? { options } : {}) });

/**
 * Samples across in bands of 16. rows: [{ label, n, at: i => path, kind?, options? }]
 * Cells past a row's own n are blank (not inputs).
 */
const bands = (title, unit, n, rows) => {
  const count = Math.ceil(n / BAND);
  return Array.from({ length: count }, (_, b) => {
    const from = b * BAND;
    const width = Math.min(BAND, n - from);
    return {
      title,
      unit,
      noTitle: b > 0,
      joinNext: b < count - 1,
      head: 'Sample no.',
      columns: Array.from({ length: width }, (_, j) => String(from + j + 1)),
      rows: rows.map(r => ({
        label: r.label,
        cells: Array.from({ length: width }, (_, j) => (from + j < r.n ? cell(r.at(from + j), r.kind, r.options) : null)),
      })),
    };
  });
};

const remarks = (items) => ({
  title: 'Remarks',
  head: 'Section',
  columns: ['Remarks'],
  spans: [8],
  rows: items.map(([label, path]) => ({ label, cells: [cell(path, 'text')] })),
});

/** Column start (1-based Excel column) of each table column, honouring spans (merged cells). */
export const columnStarts = (table) => {
  let c = 2;
  return table.columns.map((_, i) => { const at = c; c += table.spans?.[i] || 1; return at; });
};

/**
 * @param {{ hardness: {n1,n2}, weight: {n1,n2}, general: number }} sizes  sample sizes of the lot (as the pages use)
 */
export const buildFpLayout = (sizes) => {
  const h = sizes.hardness;
  const w = sizes.weight;
  const g = sizes.general;

  const vdRows = [
    ['Visual – rejected', 'visualR'],
    ['Dimensional – Main Go', 'dimMainGo'], ['Dimensional – Main No-Go', 'dimMainNoGo'],
    ['Dimensional – Fall Go', 'dimFallGo'], ['Dimensional – Fall No-Go', 'dimFallNoGo'],
    ['Dimensional – Flat bearing Go', 'dimFlatGo'], ['Dimensional – Flat bearing No-Go', 'dimFlatNoGo'],
  ];

  const pairRows = (key, base, label, n1, n2, kind, options) => [
    { label: `${label} – 1st sample`, n: n1, at: i => [key, `${base}1st`, i], kind, options },
    { label: `${label} – 2nd sample`, n: n2, at: i => [key, `${base}2nd`, i], kind, options },
  ];

  return [
    {
      name: 'Visual & Dimensional',
      tables: [
        {
          title: 'Visual & Dimensional Check',
          head: 'Check',
          columns: [`1st sample (n = ${w.n1})`, `2nd sample (n = ${w.n2})`],
          rows: vdRows.map(([label, k]) => ({ label, cells: [cell(['vd', `${k}1`]), cell(['vd', `${k}2`])] })),
        },
        remarks([['Visual', ['vd', 'visualRemark']], ['Dimensional', ['vd', 'dimRemark']]]),
      ],
    },
    {
      name: 'Hardness',
      tables: [
        ...bands('Hardness Test', '', Math.max(h.n1, h.n2), pairRows('hardness', 'hardness', 'Hardness', h.n1, h.n2)),
        remarks([['Hardness', ['hardness', 'remarks']]]),
      ],
    },
    {
      name: 'Toe Load',
      tables: [
        ...bands('Toe Load Test', 'Kgf', Math.max(h.n1, h.n2), pairRows('toe', 'toe', 'Toe load', h.n1, h.n2)),
        remarks([['Toe Load', ['toe', 'remarks']]]),
      ],
    },
    {
      name: 'Weight',
      tables: [
        ...bands('Weight Test', 'g', Math.max(w.n1, w.n2), pairRows('weight', 'weight', 'Weight', w.n1, w.n2)),
        remarks([['Weight', ['weight', 'remarks']]]),
      ],
    },
    {
      name: 'Deflection',
      tables: [
        {
          title: 'Application Deflection',
          head: 'Check',
          columns: [`1st sample (n = ${w.n1})`, `2nd sample (n = ${w.n2})`],
          rows: [{ label: 'Samples failed', cells: [cell(['defl', 'deflectionR1']), cell(['defl', 'deflectionR2'])] }],
        },
        remarks([['Deflection', ['defl', 'deflectionRemarks']]]),
      ],
    },
    {
      name: 'Inclusion & Microstructure',
      tables: [
        ...bands('Microstructure', '', g, pairRows('incl', 'microstructure', 'Microstructure', g, g, 'list', MICRO_OPTIONS)),
        ...bands('Depth of Decarburization', 'mm', g, pairRows('incl', 'decarb', 'Decarb', g, g)),
        ...bands('Inclusion Rating', '', g, ['1st', '2nd'].flatMap(s => ['A', 'B', 'C', 'D'].flatMap(t => [
          { label: `${t} rating – ${s} sample`, n: g, at: i => ['incl', `inclusion${s}`, i, t] },
          { label: `${t} type – ${s} sample`, n: g, at: i => ['incl', `inclusion${s}`, i, `${t}Type`], kind: 'list', options: TYPE_OPTIONS },
        ]))),
        ...bands('Freedom from Defects', '', g, pairRows('incl', 'defects', 'Defects', g, g, 'list', DEFECT_OPTIONS)),
        remarks([
          ['Microstructure', ['incl', 'microstructureRemarks']], ['Decarburization', ['incl', 'decarbRemarks']],
          ['Inclusion', ['incl', 'inclusionRemarks']], ['Defects', ['incl', 'defectsRemarks']],
        ]),
      ],
    },
    {
      name: 'Chemical',
      tables: [
        {
          title: 'Chemical Analysis (product)',
          unit: '%',
          head: 'Element',
          columns: ['Value'],
          rows: [['C (Carbon)', 'c'], ['Si (Silicon)', 'si'], ['Mn (Manganese)', 'mn'], ['S (Sulphur)', 's'], ['P (Phosphorus)', 'p']]
            .map(([label, k]) => ({ label, cells: [cell(['chem', 'values', k])] })),
        },
        remarks([['Chemical', ['chem', 'remarks']]]),
      ],
    },
  ];
};

export const getAt = (obj, path) => path.reduce((o, k) => (o == null ? undefined : o[k]), obj);

export const setAt = (obj, path, value) => {
  let o = obj;
  for (let i = 0; i < path.length - 1; i++) {
    const k = path[i];
    if (o[k] == null || typeof o[k] !== 'object') o[k] = typeof path[i + 1] === 'number' ? [] : {};
    o = o[k];
  }
  o[path[path.length - 1]] = value;
};
