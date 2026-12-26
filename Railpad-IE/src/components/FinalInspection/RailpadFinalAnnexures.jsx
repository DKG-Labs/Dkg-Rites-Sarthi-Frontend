import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import {
  getRailpadAnnexure, mergeAnnexureResponses, endpointOf, callNoOf
} from '../../services/railpadFinalAnnexureService';
import {
  getRailpadFinalAnnexures, resolveCgrspDrawing, isNcrgrsp, chunkLots,
  polymerRows, summaryRows, weightSamples, rowRemark, resolveThickness
} from '../../utils/railpadFinalAnnexures';
import RailpadItpSheet from './RailpadItpSheet';
import RailpadItpEditModal from './RailpadItpEditModal';
import { getRailpadItpEdits } from '../../services/railpadItpObservationService';
import './RailpadFinalAnnexures.css';

const SPEC_NO = 'IRS/T-55-2025';
// Only the call's real lots get a column (one blank column when nothing is saved yet)
const padCols = (lots) => (lots.length ? lots : [null]);
const DASH = '-';
// Visual / dimensional result: OK passes; NOT OK, rejected or fail does not
const statusOk = (v) => (String(v ?? '').trim() ? !/not\s*ok|reject|fail/i.test(String(v)) : null);
// Lot heading shown once: "Lot-1" for lot no. 1, the lot no. itself when it already says Lot
// Lot heading: the call's lot no. as is; a bare number reads "Lot-1"
const lotLabel = (lot) => (lot === null ? 'Lot' : (/^\d+$/.test(lot) ? `Lot-${lot}` : lot));

// ITP card shown before the annexures; its data comes from /railpad-annexures/itp
const ITP_ENTRY = { id: 'itp', code: 'ITP', title: 'Inspection & Test Plan', kind: 'itp' };

// Short card / report names; Annexure-VII and VIII differ between NCRGRSP and CGRSP
const shortName = (annexure, ncr) => ({
  itp: 'Inspection & Test Plan',
  'polymer-content': 'Polymer Content',
  composition: 'Polymer ID, Specific Gravity & Ash',
  visual: 'Visual Check',
  dimension: 'Dimension Check',
  hardness: 'Physical Properties',
  resilience: 'Resilience & Periodic Tests',
  adhesion: ncr ? 'Adhesion & Breaking Load' : 'Adhesion & Secant Stiffness',
  'nylon-cord': 'Nylon Cord Test',
  weight: 'Weight Check'
}[annexure.id] || annexure.title);

// RITES logo header, same layout as the ERC AnnexureHeader
// Header as in the RITES Rail Pad formats: INSPECTION & TEST PLAN · Rail Pad-Final · sheet name · product (thickness of the call)
const padProduct = (ncr, thickness) => {
  if (ncr) {
    if (thickness === '10') return '10 mm thick Nylon Cord Reinforced GRSP';
    if (thickness === '6') return '6mm thick Nylon Cord Reinforced GRSP';
    return '6mm thick Nylon Cord Reinforced GRSP & 10 mm thick Nylon Cord Reinforced GRSP';
  }
  if (thickness === '10') return '10 mm thick Composite GRSP';
  if (thickness === '6') return '6.2mm thick Composite GRSP';
  return '6.2mm thick Composite GRSP & 10 mm thick Composite GRSP';
};

const RitesHeader = ({ ncr, thickness, pageNo, sheetName }) => (
  <table className="rpa-rites">
    <tbody>
      <tr>
        <td className="rpa-rites-logo">
          <img src="/login-assets/riteslogo.png" alt="RITES" />
          <div className="rpa-rites-hi">राइट्स लिमिटेड</div>
          <div className="rpa-rites-hi-sub">(गुणवत्ता आश्वासन प्रभाग)</div>
          <div className="rpa-rites-en">RITES LTD (QA DIVISION)</div>
        </td>
        <td className="rpa-rites-center">
          <div className="rpa-rites-title">निरीक्षण एवं जाँच योजना INSPECTION &amp; TEST PLAN</div>
          <div className="rpa-rites-stage">Rail Pad-Final</div>
          {sheetName && <div className="rpa-rites-sheet">{sheetName}</div>}
          <div className="rpa-rites-product">{padProduct(ncr, thickness)}</div>
        </td>
        <td className="rpa-rites-info">
          <div>DOC. NO: QA/WR/MECH</div>
          <div>ISSUE NO:</div>
          <div>PAGE NO: {pageNo}</div>
          <div>EFFECTIVE DATE:</div>
          <div>APPROVED BY: GM(I)/WR</div>
        </td>
      </tr>
    </tbody>
  </table>
);

const PageHeader = ({ header, annexure }) => (
  <>
    <div className="rpa-meta">
      <span>IC No- <b>{header.icNo}</b></span>
      <span>Date- <b>{header.date}</b></span>
      <span>Book No- <b>{header.bookNo}</b></span>
      <span>Set No- <b>{header.setNo}</b></span>
    </div>
    <div className="rpa-report">Final Inspection Report</div>
    <div className="rpa-title-row">
      <div className="rpa-title">{annexure.title}</div>
      <div className="rpa-code">
        <div>{annexure.code}</div>
        <div>{SPEC_NO}</div>
      </div>
    </div>
  </>
);

const LotHead = ({ lots, first, remark = true }) => (
  <thead>
    <tr>
      {first.map(h => <th key={h} rowSpan={2}>{h}</th>)}
      <th colSpan={padCols(lots).length}>Observation</th>
      {remark && <th rowSpan={2}>Remark</th>}
    </tr>
    <tr>{padCols(lots).map((l, i) => <th key={i}>{lotLabel(l)}</th>)}</tr>
  </thead>
);

// Test-wise matrix: one row group per test, one row per sample, one column per lot
// One sample row: lot values ('-' when empty) and the Accepted / Not Accepted remark from the row's limit.
// The first row of each test carries class rpa-gs so the PDF never splits a test across pages.
const MatrixRow = ({ row, i, lots, byLot }) => {
  const values = padCols(lots).map(lot => {
    const rec = lot && row.src ? byLot[row.src]?.[lot] : null;
    return rec && row.value ? row.value(rec, i) : '';
  });
  return (
    <tr className={i === 0 ? 'rpa-gs' : undefined}>
      {i === 0 && <td rowSpan={row.count} className="rpa-c">{row.sr || ''}</td>}
      {i === 0 && <td rowSpan={row.count}>{row.test}</td>}
      {i === 0 && <td rowSpan={row.count} className="rpa-spec">{row.spec}</td>}
      <td className="rpa-c">{row.labels ? row.labels[i] : i + 1}</td>
      {values.map((v, li) => <td key={li} className="rpa-c">{v === '' ? DASH : v}</td>)}
      <td className="rpa-c">{rowRemark(row.ok, values)}</td>
    </tr>
  );
};

const MatrixTable = ({ annexure, lots, byLot }) => (
  <table className="rpa-table">
    <LotHead lots={lots} first={['Sr No', 'Test', 'Specified Value', 'Sr No']} />
    <tbody>
      {annexure.rows.map((row, ri) => Array.from({ length: row.count }, (_, i) => (
        <MatrixRow key={`${ri}-${i}`} row={row} i={i} lots={lots} byLot={byLot} />
      )))}
    </tbody>
  </table>
);

const SummaryTable = ({ annexure, lots, byLot }) => {
  const rows = summaryRows(annexure.source);
  // Every filled row carries the lot result's remark; rows with no value (e.g. no reason) show '-'
  const resultValue = rows.find(([label]) => label === 'Result')[1];
  const resultRemark = rowRemark(statusOk, padCols(lots).map(lot => (lot ? resultValue(byLot.visualDim?.[lot]) : '')));
  return (
    <table className="rpa-table">
      <LotHead lots={lots} first={['Sr No', 'Test', 'Specified Value', 'Check']} />
      <tbody>
        {rows.map(([label, value], i) => (
          <tr key={label} className={i === 0 ? 'rpa-gs' : undefined}>
            {i === 0 && <td rowSpan={rows.length} className="rpa-c">1</td>}
            {i === 0 && <td rowSpan={rows.length}>{annexure.title.replace('Test Result- ', '')}</td>}
            {i === 0 && <td rowSpan={rows.length} className="rpa-spec">{annexure.spec}</td>}
            <td>{label}</td>
            {padCols(lots).map((lot, li) => <td key={li} className="rpa-c">{(lot && value(byLot.visualDim?.[lot])) || DASH}</td>)}
            <td className="rpa-c">{padCols(lots).some(lot => lot && value(byLot.visualDim?.[lot])) ? resultRemark : DASH}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

// CGRSP drawing-wise dimension sheet: parameters of the drawing, lot result from the dimensional check
const DrawingTable = ({ annexure, lots, byLot }) => (
  <table className="rpa-table">
    <thead>
      <tr>
        <th rowSpan={2}>Test</th>
        <th colSpan={3}>Specified Value ({annexure.drawing.title})</th>
        <th colSpan={padCols(lots).length}>Observation</th>
        <th rowSpan={2}>Remark</th>
      </tr>
      <tr>
        <th>Parameter</th><th>Specified Dimensions</th><th>Gauge Drg (G)</th>
        {padCols(lots).map((l, i) => <th key={i}>{lotLabel(l)}</th>)}
      </tr>
    </thead>
    <tbody>
      {annexure.params.map(([param, dim], i) => (
        <tr key={param}>
          {i === 0 && <td rowSpan={annexure.params.length}>Dimension Check</td>}
          <td>{param}</td>
          <td className="rpa-c">{dim}</td>
          <td className="rpa-c">{i + 1}</td>
          {padCols(lots).map((lot, li) => <td key={li} className="rpa-c">{(lot && byLot.visualDim?.[lot]?.dimensionalResult) || DASH}</td>)}
          {i === 0 && (
            <td rowSpan={annexure.params.length} className="rpa-spec">
              Dimensions were checked using RDSO-approved Go-No Go gauges and found within the specified tolerances.
            </td>
          )}
        </tr>
      ))}
    </tbody>
  </table>
);

const WeightTable = ({ annexure, lots, byLot }) => {
  const samples = padCols(lots).map(lot => (lot ? weightSamples(byLot.weight?.[lot]) : []));
  const count = Math.max(1, ...samples.map(s => s.length));
  return (
    <table className="rpa-table">
      <LotHead lots={lots} first={['Sr No', 'Test', 'Specified Value', 'Sr No']} />
      <tbody>
        {Array.from({ length: count }, (_, i) => (
          <tr key={i} className={i === 0 ? 'rpa-gs' : undefined}>
            {i === 0 && <td rowSpan={count} className="rpa-c">1</td>}
            {i === 0 && <td rowSpan={count}>Weight Check</td>}
            {i === 0 && <td rowSpan={count} className="rpa-spec">{annexure.spec}</td>}
            <td className="rpa-c">{i + 1}</td>
            {samples.map((s, li) => <td key={li} className="rpa-c">{s[i] || DASH}</td>)}
            <td className="rpa-c">{rowRemark(annexure.ok, samples.map(s => s[i] || ''))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

const PolymerTable = ({ tga, lotNames }) => {
  const rows = polymerRows(tga);
  return (
    <table className="rpa-table rpa-narrow">
      <thead><tr><th>Sample No</th><th>Lot No</th><th>Specified Value</th><th>Observed Value</th><th>Results</th></tr></thead>
      <tbody>
        {(rows.length ? rows : [{ sr: '01' }, { sr: '02' }, { sr: '03' }]).map((r, i) => (
          <tr key={i}>
            <td className="rpa-c">{r.sr}</td>
            <td className="rpa-c">{(lotNames?.[r.lotNo] || r.lotNo) || DASH}</td>
            {i === 0 && <td rowSpan={Math.max(rows.length, 3)} className="rpa-c">&gt;50%</td>}
            <td className="rpa-c">{r.value ? `${r.value}%` : DASH}</td>
            <td className="rpa-c">{r.result ? (r.result === 'OK' ? 'Accepted' : 'Not Accepted') : DASH}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

const AnnexureBody = ({ annexure, lots, data }) => {
  switch (annexure.kind) {
    case 'polymer': return <PolymerTable tga={data.tests.tga} lotNames={data.lotNames} />;
    case 'summary': return <SummaryTable annexure={annexure} lots={lots} byLot={data.byLot} />;
    case 'drawing': return <DrawingTable annexure={annexure} lots={lots} byLot={data.byLot} />;
    case 'weight': return <WeightTable annexure={annexure} lots={lots} byLot={data.byLot} />;
    default: return <MatrixTable annexure={annexure} lots={lots} byLot={data.byLot} />;
  }
};

/**
 * Rail Pad sheets (ITP and/or Annexures I–VIII) for a call's merged annexure data: RITES header, one page per
 * 5 lots, footer. Used on the Annexure page and, off-screen, by the case letter.
 */
export const RailpadSheets = ({ data, annexures, edits = {} }) => {
  const ncr = isNcrgrsp(data.padType);
  const drawingNo = resolveCgrspDrawing(data.drawingNo, data.padType, data.header.description);
  const thickness = resolveThickness(drawingNo, data.padType, data.drawingNo, data.header.description);
  const lotPages = chunkLots(data.lots);
  const pageList = annexures.flatMap(annexure => (['polymer', 'itp'].includes(annexure.kind) ? [[]] : lotPages)
    .map((lots, pi) => ({ annexure, lots, pi })));
  return pageList.map(({ annexure, lots, pi }, idx) => (
    <div className={annexure.kind === 'itp' ? 'rpa-page portrait' : 'rpa-page'} key={`${annexure.id}-${pi}`}>
      {annexure.kind === 'itp' ? (
        <RailpadItpSheet data={data} ncr={ncr} drawingNo={drawingNo} edits={edits}
          logoHeader={<RitesHeader ncr={ncr} thickness={thickness} pageNo={`${idx + 1} of ${pageList.length}`} />} />
      ) : (
        <>
          <RitesHeader ncr={ncr} thickness={thickness} sheetName={shortName(annexure, ncr)} pageNo={`${idx + 1} of ${pageList.length}`} />
          <PageHeader header={data.header} annexure={annexure} />
          <div className="rpa-scroll"><AnnexureBody annexure={annexure} lots={lots} data={data} /></div>
          {annexure.note && <div className="rpa-note">{annexure.note}</div>}
        </>
      )}
      <div className="rpa-sheet-footer">
        <span>This report is SARTHI System Generated Report</span>
        <span>{data.header.ieName}</span>
      </div>
    </div>
  ));
};

/** Annexure list of a call: ITP first (like ERC), then Annexure-I … VIII for its pad type, drawing and thickness. */
export const railpadAnnexureList = (data) => {
  const drawingNo = resolveCgrspDrawing(data.drawingNo, data.padType, data.header.description);
  return [ITP_ENTRY, ...getRailpadFinalAnnexures(data.padType, drawingNo,
    resolveThickness(drawingNo, data.padType, data.drawingNo, data.header.description))];
};

/**
 * Captures rendered Rail Pad sheets (.rpa-page) into one A4 PDF: full width, long sheets continued on the next
 * page between tests/rows, page border and footer (system note + IE name) on every page.
 * Shared by Export PDF / Download Annexures and the case letter (ITP, Annexures I–VIII).
 */
export const sheetsToPdf = async (pages, ieName) => {
  // Portrait sheets (Annexure-I) go on portrait A4 pages, the rest landscape
  const orientationOf = (el) => (el.classList.contains('portrait') ? 'portrait' : 'landscape');
  const pdf = new jsPDF({ orientation: orientationOf(pages[0]), unit: 'mm', format: 'a4', compress: true });
  const margin = 8;
  for (let i = 0; i < pages.length; i++) {
    // Capture the fixed-size sheet with the scroll wrapper opened, so mobile users get the full table
    let marks = { width: 0, groups: [], rows: [], tableX: null }; // filled from the cloned sheet in onclone
    const canvas = await html2canvas(pages[i], {
      scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false, windowWidth: 1200,
      onclone: (doc, clonedSheet) => {
        doc.querySelectorAll('.rpa-scroll').forEach(s => { s.style.overflow = 'visible'; });
        // Footer is printed on every PDF page below instead of once at the sheet end
        doc.querySelectorAll('.rpa-sheet-footer').forEach(f => { f.style.display = 'none'; });
        // Measure break points on the copy that is drawn, so cuts match the image exactly
        const sheet = clonedSheet || doc.querySelectorAll('.rpa-page')[i];
        const box = sheet.getBoundingClientRect();
        const rel = (y) => y - box.top;
        const tableBox = sheet.querySelector('.rpa-table')?.getBoundingClientRect();
        marks = {
          width: sheet.offsetWidth,
          groups: [...sheet.querySelectorAll('tr.rpa-gs')].map(el => rel(el.getBoundingClientRect().top))
            .concat([...sheet.querySelectorAll('table, .rpa-note')].map(el => rel(el.getBoundingClientRect().bottom))),
          rows: [...sheet.querySelectorAll('tr, .rpi-item, .rpi-doc, .rpi-note, .rpi-sub, .rpi-case, .rpa-rites')].map(el => rel(el.getBoundingClientRect().bottom)),
          tableX: tableBox ? [tableBox.left - box.left, tableBox.right - box.left] : null
        };
      }
    });
    const orientation = orientationOf(pages[i]);
    if (i > 0) pdf.addPage('a4', orientation);
    const pw = pdf.internal.pageSize.getWidth();
    const ph = pdf.internal.pageSize.getHeight();
    const w = pw - margin * 2;
    // Full page width; a sheet taller than one A4 page continues on the next page, cut between table rows
    const pxPerMm = canvas.width / w;
    const pageHeightPx = Math.floor((ph - margin * 2 - 13) * pxPerMm); // 13mm kept for the footer lines
    const scale = canvas.width / (marks.width || pages[i].offsetWidth);
    const toPx = (y) => Math.round(y * scale);
    // Preferred breaks: just above each test's first row, so a test is never split across pages
    const groupBreaks = marks.groups.map(toPx);
    const rowEnds = marks.rows.map(toPx);
    const tableX = marks.tableX && marks.tableX.map(x => x * scale);
    for (let top = 0, part = 0; top < canvas.height; part++) {
      const limit = top + pageHeightPx;
      const groupFits = groupBreaks.filter(b => b > top && b <= limit);
      const rowFits = rowEnds.filter(b => b > top && b <= limit); // a test taller than a page breaks between rows
      // Keep a test together only when that still fills most of the page (≥ 60%); otherwise
      // (e.g. ITP text sections, small tables) fill the page and break between rows — no half-empty pages
      const bestGroup = groupFits.length ? Math.max(...groupFits) : 0;
      const bestAny = Math.max(bestGroup, ...rowFits, 0);
      const end = limit >= canvas.height ? canvas.height
        : bestGroup >= top + pageHeightPx * 0.6 ? bestGroup : (bestAny > top ? bestAny : limit);
      const slice = document.createElement('canvas');
      slice.width = canvas.width;
      slice.height = end - top;
      slice.getContext('2d').drawImage(canvas, 0, top, canvas.width, end - top, 0, 0, canvas.width, end - top);
      if (part > 0) pdf.addPage('a4', orientation);
      const sliceMm = (end - top) / pxPerMm;
      pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, w, sliceMm, undefined, 'FAST');
      pdf.setDrawColor(0);
      pdf.setLineWidth(0.4);
      pdf.rect(margin / 2, margin / 2, pw - margin, ph - margin); // page border
      // Footer: bold italic, a little above the border; IE name slightly higher than the left note
      pdf.setFont('helvetica', 'bolditalic');
      pdf.setFontSize(8);
      pdf.setTextColor(0, 0, 0);
      pdf.text('This report is SARTHI System Generated Report', margin, ph - margin - 5);
      if (ieName) pdf.text(String(ieName), pw - margin, ph - margin - 8, { align: 'right' });
      if (end < canvas.height && tableX) {
        // Table continues on the next page: close it with a bottom line here
        pdf.line(margin + tableX[0] / pxPerMm, margin + sliceMm, margin + tableX[1] / pxPerMm, margin + sliceMm);
      }
      top = end;
    }
  }
  return pdf;
};

export const RailpadFinalAnnexuresModal = ({ isOpen, onClose, call, onNotify = () => {} }) => {
  const [loaded, setLoaded] = useState({}); // endpoint → response
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState('polymer-content');
  const [exporting, setExporting] = useState(false);
  const [view, setView] = useState('list'); // 'list' (annexure cards) | 'report' (one annexure)
  const [pendingDownload, setPendingDownload] = useState(false);
  const [itpEdits, setItpEdits] = useState({}); // IE-edited ITP observations (S.No. → text)
  const [showItpEdit, setShowItpEdit] = useState(false);

  // Edited ITP observations of the call (own Rail Pad table); reloaded after each save
  const loadItpEdits = useCallback(() => {
    const callNo = callNoOf(call);
    if (callNo) getRailpadItpEdits(callNo).then(setItpEdits);
  }, [call]);
  useEffect(() => {
    if (isOpen) loadItpEdits();
  }, [isOpen, loadItpEdits]);
  const pagesRef = useRef(null);
  const loadedRef = useRef({});

  useEffect(() => {
    if (!isOpen) return;
    loadedRef.current = {};
    setLoaded({});
    setActive('polymer-content');
    setView('list');
    setPendingDownload(false);
  }, [isOpen, call]);

  // Load only the endpoints the visible tab needs (one per annexure, all eight for "All")
  useEffect(() => {
    if (!isOpen || !call) return undefined;
    // The ITP response carries every test, so "All" needs only it and covers every annexure once loaded
    const endpoint = active === 'all' ? 'itp' : endpointOf(active);
    const needed = loadedRef.current.itp || loadedRef.current[endpoint] ? [] : [endpoint];
    if (!needed.length) return undefined;
    let alive = true;
    setLoading(true);
    Promise.all(needed.map(e => getRailpadAnnexure(e, call).then(r => [e, r])))
      .then(pairs => {
        if (!alive) return;
        loadedRef.current = { ...loadedRef.current, ...Object.fromEntries(pairs) };
        setLoaded(loadedRef.current);
      })
      .catch(() => {
        if (!alive) return;
        setPendingDownload(false);
        onNotify('Could not load annexure data for this call.', 'error');
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, call, active]);

  const data = useMemo(() => {
    const merged = mergeAnnexureResponses(Object.values(loaded));
    if (!merged) return null;
    const ieName = merged.header.ieName || call?.ieName || call?.assignedIeName || call?.assignedToUserName || '';
    return { ...merged, callNo: merged.callNo || callNoOf(call), header: { ...merged.header, ieName } };
  }, [loaded, call]);

  // ITP card first (like ERC), then Annexure-I … VIII for the call's pad type, drawing and thickness
  const annexures = useMemo(() => (data ? railpadAnnexureList(data) : []), [data]);
  const activeReady = active === 'all'
    ? Boolean(loaded.itp)
    : Boolean(loaded.itp || loaded[endpointOf(active)]);
  const shown = active === 'all' ? annexures : annexures.filter(a => a.id === active);

  const handleExport = async () => {
    const pages = pagesRef.current?.querySelectorAll('.rpa-page');
    if (!pages?.length) return;
    setExporting(true);
    try {
      const pdf = await sheetsToPdf(pages, data?.header.ieName);
      const name = active === 'all' ? 'Annexures' : (active === 'itp' ? 'Inspection & Test Plan' : (annexures.find(a => a.id === active)?.code || 'Annexure'));
      pdf.save(`${name} of ${data?.callNo || 'call'}.pdf`);
      onNotify('Annexure PDF downloaded.', 'success');
    } catch (e) {
      onNotify('Could not create the annexure PDF.', 'error');
    } finally {
      setExporting(false);
    }
  };

  // "Download Annexures": once all eight are loaded and rendered off-screen, export them in one PDF
  useEffect(() => {
    if (!pendingDownload || !activeReady || loading) return;
    const timer = setTimeout(async () => {
      await handleExport();
      setPendingDownload(false);
      setActive('polymer-content');
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingDownload, activeReady, loading]);

  if (!isOpen) return null;

  const ncr = data ? isNcrgrsp(data.padType) : true;
  const pages = !loading && data && activeReady && (
    <div className={view === 'list' ? 'rpa-pages rpa-offscreen' : 'rpa-pages'} ref={pagesRef}>
      <RailpadSheets data={data} annexures={shown} edits={itpEdits} />
    </div>
  );
  const skeleton = <div className="rpa-skeleton">{[0, 1, 2, 3].map(i => <div key={i} className="rpa-skel-line" />)}</div>;
  const current = annexures.find(a => a.id === active);

  // Report view (like the ERC annexure view): Back to Reports · badge + title · Export PDF
  if (view === 'report') {
    return (
      <div className="rpa-screen" role="dialog" aria-label={current?.title || 'Annexure'}>
        <div className="rpa-view-header">
          <button type="button" className="rpa-btn" onClick={() => { setView('list'); setActive('polymer-content'); }}>← Back to Reports</button>
          <div className="rpa-view-title">
            <span className="rpa-badge">{current?.code}</span>
            <h2>{current ? shortName(current, ncr) : ''}</h2>
          </div>
          <div className="rpa-view-actions">
            {active === 'itp' && (
              <button type="button" className="rpa-btn" onClick={() => setShowItpEdit(true)} disabled={!activeReady || loading}>
                Edit Observations
              </button>
            )}
            <button type="button" className="rpa-btn rpa-btn-primary" onClick={handleExport} disabled={!activeReady || exporting || loading}>
              {exporting ? 'Generating…' : 'Export PDF'}
            </button>
          </div>
        </div>
        <RailpadItpEditModal
          open={showItpEdit}
          data={data}
          ncr={ncr}
          edits={itpEdits}
          onClose={() => setShowItpEdit(false)}
          onNotify={onNotify}
          onSaved={() => { setShowItpEdit(false); loadItpEdits(); }}
        />
        {loading && skeleton}
        {!loading && data && data.lots.length === 0 && <div className="rpa-empty">No final inspection results are saved for this call yet.</div>}
        {pages}
      </div>
    );
  }

  // List view (like the ERC Annexures page): header, call info bar, one card per annexure
  return (
    <div className="rpa-screen" role="dialog" aria-label="Rail Pad final annexures">
      <div className="rpa-list-header">
        <div className="rpa-list-top">
          <h1>Annexures</h1>
          <div className="rpa-view-actions">
            <button type="button" className="rpa-btn rpa-btn-primary" onClick={() => { setPendingDownload(true); setActive('all'); }}
              disabled={!data || exporting || pendingDownload}>
              {exporting || pendingDownload ? 'Preparing…' : 'Download Annexures'}
            </button>
            <button type="button" className="rpa-btn" onClick={onClose}>← Back to IC &amp; Annexures</button>
          </div>
        </div>
        <div className="rpa-info-bar">
          <div className="rpa-info-card"><span>VENDOR NAME</span><b>{call?.vendorName || call?.vendor_name || 'N/A'}</b></div>
          <div className="rpa-info-card"><span>CALL NO</span><b className="rpa-hl">{data?.callNo || callNoOf(call)}</b></div>
          <div className="rpa-info-card"><span>IC DATE</span><b>{data?.header.date || 'N/A'}</b></div>
          <div className="rpa-info-card"><span>PRODUCT TYPE</span><b>{data ? (data.padType || (isNcrgrsp(data.padType) ? 'NCRGRSP' : 'CGRSP / GRSP')) : '…'}</b></div>
        </div>
      </div>
      {!data && loading && skeleton}
      {data && (
        <div className="rpa-grid">
          {annexures.map(a => (
            <button type="button" key={a.id} className="rpa-card" onClick={() => { setActive(a.id); setView('report'); }}>
              <span className="rpa-card-icon" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" />
                  <line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" />
                </svg>
              </span>
              <span className="rpa-card-title">{shortName(a, ncr)}</span>
              <span className="rpa-card-code">{a.code}</span>
              <span className="rpa-card-btn">View Report</span>
            </button>
          ))}
        </div>
      )}
      {pages}
    </div>
  );
};

export default RailpadFinalAnnexuresModal;
