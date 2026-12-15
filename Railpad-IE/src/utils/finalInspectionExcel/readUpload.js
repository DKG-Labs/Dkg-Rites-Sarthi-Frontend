/*
 * Rail Pad final inspection – read an uploaded lot template.
 * The file is the truth: every template cell is copied to its field exactly – a filled cell sets the value,
 * an empty cell makes the field empty (all sections). Fields that are not in the template are kept as they are.
 */
import ExcelJS from 'exceljs';
import { buildLayout, columnStarts, getAt, setAt, LAYOUT_MARK, TEMPLATE_VERSION } from './templateLayout';
import { META_SHEET, HEADER_ROWS } from './buildTemplate';

/** Cell -> plain string as the screen stores it ('' when empty). */
const cellText = (cell) => {
  let v = cell?.value;
  if (v == null) return '';
  if (typeof v === 'object') {
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if (Array.isArray(v.richText)) v = v.richText.map(t => t.text).join('');
    else if ('result' in v) v = v.result;          // formula
    else if ('text' in v) v = v.text;              // hyperlink
    else v = '';
    if (v instanceof Date) return v.toISOString().slice(0, 10);
  }
  if (typeof v === 'number') return String(parseFloat(v.toPrecision(15)));
  return String(v ?? '').trim();
};

const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';

/**
 * @param {ArrayBuffer} buffer        uploaded file
 * @param {object} lot                { identity, draft, isNCRGRSP, isT55_2023 } of the lot it is uploaded on
 * @returns {Promise<{ ok: boolean, error?: string, draft?: object, errors: string[], sections: object[], cleared: number }>}
 */
export const readLotUpload = async (buffer, { identity, draft, isNCRGRSP, isT55_2023 }) => {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    return { ok: false, error: 'This is not a valid Excel (.xlsx) file.', errors: [], sections: [], cleared: 0 };
  }

  // 1. Same lot / same template version
  let meta = null;
  try { meta = JSON.parse(cellText(wb.getWorksheet(META_SHEET)?.getCell('A1'))); } catch { meta = null; }
  if (!meta) {
    return { ok: false, error: 'This file is not a SARTHI Rail Pad final inspection template. Download the template for this lot and fill it.', errors: [], sections: [], cleared: 0 };
  }
  // A template may be uploaded on any lot / call (no lot match required). The type and spec must still match,
  // because they decide which sheets and rows the template has – otherwise values would land in wrong fields.
  const norm = (s) => String(s || '').trim().toUpperCase();
  if (norm(meta.railpadType) !== norm(identity.railpadType) || norm(meta.specVersion) !== norm(identity.specVersion)
      || Number(meta.version) !== TEMPLATE_VERSION
      || cellText(wb.getWorksheet('Visual & Dimensional')?.getCell(`A${HEADER_ROWS + 3}`)) !== LAYOUT_MARK) {
    return { ok: false, error: 'This template is out of date or for another lot type / specification. Download a fresh template.', errors: [], sections: [], cleared: 0 };
  }

  // 2. Walk the same layout the template was written from
  const layout = buildLayout({
    isNCRGRSP, isT55_2023,
    weightN1: draft?.weightData?.n1 || (draft?.weightData?.samples1 || []).length,
    weightN2: draft?.weightData?.n2 || (draft?.weightData?.samples2 || []).length,
  });
  const next = JSON.parse(JSON.stringify(draft || {}));
  const errors = [];
  const sections = [];
  let cleared = 0;

  layout.forEach(sheet => {
    const ws = wb.getWorksheet(sheet.name);
    if (!ws) { errors.push(`Sheet "${sheet.name}" is missing.`); return; }
    let filled = 0;
    let total = 0;
    let row = HEADER_ROWS + 2;

    sheet.tables.forEach(table => {
      row += table.noTitle ? 1 : 2; // (title +) column header
      const starts = columnStarts(table);
      table.rows.forEach(tr => {
        const xr = ws.getRow(row);
        tr.cells.forEach((b, i) => {
          if (!b || b.fixed) return;    // no input here, or fixed on screen (sample sizes): never taken from the file
          let value = cellText(xr.getCell(starts[i]));
          if (b.kind === 'nums') value = value.split(',').map(s => s.trim()).filter(Boolean).join(',');
          total++;
          if (!isBlank(value)) {
            filled++;
            // any real number, incl. Excel's scientific form for big readings (e.g. 4E+34 mega-ohms)
            if (b.kind === 'num' && !Number.isFinite(Number(value))) {
              errors.push(`${sheet.name} › ${table.title} › ${tr.label} › ${table.columns[i]}: "${value}" is not a number`);
            } else if (b.kind === 'nums' && (value.split(',').length > 5 || value.split(',').some(s => !Number.isFinite(Number(s))))) {
              errors.push(`${sheet.name} › ${table.title} › ${tr.label} › ${table.columns[i]}: "${value}" – enter up to 5 numbers separated by commas`);
            } else if (b.kind === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
              errors.push(`${sheet.name} › ${table.title} › ${tr.label} › ${table.columns[i]}: use date format YYYY-MM-DD`);
            }
          } else if (!isBlank(getAt(draft, b.path))) {
            cleared++;
          }
          setAt(next, b.path, value);
        });
        row++;
      });
      if (!table.joinNext) row++; // blank row between tables
    });

    sections.push({ name: sheet.name, filled, total });
  });

  // Periodic sample lists grow on screen: keep rows up to the last filled one (at least one row)
  ['tga', 'durability', 'abrasion'].forEach(k => {
    const s = next?.periodicData?.[k]?.samples;
    if (!Array.isArray(s)) return;
    let last = s.length - 1;
    while (last > 0 && Object.values(s[last] || {}).every(isBlank)) last--;
    next.periodicData[k].samples = s.slice(0, last + 1);
  });

  return { ok: errors.length === 0, error: errors.length ? 'Fix the cells listed below and upload again.' : undefined, draft: next, errors, sections, cleared };
};
