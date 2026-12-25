// RPF (Rail Pad final call) annexure formats per the RITES Word formats:
// NCRGRSP → 8 annexures; CGRSP / GRSP → 8 annexures with the drawing-wise dimension sheet.
// Each test row reads the saved lot record (rec) and returns the observed value of sample i (0-based).
// Formulas match FinalInspectionDashboard so the annexure shows what the IE saw.

const num = (v) => {
  const x = parseFloat(v);
  return Number.isFinite(x) ? x : null;
};
const fmt = (x, d = 2) => (x === null || x === undefined || !Number.isFinite(x) ? '' : String(+x.toFixed(d)));
const raw = (v) => (v === null || v === undefined ? '' : String(v));
const pct = (a, b) => (a === null || b === null || b === 0 ? null : (a / b) * 100);

// Derived values (same formulas as the final inspection screen)
const retention = (rec, i) => fmt(pct(num(rec[`sampleAfter${i + 1}`]), num(rec[`sampleBefore${i + 1}`])));
const change = (rec, i) => {
  const b = num(rec[`sampleBefore${i + 1}`]);
  const a = num(rec[`sampleAfter${i + 1}`]);
  return fmt(b === null || a === null || b === 0 ? null : ((a - b) / b) * 100);
};
const compressionSet = (rec, i) => {
  const s = num(rec[`sampleInitial${i + 1}`]);
  const f = num(rec[`sampleFinal${i + 1}`]);
  return fmt(s === null || f === null || s === 0 ? null : ((s - f) / s) * 100);
};
const tensionSet = (rec, i) => {
  const s = num(rec[`sampleInitial${i + 1}`]);
  const f = num(rec[`sampleFinal${i + 1}`]);
  return fmt(s === null || f === null || s === 0 ? null : ((f - s) / s) * 100);
};
const resistance = (when) => (rec, i) => {
  const f = num(rec[`s${i + 1}${when}Forward`]);
  const r = num(rec[`s${i + 1}${when}Reverse`]);
  return f === null || r === null ? '' : fmt(Math.min(f, r));
};
const sg = (side) => (rec, i) => {
  const air = num(rec[`s${i + 1}${side}Air`]);
  const water = num(rec[`s${i + 1}${side}Water`]);
  return fmt(air === null || water === null || air === water ? null : air / (air - water), 3);
};
const ash = (side) => (rec, i) => {
  const c = num(rec[`s${i + 1}${side}Crucible`]);
  const s = num(rec[`s${i + 1}${side}Sample`]);
  const a = num(rec[`s${i + 1}${side}Ash`]);
  return fmt(c === null || s === null || a === null || s === c ? null : ((a - c) / (s - c)) * 100);
};
const rebound = (rec, i) => {
  const v = [4, 5, 6].map(k => num(rec[`s${i + 1}Impact${k}`]));
  return v.some(x => x === null) ? '' : fmt((v[0] + v[1] + v[2]) / 3);
};
const secant = (rec, i) => {
  const p = i === 0 ? 's1' : 's2';
  const avg = (load) => {
    const v = ['A', 'B', 'C', 'D'].map(k => num(rec[`${p}S${load}${k}`]));
    return v.some(x => x === null) ? null : (v[0] + v[1] + v[2] + v[3]) / 4;
  };
  const d1 = avg(20);
  const d2 = avg(90);
  return d1 === null || d2 === null || Math.abs(d2 - d1) <= 0.0001 ? '' : fmt(70 / (d2 - d1));
};
const durability = (field, from, to) => (rec) => {
  if (rec[field] !== null && rec[field] !== undefined && rec[field] !== '') return raw(rec[field]);
  const a = num(rec[from]);
  const b = num(rec[to]);
  if (a === null || b === null) return '';
  return field === 's1ChangeLd' ? fmt(a === 0 ? null : ((b - a) / a) * 100) : fmt(a - b);
};
const field = (pattern) => (rec, i) => raw(rec[pattern.replace('#', i + 1)]);

const sr = (n) => String(n).padStart(2, '0');

// ---------- Acceptance limits (remark = Accepted / Not Accepted) ----------
// A cell may hold several readings ("80,80,78,79,80"): every reading must meet the limit.
const readings = (v) => String(v ?? '').split(/[,;/\s]+/).map(num).filter(x => x !== null);
const within = (min, max) => (v) => {
  const r = readings(v);
  return r.length ? r.every(x => (min === null || x >= min) && (max === null || x <= max)) : null;
};
const atLeast = (min) => within(min, null);
const atMost = (max) => within(null, max);
const above = (min) => (v) => { const r = readings(v); return r.length ? r.every(x => x > min) : null; };
// Ozone: "No cracks" / OK passes; any crack, NOT OK or fail does not
const noCracks = (v) => {
  const text = String(v ?? '').trim();
  if (!text) return null;
  return /no\s*cracks?|^ok$|pass/i.test(text) || !/crack|not\s*ok|fail/i.test(text);
};
// Pick the 6 mm / 10 mm value; unknown thickness accepts either
const byThick = (th, six, ten) => (th === '10' ? ten : th === '6' ? six : (v) => {
  const a = six(v); const b = ten(v);
  return a === null && b === null ? null : Boolean(a || b);
});

// ---------- Shared annexure blocks ----------
const polymerContent = {
  id: 'polymer-content', code: 'Annexure-I', title: 'Test Result- Specific Polymer Content',
  kind: 'polymer', note: 'Polymer content as per Thermogravimetric Analysis (TGA) saved under Periodic Testing.'
};

const visualCheck = (sole) => ({
  id: 'visual', code: 'Annexure-III', title: 'Test Result- Visual Check', kind: 'summary', source: 'visual',
  spec: `As per Specification. ${sole} shall have clean cut sides and shall be free from defects such as porosity, blow holes or the presence of any foreign particles`,
  note: 'Note- Criteria value for Acceptance/ Rejection – Individual as per relevant Drawing'
});

const dimensionCheck = {
  id: 'dimension', code: 'Annexure-IV', title: 'Test Result- Dimension Check', kind: 'summary', source: 'dimensional',
  spec: 'As per Relevant Drawings. *Rail pads Dimensions are Checked by approved inspection gauges as per RDSO Drawings. Tolerance- Length ±5mm, Width +0/-2mm, Thickness +0.5/-0 or Dimension are checked By Steel Scale & Vernier Caliper',
  note: 'Note- Criteria value for Acceptance/ Rejection – Individual as per relevant Drawing'
};

// Thickness label of the call: "6mm" / "10mm" (NCRGRSP), "6.2mm" / "10mm" (CGRSP); both when unknown
const thickLabel = (th, ncr) => {
  const six = ncr ? '6mm' : '6.2mm';
  return th === '10' ? '10mm' : th === '6' ? six : `${six} / 10mm`;
};

// ---------- NCRGRSP ----------
const ncrAnnexures = (th) => {
  const NCR = `${thickLabel(th, true)} Thick NCRGRSP`;
  const pick = (six, ten) => (th === '10' ? ten : th === '6' ? six : `${six}; ${ten}`);
  return [
    polymerContent,
    {
      id: 'composition', code: 'Annexure-II', kind: 'matrix',
      title: 'Test Result- Conforming / Corelating the Composition (Polymer Identification), Specific Gravity & Ash Content',
      note: 'Note- Criteria value for Acceptance/ Rejection – Individual',
      rows: [
        { sr: 1, test: 'Polymer Identification', spec: 'Rail Pad / Test Slab — Identical Yes/No', count: 2, labels: ['Rail Pad', 'Test Slab'], src: null },
        { sr: 2, test: 'Specific Gravity (Rail Pad)', spec: `${NCR} 1.27 (Max) Approved Value ± 0.03 (Not exceeding 1.27) Variation ± 0.02`, count: 3, src: 'sg', value: sg('A'), ok: atMost(1.27) },
        { sr: 3, test: 'Ash Content % (Rail Pad)', spec: `${NCR} 27% (Max) Approved Value ± 5 (Not exceeding 27%) Variation ± 5%`, count: 3, src: 'ash', value: ash('A'), ok: atMost(27) }
      ]
    },
    visualCheck('Sole Pad'),
    dimensionCheck,
    {
      id: 'hardness', code: 'Annexure-V', kind: 'matrix',
      title: 'Test Results- Hardness Test, Tensile Strength Test, Elongation at Break%, Modulus Relaxed, Compression Set %, Tension Set %, Load Deflection, Electrical resistance',
      note: 'Note- Critical Value for acceptance / Rejection- Individual',
      rows: [
        { sr: 1, test: 'Hardness Test (Shore-A) (Rail Pad)', spec: `${NCR} 75-85`, count: 5, src: 'hardness', value: field('sampleA#'), ok: within(75, 85) },
        { sr: 2, test: 'Tensile strength T.S. (Kg/cm2) (Test Slab)', spec: `${NCR} Before Aging 120 (Min)`, count: 5, src: 'tensile', value: field('sampleBefore#'), ok: atLeast(120) },
        { test: '', spec: `${NCR} after ageing 100 Min at 100± deg C for 96± 2 hours`, count: 5, src: 'tensile', value: field('sampleAfter#'), ok: atLeast(100) },
        { test: '', spec: `${NCR} % retention of T.S. 80 (Min after Aging)`, count: 5, src: 'tensile', value: retention, ok: atLeast(80) },
        { sr: 3, test: 'Elongation at Break (%) (Test Slab)', spec: `${NCR} Before Aging 200 (Min)`, count: 5, src: 'elongation', value: field('sampleBefore#'), ok: atLeast(200) },
        { test: '', spec: `${NCR} after ageing 150 Min at 100± deg C for 96± 2 hours`, count: 5, src: 'elongation', value: field('sampleAfter#'), ok: atLeast(150) },
        { test: '', spec: `${NCR} % retention 65 (Min after Aging)`, count: 5, src: 'elongation', value: retention, ok: atLeast(65) },
        { sr: 4, test: 'Modulus Relaxed at 100% Elongation (Kg/Cm2) Test Slab', spec: `${NCR} Before Aging 45-60`, count: 3, src: 'modulus', value: field('sampleBefore#'), ok: within(45, 60) },
        { test: '', spec: `${NCR} After Aging : %Change +30,-10 at 100+/- deg.C for 96+0/-2 hrs`, count: 3, src: 'modulus', value: change, ok: within(-10, 30) },
        { sr: 5, test: 'Compression Set % at 100+/-1deg.C for 96+0/-2 hrs', spec: `${NCR} 30 Max`, count: 3, src: 'compression', value: compressionSet, ok: atMost(30) },
        { sr: 6, test: 'Tension Set % at 100+/-1°C for 24+0/-2 Hrs (Test Slab)', spec: `${NCR} 25 Max`, count: 3, src: 'tension', value: tensionSet, ok: atMost(25) },
        { sr: 7, test: 'Load-Compression Test (mm) (Rail Pad)', spec: pick('6mm Thick NCRGRSP 0.3-0.5', '10mm Thick NCRGRSP 0.5-0.8'), count: 2, src: 'load', value: field('pad#Difference'), ok: byThick(th, within(0.3, 0.5), within(0.5, 0.8)) },
        { sr: 8, test: 'Electrical resistance (Mega Ohm) (Rail Pad)', spec: `${NCR} Before Immersion 100 Mega Ohm`, count: 3, src: 'electrical', value: resistance('Before'), ok: atLeast(100) },
        { test: '', spec: `${NCR} After Immersion 100 Mega Ohm`, count: 3, src: 'electrical', value: resistance('After'), ok: atLeast(100) }
      ]
    },
    {
      id: 'resilience', code: 'Annexure-VI', kind: 'matrix',
      title: 'Test Result- Resilience by Vertical Rebound Test, Ozone Test, Durability Test, TGA Test, Abrasion Test',
      note: 'Note- Criteria value for Acceptance/ Rejection – Individual',
      rows: [
        { sr: 1, test: 'Resilience by Vertical Rebound (Rail Pad)', spec: `${NCR} 30%`, count: 3, src: 'resilience', value: rebound, ok: atLeast(30) },
        { sr: 2, test: 'Ozone Test (Rail Pad)', spec: 'No Cracks', count: 1, src: 'ozone', value: (r) => raw(r.observation || r.ozoneStatus), ok: noCracks },
        { sr: 3, test: 'Durability Test (Rail Pad) 0.5 million cycles', spec: `${NCR} Reduction in Thickness (${pick('0.6', '1.0')} mm Max)`, count: 1, src: 'durability', value: durability('s1ReductionThickness', 's1InitialThickness', 's1FinalThickness'), ok: byThick(th, atMost(0.6), atMost(1.0)) },
        { test: '', spec: `${NCR} Change in Value of LD% (10% Max)`, count: 1, src: 'durability', value: durability('s1ChangeLd', 's1InitialLoadComp', 's1FinalLoadComp'), ok: (v) => { const r = readings(v); return r.length ? r.every(x => Math.abs(x) <= 10) : null; } },
        { sr: 4, test: 'Thermogravimetric Analysis (TGA) (Rail Pad)', spec: `${NCR} >50%`, count: 1, src: 'tga', value: field('s#PolymerContent'), ok: above(50) },
        { sr: 5, test: 'Abrasion Test (Rail Pad)', spec: `${NCR} 180mg to 220mg`, count: 1, src: 'abrasion', value: field('s#LossOfMass'), ok: within(180, 220) }
      ]
    },
    {
      id: 'adhesion', code: 'Annexure-VII', kind: 'matrix', title: 'Test Result- Adhesion Test Cord & Rubber',
      note: 'Note- Criteria value for Acceptance/ Rejection – Individual',
      rows: [
        { sr: 1, test: 'Peel Adhesion Test', spec: '4.0 Kgf (Min)', count: 2, src: 'ncrAdhesion', value: field('s#Peel'), ok: atLeast(4) },
        { sr: 2, test: 'Breaking Load of Reinforced GRSP (Rail Pad)', spec: '350Kgf (Min)', count: 5, src: 'ncrBreaking', value: field('sample#'), ok: atLeast(350) }
      ]
    },
    {
      id: 'nylon-cord', code: 'Annexure-VIII', kind: 'matrix',
      title: 'Test Result- Physical Properties of Treated Nylon Cord (Nylon cord of style 1680/2 with min 3200 Denier.)',
      rows: [
        { sr: 1, test: 'Denier (gram/9000 meters)', spec: '3200 Min', count: 3, src: 'ncrCord', value: field('s#Denier'), ok: atLeast(3200) },
        { sr: 2, test: 'Nos of ends/inch (Rail Pad)', spec: '24±2', count: 3, src: null },
        { test: 'Nos of ends/inch (Nylon Cord)', spec: '24±2', count: 3, src: 'ncrCord', value: field('s#Epi'), ok: within(22, 26) },
        { sr: 3, test: 'Thickness (mm)', spec: '0.75 Min', count: 3, src: 'ncrCord', value: field('s#Thickness'), ok: atLeast(0.75) },
        { sr: 4, test: 'Load at Break (Kg)', spec: '16 Min', count: 3, src: 'ncrCord', value: field('s#LoadAtBreak'), ok: atLeast(16) },
        { sr: 5, test: 'Elongation at Break', spec: '20% max', count: 3, src: 'ncrCord', value: field('s#Elongation'), ok: atMost(20) },
        { sr: 6, test: 'No of Twists / Meters', spec: '320±15', count: 3, src: 'ncrCord', value: field('s#Twists'), ok: within(305, 335) }
      ]
    }
  ];
};

// ---------- CGRSP / GRSP ----------
const DRAWINGS = {
  6618: { title: '6.2 mm-RT-6618 Alt-1', length: 188, width: 125, thick: '6.2 +0.5/-0', exHorn: 160, horn: '22.5 +1.5/-0', depthTol: '', maxWeight: 167 },
  8327: { title: '6.2 mm-RT-8327', length: 175, width: 125, thick: '6.2 +0.5/-0', exHorn: 146, horn: '22.5 +1.5/-0', depthTol: '', maxWeight: 154 },
  8528: { title: '10 mm-RT-8528', length: 196, width: 185, thick: '10 +0.7/-0', exHorn: 168, horn: '52.5 +1.5/-0', depthTol: ' ±0.2', maxWeight: 445 },
  8747: { title: '10 mm-RT-8747 Alt-1', length: 188, width: 185, thick: '10 +0.7/-0', exHorn: 160, horn: '52.5 +1.5/-0', depthTol: ' ±0.2', maxWeight: 425 }
};
const drawingRows = (d) => [
  ['Length of CGRSP', `${d.length} +2/-0`],
  ['Width of CGRSP', `${d.width} +5/-0`],
  ['Thickness of CGRSP', d.thick],
  ['Length excluding horns', `${d.exHorn} +0/-2`],
  ['Horn Width', d.horn],
  ['Gap b/w horns', '80 +2/-0'],
  ['Groove width on comp-A side', '3/2 +0.5/-0'],
  ['Groove depth on comp-A side', `1.5${d.depthTol}`],
  ['Groove spacing (at A-07 Nos)', '20 +0.5/-0'],
  ['Groove width on comp-B side', '5/2 +0.5/-0'],
  ['Groove depth on comp-B side', `2${d.depthTol}`],
  ['Groove spacing (at B-08 Nos)', '20 +0.5/-0']
];

// RDSO drawing of the call (6618 / 8327 / 8528 / 8747) from the pad type or IC description
export const resolveCgrspDrawing = (...texts) => {
  const s = texts.map(t => String(t || '')).join(' ');
  return Object.keys(DRAWINGS).find(no => s.includes(no)) || (s.includes('8527') ? '8528' : '');
};

/** Pad thickness of the call: '10' or '6' (6 mm NCRGRSP / 6.2 mm CGRSP), '' when not identifiable. */
export const resolveThickness = (drawingNo, ...texts) => {
  if (drawingNo) return DRAWINGS[drawingNo]?.thick.startsWith('10') ? '10' : '6';
  const s = texts.map(t => String(t || '')).join(' ');
  if (/\b10(\.0+)?\s*mm/i.test(s)) return '10'; // "10mm", "10.00mm"
  return /\b6(\.\d+)?\s*mm/i.test(s) ? '6' : ''; // "6mm", "6.2mm", "6.20mm"
};

const cgAnnexures = (drawingNo, th) => {
  const CG = `${thickLabel(th, false)} Thick CGRSP`;
  const pick = (six, ten) => (th === '10' ? ten : th === '6' ? six : `${six}; ${ten}`);
  const weightSpec = drawingNo
    ? `As per Relevant Drawing. T-${drawingNo}- ${DRAWINGS[drawingNo].maxWeight} g max`
    : 'As per Relevant Drawings. T-6618- 6.2mm CGRSP-167 g max, T-8327- 6.2mm CGRSP-154 g max, T-8528- 10mm CGRSP-445 g max, T-8747- 10mm CGRSP-425 g max';
  return [
    polymerContent,
    {
      id: 'composition', code: 'Annexure-II', kind: 'matrix',
      title: 'Test Result- Conforming / Corelating the Composition (Polymer Identification), Specific Gravity & Ash Content',
      note: 'Note- Criteria value for Acceptance/ Rejection – Individual',
      rows: [
        { sr: 1, test: 'Polymer Identification', spec: 'Rail Pad / Test Slab — Identical Yes/No', count: 2, labels: ['Rail Pad', 'Test Slab'], src: null },
        { sr: 2, test: 'Specific Gravity (Rail Pad)', spec: `For Compound "A" ${CG} 1.27 (Max) Approved Value ± 0.03 Variation ± 0.02`, count: 3, src: 'sg', value: sg('A'), ok: atMost(1.27) },
        { test: '', spec: `For Compound "B" ${CG} 1.17 (Max) Approved Value ± 0.03 Variation ± 0.02`, count: 3, src: 'sg', value: sg('B'), ok: atMost(1.17) },
        { sr: 3, test: 'Ash Content % (Rail Pad)', spec: `For Compound "A" ${CG} 27% (Max) Approved Value ± 5 Variation ± 5%`, count: 3, src: 'ash', value: ash('A'), ok: atMost(27) },
        { test: '', spec: `For Compound "B" ${CG} 20% (Max) Approved Value ± 5 Variation ± 5%`, count: 3, src: 'ash', value: ash('B'), ok: atMost(20) }
      ]
    },
    visualCheck('Rail Pad'),
    DRAWINGS[drawingNo]
      ? { id: 'dimension', code: 'Annexure-IV', title: 'Test Result- Dimension Check', kind: 'drawing', drawingNo,
          drawing: DRAWINGS[drawingNo], params: drawingRows(DRAWINGS[drawingNo]), note: dimensionCheck.note }
      : dimensionCheck,
    {
      id: 'hardness', code: 'Annexure-V', kind: 'matrix',
      title: 'Test Results- Hardness Test, Tensile Strength Test, Elongation at Break%, Modulus Relaxed, Compression Set %, Tension Set %, Load Deflection, Electrical resistance',
      note: 'Note- Critical Value for acceptance / Rejection- Individual',
      rows: [
        { sr: 1, test: 'Hardness Test (Shore-A) (Rail Pad)', spec: `Harder side (Compound "A") ${CG} 75-85`, count: 5, src: 'hardness', value: field('sampleA#'), ok: within(75, 85) },
        { test: '', spec: `Softer Side (Compound "B") ${CG} 60-70`, count: 5, src: 'hardness', value: field('sampleB#'), ok: within(60, 70) },
        { sr: 2, test: 'Tensile strength T.S. (Kg/cm2) (Test Slab)', spec: `Before Ageing: ${pick('6.2mm Thick CGRSP 120 (Min)', '10mm Thick CGRSP 125 (Min)')}`, count: 5, src: 'tensile', value: field('sampleBefore#'), ok: byThick(th, atLeast(120), atLeast(125)) },
        { test: '', spec: `After ageing at 100± deg C for 72± 2 hours: ${pick('6.2mm Thick CGRSP 100 Min', '10mm Thick CGRSP 110 Min')}`, count: 5, src: 'tensile', value: field('sampleAfter#'), ok: byThick(th, atLeast(100), atLeast(110)) },
        { test: '', spec: `${CG} % retention of T.S. 80 (Min after Aging)`, count: 5, src: 'tensile', value: retention, ok: atLeast(80) },
        { sr: 3, test: 'Elongation at Break (%) (Test Slab)', spec: `Before Ageing: ${CG} 250 (Min)`, count: 5, src: 'elongation', value: field('sampleBefore#'), ok: atLeast(250) },
        { test: '', spec: `After ageing at 100± deg C for 72± hours: ${CG} 180 Min`, count: 5, src: 'elongation', value: field('sampleAfter#'), ok: atLeast(180) },
        { test: '', spec: `${CG} % Retention 60 (Min after Aging)`, count: 5, src: 'elongation', value: retention, ok: atLeast(60) },
        { sr: 4, test: 'Relaxed Modulus at 100% Elongation (Kg/Cm2) Test Slab', spec: `Before Aging: ${CG} 25-45`, count: 3, src: 'modulus', value: field('sampleBefore#'), ok: within(25, 45) },
        { test: '', spec: `After Aging: ${CG} %Change +30,-10 at 100+/-1°C for 72+0/-2 hrs`, count: 3, src: 'modulus', value: change, ok: within(-10, 30) },
        { sr: 5, test: 'Compression Set subjected to 50% at 100+/-1°C for 24+0/-2 hrs', spec: `${CG} 30 Max`, count: 3, src: 'compression', value: compressionSet, ok: atMost(30) },
        { sr: 6, test: 'Tension Set subjected to 50% stretch at 100+/-1°C for 24+0/-2 Hrs. (Test Slab)', spec: `${CG} 25 Max`, count: 3, src: 'tension', value: tensionSet, ok: atMost(25) },
        { sr: 7, test: 'Load-Compression Test (mm) (Rail Pad)', spec: pick('6.2mm Thick CGRSP 0.6-0.9', '10mm Thick CGRSP 0.9-1.2'), count: 2, src: 'load', value: field('pad#Difference'), ok: byThick(th, within(0.6, 0.9), within(0.9, 1.2)) },
        { sr: 8, test: 'Electrical resistance (Mega Ohm) (Rail Pad)', spec: `Before Immersion: ${CG} 100 Mega Ohm Min`, count: 3, src: 'electrical', value: resistance('Before'), ok: atLeast(100) },
        { test: '', spec: `After Immersion: ${CG} 100 Mega Ohm Min`, count: 3, src: 'electrical', value: resistance('After'), ok: atLeast(100) }
      ]
    },
    {
      id: 'resilience', code: 'Annexure-VI', kind: 'matrix',
      title: 'Test Result- Resilience by Vertical Rebound Test, Ozone Test, Durability Test, TGA Test, Abrasion Test',
      note: 'Note- Criteria value for Acceptance/ Rejection – Individual',
      rows: [
        { sr: 1, test: 'Resilience by Vertical Rebound (Rail Pad)', spec: `${CG} 30%`, count: 3, src: 'resilience', value: rebound, ok: atLeast(30) },
        { sr: 2, test: 'Ozone Test (Rail Pad)', spec: 'No Cracks', count: 1, src: 'ozone', value: (r) => raw(r.observation || r.ozoneStatus), ok: noCracks },
        { sr: 3, test: 'Durability Test (Rail Pad) 0.5 million cycles', spec: `${CG} Reduction in Thickness (${pick('0.6', '1.0')} mm Max)`, count: 1, src: 'durability', value: durability('s1ReductionThickness', 's1InitialThickness', 's1FinalThickness'), ok: byThick(th, atMost(0.6), atMost(1.0)) },
        { test: '', spec: `${CG} Change in Value of LD% (10% Max)`, count: 1, src: 'durability', value: durability('s1ChangeLd', 's1InitialLoadComp', 's1FinalLoadComp'), ok: (v) => { const r = readings(v); return r.length ? r.every(x => Math.abs(x) <= 10) : null; } },
        { sr: 4, test: 'Thermogravimetric Analysis (TGA) (Rail Pad)', spec: `${CG} >50%`, count: 1, src: 'tga', value: field('s#PolymerContent'), ok: above(50) },
        { sr: 5, test: 'Abrasion Test (Rail Pad)', spec: `${CG} 180mg to 220mg`, count: 1, src: 'abrasion', value: field('s#LossOfMass'), ok: within(180, 220) }
      ]
    },
    {
      id: 'adhesion', code: 'Annexure-VII', kind: 'matrix', title: 'Test Result- Adhesion Test, Secant Stiffness Test, Impact Attenuation',
      note: 'Note- Criteria value for Acceptance/ Rejection – Individual',
      rows: [
        { sr: 1, test: 'Adhesion Test (Kgf)', spec: `${CG} 8.0 Kgf (Min)`, count: 2, src: 'adhesion', value: field('sample#'), ok: atLeast(8) },
        { sr: 2, test: 'Secant Stiffness Test (KN/mm)', spec: pick('6.2mm Thick CGRSP 100-240 (KN/mm)', '10mm Thick CGRSP 100-170 (KN/mm)'), count: 2, src: 'secant', value: secant, ok: byThick(th, within(100, 240), within(100, 170)) },
        { sr: 3, test: 'Impact Attenuation (%)', spec: pick('6.2mm Thick CGRSP 30% Min', '10mm Thick CGRSP 40% Min'), count: 2, src: null }
      ]
    },
    {
      id: 'weight', code: 'Annexure-VIII', title: 'Test Result- Weight Check', kind: 'weight', spec: weightSpec,
      ok: drawingNo ? atMost(DRAWINGS[drawingNo].maxWeight) : null,
      note: 'Note- Criteria value for Acceptance/ Rejection – Individual as per relevant Drawing. Refer Table I & 3A of IS-2500 Part I-2000, Accepted Quality level Percent defective -2.5'
    }
  ];
};

export const isNcrgrsp = (padType) => /NCR/i.test(String(padType || ''));

export const getRailpadFinalAnnexures = (padType, drawingNo, th = '') =>
  (isNcrgrsp(padType) ? ncrAnnexures(th) : cgAnnexures(drawingNo, th));

/** Remark of one sample row across the page's lots: Accepted / Not Accepted, '-' when no value. */
export const rowRemark = (ok, values) => {
  if (!ok) return '-';
  const results = values.filter(v => v !== '' && v !== null && v !== undefined).map(ok).filter(r => r !== null);
  if (!results.length) return '-';
  return results.every(Boolean) ? 'Accepted' : 'Not Accepted';
};

// Lots split into pages of 5 (the Word formats have Lot-1 … Lot-5)
export const LOTS_PER_PAGE = 5;
export const chunkLots = (lots) => {
  const pages = [];
  for (let i = 0; i < Math.max(lots.length, 1); i += LOTS_PER_PAGE) pages.push(lots.slice(i, i + LOTS_PER_PAGE));
  return pages;
};

// Annexure-I rows: TGA polymer content samples (each TGA record holds up to 5 samples)
export const polymerRows = (tgaRecords = []) => tgaRecords.flatMap(rec => [1, 2, 3, 4, 5]
  .map(k => ({ lotNo: raw(rec[`s${k}LotNo`] || rec.lotNo), sampleNo: raw(rec[`s${k}SampleNo`]), value: raw(rec[`s${k}PolymerContent`]) }))
  .filter(s => s.value !== ''))
  .map((s, i) => ({ ...s, sr: sr(i + 1), result: num(s.value) === null ? '' : (num(s.value) > 50 ? 'OK' : 'Not OK') }));

// Visual / dimensional summary per lot
export const summaryRows = (source) => [
  ['No. of samples checked', (r) => raw(r?.[`${source}Samples`])],
  ['No. of samples found Not OK', (r) => raw(r?.[`${source}NotOk`])],
  ['Reason (if any)', (r) => raw(r?.[`${source}Reason`])],
  ['Result', (r) => raw(r?.[`${source}Result`])]
];

// Weight samples of a lot in sampling order
export const weightSamples = (rec) => (Array.isArray(rec?.samples) ? rec.samples : [])
  .slice().sort((a, b) => (a.samplingNo - b.samplingNo) || (a.sampleNo - b.sampleNo))
  .map(s => raw(s.sampleValue));
