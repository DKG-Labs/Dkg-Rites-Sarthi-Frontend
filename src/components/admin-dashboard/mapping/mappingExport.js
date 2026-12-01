// Excel / PDF export for mapping tables. Libraries load only when the user clicks export.

/** columns: [{ key, label }], rows: array of plain objects (values already formatted as text). */
export async function exportMappingExcel(filename, columns, rows) {
  const XLSX = await import('xlsx');
  const data = rows.map((r) => Object.fromEntries(columns.map((c) => [c.label, r[c.key] ?? ''])));
  const sheet = XLSX.utils.json_to_sheet(data, { header: columns.map((c) => c.label) });
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Mapping');
  XLSX.writeFile(book, `${filename}.xlsx`);
}

export async function exportMappingPdf(filename, title, columns, rows) {
  const { jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(13);
  doc.text(title, 14, 14);
  autoTable(doc, {
    startY: 20,
    head: [columns.map((c) => c.label)],
    body: rows.map((r) => columns.map((c) => String(r[c.key] ?? ''))),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [241, 245, 249], textColor: [30, 41, 59] },
  });
  doc.save(`${filename}.pdf`);
}
