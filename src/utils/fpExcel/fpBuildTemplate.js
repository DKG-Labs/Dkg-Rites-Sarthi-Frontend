/*
 * ERC Final Inspection – Excel template for one lot, pre-filled with the lot's current values
 * (saved + typed-but-unsaved drafts). Empty fields stay empty cells.
 */
import ExcelJS from 'exceljs';
import { buildFpLayout, columnStarts, getAt, FP_TEMPLATE_TYPE, FP_TEMPLATE_VERSION } from './fpTemplateLayout';

export const FP_META_SHEET = '_meta';
export const FP_HEADER_ROWS = 7;

const INPUT_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFBEA' } };
const BLANK_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
const HEAD_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F1FB' } };
const TITLE_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD6E6F7' } };
const THIN = { style: 'thin', color: { argb: 'FFB8C4D2' } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };

const toCellValue = (v) => {
  if (v === undefined || v === null || String(v).trim() === '') return null;
  const s = String(v).trim();
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : s;
};

const writeHeader = (ws, id, sheetName) => {
  ws.getCell('A1').value = `ERC Final Inspection – ${sheetName}`;
  ws.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FF1F3A5F' } };
  [['Call No', id.callNo], ['Lot No', id.lotNo], ['Heat No', id.heatNo], ['ERC Type', id.ercType], ['Lot Size', id.lotSize]]
    .forEach(([k, v], i) => {
      const r = ws.getRow(i + 2);
      r.getCell(1).value = k;
      r.getCell(1).font = { bold: true, color: { argb: 'FF475569' } };
      r.getCell(2).value = v || '';
      r.getCell(2).font = { bold: true };
    });
  ws.getCell(`A${FP_HEADER_ROWS}`).value = 'Fill only the yellow cells. A cell left empty becomes empty on screen after upload.';
  ws.getCell(`A${FP_HEADER_ROWS}`).font = { italic: true, color: { argb: 'FF64748B' } };
};

const writeTable = (ws, table, startRow, lot) => {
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
  head.getCell(1).value = table.head;
  table.columns.forEach((h, i) => { head.getCell(starts[i]).value = h; });
  for (let c = 1; c <= width; c++) {
    const hc = head.getCell(c);
    hc.font = { bold: true, color: { argb: 'FF334155' } };
    hc.fill = HEAD_FILL;
    hc.border = BORDER;
    hc.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  }
  table.columns.forEach((_, i) => mergeAcross(r, i));
  r++;

  table.rows.forEach(row => {
    const xr = ws.getRow(r);
    xr.getCell(1).value = row.label;
    xr.getCell(1).font = { bold: true, color: { argb: 'FF475569' } };
    xr.getCell(1).border = BORDER;
    row.cells.forEach((b, i) => {
      const c = xr.getCell(starts[i]);
      c.border = BORDER;
      if (!b) { c.fill = BLANK_FILL; return; }   // no such sample for this row: grey, locked, not read back
      c.value = toCellValue(getAt(lot, b.path));
      c.fill = INPUT_FILL;
      c.alignment = { horizontal: b.kind === 'num' ? 'center' : 'left' };
      c.protection = { locked: false };
      if (b.kind === 'num') {
        c.dataValidation = {
          type: 'decimal', operator: 'between', allowBlank: true, formulae: [-1e300, 1e300],
          showErrorMessage: true, errorTitle: 'Number required', error: 'Enter a number, or leave the cell empty.',
        };
      } else if (b.kind === 'list') {
        c.dataValidation = {
          type: 'list', allowBlank: true, formulae: [`"${b.options.join(',')}"`],
          showErrorMessage: true, errorTitle: 'Pick from the list', error: `Use one of: ${b.options.join(', ')}`,
        };
      }
      mergeAcross(r, i);
    });
    r++;
  });

  return table.joinNext ? r : r + 1; // next band follows directly; otherwise a blank row between tables
};

/** Lot identity written into the header and the hidden meta sheet. */
export const fpLotIdentity = ({ callNo, lotNo, heatNo, ercType, lotSize }) => ({
  type: FP_TEMPLATE_TYPE,
  version: FP_TEMPLATE_VERSION,
  callNo: String(callNo || ''),
  lotNo: String(lotNo || ''),
  heatNo: String(heatNo || ''),
  ercType: String(ercType || ''),
  lotSize: String(lotSize || ''),
});

/** @returns {Promise<{ blob: Blob, fileName: string }>} */
export const buildFpLotTemplate = async ({ identity, sizes, lot }) => {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SARTHI';
  wb.created = new Date();

  buildFpLayout(sizes).forEach(sheet => {
    const ws = wb.addWorksheet(sheet.name, { views: [{ state: 'frozen', xSplit: 1, ySplit: FP_HEADER_ROWS }] });
    writeHeader(ws, identity, sheet.name);
    let row = FP_HEADER_ROWS + 2;
    sheet.tables.forEach(t => { row = writeTable(ws, t, row, lot); });
    ws.getColumn(1).width = 30;
    for (let c = 2; c <= 17; c++) ws.getColumn(c).width = 10.5;
    ws.protect('', { selectLockedCells: true, selectUnlockedCells: true, formatColumns: true });
  });

  const meta = wb.addWorksheet(FP_META_SHEET, { state: 'veryHidden' });
  meta.getCell('A1').value = JSON.stringify({ ...identity, sizes });

  const buffer = await wb.xlsx.writeBuffer();
  const safe = (s) => String(s || '').replace(/[^A-Za-z0-9-]+/g, '_');
  return {
    blob: new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    fileName: `ERC_FP_${safe(identity.callNo)}_Lot_${safe(identity.lotNo)}.xlsx`,
  };
};
