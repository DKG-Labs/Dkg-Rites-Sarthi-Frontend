import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { buildSheetRows, ROW_DATA, ROW_NOTE, ROW_SECTION, ROW_SUBHEAD, TABLE_HEAD } from './shiftAnnexureConfig.js';
import {
    buildFileName,
    cellText,
    EMPTY_CELL,
    LETTER_REFERENCE,
    SHEET_TITLE,
    shiftLabel,
    SIGNATURE_LABEL,
    SIGNATURE_ORG,
    SPECIFICATION,
    toPdfText,
} from './shiftAnnexureUtils.js';

export const REPORT_TITLE = SHEET_TITLE;

// Colours of the sheet (#000 grid, #b91c1c place, #d1d5db section rows, #f3f4f6 sub-headers)
const BLACK = [0, 0, 0];
const WHITE = [255, 255, 255];
const PLACE_RED = [185, 28, 28];
const MUTED = [71, 85, 105];
const SECTION_FILL = [209, 213, 219];
const SUBHEAD_FILL = [243, 244, 246];
const NOTE_FILL = [249, 250, 251];
const BOX_LINE_WIDTH = 0.4;
const GRID_LINE_WIDTH = 0.2;

// Layout (mm / pt): portrait A4, like the RITES / Railpad sheets
const MARGIN = 8;
const TITLE_TOP = 8;
const TITLE_HEIGHT = 8;
const TITLE_FONT_SIZE = 10.5;
const META_ROW_HEIGHT = 5.5;
const META_FONT_SIZE = 8;
const META_PAD = 2.5;
const META_TEXT_OFFSET = 3.8;
const UNDERLINE_OFFSET = 0.7;
const MIN_FIT_FONT_SIZE = 5.5;
const FIT_FONT_STEP = 0.5;
const TABLE_FONT_SIZE = 6.5;
const CELL_PADDING = 0.8;
const MIN_CELL_HEIGHT = 4.5;
const SR_COLUMN_WIDTH = 10;
const ACTIVITY_COLUMN_WIDTH = 40;
const SIGN_TOP_GAP = 14;
const SIGN_BLOCK_HEIGHT = 16;
const SIGN_LINE_HALF = 30;
const SIGN_FONT_SIZE = 8;
const SIGN_ORG_FONT_SIZE = 7;
const FOOTER_FONT_SIZE = 6.5;
const FOOTER_OFFSET = 4.5;
const FOOTER_SPACE = 10;

const ROW_STYLES = {
    [ROW_SECTION]: { fillColor: SECTION_FILL, fontStyle: 'bold' },
    [ROW_SUBHEAD]: { fillColor: SUBHEAD_FILL, fontStyle: 'bold' },
    [ROW_DATA]: {},
    [ROW_NOTE]: { fillColor: NOTE_FILL, fontStyle: 'italic', textColor: MUTED },
};

const pageWidth = (doc) => doc.internal.pageSize.getWidth();
const pageHeight = (doc) => doc.internal.pageSize.getHeight();
const contentWidth = (doc) => pageWidth(doc) - 2 * MARGIN;

const setFont = (doc, style, size, color = BLACK) => {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
};

// Shrinks a long value (e.g. a manufacturer name) so it stays inside its half of the row
const fitText = (doc, text, maxWidth, size) => {
    let current = size;
    doc.setFontSize(current);
    while (current > MIN_FIT_FONT_SIZE && doc.getTextWidth(text) > maxWidth) {
        current -= FIT_FONT_STEP;
        doc.setFontSize(current);
    }
    return doc.splitTextToSize(text, maxWidth)[0] || '';
};

const drawBox = (doc, top, height) => {
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(BOX_LINE_WIDTH);
    doc.rect(MARGIN, top, contentWidth(doc), height);
};

const drawTitle = (doc) => {
    drawBox(doc, TITLE_TOP, TITLE_HEIGHT);
    setFont(doc, 'bold', TITLE_FONT_SIZE);
    doc.text(toPdfText(SHEET_TITLE), pageWidth(doc) / 2, TITLE_TOP + TITLE_HEIGHT / 2 + 1.3, { align: 'center' });
    return TITLE_TOP + TITLE_HEIGHT;
};

// "Label : value" on the left, value bold and underlined
const drawLeftPair = (doc, label, value, baseline) => {
    setFont(doc, 'normal', META_FONT_SIZE);
    const x = MARGIN + META_PAD;
    doc.text(label, x, baseline);
    const valueX = x + doc.getTextWidth(label);
    setFont(doc, 'bold', META_FONT_SIZE);
    doc.text(value, valueX, baseline);
    doc.setLineWidth(GRID_LINE_WIDTH);
    doc.line(valueX, baseline + UNDERLINE_OFFSET, valueX + doc.getTextWidth(value), baseline + UNDERLINE_OFFSET);
};

// "Label: value" right-aligned; the value is shrunk to fit half the row
const drawRightPair = (doc, label, value, baseline, color) => {
    const right = pageWidth(doc) - MARGIN - META_PAD;
    setFont(doc, 'normal', META_FONT_SIZE);
    const labelWidth = doc.getTextWidth(label);
    setFont(doc, 'bold', META_FONT_SIZE, color);
    const fitted = fitText(doc, value, contentWidth(doc) / 2 - labelWidth - META_PAD, META_FONT_SIZE);
    const valueWidth = doc.getTextWidth(fitted);
    doc.text(fitted, right, baseline, { align: 'right' });
    setFont(doc, 'normal', META_FONT_SIZE);
    doc.text(label, right - valueWidth, baseline, { align: 'right' });
};

const drawMetaRow = (doc, top, left, right) => {
    drawBox(doc, top, META_ROW_HEIGHT);
    const baseline = top + META_TEXT_OFFSET;
    drawLeftPair(doc, left[0], left[1], baseline);
    drawRightPair(doc, right[0], right[1], baseline, right[2]);
    return top + META_ROW_HEIGHT;
};

// Letter reference on the left and specification on the right, split by a line
const drawSpecsRow = (doc, top) => {
    drawBox(doc, top, META_ROW_HEIGHT);
    const middle = pageWidth(doc) / 2;
    doc.line(middle, top, middle, top + META_ROW_HEIGHT);
    setFont(doc, 'bold', META_FONT_SIZE);
    const half = contentWidth(doc) / 2 - 2 * META_PAD;
    const baseline = top + META_TEXT_OFFSET;
    doc.text(fitText(doc, toPdfText(LETTER_REFERENCE), half, META_FONT_SIZE), MARGIN + META_PAD, baseline);
    doc.text(fitText(doc, toPdfText(SPECIFICATION), half, META_FONT_SIZE), pageWidth(doc) - MARGIN - META_PAD, baseline, { align: 'right' });
    return top + META_ROW_HEIGHT;
};

const placeOf = (meta) => [meta.companyName, meta.plant].filter(Boolean).join(' - ') || EMPTY_CELL;

const drawHeader = (doc, sheet, meta) => {
    let bottom = drawTitle(doc);
    bottom = drawMetaRow(doc, bottom, ['Date : ', toPdfText(cellText(sheet.shiftDate))],
        ['Place of Inspection: ', toPdfText(placeOf(meta)), PLACE_RED]);
    bottom = drawMetaRow(doc, bottom, ['Shift: ', toPdfText(cellText(sheet.shift))],
        ['Location: ', toPdfText(cellText(sheet.location)), BLACK]);
    return drawSpecsRow(doc, bottom);
};

const pdfRow = (row) => row.cells.map((cell) => ({
    content: toPdfText(cell.content),
    colSpan: cell.colSpan,
    styles: { ...ROW_STYLES[row.kind], ...(cell.align ? { halign: cell.align } : {}) },
}));

// The whole sheet is one table, as in the RITES format; its header repeats on every page
const drawTable = (doc, sheet, startY) => {
    autoTable(doc, {
        theme: 'grid',
        startY,
        rowPageBreak: 'avoid',
        head: [TABLE_HEAD.map((cell) => ({ content: toPdfText(cell.content), colSpan: cell.colSpan }))],
        body: buildSheetRows(sheet).map(pdfRow),
        styles: {
            fontSize: TABLE_FONT_SIZE,
            halign: 'center',
            valign: 'middle',
            textColor: BLACK,
            lineColor: BLACK,
            lineWidth: GRID_LINE_WIDTH,
            cellPadding: CELL_PADDING,
            minCellHeight: MIN_CELL_HEIGHT,
            overflow: 'linebreak',
        },
        headStyles: { fillColor: WHITE, textColor: BLACK, fontStyle: 'bold', lineColor: BLACK, lineWidth: GRID_LINE_WIDTH },
        columnStyles: { 0: { cellWidth: SR_COLUMN_WIDTH }, 1: { cellWidth: ACTIVITY_COLUMN_WIDTH } },
        margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: FOOTER_SPACE },
    });
    return doc.lastAutoTable.finalY;
};

// Place / Date on the left and the inspecting official's signature on the right
const drawSignOff = (doc, sheet, meta, previousBottom) => {
    let top = previousBottom + SIGN_TOP_GAP;
    if (top + SIGN_BLOCK_HEIGHT > pageHeight(doc) - FOOTER_SPACE) {
        doc.addPage();
        top = MARGIN + SIGN_TOP_GAP;
    }
    setFont(doc, 'bold', SIGN_FONT_SIZE);
    doc.text(toPdfText(`Place: ${cellText(meta.plant)}`), MARGIN + META_PAD, top + 4);
    setFont(doc, 'normal', SIGN_FONT_SIZE);
    doc.text(toPdfText(`Date: ${cellText(sheet.shiftDate)}`), MARGIN + META_PAD, top + 9);

    const centre = pageWidth(doc) - MARGIN - SIGN_LINE_HALF - META_PAD;
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(GRID_LINE_WIDTH);
    doc.line(centre - SIGN_LINE_HALF, top, centre + SIGN_LINE_HALF, top);
    setFont(doc, 'bold', SIGN_FONT_SIZE);
    doc.text(SIGNATURE_LABEL, centre, top + 4, { align: 'center' });
    setFont(doc, 'bold', SIGN_ORG_FONT_SIZE, MUTED);
    doc.text(SIGNATURE_ORG, centre, top + 8, { align: 'center' });
};

const drawFooters = (doc, pageLabels) => {
    const total = doc.getNumberOfPages();
    for (let page = 1; page <= total; page += 1) {
        doc.setPage(page);
        setFont(doc, 'normal', FOOTER_FONT_SIZE, MUTED);
        const y = pageHeight(doc) - FOOTER_OFFSET;
        if (pageLabels[page]) doc.text(toPdfText(pageLabels[page]), MARGIN, y);
        doc.text(`Page ${page} of ${total}`, pageWidth(doc) - MARGIN, y, { align: 'right' });
    }
};

const pageLabel = (sheet, meta) => {
    const location = sheet.location ? ` | ${sheet.location}` : '';
    const generated = meta.generatedBy ? ` | Generated by ${meta.generatedBy} on ${meta.generatedOn}` : '';
    return `${meta.plant} | ${sheet.shiftDate} | ${shiftLabel(sheet.shift)}${location}${generated}`;
};

/**
 * Portrait A4 in the RITES Process Inspection Order for Sleeper format: every sheet (date + shift + location)
 * starts on a new page with the title, Date / Place, Shift / Location and letter / specification rows,
 * then one table of the reports and the inspecting official's sign-off.
 * meta: { plant, vendorCode, companyName, fromDate, toDate (yyyy-MM-dd), generatedBy, generatedOn }.
 * Returns null when there is no sheet.
 */
export const buildShiftAnnexureDoc = (sheets, meta) => {
    if (!Array.isArray(sheets) || sheets.length === 0) return null;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageLabels = {};
    sheets.forEach((sheet, index) => {
        if (index > 0) doc.addPage();
        const firstPage = doc.getNumberOfPages();
        const tableEnd = drawTable(doc, sheet, drawHeader(doc, sheet, meta));
        drawSignOff(doc, sheet, meta, tableEnd);
        for (let page = firstPage; page <= doc.getNumberOfPages(); page += 1) pageLabels[page] = pageLabel(sheet, meta);
    });
    drawFooters(doc, pageLabels);
    return doc;
};

export const downloadShiftAnnexurePdf = (sheets, meta) => {
    const doc = buildShiftAnnexureDoc(sheets, meta);
    if (!doc) return false;
    doc.save(buildFileName(meta, sheets));
    return true;
};

export const getShiftAnnexurePdfBlobUrl = (sheets, meta) => {
    const doc = buildShiftAnnexureDoc(sheets, meta);
    return doc ? doc.output('bloburl') : null;
};
