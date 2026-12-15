/*
 * Rail Pad final inspection – Excel template for one lot, pre-filled with what the lot's tabs show now
 * (saved values + typed-but-unsaved draft). Empty fields stay empty cells.
 */
import ExcelJS from 'exceljs';
import { buildLayout, columnStarts, getAt, TEMPLATE_VERSION } from './templateLayout';

const META_SHEET = '_meta';
const HEADER_ROWS = 7;          // locked lot header at the top of every sheet
const INPUT_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFBEA' } };
const FIXED_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
const HEAD_FILL ={ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F1FB' } };
const TITLE_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD6E6F7' } };
const THIN = { style: 'thin', color: { argb: 'FFB8C4D2' } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };

/** Cell value: numbers as numbers (so Excel shows them right), everything else as text, empty as empty. */
const toCellValue = (v) => {
  if (v === undefined || v === null || String(v).trim() === '') return null;
  const s = String(v).trim();
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : s;
};

/** Lot identity written into the header and the hidden meta sheet; the upload checks it. */
export const lotIdentity = ({ callNo, lotNo, railpadType, specVersion, lotSize }) => ({
  callNo: String(callNo || ''),
  lotNo: String(lotNo || ''),
  railpadType: String(railpadType || ''),
  specVersion: String(specVersion || ''),
  lotSize: String(lotSize || ''),
  version: TEMPLATE_VERSION,
});

const writeHeader = (ws, id, sheetName) => {
  ws.getCell('A1').value = `Rail Pad Final Inspection – ${sheetName}`;
  ws.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FF1F3A5F' } };
  [
    ['Call No', id.callNo],
    ['Lot No', id.lotNo],
    ['Rail Pad Type', id.railpadType],
    ['Specification', id.specVersion],
    ['Lot Size', id.lotSize],
  ].forEach(([k, v], i) => {
    const r = ws.getRow(i + 2);
    r.getCell(1).value = k;
    r.getCell(1).font = { bold: true, color: { argb: 'FF475569' } };
    r.getCell(2).value = v;
    r.getCell(2).font = { bold: true };
  });
  ws.getCell(`A${HEADER_ROWS}`).value = 'Fill only the yellow cells. A cell left empty becomes empty on screen after upload.';
  ws.getCell(`A${HEADER_ROWS}`).font = { italic: true, color: { argb: 'FF64748B' } };
};

const writeTable = (ws, table, startRow, draft) => {
  let r = startRow;
  const starts = columnStarts(table);
  const spans = table.columns.map((_, i) => table.spans?.[i] || 1);
  const width = starts[starts.length - 1] + spans[spans.length - 1] - 1;
  const mergeAcross = (row, i) => { if (spans[i] > 1) ws.mergeCells(row, starts[i], row, starts[i] + spans[i] - 1); };

  if (!table.noTitle) {
    const title = ws.getRow(r);
    title.getCell(1).value = table.unit ? `${table.title} (${table.unit})` : table.title;
    title.getCell(1).font = { bold: true, color: { argb: 'FF1F3A5F' } };
    for (let c = 1; c <= width; c++) title.getCell(c).fill = TITLE_FILL;
    r++;
  }

  const head = ws.getRow(r);
  head.getCell(1).value = table.head || 'Sample';
  table.columns.forEach((h, i) => { head.getCell(starts[i]).value = h; });
  for (let c = 1; c <= width; c++) {
    const cell = head.getCell(c);
    cell.font = { bold: true, color: { argb: 'FF334155' } };
    cell.fill = HEAD_FILL;
    cell.border = BORDER;
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  }
  table.columns.forEach((_, i) => mergeAcross(r, i));
  r++;

  table.rows.forEach(row => {
    const xr = ws.getRow(r);
    xr.getCell(1).value = row.label;
    xr.getCell(1).font = { bold: true, color: { argb: 'FF475569' } };
    xr.getCell(1).border = BORDER;
    row.cells.forEach((b, i) => {
      const cell = xr.getCell(starts[i]);
      cell.border = BORDER;
      if (!b) { cell.fill = FIXED_FILL; return; }      // no such sample for this row: grey, locked, not read back
      cell.value = toCellValue(getAt(draft, b.path));
      cell.fill = INPUT_FILL;
      cell.alignment = { horizontal: b.kind === 'text' ? 'left' : 'center' };
      if (b.fixed) {                     // fixed on screen: locked, grey, not read back
        cell.fill = FIXED_FILL;
        cell.font = { color: { argb: 'FF64748B' } };
      } else {
        cell.protection = { locked: false };
        if (b.kind === 'num') {
          cell.dataValidation = {
            // wide range: resistance readings in mega-ohms can be very large (e.g. 4E+34)
            type: 'decimal', operator: 'between', allowBlank: true, formulae: [-1e300, 1e300],
            showErrorMessage: true, errorTitle: 'Number required', error: 'Enter a number, or leave the cell empty.',
          };
        } else if (b.kind === 'nums') {
          cell.numFmt = '@';             // text cell, so Excel keeps "65,66,67" as typed (no thousands separator)
          if (cell.value != null) cell.value = String(cell.value);
        } else if (b.kind === 'date') {
          cell.numFmt = 'yyyy-mm-dd';
        }
      }
      mergeAcross(r, i);
    });
    r++;
  });

  // a continuation band (weight samples 17–32) follows directly; otherwise a blank row between tables
  return table.joinNext ? r : r + 1;
};

/**
 * Build the template workbook for one lot.
 * @returns {Promise<{ blob: Blob, fileName: string }>}
 */
export const buildLotTemplate = async ({ identity, draft, isNCRGRSP, isT55_2023 }) => {
  const layout = buildLayout({
    isNCRGRSP, isT55_2023,
    weightN1: draft?.weightData?.n1 || (draft?.weightData?.samples1 || []).length,
    weightN2: draft?.weightData?.n2 || (draft?.weightData?.samples2 || []).length,
  });

  const wb = new ExcelJS.Workbook();
  wb.creator = 'SARTHI';
  wb.created = new Date();

  layout.forEach(sheet => {
    const ws = wb.addWorksheet(sheet.name, { views: [{ state: 'frozen', xSplit: 1, ySplit: HEADER_ROWS }] });
    writeHeader(ws, identity, sheet.name);
    let row = HEADER_ROWS + 2;
    sheet.tables.forEach(t => { row = writeTable(ws, t, row, draft); });
    ws.getColumn(1).width = 26;
    for (let c = 2; c <= 17; c++) ws.getColumn(c).width = sheet.colWidth || 10.5;
    // Only the yellow input cells can be edited
    ws.protect('', { selectLockedCells: true, selectUnlockedCells: true, formatColumns: true });
  });

  const meta = wb.addWorksheet(META_SHEET, { state: 'veryHidden' });
  meta.getCell('A1').value = JSON.stringify(identity);

  const buffer = await wb.xlsx.writeBuffer();
  const safe = (s) => String(s || '').replace(/[^A-Za-z0-9-]+/g, '_');
  return {
    blob: new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    fileName: `RailPad_${safe(identity.callNo)}_Lot_${safe(identity.lotNo)}_${safe(identity.railpadType)}.xlsx`,
  };
};

export { META_SHEET, HEADER_ROWS };
