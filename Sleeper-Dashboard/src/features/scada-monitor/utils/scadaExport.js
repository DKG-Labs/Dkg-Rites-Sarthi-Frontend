import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { cellValue, columnLabel } from './scadaUtils';

const toTable = (stage, columns, rows) => ({
    head: columns.map((c) => columnLabel(stage, c)),
    body: rows.map((r) => columns.map((c) => cellValue(c, r[c]))),
});

export const exportScadaExcel = ({ title, stage, columns, rows, fileName }) => {
    const { head, body } = toTable(stage, columns, rows);
    const sheet = XLSX.utils.aoa_to_sheet([[title], [], head, ...body]);
    sheet['!cols'] = head.map((h) => ({ wch: Math.max(12, h.length + 2) }));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'SCADA');
    XLSX.writeFile(book, `${fileName}.xlsx`);
};

export const exportScadaPdf = ({ title, stage, columns, rows, fileName }) => {
    const { head, body } = toTable(stage, columns, rows);
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a3' });
    doc.setFontSize(13);
    doc.text(title, 30, 30);
    autoTable(doc, {
        head: [head], body, startY: 44, margin: { left: 30, right: 30 },
        styles: { fontSize: 7, cellPadding: 3 }, headStyles: { fillColor: [236, 253, 245], textColor: [22, 101, 52] },
    });
    doc.save(`${fileName}.pdf`);
};
