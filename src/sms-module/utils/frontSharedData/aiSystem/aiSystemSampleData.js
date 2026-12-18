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

// Rail IDs generated for searches in this session (so their drill-down also shows sample rows)
const generatedRailIds = new Set();

export const isSampleRail = (railId) =>
  SAMPLE_RAILS.some((r) => r.railId === railId) || generatedRailIds.has(railId);

/** "DD/MM/YYYY" or "YYYY-MM-DD" -> "YYMMDD" (falls back to today). */
const toYyMmDd = (date) => {
  const s = String(date || '');
  let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3].slice(2)}${m[2]}${m[1]}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1].slice(2)}${m[2]}${m[3]}`;
  const d = new Date();
  return `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Sample dashboard for a search (shift + date, or a date range). The same search always gives the same rails
 * and figures; the cards are averages of the rows, so cards and table agree.
 */
export const buildSampleDashboard = ({ timePeriod, startDate, inspectionShift, weekStartDate, weekEndDate }) => {
  const key = timePeriod === 'dateRange'
    ? `range|${weekStartDate}|${weekEndDate}`
    : `shift|${startDate}|${inspectionShift}`;
  const rand = seededRandom(key);
  const datePart = toYyMmDd(timePeriod === 'dateRange' ? weekStartDate : startDate);
  const shiftLetter = timePeriod === 'dateRange' ? 'B' : (String(inspectionShift || 'B').trim().charAt(0).toUpperCase() || 'B');
  const count = timePeriod === 'dateRange' ? 6 + Math.floor(rand() * 10) : 2 + Math.floor(rand() * 5);

  const rails = Array.from({ length: count }, (_, i) => {
    const railId = `U${datePart}${shiftLetter}${String(10 + Math.floor(rand() * 89) + i * 3).padStart(3, '0')}`;
    generatedRailIds.add(railId);
    const hasSurface = rand() > 0.35;
    const hasDim = !hasSurface || rand() > 0.6;
    const ratioText = (lo, hi) => round(lo + rand() * (hi - lo), 4).toFixed(4);
    return {
      key: i + 1,
      railId,
      surfaceDefectDetection: hasSurface
        ? { precision: ratioText(0.02, 0.4), recall: ratioText(0.6, 1) }
        : { precision: 'N/A', recall: 'N/A' },
      dimensionalVariationDetection: hasDim
        ? { precision: ratioText(0.001, 0.2), recall: ratioText(0.2, 0.9) }
        : { precision: 'N/A', recall: 'N/A' },
      ocr: rand() > 0.45 ? 'True' : 'False',
    };
  });

  const avg = (pick) => {
    const vals = rails.map(pick).filter((v) => v !== 'N/A').map(Number);
    return vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(4) : '0.0000';
  };
  const ocrPct = Math.round((rails.filter((r) => r.ocr === 'True').length / rails.length) * 100);

  const tabs = [
    { title: ['Total', 'Rail IDs'], value: String(rails.length) },
    { title: ['Avg. Precision', 'Surface Defect'], value: avg((r) => r.surfaceDefectDetection.precision) },
    { title: ['Avg. Recall', 'Surface Defect'], value: avg((r) => r.surfaceDefectDetection.recall) },
    { title: ['Avg. Precision', 'Dim. Variation'], value: avg((r) => r.dimensionalVariationDetection.precision) },
    { title: ['Avg. Recall', 'Dim. Variation'], value: avg((r) => r.dimensionalVariationDetection.recall) },
    { title: ['OCR Accuracy', 'Heat Number Match'], value: `${ocrPct}%` },
  ];
  return { rails, tabs };
};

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
