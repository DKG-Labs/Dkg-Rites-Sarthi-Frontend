import ExcelJS from 'exceljs/dist/exceljs.min.js';

/**
 * Excel for the Quality of Rubber Pad Report, laid out exactly like the on-screen table:
 * same 3 header rows (groups → sub-groups → Nos./Sets), same column order and same cell values
 * ("ZR-PO" with date, qty with UOM, "-" for zero, rejection % to 2 decimals).
 */
const dash = (v) => (v ? Number(v) : '-');

const FILL = {
    base: 'FFF1F5F9', green: 'FFDCFCE7', blue: 'FFDBEAFE', orange: 'FFFFEDD5', red: 'FFFEE2E2', brown: 'FFFEF3C7',
};

export const exportRailPadQualityExcel = async ({ rows, reasonCols, finalCols, startDate, endDate }) => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Quality of Rubber Pad');

    const fixed = ['S.No.', 'Zonal Railway', 'Vendor', 'Type of Rubber Pad', 'P.O. No. & Date', 'Specification', 'Total P.O. Qty'];
    const nFixed = fixed.length;
    const procStart = nFixed + 1;            // 4 cols: Inspected Nos/Sets, Accepted Nos/Sets
    const finalStart = procStart + 4;        // 5 cols: IC Nos/Sets, Last date, Process ICs, Final ICs
    const rejStart = finalStart + 5;         // TOTAL + reasons + acceptance tests
    const rejCount = 1 + reasonCols.length + finalCols.length;
    const remarksCol = rejStart + rejCount;
    const pctCol = remarksCol + 1;
    const lastCol = pctCol;

    // Title + period
    ws.addRow(['Quality of Rubber Pad Report']);
    ws.mergeCells(1, 1, 1, lastCol);
    ws.getRow(1).font = { bold: true, size: 14 };
    ws.addRow([`Period: ${startDate || '-'} to ${endDate || '-'}`]);
    ws.mergeCells(2, 1, 2, lastCol);
    ws.getRow(2).font = { italic: true, color: { argb: 'FF475569' } };

    const h1 = 3; const h2 = 4; const h3 = 5;
    const put = (r, c, v, fill) => {
        const cell = ws.getCell(r, c);
        cell.value = v;
        cell.font = { bold: true };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
    };
    const span = (r1, c1, r2, c2, v, fill) => {
        put(r1, c1, v, fill);
        if (r1 !== r2 || c1 !== c2) ws.mergeCells(r1, c1, r2, c2);
    };

    // Row 1: fixed columns span all 3 header rows; main groups
    fixed.forEach((t, i) => span(h1, i + 1, h3, i + 1, t, FILL.base));
    span(h1, procStart, h1, procStart + 3, 'Process Inspection', FILL.green);
    span(h1, finalStart, h1, finalStart + 4, 'Final Inspection', FILL.blue);
    span(h1, rejStart, h1, rejStart + rejCount - 1, 'No. of Rubber Pads Rejected & Reasons for Rejection', FILL.orange);
    span(h1, remarksCol, h3, remarksCol, 'Remarks', FILL.base);
    span(h1, pctCol, h3, pctCol, '%age Rejection', FILL.base);

    // Row 2: sub-groups
    span(h2, procStart, h2, procStart + 1, 'Inspected', FILL.green);
    span(h2, procStart + 2, h2, procStart + 3, 'Accepted', FILL.green);
    span(h2, finalStart, h2, finalStart + 1, 'IC Issued Qty', FILL.blue);
    span(h2, finalStart + 2, h3, finalStart + 2, 'Last Date of IC', FILL.blue);
    span(h2, finalStart + 3, h2, finalStart + 4, 'No. of ICs Issued', FILL.blue);
    span(h2, rejStart, h2, rejStart + reasonCols.length, 'Process', FILL.red);
    span(h2, rejStart + 1 + reasonCols.length, h2, rejStart + rejCount - 1, 'Acceptance', FILL.brown);

    // Row 3: leaf columns
    ['Nos.', 'Sets', 'Nos.', 'Sets'].forEach((t, i) => put(h3, procStart + i, t, FILL.green));
    ['Nos.', 'Sets'].forEach((t, i) => put(h3, finalStart + i, t, FILL.blue));
    put(h3, finalStart + 3, 'Process', FILL.blue);
    put(h3, finalStart + 4, 'Final', FILL.blue);
    put(h3, rejStart, 'TOTAL', FILL.red);
    reasonCols.forEach((c, i) => put(h3, rejStart + 1 + i, c.label, FILL.red));
    finalCols.forEach((c, i) => put(h3, rejStart + 1 + reasonCols.length + i, c.label, FILL.brown));

    // Data rows: same values as the screen
    rows.forEach((r, idx) => {
        ws.addRow([
            idx + 1,
            r.zonalRailway || '',
            r.vendor || '',
            r.typeOfRubberPad || '',
            `${r.zonalRailway || ''}-${r.poNo || ''}${r.poDate ? `\n${r.poDate}` : ''}`,
            r.specification || '',
            `${Number(r.totalPoQty || 0).toLocaleString()} ${r.uom || ''}`.trim(),
            dash(r.qtyInspectedNos), dash(r.qtyInspectedSets), dash(r.qtyAcceptedNos), dash(r.qtyAcceptedSets),
            dash(r.icIssuedQtyNos), dash(r.icIssuedQtySets), r.lastDateIcIssued || '-',
            dash(r.processIcCount), dash(r.finalIcCount),
            Number(r.totalProcessRejection || 0),
            ...reasonCols.map(c => dash(r[c.key])),
            ...finalCols.map(c => dash(r[c.key])),
            r.remarks || '',
            `${Number(r.rejectionPercent || 0).toFixed(2)}%`,
        ]);
    });

    // Borders, alignment, number format, widths
    const firstData = h3 + 1;
    for (let r = h1; r <= ws.rowCount; r += 1) {
        for (let c = 1; c <= lastCol; c += 1) {
            const cell = ws.getCell(r, c);
            cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
            if (r >= firstData) {
                cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
                if (typeof cell.value === 'number') cell.numFmt = '#,##0';
            }
        }
    }
    ws.getRow(h3).height = 42;
    for (let c = 1; c <= lastCol; c += 1) ws.getColumn(c).width = 12;
    ws.getColumn(1).width = 7;
    ws.getColumn(3).width = 30;
    ws.getColumn(4).width = 34;
    ws.getColumn(5).width = 22;
    ws.getColumn(remarksCol).width = 24;
    ws.views = [{ state: 'frozen', xSplit: 3, ySplit: h3 }];

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Quality_of_Rubber_Pad_Report_${startDate || ''}_to_${endDate || ''}.xlsx`;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    // release later: revoking right after click can cancel the download in some browsers
    setTimeout(() => URL.revokeObjectURL(url), 60000);
};
