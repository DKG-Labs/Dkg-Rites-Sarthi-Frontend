/*
 * ERC Raw Material – read an uploaded heat template.
 * The file is the truth on every sheet: a filled cell sets the value, an empty cell makes the field empty.
 * A template of any heat / call can be uploaded (the layout is the same for every heat).
 */
import ExcelJS from 'exceljs';
import { buildRmLayout, getAt, setAt, RM_TEMPLATE_TYPE, RM_TEMPLATE_VERSION, VISUAL_DEFECTS } from './rmTemplateLayout';
import { RM_META_SHEET, RM_HEADER_ROWS } from './rmBuildTemplate';

const cellText = (cell) => {
  let v = cell?.value;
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

const isBlank = (v) => v === undefined || v === null || v === false || String(v).trim() === '';

/**
 * Same rules the Visual page enforces when ticking defects, so a file can't hold a combination the screen never
 * allows (reported, not silently changed – the file is the truth):
 * No Defect alone; All Defects without individual defects; count / remark only for a defect marked Yes.
 */
const visualRuleErrors = (v) => {
  const sel = v?.selectedDefects || {};
  const cnt = v?.defectCounts || {};
  const yes = (d) => sel[d] === true;
  const filled = (x) => String(x ?? '').trim() !== '';
  const individual = VISUAL_DEFECTS.filter(d => d !== 'No Defect' && d !== 'All Defects');
  const errs = [];
  if (yes('No Defect') && (yes('All Defects') || individual.some(yes))) {
    errs.push('Visual: "No Defect" = Yes cannot be combined with other defects – set the others to No');
  }
  if (yes('No Defect') && (VISUAL_DEFECTS.some(d => filled(cnt[d])) || filled(v.otherRemarks) || filled(v.allDefectsRemark))) {
    errs.push('Visual: "No Defect" = Yes – clear the counts / lengths and remarks');
  }
  if (yes('All Defects') && individual.some(yes)) {
    errs.push('Visual: "All Defects" = Yes cannot be combined with individual defects – set them to No');
  }
  VISUAL_DEFECTS.forEach(d => {
    if (!yes(d) && filled(cnt[d])) errs.push(`Visual › ${d}: count / length is filled but Selected is not Yes`);
  });
  if (!yes('Other') && filled(v?.otherRemarks)) errs.push('Visual: "Other – remarks" is filled but "Other" is not Yes');
  if (!yes('All Defects') && filled(v?.allDefectsRemark)) errs.push('Visual: "All Defects – remark" is filled but "All Defects" is not Yes');
  return errs;
};

const fail = (error) =>({ ok: false, error, errors: [], sections: [], cleared: 0 });

/**
 * @param {ArrayBuffer} buffer
 * @param {object} current  readHeat() result of the heat the file is uploaded on
 */
export const readRmHeatUpload = async (buffer, current) => {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buffer); } catch { return fail('This is not a valid Excel (.xlsx) file.'); }

  let meta = null;
  try { meta = JSON.parse(cellText(wb.getWorksheet(RM_META_SHEET)?.getCell('A1'))); } catch { meta = null; }
  if (!meta || meta.type !== RM_TEMPLATE_TYPE) {
    return fail('This file is not a SARTHI ERC Raw Material heat template. Download the template and fill it.');
  }
  if (Number(meta.version) !== RM_TEMPLATE_VERSION) {
    return fail('This template is from an older version. Download a fresh template.');
  }

  const next = JSON.parse(JSON.stringify(current || {}));
  const errors = [];
  const sections = [];
  let cleared = 0;

  buildRmLayout().forEach(sheet => {
    const ws = wb.getWorksheet(sheet.name);
    if (!ws) { errors.push(`Sheet "${sheet.name}" is missing.`); return; }
    let filled = 0;
    let total = 0;
    let row = RM_HEADER_ROWS + 2;

    sheet.tables.forEach(table => {
      row += 2; // title + column header
      table.rows.forEach(tr => {
        const xr = ws.getRow(row);
        tr.cells.forEach((b, i) => {
          const text = cellText(xr.getCell(i + 2));
          const where = `${sheet.name} › ${tr.label} › ${table.columns[i]}`;
          let value = text;
          total++;
          if (b.kind === 'yesno') {
            const t = text.toLowerCase();
            if (t && !['yes', 'no', 'y', 'n', 'true', 'false'].includes(t)) errors.push(`${where}: use Yes or No`);
            value = ['yes', 'y', 'true'].includes(t);
            if (value) filled++;
          } else if (text !== '') {
            filled++;
            if (b.kind === 'num' && !Number.isFinite(Number(text))) errors.push(`${where}: "${text}" is not a number`);
          }
          if (isBlank(value) && !isBlank(getAt(current, b.path))) cleared++;
          setAt(next, b.path, value);
        });
        row++;
      });
      row++; // blank row between tables
    });

    sections.push({ name: sheet.name, filled, total });
  });

  errors.push(...visualRuleErrors(next.visual));

  return {
    ok: errors.length === 0,
    error: errors.length ? 'Fix the cells listed below and upload again.' : undefined,
    heat: next, errors, sections, cleared,
  };
};
