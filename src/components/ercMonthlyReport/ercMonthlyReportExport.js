/*
 * ERC Monthly Report – Excel (one sheet per section) and PDF (sections in the report's order).
 */
import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PLANT_COLUMNS, DEFECT_COLUMNS, fmtCell, plantTotals, topProducers, lowestRejection } from './ercMonthlyReportColumns';

const HEAD_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6F4EA' } };
const THIN = { style: 'thin', color: { argb: 'FFB7D7C2' } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };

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

const rawValue = (col, row) => {
  const v = col.value(row);
  if (col.fmt === 'pct') return Math.round(Number(v) * 100) / 100;
  if (col.fmt === 'num') return Math.round(Number(v) || 0);
  return v;
};

const addSheet = (wb, name, title, columns, rows, totalRow) => {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 3 }] });
  ws.getCell('A1').value = title;
  ws.getCell('A1').font = { bold: true, size: 13, color: { argb: 'FF166534' } };
  const head = ws.getRow(3);
  ['S.No.', ...columns.map(c => c.label)].forEach((h, i) => {
    const c = head.getCell(i + 1);
    c.value = h;
    c.font = { bold: true };
    c.fill = HEAD_FILL;
    c.border = BORDER;
    c.alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' };
  });
  head.height = 42;
  const all = totalRow ? [...rows, totalRow] : rows;
  all.forEach((r, i) => {
    const xr = ws.getRow(4 + i);
    const isTotal = totalRow && i === all.length - 1;
    xr.getCell(1).value = isTotal ? '' : i + 1;
    columns.forEach((col, j) => {
      const c = xr.getCell(j + 2);
      c.value = rawValue(col, r);
      if (col.fmt === 'pct') c.numFmt = '0.00"%"';
      else if (col.fmt === 'num') c.numFmt = '#,##0';
      c.border = BORDER;
      if (isTotal) c.font = { bold: true };
    });
    xr.getCell(1).border = BORDER;
  });
  ws.getColumn(1).width = 7;
  columns.forEach((col, j) => { ws.getColumn(j + 2).width = j === 0 ? 40 : 14; });
};

const chartColumns = (valueLabel, fmt) => [
  { key: 'name', label: 'Name of ERC Plant', value: r => r.name },
  { key: 'value', label: valueLabel, fmt, value: r => r.value },
];

/** @param {{ monthLabel: string, month: string, plants: object[], defects: { rows: object[], total: object } }} data */
export const exportMonthlyExcel = async ({ monthLabel, month, plants, defects }) => {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SARTHI';
  addSheet(wb, 'Plant-wise', `Plant-wise ERC process inspection – ${monthLabel}`, PLANT_COLUMNS, plants, plantTotals(plants));
  addSheet(wb, 'Top 10 producers', `Top 10 producers of ERC – ${monthLabel}`, chartColumns('Inspected (lakh Nos.)'), topProducers(plants));
  addSheet(wb, 'Top 10 low rejection', `Top 10 ERC manufacturers with low % rejection – ${monthLabel}`,
    chartColumns('% Rejection', 'pct'), lowestRejection(plants));
  addSheet(wb, 'Defect-wise', `Firm-wise defect-wise rejection – ${monthLabel}`, DEFECT_COLUMNS, defects.rows || [], defects.total);
  const buf = await wb.xlsx.writeBuffer();
  download(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `ERC_Monthly_Report_${month}.xlsx`);
};

/** Vertical bar chart on its own landscape page (values on top, plant names under the bars). */
const barChart = (doc, title, axisLabel, data, color, fmt) => {
  doc.addPage();
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFontSize(13);
  doc.setTextColor(22, 101, 52);
  doc.text(title, 32, 36);
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(axisLabel, pageW / 2, 58, { align: 'center' });
  if (!data.length) {
    doc.text('No inspection in this month', pageW / 2, 200, { align: 'center' });
    return;
  }

  const left = 70;
  const right = pageW - 32;
  const top = 80;
  const bottom = 440;
  const max = Math.max(...data.map(d => d.value), 0) || 1;
  const step = Math.pow(10, Math.floor(Math.log10(max / 5)));
  const tick = [1, 2, 2.5, 5, 10].map(m => m * step).find(t => max / t <= 6) || step * 10;
  const axisMax = Math.ceil(max / tick) * tick;
  const y = v => bottom - (v / axisMax) * (bottom - top);

  // grid + axis values
  doc.setFontSize(8);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  for (let v = 0; v <= axisMax + tick / 2; v += tick) {
    doc.line(left, y(v), right, y(v));
    doc.setTextColor(100, 116, 139);
    doc.text(fmt(v).replace(/\.00(%?)$/, '$1'), left - 6, y(v) + 3, { align: 'right' });
  }

  // bars
  const slot = (right - left) / data.length;
  const barW = Math.min(46, slot * 0.55);
  data.forEach((d, i) => {
    const cx = left + slot * i + slot / 2;
    const yTop = y(d.value);
    doc.setFillColor(...color);
    doc.rect(cx - barW / 2, yTop, barW, bottom - yTop, 'F');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(fmt(d.value), cx, yTop - 4, { align: 'center' });
    doc.setFontSize(7);
    doc.setTextColor(51, 65, 85);
    const lines = doc.splitTextToSize(d.name || '-', slot - 6).slice(0, 6);
    doc.text(lines, cx, bottom + 12, { align: 'center' });
  });
  doc.setDrawColor(148, 163, 184);
  doc.line(left, bottom, right, bottom);
};

/**
 * Generic monthly report export (used by Rail Pad), same look as the ERC one.
 * sections: { title, sheet, columns, rows, total?, fontSize? } for tables,
 *           { title, sheet, chart: { axis, data, color, fmt, nameLabel, valueLabel, valueFmt } } for Top 10 charts.
 */
export const exportReportExcel = async ({ fileName, sections }) => {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SARTHI';
  sections.forEach(s => {
    if (s.chart) {
      addSheet(wb, s.sheet, s.title, [
        { key: 'name', label: s.chart.nameLabel, value: r => r.name },
        { key: 'value', label: s.chart.valueLabel, fmt: s.chart.valueFmt, value: r => r.value },
      ], s.chart.data);
    } else {
      addSheet(wb, s.sheet, s.title, s.columns, s.rows, s.total);
    }
  });
  const buf = await wb.xlsx.writeBuffer();
  download(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${fileName}.xlsx`);
};

export const exportReportPdf = ({ heading, fileName, sections }) => {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const green = [22, 101, 52];
  doc.setFontSize(18);
  doc.setTextColor(...green);
  doc.text(heading, 32, 40);
  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(`Generated from SARTHI on ${new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}`, 32, 58);
  sections.forEach(s => {
    if (s.chart) {
      barChart(doc, s.title, s.chart.axis, s.chart.data, s.chart.color, s.chart.fmt);
      return;
    }
    doc.addPage();
    doc.setFontSize(13);
    doc.setTextColor(...green);
    doc.text(s.title, 32, 36);
    const all = s.total ? [...s.rows, s.total] : s.rows;
    autoTable(doc, {
      startY: 48,
      head: [['S.No.', ...s.columns.map(c => c.label)]],
      body: all.length
        ? all.map((r, i) => [s.total && i === all.length - 1 ? '' : i + 1, ...s.columns.map(c => fmtCell(c, r))])
        : [[{ content: 'No data in this month', colSpan: s.columns.length + 1, styles: { halign: 'center' } }]],
      styles: { fontSize: s.fontSize || 7, cellPadding: 3, lineColor: [183, 215, 194], lineWidth: 0.4, overflow: 'linebreak' },
      headStyles: { fillColor: [230, 244, 234], textColor: [20, 83, 45], fontStyle: 'bold', valign: 'middle', halign: 'center' },
      // Text columns left-aligned; the plant name column (last text column) gets the wide fixed width
      columnStyles: Object.fromEntries(s.columns.map((c, i) => [i + 1, c.fmt ? {} : {
        halign: 'left', ...(i === s.columns.filter(x => !x.fmt).length - 1 ? { cellWidth: 130 } : {}),
      }])),
      bodyStyles: { halign: 'right', valign: 'middle' },
      didParseCell: (d) => {
        if (s.total && d.section === 'body' && d.row.index === all.length - 1) d.cell.styles.fontStyle = 'bold';
      },
      margin: { left: 32, right: 32 },
    });
  });
  doc.save(`${fileName}.pdf`);
};

export const exportMonthlyPdf = ({ monthLabel, month, plants, defects }) => {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const green = [22, 101, 52];
  const section = (title, columns, rows, totalRow, fontSize = 7) => {
    if (doc.lastAutoTable) doc.addPage();
    doc.setFontSize(13);
    doc.setTextColor(...green);
    doc.text(title, 32, 36);
    const all = totalRow ? [...rows, totalRow] : rows;
    autoTable(doc, {
      startY: 48,
      head: [['S.No.', ...columns.map(c => c.label)]],
      body: all.map((r, i) => [totalRow && i === all.length - 1 ? '' : i + 1, ...columns.map(c => fmtCell(c, r))]),
      styles: { fontSize, cellPadding: 3, lineColor: [183, 215, 194], lineWidth: 0.4 },
      headStyles: { fillColor: [230, 244, 234], textColor: [20, 83, 45], fontStyle: 'bold', valign: 'middle', halign: 'center' },
      columnStyles: { 1: { halign: 'left', cellWidth: 120 } },
      bodyStyles: { halign: 'right' },
      didParseCell: (d) => {
        if (totalRow && d.section === 'body' && d.row.index === all.length - 1) d.cell.styles.fontStyle = 'bold';
      },
      margin: { left: 32, right: 32 },
    });
  };
  doc.setFontSize(18);
  doc.setTextColor(...green);
  doc.text(`ERC Process Inspection Report – ${monthLabel}`, 32, 40);
  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(`Generated from SARTHI on ${new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}`, 32, 58);
  doc.addPage();
  doc.lastAutoTable = null;
  section(`Plant-wise ERC process inspection – ${monthLabel}`, PLANT_COLUMNS, plants, plantTotals(plants));
  barChart(doc, `Top 10 producers of ERC – ${monthLabel}`, 'No. of ERC inspected (in lakhs)', topProducers(plants), [237, 125, 49], v => v.toFixed(2));
  barChart(doc, `Top 10 ERC manufacturers with low % rejection – ${monthLabel}`, '% Rejection', lowestRejection(plants), [68, 114, 196], v => `${v.toFixed(2)}%`);
  section(`Firm-wise defect-wise rejection – ${monthLabel}`, DEFECT_COLUMNS, defects.rows || [], defects.total, 6);
  doc.save(`ERC_Monthly_Report_${month}.pdf`);
};
