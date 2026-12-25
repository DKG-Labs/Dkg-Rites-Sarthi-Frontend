// Rail Pad Inspection & Test Plan (RITES QA/WR/MECH) for RPF calls, text as per ITP_NCRGRSP.pdf / ITP_CGRSP.pdf.
// A test row may name a saved test (src) and its status field: the Observations column then shows the
// lot-wise saved result; Remarks keep the PDF's own reference text.

const REF55 = 'IRS T-55-2025 (Rev-01)';

export const ITP_DOCS = [
  'a) Process Inspection Stage Clearance Certificate is Required',
  'b) Internal / External test certificates for raw materials.',
  'c) Internal inspection, dimensional check and acceptance test report as per Clause 11.3 of IRS T-55-2025.',
  'd) Calibration record of gauges, measuring instruments & test equipment.',
  'e) RDSO Approval & its validity (or vendor listed in latest vendor directory).',
  'f) RDSO approved QAP & inspection gauges.',
  'g) License from Rubber Board for procurement of raw rubber.',
  'h) Invoice along with e-way bill in support of procurement of natural rubber of grades RSS1/RSS2/RSS3 from sources having valid Rubber Board license, along with proof of filing annual return with Rubber Board.',
  'i) Invoice of carbon blacks of suitable ASTM grades as per ASTM D-1765 procured from the primary manufacturing sources or their authorized dealer shall be submitted at the time of inspection.',
  'j) Internal test report of acceptance tests carried out as per Clause 11.3 of IRS T-55-2025, submitted along with inspection call.'
];

export const ITP_NOTES = [
  'i. Sampling shall be done according to IS:2500-2000 Pt- I Single Sampling Plan (Normal) unless mentioned otherwise.',
  'ii. In case, a quality plan is mentioned in the Purchase Order, Inspecting Engineer shall also take the same into consideration during inspection and mention the same in Inspection Records.',
  'iii. In case purchase order mentions different drawing/specification, then IE has to take cognizance of all drawing/specifications.',
  'iv. If actual size/shape of the product didn\'t permit cutting of test sample for a particular specified test parameter like tensile/bend, etc., then MTC/Lab TC for the same may be taken into consideration, subjected to testing of remaining specified parameters (wherever testing are feasible) and the same shall be mentioned in Inspection Records/Report.'
];

export const ITP_IMPORTANT = [
  '1. Check original P.O. (Either in physical form or through online)',
  '2. Do not undertake inspection elsewhere other than the place of inspection mentioned in PO.',
  '3. Do not undertake inspection if quantity offered is less than quantity mentioned in call letter.'
];

const RETEST = 'Single property failure: Re-test with double samples. Multiple property / re-test / weight failure: Lot rejected. Dimensional failure: One-time re-offer with approval.';

const PACKING_COMMON = 'The rubber bands used for packing the pads shall be of 15-20 mm width and due care shall be taken to avoid any extra stress developed in such packing. Six such packets placed flat one upon another shall then be placed in a plastic bag / HDPE bag (except PVC bag) and sealed. This bag shall be placed in a corrugated box conforming to IS:7151-91, a quality suitable for para dropping of supplies and has waterproofing property for the outer layers of the box. This corrugated box shall also be bound by two plastic straps of 15-20 mm width in two perpendicular directions using suitable strapping tensioner & sealer tool. The packing shall ensure that no displacement of rail pads should occur during transit. Before dispatch, the corrugated boxes shall again be placed in a plastic bag / HDPE bag (except PVC bag) and stitched, to avoid any damage in transit. The corrugated boxes shall be sealed and labelled bearing: a) Name of supplier b) Purchase order number and date c) Quantity d) Consignee e) Lot no. f) Box no.';

const MARKING = 'Each Rail pad shall bear the following marking in 0.8mm deep raised letters/figures as shown in the respective drawings of rail pad: a) Manufacturers\' initials or trade mark. b) First 2 digits for the month and last two digit for years as follows: 01-02, 02-02 etc. c) Drawing Number';

// ---------- NCRGRSP ----------
const NCR = {
  product: '6MM THICK NYLONCORD REINFORCED GROOVED RUBBER SOLE PLATE',
  drawing: (callDrawing) => `RDSO Drg. No. ${callDrawing || 'RDSO/T-7014 To RDSO/T-7021 ALT-4'} & IRS T-55-2025 (Revision-01)`,
  lotRule: '(For the purpose of inspection, 5,000 Nos. of Sole Plates or part thereof shall constitute a lot).',
  sampleA: { title: 'A. Sampling scale for Visual check & Dimensional as per Clause 11.2 of IRS T-55-2025', rows: [['5,000/Per lot', '1% min']], note: 'The sampling shall be as per IS:4905.' },
  scheme: [
    ['B.1', 'Physical property/Test', '', ''],
    ['i.', 'Hardness', '05 Sole Plates', '05'],
    ['ii.', 'Tensile Strength & % elongation at break', '10** Test Slabs', '10** (before ageing + after ageing)'],
    ['iii.', 'Relaxed Modulus at 100% elongation', '10** Test Slabs', '10** (before ageing + after ageing)'],
    ['iv.', 'Compression set', '10** Sole Plates', '10**'],
    ['v.', 'Tension set', '10** Test Slabs', '10**'],
    ['vi.', 'Load Compression Test', '02 Sole Plates', '02'],
    ['vii.', 'Electrical Resistance', '03 Sole Plates', '03'],
    ['viii.', 'Ash Content', '10** Test Slabs', '10**'],
    ['ix.', 'Specific Gravity', '10** Test Slabs', '10**'],
    ['x.', 'Thermogravimetric Analysis (TGA)', '10** Test Slabs', '10**'],
    ['xi.', 'Inclined repeated load Test', '10** Test Slabs', '10**'],
    ['xii.', 'Resilience by Vertical Rebound', '10** Test Slabs', '10**'],
    ['xiii.', 'Ozone test', '10** Test Slabs', '10**'],
    ['xiv.', 'Abrasion test', '10** Test Slabs', '10**'],
    ['B.2', 'Adhesion between cord & rubber', '', ''],
    ['i.', 'H-Pull Test', '02 Test Slabs', '02'],
    ['ii.', 'Peel Adhesion', '02 Test Slabs', '02'],
    ['B.3', 'Breaking Load on NCGRSP', '05 Test Slabs', '05'],
    ['B.4', 'NYLONCORD TEST: Denier, No. of Ends/Inch, Thickness, Load at Break, Elongation at Break, No. of Twists/mtr', 'As no sampling plan is mentioned in IRS-T55-2025. Clarification to be sought from RDSO', '']
  ],
  schemeNotes: [
    '**As per clause No.11.2, 10 nos. samples of Nylon cord Reinforced GRSP shall be selected at random from each lot and shall be subjected to destructive tests as required for conducting various tests specified. However, as per Appendix-O, different values are specified for "No. of samples to be drawn per lot" and "No. of samples to be tested"; hence, clarification from RDSO may be required.',
    'For the purpose of confirming/co-relating the composition of the rubber test slabs with that of the finish product, Inspecting/Purchasing authorities may at their discretion perform the following tests both on the test slabs and the products: Polymer identification: Identical; Specific Gravity: within ± 0.02; Percent Ash: within ± 1.0 for ash content up to 20% and ± 1.5 for ash content above 20%.'
  ],
  extraDocs: ['k) Invoice along with e-way bill, in support of procurement of nylon cord of style 1680/2 with minimum 3200 Denier.'],
  tests: [
    { sno: '(a)', param: 'Visual', spec: '(i) The rail pads shall have clean cut sides and shall be free from defects such as porosity, blow holes or the presence of any other extraneous matter. (ii) The rail pads shall also have smooth surface and the grooves shall be unobstructed at the ends and along their whole length. (iii) Nylon Cord Reinforced GRSP consists of two layers of the same compound reinforced between with two layers of treated Nylon Cord placed cross wise to each other and a thin rubber layer between two layers of reinforcement. Care shall be exercised to avoid displacement and exposure of the cords during vulcanization. (iv) In case of Nylon Cord Reinforced GRSP, there shall be no exposure of Nylon Cord outside the pad surface and within the grooves.', ref: `Ref: Clause 4.5 & 9.0 of ${REF55}`, src: 'visualDim', status: 'visualResult' },
    { sno: '(b)', param: 'Dimensional', spec: 'The dimensions and tolerances shall be as per the relevant drawing of the NCR GRSP. Unless otherwise specified, a tolerance of ±5.0 mm shall be allowed on the length, +0/-2 mm on width, and +0.5/-0.0 mm on the thickness. The Inspection gauges used for relevant dimensional checks shall be RDSO-approved and shall conform to the respective gauge drawings.', ref: `Dimension sheet enclosed. Ref: Clause 7.0 & 16.0 of ${REF55} & drawing.`, src: 'visualDim', status: 'dimensionalResult' },
    { sno: '(c)', param: 'Retest', spec: RETEST, ref: `Ref: Clause 12 of ${REF55}` },
    { section: 'PHYSICAL PROPERTIES as per Clause 5.3 of IRS T-55-2025 — (d) The physical property tests shall be carried out on finished Nylon Cord Reinforced GRSP as per the requirements specified in Clause 5.3 and relevant Appendices of IRS T-55-2025.' },
    { sno: 'd.1', param: 'Hardness', spec: 'Hardness (Shore \'A\'): 6mm & 10mm Nylon Cord Reinforced GRSP: 75-85. Hardness shall be measured on the portion of the pad in which no groove exists. 05 measurements shall be taken at different places on each sole plate. Each individual hardness test value shall meet the specified acceptance requirement. The median of the 05 measurements obtained shall be considered as result.', ref: 'Ref: Clause 5.3, Test Method Appendix \'A\' (IS:3400 Part-II) of IRS T-55-2025 (Rev-01).', src: 'hardness', status: 'hardnessStatus' },
    { sno: 'd.2', param: 'Tensile Strength', spec: 'Tensile Strength (Kg/cm2): a) Before ageing: 120 (min) for both 6mm & 10 mm. b) After ageing at 100±1°C for 96 +0/-2 hours: 100 (min) for both 6mm & 10 mm. c) Retention after ageing (%): 80 (min) for both 6mm & 10 mm.', ref: `Ref: Clause 5.3, Test Method Appendix 'B' of ${REF55}.`, src: 'tensile', status: 'tensileStatus' },
    { sno: 'd.3', param: 'Elongation at break', spec: 'Elongation at break (%): a) Before ageing: 200 (min) for both 6mm & 10 mm. b) After ageing at 100±1°C for 96 +0/-2 hours: 150 (min) for both 6mm & 10 mm. c) Retention after ageing (%): 65 (min) for both 6mm & 10 mm.', ref: `Ref: Clause 5.3, Test Method Appendix 'B' of ${REF55}.`, src: 'elongation', status: 'elongationStatus' },
    { sno: 'd.4', param: 'Relaxed Modulus at 100% elongation', spec: 'Relaxed Modulus at 100% elongation (Kg/cm2): a) Before ageing: 45-60 for both 6mm & 10 mm. b) Change after ageing at 100±1°C for 96 +0/-2 hours: +30 (max) / -10 (for both 6mm & 10 mm).', ref: `Ref: Clause 5.3, Test Method Appendix 'C' of ${REF55}.`, src: 'modulus', status: 'modulusStatus' },
    { sno: 'd.5', param: 'Compression set', spec: 'Compression set (%): 30 (max) for both 6mm & 10 mm. (Specimen subjected to 50% compression at 100 ±1°C for 24 +0/-2 hours, cooled for 30-35 minutes. Final thickness measured after 24 hours but not later than 48 hours.)', ref: `Ref: Clause 5.3, Test Method Appendix 'D' of ${REF55}.`, src: 'compression', status: 'compressionStatus' },
    { sno: 'd.6', param: 'Tension set', spec: 'Tension set (%): 25 (max) for both 6mm & 10mm. (Specimen stretched to 50% and kept at 100 ±1°C for 24 +0/-2 hours, cooled for 30-35 minutes. Deformed length to be measured after 24 hours but not later than 48 hours.)', ref: `Ref: Clause 5.3, Test Method Appendix 'E' of ${REF55}.`, src: 'tension', status: 'tensionStatus' },
    { sno: 'd.7', param: 'Load-Compression Test', spec: 'Load Compression Test (mm): 6 mm NCR GRSP: 0.3-0.5; 10mm NCR GRSP: 0.5-0.8. (Test on 200 × 130 mm specimen (area 260 cm²); where pad area <180 cm², use specially prepared 130 × 200 mm specimen. Test shall be conducted at 27 ±2°C and 65 ±5% RH. Deformation shall be recorded after holding the specified load for one minute and reported as average of two dial gauge readings.)', ref: `Ref: Clause 5.3, Test Method Appendix 'F' of ${REF55}.`, src: 'load', status: 'loadStatus' },
    { sno: 'd.8', param: 'Electrical Resistance Test', spec: 'Electrical resistance (Mega Ohms): a) Before immersion: 100 (min) b) After immersion: 100 (min). (Test on three finished samples before and after 48 h immersion in distilled water. Surface cleaned with fine emery cloth. Measurement at 200-250 V after 60 s charging under ~50 kg load, before and after current reversal.)', ref: `Ref: Clause 5.3, Test Method Appendix 'G' of ${REF55}.`, src: 'electrical', status: 'electricalStatus' },
    { sno: 'd.9', param: 'Ash Content', spec: 'Ash content: Approved value ± 5, Subject to not exceeding 27%', ref: `Ref: Clause 5.3, IS:3400 (Part 22) of ${REF55}.`, src: 'ash', status: 'ashStatus' },
    { sno: 'd.10', param: 'Specific Gravity', spec: 'Specific gravity: Approved value ± 0.03, Subject to not exceeding 1.27', ref: `Ref: Clause 5.3, IS:3400 (Part IX) of ${REF55}.`, src: 'sg', status: 'sgStatus' },
    { sno: 'd.11', param: 'Thermogravimetric Analysis (TGA) for Rubber content', spec: 'Rubber content (by TGA): > 50% (Note: For Thermogravimetric Analysis, one sample shall be randomly selected for every 30000 rail pads or part thereof.)', ref: 'Ref: Clause 5.3, ASTM E1131-08.', src: 'tga', status: 'tgaStatus' },
    { sno: 'd.12', param: 'Inclined Repeated Load Test (Durability Test)', spec: 'Durability (Inclined repeated load): 0.5 million cycles at 300 cycles/min (L/V ratio 0.62) with vertical load 9.375 t-0.5 t and lateral load 5.81 t-0.3 t. Load deflection and thickness shall be measured before and after test. Post-test change in load deflection shall be within 10% and thickness reduction shall not exceed 1.0 mm (10 mm pads) and 0.6 mm (6 mm pads). No significant tear, crack or hole shall be observed after the test.', ref: `Ref: Clause 5.3, Test Method Appendix 'K' of ${REF55}.`, src: 'durability', status: 'durabilityStatus' },
    { sno: 'd.13', param: 'Resilience by Vertical Rebound', spec: 'Resilience (Vertical rebound): 30% (min). (Test on finished rail pad at 27 ±2°C using a 28 ±0.5 g plunger dropped from 400 ±1 mm. First three impacts for conditioning; rebound of 4th, 5th and 6th impacts recorded. Average percentage resilience reported.)', ref: 'Ref: Clause 5.3, Test Method Appendix \'L\' IS:3400 (Part-11):2021', src: 'resilience', status: 'resilienceStatus' },
    { sno: 'd.14', param: 'Ozone test', spec: 'Ozone test: No cracks (Test 10 mm wide specimen at 30% strain exposed to 50 ±5 pphm ozone at 40 ±2°C for 96 h.)', ref: 'Ref: Clause 5.3, Test Method: Appendix \'T\', IS:3400 (Part-20).', src: 'ozone', status: 'ozoneStatus' },
    { sno: 'd.15', param: 'Abrasion Test', spec: 'Abrasion (Mass loss): 180 to 220 mg (Test at 27 ±2°C on 16 ±0.2 mm diameter cylindrical test specimen using a rotating drum for 40 m abrasion distance)', ref: 'Ref: Clause 5.3, Test Method: Appendix \'S\', IS:3400 (Part-3):2021', src: 'abrasion', status: 'abrasionStatus' },
    { section: '(e) NYLONCORD TEST as per Clause 5.3.1, IRS T-55-2025' },
    { sno: 'e.1–e.6', param: 'Denier, Ends/Inch, Thickness, Load at Break, Elongation at Break, Twists/Meter', spec: 'Denier (gm/9000 mtrs): 3200 Min; No. of Ends/Inch: 24±2; Thickness: 0.75 mm Min; Load at Break: 16 kg Min; Elongation at Break: 20% Max; No. of Twists/Meter: 320 ± 15', ref: 'Test Method: IS:4910 (Part-I, II, VIII):1989, IS:1963, ASTM-D-885M', src: 'ncrCord', status: 'ncrCordStatus' },
    { section: '(f) ADHESION BETWEEN THE CORD AND RUBBER as per Clause 5.3.2 & 5.3.3 of IRS-T-55-2025' },
    { sno: 'f.1', param: 'H-Pull Test', spec: '10 kgf (Min.) — To be done during initial approval / quality audit of the firm.', ref: 'Ref. Clause 5.3.2.1, Test Method-ASTM-D-2138' },
    { sno: 'f.2', param: 'Peel Adhesion', spec: '4.0 kgf (Min.)', ref: 'Ref. Clause 5.3.2.2, Test Method-IS:3400 (Part-V):1986 (Reaffirmed 2019)', src: 'ncrAdhesion', status: 'ncrAdhesionStatus' },
    { sno: 'f.3', param: 'Breaking Load', spec: '350 kgf (Min.) (Individual value 325 kgf)', ref: 'Ref. Clause 5.3.3', src: 'ncrBreaking', status: 'ncrBreakingStatus' },
    { sno: '(g)', param: 'Marking', spec: MARKING, ref: `Ref: Clause 8.0 of ${REF55} & relevant drawing.` },
    { sno: '(h)', param: 'Packing', spec: `The pads shall be finally packed in corrugated boxes conforming to IS:7151-91, having waterproofing property and suitable for para dropping of supplies. 50 pads for 6mm or 25 pads for 10mm or part thereof for Nylon Cord Reinforced GRSP, the rail pads for one set turnout should preferably be packed suitably for easy identification. ${PACKING_COMMON}`, ref: `Ref: Clause 14.1 & 14.2 of ${REF55}.` },
    { sno: '(i)', param: 'Disposal (In Case of the Rejected pad)', spec: 'The rejected Rail pads shall be cut into pieces and made unusable.', ref: `Ref: Clause 17 of ${REF55}.` }
  ]
};

// ---------- CGRSP / GRSP ----------
const CG = {
  product: 'COMPOSITE GROOVED RUBBER SOLE PLATE',
  drawing: (callDrawing, drawingNo) => `RDSO Drg. No. ${callDrawing || (drawingNo ? `RT-${drawingNo}` : 'RT-6618 / RT-8327 / RT-8528 / RT-8747')} & IRS T-55-2025 (Revision-01)`,
  lotRule: '(For the purpose of inspection, 10,000 Nos. of Sole Plates or part thereof shall constitute a lot)',
  sampleA: { title: 'A. Sample size for Dimensional & Visual check as per Clause 11.2 of IRS T-55-2025', rows: [['Per Lot', '25']], note: 'The system of sampling shall be as per IS: 4905.' },
  scheme: [
    ['i.', 'Hardness', '05 Sole Plates', '05'],
    ['ii.', 'Tensile Strength & %elongation at break', '05 Sole Plates', '05 (before ageing) + 05 (after ageing)'],
    ['iii.', 'Relaxed Modulus at 100% elongation', '03 Sole Plates', '03 (before ageing) + 03 (after ageing)'],
    ['iv.', 'Compression set', '03 Sole Plates', '03'],
    ['v.', 'Tension set', '02 Sole Plates', '03'],
    ['vi.', 'Load- Compression Test', '03 Sole Plates', '02'],
    ['vii.', 'Electrical Resistance', '02 Sole Plates', '03'],
    ['viii.', 'Secant Stiffness Test', '02 Sole Plates', '02'],
    ['ix.', 'Adhesion Test', '02 Sole Plates', '02'],
    ['x.', 'Impact Attenuation Test', '08 Sole Plates', '02'],
    ['xi.', 'Weight Test', '01 Sole Plate per 30000', '08'],
    ['xii.', 'Thermogravimetric Analysis (TGA)', '01 Sole Plate per 100000', '01'],
    ['xiii.', 'Durability test (Inclined repeated load)', '', '01'],
    ['xiv.', 'Resilience by Vertical Rebound', '01 Sole Plate', '03'],
    ['xv.', 'Ozone test', '01 Sole Plate', '01'],
    ['xvi.', 'Abrasion test', '01 Sole Plate per 100000', '01']
  ],
  schemeNotes: [
    '1. Sampling and testing for CGRSP (6.2 mm & 10 mm) shall be carried out strictly as per Clause 11.2, Clause 11.3 and Appendix O of IRS T-55-2025.',
    '2. For Thermogravimetric Analysis (TGA), one sample shall be randomly selected for every 30000 rail pads or part thereof as specified in Appendix O of IRS T-55-2025.',
    '3. For Inclined Repeated Load Test (Durability Test), one sample shall be randomly selected for every 100000 rail pads or part thereof as specified in Appendix O of IRS T-55-2025.',
    '4. For Abrasion Test, one sample shall be randomly selected for every 100000 rail pads or part thereof as specified in Appendix O of IRS T-55-2025.'
  ],
  extraDocs: [],
  tests: [
    { sno: '(a)', param: 'Visual', spec: '(i) The rail pads shall have clean cut sides and shall be free from defects such as porosity, blow holes or the presence of any other extraneous matter. (ii) The rail pads shall have smooth surface and the grooves shall be unobstructed at the ends and along their whole length.', ref: `Ref: Clause 9.0 of ${REF55}.`, src: 'visualDim', status: 'visualResult' },
    { sno: '(b)', param: 'Dimensional', spec: 'As per Clause 4.4 of IRS T-55-2025 and relevant RDSO drawing. (i) For 6.2 mm CGRSP: Thickness of Compound "A": 3.0 mm (approx.); Compound "B": 3.5 mm (approx.); Composite GRSP: 6.2 +0.5/-0.0 mm. (ii) For 10 mm CGRSP: Compound "A": 7 ±0.5 mm; Compound "B": 3 ±0.5 mm; Composite GRSP: 10 +0.7/-0.0 mm. The Inspection gauges used for dimensional checks shall be RDSO-approved and shall conform to the respective gauge drawings.', ref: `Dimension sheet enclosed. Ref: Clause 4.4 and 16.0 of ${REF55} and relevant RDSO drawing.`, src: 'visualDim', status: 'dimensionalResult' },
    { sno: '(c)', param: 'Retest', spec: RETEST, ref: `Ref: Clause 12 of ${REF55}.` },
    { section: 'PHYSICAL PROPERTIES as per Clause 5.2 of IRS T-55-2025 — (d) The physical property tests shall be carried out on finished Composite GRSP as per the requirements specified in Clause 5.2 and relevant Appendices of IRS T-55-2025.' },
    { sno: 'd.1', param: 'Hardness', spec: 'Hardness (Shore \'A\'): Compound A / Compound B / Composite Pad as per Clause 5.2. Hardness shall be measured on the portion of the pad in which no groove exists. 05 measurements shall be taken at different places on each sole plate. Each individual hardness test value shall meet the specified acceptance requirement. The median of the 05 measurements obtained shall be considered as result.', ref: `Ref: Clause 5.2, Test Method: Appendix 'A' of ${REF55}.`, src: 'hardness', status: 'hardnessStatus' },
    { sno: 'd.2', param: 'Tensile Strength', spec: 'Tensile Strength (Kg/cm2): a) Before ageing: 6.2mm CGRSP 120 (min), 10mm CGRSP 125 (min). b) After ageing at 100±1°C for 96 +0/-2 hours: 6.2mm CGRSP 100 (min), 10mm CGRSP 110 (min). c) Retention after ageing (%): 80 (min) for both 6.2 mm & 10mm CGRSP.', ref: `Ref: Clause 5.2, Test Method: Appendix 'B' of ${REF55}.`, src: 'tensile', status: 'tensileStatus' },
    { sno: 'd.3', param: 'Elongation at break', spec: 'Elongation at break (%): a) Before ageing: 250 (min). b) After ageing at 100±1°C for 96 +0/-2 hours: 180 (min). c) Retention after ageing (%): 60 (min) — for both 6.2mm & 10mm CGRSP.', ref: `Ref: Clause 5.2, Test Method: Appendix 'B' of ${REF55}.`, src: 'elongation', status: 'elongationStatus' },
    { sno: 'd.4', param: 'Relaxed Modulus at 100% elongation', spec: 'Relaxed Modulus at 100% elongation (Kg/cm2): a) Before ageing: 25-45. b) Change after ageing at 100±1°C for 96 +0/-2 hours: +30 / -10 — for both 6.2mm & 10mm CGRSP.', ref: `Ref: Clause 5.2, Test Method: Appendix 'C' of ${REF55}.`, src: 'modulus', status: 'modulusStatus' },
    { sno: 'd.5', param: 'Compression set', spec: 'Compression set (%): 30 (max) for both 6.2mm & 10mm CGRSP. (Specimen subjected to 50% compression at 100 ±1°C for 24 +0/-2 hours, cooled for 30-35 minutes. Final thickness measured after 24 hours but not later than 48 hours.)', ref: `Ref: Clause 5.2, Test Method: Appendix 'D' of ${REF55}.`, src: 'compression', status: 'compressionStatus' },
    { sno: 'd.6', param: 'Tension set', spec: 'Tension set (%): 25 (max) for both 6.2mm & 10mm CGRSP. (Specimen stretched to 50% and kept at 100 ±1°C for 24 +0/-2 hours, cooled for 30-35 minutes. Deformed length to be measured after 24 hours but not later than 48 hours.)', ref: `Ref: Clause 5.2, Test Method: Appendix 'E' of ${REF55}.`, src: 'tension', status: 'tensionStatus' },
    { sno: 'd.7', param: 'Load-Compression Test', spec: 'Load Compression Test (mm): 6.2mm CGRSP: 0.6-0.9; 10mm CGRSP: 0.9-1.2. (Test on 200 × 130 mm specimen (area 260 cm²); where pad area <180 cm², use specially prepared 130 × 200 mm specimen. Test at 27 ±2°C and 65 ±5% RH. Deformation recorded after holding the specified load for one minute and reported as average of two dial gauge readings.)', ref: `Ref: Clause 5.2, Test Method: Appendix 'F' of ${REF55}. (On Composite CGRSP, only the horns, if any, shall be chopped off.)`, src: 'load', status: 'loadStatus' },
    { sno: 'd.8', param: 'Electrical Resistance Test', spec: 'Electrical resistance (Mega Ohms): a) Before immersion: 100 (min) b) After immersion: 100 (min). (Test on three finished Composite GRSP samples before and after 48 h immersion in distilled water. Surface cleaned with fine emery cloth. Measurement at 200-250 V after 60 s charging under ~50 kg load, before and after current reversal.)', ref: `Ref: Clause 5.2, Test Method: Appendix 'G' of ${REF55}.`, src: 'electrical', status: 'electricalStatus' },
    { sno: 'd.9', param: 'Ash Content', spec: 'Ash content: Approved value ± 5. For Compound \'A\': 27% (max); For Compound \'B\': 20% (max)', ref: `Ref: Clause 5.2, IS:3400 (Part 22) of ${REF55}.`, src: 'ash', status: 'ashStatus' },
    { sno: 'd.10', param: 'Specific Gravity', spec: 'Specific gravity: Approved value ± 0.03. For Compound \'A\': 1.27 (max); For Compound \'B\': 1.17 (max)', ref: `Ref: Clause 5.2, IS:3400 (Part IX) of ${REF55}.`, src: 'sg', status: 'sgStatus' },
    { sno: 'd.11', param: 'Secant Stiffness Test', spec: 'Secant stiffness (KN/mm): 6.2mm CGRSP: 100-240; 10mm CGRSP: 100-170. (Six pre-conditioning load cycles up to 100 kN at 50 ±10 kN/min; displacement recorded at 20 kN and 90 kN; k20-90 = 70 / (S90 - S20) kN/mm)', ref: `Ref: Clause 5.2, Test Method: Appendix 'H' of ${REF55}.`, src: 'secant', status: 'secantStatus' },
    { sno: 'd.12', param: 'Adhesion Strength Test', spec: 'Adhesion Strength Test between layers \'A\' & \'B\': 8 Kgf (min.) for both 6.2mm & 10mm CGRSP. (Test on 20 ±1 mm wide specimen; where separation is not possible, report "No separation" and the sample shall be treated as passed. Two samples per lot; each individual value shall meet the specification requirements.)', ref: `Ref: Clause 5.2, Test Method: Appendix 'J' of ${REF55}.`, src: 'adhesion', status: 'adhesionStatus' },
    { sno: 'd.13', param: 'Impact Attenuation Test**', spec: 'Impact attenuation (%): 6.2mm CGRSP: 30 (min); 10mm CGRSP: 40 (min). **Impact Attenuation test shall be conducted on both types of rail pads at RDSO during initial approval and at RDSO or firm\'s laboratory or independent laboratory during quality audit of firms by RDSO.', ref: `Ref: Clause 5.2, Test Method: Appendix 'I' of ${REF55}. (RDSO report to be reviewed & enclosed)` },
    { sno: 'd.14', param: 'Thermogravimetric Analysis (TGA) for Rubber content', spec: 'Rubber content (by TGA): > 50% (Note: one sample shall be randomly selected for every 30000 rail pads or part thereof.)', ref: 'Ref: Clause 5.2, ASTM E1131-08.', src: 'tga', status: 'tgaStatus' },
    { sno: 'd.15', param: 'Inclined Repeated Load Test (Durability Test)', spec: 'Durability (Inclined repeated load): 0.5 million cycles at 300 cycles/min (L/V ratio 0.62) with vertical load 9.375 t-0.5 t and lateral load 5.81 t-0.3 t. Post-test change in load deflection shall be within 10% and thickness reduction shall not exceed 1.0 mm (10 mm pads) and 0.6 mm (6.2 mm pads). No significant tear, crack or hole shall be observed after the test.', ref: `Ref: Clause 5.2, Test Method: Appendix 'K' of ${REF55}.`, src: 'durability', status: 'durabilityStatus' },
    { sno: 'd.16', param: 'Resilience by Vertical Rebound', spec: 'Resilience (Vertical rebound): 30% (min). (Test on finished rail pad at 27 ±2°C using a 28 ±0.5 g plunger dropped from 400 ±1 mm. Rebound of 4th, 5th and 6th impacts recorded; average percentage resilience reported.)', ref: 'Ref: Clause 5.2, Test Method: Appendix \'L\' IS:3400 (Part-11):2021', src: 'resilience', status: 'resilienceStatus' },
    { sno: 'd.17', param: 'Ozone test', spec: 'Ozone test: No cracks (Test 10 mm wide specimen at 30% strain exposed to 50 ±5 pphm ozone at 40 ±2°C for 96 h.)', ref: 'Ref: Clause 5.2, Test Method: Appendix \'T\', IS:3400 (Part-20).', src: 'ozone', status: 'ozoneStatus' },
    { sno: 'd.18', param: 'Abrasion Test', spec: 'Abrasion (Mass loss): 180 to 220 mg (Test at 27 ±2°C on 16 ±0.2 mm diameter cylindrical test specimen using a rotating drum for 40 m abrasion distance)', ref: 'Ref: Clause 5.2, Test Method: Appendix \'S\', IS:3400 (Part-3):2021', src: 'abrasion', status: 'abrasionStatus' },
    { sno: 'd.19', param: 'Weight Test', spec: 'Maximum weight of Rail pad (g): RDSO/T-6618 6.2mm CGRSP: 167; RDSO/T-8327 6.2mm CGRSP: 154; RDSO/T-8528 10mm CGRSP: 445; RDSO/T-8747 10mm CGRSP: 425', ref: 'Ref: Clause 11.3.3, Appendix \'M\' & Appendix \'N\'. Note: Weight test shall be done only for rail pads mentioned in Appendix \'M\'.', src: 'weight', status: 'weightStatus' },
    { sno: '(e)', param: 'Dynamic Properties* (applicable for compound B)', spec: 'Dynamic Properties for Composite GRSP (Test Method: ASTM-D-945): 1. Resilience at 20% deformation, min.: 80 2. Static modulus (kg/cm²) at 20% deformation: 55-65 3. Effective dynamic modulus (kg/cm²) at 20% deformation: 70-90 4. Oscillating decay, min.: 0.35. Test shall be conducted for compound B at RDSO during initial approval and / or at firm\'s premises during quality audit of firms by RDSO.', ref: `Ref: Clause 5.2.3 of ${REF55}. (RDSO report to be reviewed & enclosed)` },
    { sno: '(f)', param: 'Marking', spec: `${MARKING}. Note: For easy identification of the 'TOP' surface of pad in field, a yellow colour un-vulcanized rubber label of minimum preferable size 25mm X 10mm shall be stuck on the Compound 'A' hard layer side of Composite GRSP before vulcanization. After vulcanization, the yellow label should be distinctly visible.`, ref: `Ref: Clause 8.0 of ${REF55} & relevant drawing.` },
    { sno: '(g)', param: 'Packing', spec: `The pads shall be finally packed in corrugated boxes conforming to IS:7151-91, having waterproofing property and suitable for para dropping of supplies. ${PACKING_COMMON}`, ref: `Ref: Clause 14.1 & 14.2 of ${REF55}.` },
    { sno: '(h)', param: 'Disposal (In Case of the Rejected pad)', spec: 'The rejected Rail pads shall be cut into pieces and made unusable.', ref: `Ref: Clause 17 of ${REF55}.` }
  ]
};

// Specification / Drawing line uses the drawing raised in the call; the generic range only when the call has none
export const getRailpadItp = (ncr) => (ncr ? NCR : CG);

// ---------- Observation wording, as per "ITP_… - Data to be recorded" ----------
// Annexure per ITP row (sno) and pad family; periodic tests read "Not applicable" when not done.
const ANNEX = {
  ncr: {
    'd.1': 'Annexure-V', 'd.2': 'Annexure-V', 'd.3': 'Annexure-V', 'd.4': 'Annexure-V', 'd.5': 'Annexure-V',
    'd.6': 'Annexure-V', 'd.7': 'Annexure-V', 'd.8': 'Annexure-V', 'd.9': 'Annexure-II', 'd.10': 'Annexure-II',
    'd.11': 'Annexure-VI', 'd.12': 'Annexure-VI', 'd.13': 'Annexure-VI', 'd.14': 'Annexure-VI', 'd.15': 'Annexure-VI',
    'e.1–e.6': 'Annexure-VIII', 'f.2': 'Annexure-VII', 'f.3': 'Annexure-VII'
  },
  cg: {
    'd.1': 'Annexure-V', 'd.2': 'Annexure-V', 'd.3': 'Annexure-V', 'd.4': 'Annexure-V', 'd.5': 'Annexure-V',
    'd.6': 'Annexure-V', 'd.7': 'Annexure-V', 'd.8': 'Annexure-V', 'd.9': 'Annexure-II', 'd.10': 'Annexure-II',
    'd.11': 'Annexure-VII', 'd.12': 'Annexure-VII', 'd.13': 'Annexure-VII', 'd.14': 'Annexure-VI', 'd.15': 'Annexure-VI',
    'd.16': 'Annexure-VI', 'd.17': 'Annexure-VI', 'd.18': 'Annexure-VI', 'd.19': 'Annexure-VIII'
  }
};
const PERIODIC = { ncr: ['d.11', 'd.12', 'd.15'], cg: ['d.14', 'd.15', 'd.18'] };
// H-Pull is done at initial approval / quality audit only; disposal applies to rejected pads only
const NOT_APPLICABLE = { ncr: ['(i)'], cg: ['(h)'] };

const isFail = (status) => /not\s*ok|fail|reject/i.test(String(status || ''));
const lotList = (lots) => lots.map(l => (/^lot/i.test(l) ? l.replace(/^lot[\s-]*/i, '') : l)).join(', ');

// Retest: any saved test with marginal (double sample) values or a second sampling
const hasRetest = (tests = {}) => Object.values(tests).flat().some(rec => rec && (rec.isSecondActive === true
  || Object.entries(rec).some(([k, v]) => /^(marginal|m\d)/.test(k) && v !== null && v !== undefined && String(v).trim() !== '')));

/** Observation text of one ITP row for the call (lot-wise saved results). */
export const itpObservation = (test, data, ncr) => {
  const fam = ncr ? 'ncr' : 'cg';
  const { byLot = {}, lots = [], tests = {}, header = {} } = data;
  if (NOT_APPLICABLE[fam].includes(test.sno) || test.param.startsWith('H-Pull')) return 'Not Applicable';
  if (test.param === 'Retest') return hasRetest(tests) ? 'Reports of Retest attached' : 'Not Applicable';
  if (test.param === 'Packing') return header.sealingPattern || '';
  if (!test.src) return '';

  const done = lots.filter(l => byLot[test.src]?.[l]);
  if (!done.length) return PERIODIC[fam].includes(test.sno) ? 'Not applicable' : '';
  const failed = done.filter(l => isFail(byLot[test.src][l][test.status]));

  if (test.param === 'Visual') {
    const text = failed.length ? `Visually check and Lot no. ${lotList(failed)} not found satisfactory and Rejected`
      : 'Visually Checked and found satisfactory';
    return ncr ? text : `${text}. Annexure-III Attached`;
  }
  if (test.param === 'Dimensional') {
    const text = failed.length ? `Dimensionally check and Lot no. ${lotList(failed)} not found within limits and Rejected`
      : 'Dimensionally Checked and found within limits';
    return `${text}. ${ncr ? 'Report attached in Annexure-IV' : 'Annexure-IV Attached'}`;
  }
  const annex = ANNEX[fam][test.sno] || 'Annexure';
  return failed.length ? `Lot No. ${lotList(failed)} rejected, Report attached in ${annex}` : `Report attached in ${annex}`;
};

/** Size of lot: "Lot 1 – 5000 Nos., Lot 2 – 3000 Nos." from the lots' offered qty. */
export const itpLotSizes = (data) => (data.lots || []).map(lot => {
  const rec = Object.values(data.byLot || {}).map(m => m?.[lot]).find(r => r?.offeredQty);
  return `Lot ${lot.replace(/^lot[\s-]*/i, '')}${rec ? ` – ${rec.offeredQty} Nos.` : ''}`;
}).join(', ');
