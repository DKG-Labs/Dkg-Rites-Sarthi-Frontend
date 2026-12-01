/*
 * ERC Final Inspection – read an uploaded lot template.
 * The file is the truth: every input cell is copied to its field exactly – a filled cell sets the value,
 * an empty cell makes the field empty. Fields that are not in the template are kept as they are.
 */
import ExcelJS from 'exceljs';
import { buildFpLayout, columnStarts, getAt, setAt, FP_TEMPLATE_TYPE, FP_TEMPLATE_VERSION } from './fpTemplateLayout';
import { FP_META_SHEET, FP_HEADER_ROWS } from './fpBuildTemplate';

const cellText = (c) => {
  let v = c?.value;
  if (v == null) return '';
  if (typeof v === 'object') {
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if (Array.isArray(v.richText)) v = v.richText.map(t => t.text).join('');
    else if ('result' in v) v = v.result;
    else if ('text' in v) v = v.text;
    else v = '';
  }
  if (typeof v === 'number') return String(parseFloat(v.toPrecision(15)));
  return String(v ?? '').trim();
};

const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';
const fail = (error) => ({ ok: false, error, errors: [], sections: [], cleared: 0 });

/**
 * @param {ArrayBuffer} buffer
 * @param {{ sizes: object, lot: object }} current  the lot it is uploaded on
 */
export const readFpLotUpload = async (buffer, { sizes, lot }) => {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buffer); } catch { return fail('This is not a valid Excel (.xlsx) file.'); }

  let meta = null;
  try { meta = JSON.parse(cellText(wb.getWorksheet(FP_META_SHEET)?.getCell('A1'))); } catch { meta = null; }
  if (!meta || meta.type !== FP_TEMPLATE_TYPE) {
    return fail('This file is not a SARTHI ERC final inspection lot template. Download the template for this lot and fill it.');
  }
  // Any lot may be uploaded, but the sample sizes decide where each value sits – they must match this lot.
  if (Number(meta.version) !== FP_TEMPLATE_VERSION || JSON.stringify(meta.sizes) !== JSON.stringify(sizes)) {
    return fail("This template's sample sizes do not match this lot (lot size or sample size changed). Download a fresh template.");
  }

  const next = JSON.parse(JSON.stringify(lot || {}));
  const errors = [];
  const sections = [];
  let cleared = 0;

  buildFpLayout(sizes).forEach(sheet => {
    const ws = wb.getWorksheet(sheet.name);
    if (!ws) { errors.push(`Sheet "${sheet.name}" is missing.`); return; }
    let filled = 0;
    let total = 0;
    let row = FP_HEADER_ROWS + 2;

    sheet.tables.forEach(table => {
      row += table.noTitle ? 1 : 2;
      const starts = columnStarts(table);
      table.rows.forEach(tr => {
        const xr = ws.getRow(row);
        tr.cells.forEach((b, i) => {
          if (!b) return;
          const value = cellText(xr.getCell(starts[i]));
          const where = `${sheet.name} › ${table.title} › ${tr.label} › ${table.columns[i]}`;
          total++;
          if (!isBlank(value)) {
            filled++;
            if (b.kind === 'num' && !Number.isFinite(Number(value))) errors.push(`${where}: "${value}" is not a number`);
            else if (b.kind === 'list' && !b.options.includes(value)) errors.push(`${where}: use one of ${b.options.join(', ')}`);
          } else if (!isBlank(getAt(lot, b.path))) {
            cleared++;
          }
          setAt(next, b.path, value);
        });
        row++;
      });
      if (!table.joinNext) row++;
    });

    sections.push({ name: sheet.name, filled, total });
  });

  return { ok: errors.length === 0, error: errors.length ? 'Fix the cells listed below and upload again.' : undefined, lot: next, errors, sections, cleared };
};
