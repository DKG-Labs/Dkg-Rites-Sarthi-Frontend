/**
 * Shared Excel / PDF export for rail-mill record reports.
 * `columns` = [{ label, value: (row, index) => string }]; multi-line cells keep their line breaks.
 */
const toBody = (rows, columns) => rows.map((r, i) => columns.map((c) => String(c.value(r, i) ?? '')));

export const exportReportExcel = async (rows, columns, filename, sheetName) => {
  const XLSX = await import('xlsx');
  const sheet = XLSX.utils.aoa_to_sheet([columns.map((c) => c.label), ...toBody(rows, columns)]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, sheetName.slice(0, 31));
  XLSX.writeFile(book, `${filename}.xlsx`);
};

export const exportReportPdf = async (rows, columns, filename, title, subtitle) => {
  const { jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a3' });
  doc.setFontSize(13);
  doc.text(title, 40, 36);
  doc.setFontSize(9);
  doc.text(subtitle, 40, 52);
  autoTable(doc, {
    startY: 64,
    head: [columns.map((c) => c.label)],
    body: toBody(rows, columns),
    styles: { fontSize: 7, cellPadding: 3, valign: 'top' },
    headStyles: { fillColor: [241, 245, 249], textColor: [30, 41, 59] },
  });
  doc.save(`${filename}.pdf`);
};
