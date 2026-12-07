/*
 * Production Status – Excel / PDF export. Libraries are loaded on click (dynamic import) to keep the bundle small.
 */
import { cellText } from './productionStatusFormat';

const download = (blob, name) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

const rawValue = (col, row) => (col.text || col.format ? cellText(col, row) : Math.round(Number(row[col.key]) || 0));

/** Excel: title, header, rows (+ optional total row). Numbers stay numeric. */
export const exportExcel = async ({ title, fileName, columns, rows, totalRow }) => {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Production Status', { views: [{ state: 'frozen', ySplit: 3 }] });
  ws.getCell('A1').value = title;
  ws.getCell('A1').font = { bold: true, size: 13 };
  const head = ws.getRow(3);
  ['S.No.', ...columns.map((c) => c.label)].forEach((h, i) => {
    head.getCell(i + 1).value = h;
    head.getCell(i + 1).font = { bold: true };
  });
  rows.forEach((r, i) => ws.addRow([i + 1, ...columns.map((c) => rawValue(c, r))]));
  if (totalRow) ws.addRow(['', ...columns.map((c) => rawValue(c, totalRow))]).font = { bold: true };
  ws.columns.forEach((c, i) => { c.width = i === 0 ? 7 : 22; });
  download(new Blob([await wb.xlsx.writeBuffer()]), `${fileName}.xlsx`);
};

/** PDF (A4 landscape): title + table (+ optional total row). */
export const exportPdf = async ({ title, fileName, columns, rows, totalRow }) => {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFontSize(12);
  doc.text(title, 40, 36);
  const body = rows.map((r, i) => [i + 1, ...columns.map((c) => cellText(c, r))]);
  if (totalRow) body.push(['', ...columns.map((c) => cellText(c, totalRow))]);
  autoTable(doc, {
    startY: 50,
    head: [['S.No.', ...columns.map((c) => c.label)]],
    body,
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [241, 245, 249], textColor: [30, 41, 59] },
  });
  doc.save(`${fileName}.pdf`);
};
