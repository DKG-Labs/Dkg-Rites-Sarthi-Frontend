import { exportLabel } from './ndtReportColumns';

export const exportNdtExcel = async (rows, columns, filename) => {
  const XLSX = await import('xlsx');
  const data = rows.map((r) => Object.fromEntries(columns.map((c) => [exportLabel(c), c.value(r)])));
  const sheet = XLSX.utils.json_to_sheet(data, { header: columns.map(exportLabel) });
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'NDT');
  XLSX.writeFile(book, `${filename}.xlsx`);
};

export const exportNdtPdf = async (rows, columns, filename, subtitle) => {
  const { jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a3' });
  doc.setFontSize(13);
  doc.text('NDT Report', 40, 36);
  doc.setFontSize(9);
  doc.text(subtitle, 40, 52);
  autoTable(doc, {
    startY: 64,
    head: [columns.map(exportLabel)],
    body: rows.map((r) => columns.map((c) => String(c.value(r)))),
    styles: { fontSize: 7, cellPadding: 3 },
    headStyles: { fillColor: [241, 245, 249], textColor: [30, 41, 59] },
  });
  doc.save(`${filename}.pdf`);
};
