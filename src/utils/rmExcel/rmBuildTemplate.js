/*
 * ERC Raw Material – Excel template for one heat (Visual, Dimensional, Material Test),
 * pre-filled with the heat's current values. Empty fields stay empty cells.
 */
import ExcelJS from 'exceljs';
import { buildRmLayout, getAt, RM_TEMPLATE_TYPE, RM_TEMPLATE_VERSION } from './rmTemplateLayout';

export const RM_META_SHEET = '_meta';
export const RM_HEADER_ROWS = 7;

const INPUT_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFBEA' } };
const HEAD_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F1FB' } };
const TITLE_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD6E6F7' } };
const THIN = { style: 'thin', color: { argb: 'FFB8C4D2' } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };

const toCellValue = (v, kind) => {
  if (kind === 'yesno') return v === true || String(v).toLowerCase() === 'true' ? 'Yes' : (v === false ? 'No' : null);
  if (v === undefined || v === null || String(v).trim() === '') return null;
  const s = String(v).trim();
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : s;
};

const writeHeader = (ws, h, sheetName) => {
  ws.getCell('A1').value = `ERC Raw Material – ${sheetName}`;
  ws.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FF1F3A5F' } };
  [
    ['Call No', h.callNo],
    ['Heat No', h.heatNo],
    ['Product', h.productModel],
    ['Bar diameter (mm)', h.diameterText],
  ].forEach(([k, v], i) => {
    const r = ws.getRow(i + 2);
    r.getCell(1).value = k;
    r.getCell(1).font = { bold: true, color: { argb: 'FF475569' } };
    r.getCell(2).value = v || '';
    r.getCell(2).font = { bold: true };
  });
  ws.getCell(`A${RM_HEADER_ROWS - 1}`).value = 'Fill only the yellow cells. A cell left empty becomes empty on screen after upload.';
  ws.getCell(`A${RM_HEADER_ROWS - 1}`).font = { italic: true, color: { argb: 'FF64748B' } };
};

const writeTable = (ws, table, startRow, heat) => {
  let r = startRow;
  const width = table.columns.length + 1;

  const title = ws.getRow(r);
  title.getCell(1).value = table.unit ? `${table.title} (${table.unit})` : table.title;
  title.getCell(1).font = { bold: true, color: { argb: 'FF1F3A5F' } };
  for (let c = 1; c <= width; c++) title.getCell(c).fill = TITLE_FILL;
  r++;

  const head = ws.getRow(r);
  head.getCell(1).value = 'Field / Sample';
  table.columns.forEach((h, i) => { head.getCell(i + 2).value = h; });
  for (let c = 1; c <= width; c++) {
    const cell = head.getCell(c);
    cell.font = { bold: true, color: { argb: 'FF334155' } };
    cell.fill = HEAD_FILL;
    cell.border = BORDER;
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  }
  r++;

  table.rows.forEach(row => {
    const xr = ws.getRow(r);
    xr.getCell(1).value = row.label;
    xr.getCell(1).font = { bold: true, color: { argb: 'FF475569' } };
    xr.getCell(1).border = BORDER;
    row.cells.forEach((b, i) => {
      const cell = xr.getCell(i + 2);
      cell.value = toCellValue(getAt(heat, b.path), b.kind);
      cell.fill = INPUT_FILL;
      cell.border = BORDER;
      cell.protection = { locked: false };
      cell.alignment = { horizontal: b.kind === 'text' ? 'left' : 'center' };
      if (b.kind === 'num') {
        cell.dataValidation = {
          type: 'decimal', operator: 'between', allowBlank: true, formulae: [-1e300, 1e300],
          showErrorMessage: true, errorTitle: 'Number required', error: 'Enter a number, or leave the cell empty.',
        };
      } else if (b.kind === 'yesno') {
        cell.dataValidation = {
          type: 'list', allowBlank: true, formulae: ['"Yes,No"'],
          showErrorMessage: true, errorTitle: 'Yes or No', error: 'Choose Yes or No, or leave the cell empty.',
        };
      }
    });
    r++;
  });
  return r + 1;
};

/**
 * @param {{ callNo, heatNo, productModel, diameterText }} header
 * @param {object} heat  readHeat() result
 */
export const buildRmHeatTemplate = async (header, heat) => {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SARTHI';
  wb.created = new Date();

  buildRmLayout().forEach(sheet => {
    const ws = wb.addWorksheet(sheet.name, { views: [{ state: 'frozen', ySplit: RM_HEADER_ROWS }] });
    writeHeader(ws, header, sheet.name);
    let row = RM_HEADER_ROWS + 2;
    sheet.tables.forEach(t => { row = writeTable(ws, t, row, heat); });
    ws.getColumn(1).width = 36;
    for (let c = 2; c <= 4; c++) ws.getColumn(c).width = 22;
    ws.protect('', { selectLockedCells: true, selectUnlockedCells: true, formatColumns: true });
  });

  const meta = wb.addWorksheet(RM_META_SHEET, { state: 'veryHidden' });
  meta.getCell('A1').value = JSON.stringify({
    type: RM_TEMPLATE_TYPE, version: RM_TEMPLATE_VERSION, callNo: header.callNo, heatNo: header.heatNo,
  });

  const buffer = await wb.xlsx.writeBuffer();
  const safe = (s) => String(s || '').replace(/[^A-Za-z0-9-]+/g, '_');
  return {
    blob: new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    fileName: `ERC_RM_${safe(header.callNo)}_Heat_${safe(header.heatNo)}.xlsx`,
  };
};
