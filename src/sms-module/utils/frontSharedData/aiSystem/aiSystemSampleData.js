/**
 * Sample (demo) data for the AI System Accuracy Dashboard and its rail drill-down.
 * Shown only when there is no real data, always with a "Sample data" label – never mixed with real results.
 */

const DEFECTS = ['OHT', 'UHT', 'TF (+)', 'TF (-)', 'TNW', 'TKW'];

/** Rails in the dashboard table; their IDs open the sample drill-down. */
export const SAMPLE_RAILS = [
  {
    key: 1,
    railId: 'U241224B027',
    surfaceDefectDetection: { precision: 'N/A', recall: 'N/A' },
    dimensionalVariationDetection: { precision: '0.0010', recall: '0.3333' },
    ocr: 'True',
  },
  {
    key: 2,
    railId: 'U170825B068',
    surfaceDefectDetection: { precision: '0.0298', recall: '1.0000' },
    dimensionalVariationDetection: { precision: 'N/A', recall: 'N/A' },
    ocr: 'False',
  },
  {
    key: 3,
    railId: 'U170825B061',
    surfaceDefectDetection: { precision: '0.1000', recall: '1.0000' },
    dimensionalVariationDetection: { precision: 'N/A', recall: 'N/A' },
    ocr: 'False',
  },
];

/** Metric cards (same order / titles as the live cards). */
export const SAMPLE_TABS = [
  { title: ['Total', 'Rail IDs'], value: String(SAMPLE_RAILS.length) },
  { title: ['Avg. Precision', 'Surface Defect'], value: '0.0649' },
  { title: ['Avg. Recall', 'Surface Defect'], value: '1.0000' },
  { title: ['Avg. Precision', 'Dim. Variation'], value: '0.0010' },
  { title: ['Avg. Recall', 'Dim. Variation'], value: '0.3333' },
  { title: ['OCR Accuracy', 'Heat Number Match'], value: '33%' },
];

export const isSampleRail = (railId) => SAMPLE_RAILS.some((r) => r.railId === railId);

const CAMERAS = [
  ['40522378', 'HT'], ['40525413', 'BST'], ['40522337', 'BSB'],
  ['40522346', 'FB'], ['40522366', 'NBSB'], ['40522375', 'NBST'],
];
const SURFACE_LABELS = ['Lap', 'Scratch', 'Roll Mark', 'Seam', 'Crack', 'Scale Pit', 'Guide Mark'];
const ADMIN_STATUS = ['Accepted', 'Rejected', 'Pending'];

/** Repeatable pseudo-random numbers from the rail ID: each rail always gets its own, same rows. */
const seededRandom = (railId) => {
  let seed = 0;
  for (const ch of String(railId)) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
};
const pick = (rand, list) => list[Math.floor(rand() * list.length)];
const round = (n, dp) => Number(n.toFixed(dp));

/** Dimensional inspection rows for a sample rail (fail results, as the AI system records them). */
export const sampleDimensionalRows = (railId) => {
  const rand = seededRandom(`${railId}-dim`);
  const count = 6 + Math.floor(rand() * 7); // 6–12 rows
  let distance = 0;
  return Array.from({ length: count }, (_, i) => {
    const [cameraId, cameraName] = pick(rand, CAMERAS);
    const defects = DEFECTS.filter(() => rand() > 0.4);
    distance += 10 * (1 + Math.floor(rand() * 3));
    return {
      key: i,
      railId,
      cameraId,
      cameraName,
      edgeDiff: round(0.035 + rand() * 0.02, 3),
      imageDiff: round(50 + rand() * 12, 3),
      dimensionDeviation: rand() > 0.8 ? round(rand() * 0.6, 2) : 0,
      actualStatus: '',
      resultStatus: 'fail',
      defectType: JSON.stringify(defects.length ? defects : ['TNW']).replace(/,/g, ', '),
      noOfDimensionVariation: 1 + Math.floor(rand() * 3),
      distanceFromHead: distance,
    };
  });
};

/** Surface inspection rows for a sample rail. */
export const sampleSurfaceRows = (railId) => {
  const rand = seededRandom(`${railId}-surface`);
  const count = 3 + Math.floor(rand() * 6); // 3–8 rows
  let distance = 0;
  return Array.from({ length: count }, (_, i) => {
    const [cameraId, cameraName] = pick(rand, CAMERAS);
    const labelIndex = Math.floor(rand() * SURFACE_LABELS.length);
    distance += round(4 + rand() * 18, 1);
    return {
      key: i,
      railId,
      cameraId,
      cameraName,
      distance: round(distance, 1),
      labelIndex,
      labelName: SURFACE_LABELS[labelIndex],
      confidence: round(0.6 + rand() * 0.38, 2),
      aiStatus: 'Defect',
      adminStatus: pick(rand, ADMIN_STATUS),
    };
  });
};
