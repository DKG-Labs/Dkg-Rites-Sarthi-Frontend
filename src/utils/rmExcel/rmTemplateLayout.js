/*
 * ERC Raw Material – Excel layout for ONE heat (Visual, Dimensional, Material Test).
 * Single description of every sheet / row / column and the field it maps to, used by both the template download
 * and the upload, so the two can never drift apart.
 *
 * A cell binding is a path into the heat object
 *   { visual: { selectedDefects, defectCounts, otherRemarks, allDefectsRemark },
 *     dimensional: { dimSamples: [{ diameter }] },
 *     material: { samples: [ {...} ] } }
 * kind: 'num' (number), 'text', 'yesno' (Yes / No -> true / false).
 */

export const RM_TEMPLATE_VERSION = 1;
export const RM_TEMPLATE_TYPE = 'ERC_RM_HEAT';

/** Same list and order as the Visual page */
export const VISUAL_DEFECTS = [
  'No Defect', 'All Defects', 'Distortion', 'Twist', 'Kink', 'Not Straight', 'Fold',
  'Lap', 'Crack', 'Pit', 'Groove', 'Excessive Scaling', 'Internal Defect (Piping, Segregation)', 'Other',
];

export const DIM_SAMPLES = 20;
export const MATERIAL_SAMPLES = 2;

/** Material Test fields in the page's order */
export const MATERIAL_FIELDS = [
  ['c', 'C (%)'], ['si', 'Si (%)'], ['mn', 'Mn (%)'], ['p', 'P (%)'], ['s', 'S (%)'],
  ['grainSize', 'Grain size'],
  ['inclTypeA', 'Inclusion A – type', 'text'], ['inclA', 'Inclusion A – rating'],
  ['inclTypeB', 'Inclusion B – type', 'text'], ['inclB', 'Inclusion B – rating'],
  ['inclTypeC', 'Inclusion C – type', 'text'], ['inclC', 'Inclusion C – rating'],
  ['inclTypeD', 'Inclusion D – type', 'text'], ['inclD', 'Inclusion D – rating'],
  ['hardness', 'Hardness'], ['decarb', 'Decarb'], ['remarks', 'Remarks', 'text'],
];

/** Sheets for one heat */
export const buildRmLayout = () => ([
  {
    name: 'Visual',
    tables: [{
      title: 'Visual Defects',
      columns: ['Selected (Yes / No)', 'Count / Length'],
      rows: VISUAL_DEFECTS.map(d => ({
        label: d,
        cells: [
          { path: ['visual', 'selectedDefects', d], kind: 'yesno' },
          { path: ['visual', 'defectCounts', d], kind: 'num' },
        ],
      })),
    }, {
      title: 'Remarks',
      columns: ['Value'],
      rows: [
        { label: 'Other – remarks', cells: [{ path: ['visual', 'otherRemarks'], kind: 'text' }] },
        { label: 'All Defects – remark', cells: [{ path: ['visual', 'allDefectsRemark'], kind: 'text' }] },
      ],
    }],
  },
  {
    name: 'Dimensional',
    tables: [{
      title: 'Bar Diameter',
      unit: 'mm',
      columns: ['Diameter'],
      rows: Array.from({ length: DIM_SAMPLES }, (_, i) => ({
        label: `Sample ${i + 1}`,
        cells: [{ path: ['dimensional', 'dimSamples', i, 'diameter'], kind: 'num' }],
      })),
    }],
  },
  {
    name: 'Material Test',
    tables: [{
      title: 'Material Test',
      columns: Array.from({ length: MATERIAL_SAMPLES }, (_, i) => `Sample ${i + 1}`),
      rows: MATERIAL_FIELDS.map(([key, label, kind = 'num']) => ({
        label,
        cells: Array.from({ length: MATERIAL_SAMPLES }, (_, i) => ({ path: ['material', 'samples', i, key], kind })),
      })),
    }],
  },
]);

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
