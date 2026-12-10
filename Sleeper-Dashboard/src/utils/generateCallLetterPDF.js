/**
 * Online Inspection Call Letter PDF Generator for Sleeper IE
 * Generates a properly formatted PDF matching the official RITES call letter format.
 * Uses jsPDF directly for robust formatting and reliable rendering.
 */

import jsPDF from 'jspdf';
import { getQtyUomRule, parseQty, roundQty } from './uomQuantity.js';

/**
 * Helper: safely get a value or fallback string
 */
const val = (v, fallback = '-') => (v !== null && v !== undefined && String(v).trim() !== '' ? String(v).trim() : fallback);

/**
 * Main function to generate and download the Call Letter PDF
 * @param {object} call - Call data object from the dashboard
 * @param {boolean} shouldDownload - Whether to trigger browser download immediately
 */
const resolveSleeperCaseNo = (rawCaseNo, rio) => {
    if (!rawCaseNo || !String(rawCaseNo).trim()) return null;
    const parts = String(rawCaseNo).split(',').map(s => s.trim()).filter(Boolean);
    if (parts.length === 0) return null;
    if (rio && String(rio).trim()) {
        const firstLetter = String(rio).trim().charAt(0).toUpperCase();
        const matched = parts.find(p => p.toUpperCase().startsWith(firstLetter));
        if (matched) return matched;
    }
    return parts[0] || null;
};

export const generateCallLetterPDF = (call, shouldDownload = true) => {
    if (!call) return null;

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 15;
    const tableWidth = pageW - margin * 2;
    const col1W = 70;
    const col2W = tableWidth - col1W;

    // ─── Colour palette ───────────────────────────────────────────────
    const BLACK = [0, 0, 0];
    const RED = [180, 0, 0];
    const DARK = [30, 30, 30];
    const GRAY_BG = [245, 245, 245];
    const BORDER = [180, 180, 180];

    let y = margin; // current Y cursor

    // ─── Utility helpers ─────────────────────────────────────────────
    const setFont = (style = 'normal', size = 9, color = BLACK) => {
        doc.setFont('helvetica', style);
        doc.setFontSize(size);
        doc.setTextColor(...color);
    };

    /**
     * Check remaining page space and add new page if needed
     */
    const checkPageBreak = (needed = 20) => {
        if (y + needed > pageH - margin) {
            doc.addPage();
            y = margin;
        }
    };

    /**
     * Draw a two-column table row
     */
    const drawRow = (label, value, opts = {}) => {
        const labelLines = doc.splitTextToSize(label, col1W - 4);

        let valLinesCount = 1;
        const textVal = typeof value === 'object' && !Array.isArray(value) ? (value?.text || '') : val(value);
        if (textVal && !opts.valueFn) {
            valLinesCount = doc.splitTextToSize(textVal, col2W - 4).length;
        }

        const maxLines = Math.max(labelLines.length, valLinesCount);
        const calculatedH = maxLines * 4.5 + 4.5;
        const rowH = Math.max(opts.rowH || 9, calculatedH);

        const labelBold = opts.labelBold || false;
        const valueFn = opts.valueFn || null;

        checkPageBreak(rowH + 2);

        // Row background
        if (opts.bg) {
            doc.setFillColor(...opts.bg);
            doc.rect(margin, y, tableWidth, rowH, 'F');
        }

        // Draw cell borders
        doc.setDrawColor(...BORDER);
        doc.setLineWidth(0.2);
        doc.rect(margin, y, col1W, rowH);
        doc.rect(margin + col1W, y, col2W, rowH);

        // Label text
        setFont(labelBold ? 'bold' : 'normal', 9, DARK);
        const labelLineH = 4.5;
        const labelBlockH = labelLines.length * labelLineH;
        const labelStartY = y + (rowH - labelBlockH) / 2 + 3.0;
        labelLines.forEach((line, i) => {
            doc.text(line, margin + 2, labelStartY + i * labelLineH);
        });

        // Value text
        if (valueFn) {
            valueFn(margin + col1W + 2, y + rowH / 2 + 1.5);
        } else if (Array.isArray(value)) {
            // Segments with different colours
            let xOff = margin + col1W + 2;
            value.forEach(seg => {
                setFont('normal', 9, seg.color || RED);
                doc.text(seg.text, xOff, y + rowH / 2 + 1.5);
                xOff += doc.getTextWidth(seg.text) + 1;
            });
        } else {
            setFont('normal', 9, typeof value === 'object' && value?.color ? value.color : RED);
            // Clip long text within cell
            const maxW = col2W - 4;
            const lines = doc.splitTextToSize(textVal, maxW);
            const lineH = 4.5;
            const valBlockH = lines.length * lineH;
            const valStartY = y + (rowH - valBlockH) / 2 + 3.0;
            lines.forEach((line, i) => {
                doc.text(line, margin + col1W + 2, valStartY + i * lineH);
            });
        }

        y += rowH;
    };

    /**
     * Draw a full-width row spanning both columns
     */
    const drawFullRow = (text, opts = {}) => {
        const rowH = opts.rowH || 10;
        checkPageBreak(rowH + 2);

        if (opts.bg) {
            doc.setFillColor(...opts.bg);
            doc.rect(margin, y, tableWidth, rowH, 'F');
        }
        doc.setDrawColor(...BORDER);
        doc.setLineWidth(0.2);
        doc.rect(margin, y, tableWidth, rowH);
        setFont(opts.bold ? 'bold' : 'normal', opts.size || 9, opts.color || DARK);
        const lines = doc.splitTextToSize(text, tableWidth - 4);
        let ty = y + 3.5;
        lines.forEach(line => {
            doc.text(line, margin + 2, ty);
            ty += 4.5;
        });
        y += rowH;
    };

    /**
     * Draw a bold centered title row
     */
    const drawTitleRow = (text) => {
        const rowH = 11;
        checkPageBreak(rowH + 2);
        doc.setFillColor(...GRAY_BG);
        doc.rect(margin, y, tableWidth, rowH, 'F');
        doc.setDrawColor(...BORDER);
        doc.setLineWidth(0.2);
        doc.rect(margin, y, tableWidth, rowH);
        setFont('bold', 11, BLACK);
        doc.text(text, pageW / 2, y + rowH / 2 + 1.5, { align: 'center' });
        y += rowH;
    };

    // ═══════════════════════════════════════════════════════════════════
    // HEADER SECTION
    // ═══════════════════════════════════════════════════════════════════
    const now = new Date();
    const printDateTime = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}, ${now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }).toLowerCase()}`;
    const callNumberStr = val(call.callNumber || call.callNo || call.call_no || call.requestId);

    setFont('normal', 7.5, [100, 100, 100]);
    doc.text(
        `Generated on: ${printDateTime}  |  Call No: ${callNumberStr}  |  System: RITES Sarthi`,
        pageW / 2,
        y + 5,
        { align: 'center' }
    );
    y += 8;

    drawTitleRow('Online Inspection Call Letter');
    y += 2;

    // FROM row
    const vendorNameStr = call.vendorName || call.companyName || call.firmDetails || call.vendor_name || '-';
    const rawAddress = call.unitAddress || call.vendorAddress || call.location || '';
    const fromValue = (rawAddress && rawAddress !== vendorNameStr && !String(vendorNameStr).toLowerCase().includes(String(rawAddress).toLowerCase()))
        ? `${vendorNameStr} - ${rawAddress}`
        : vendorNameStr;
    drawRow('From', fromValue || '-', { rowH: 9 });

    // DATE row
    const rawDate = call.submissionDateTime || call.callDate || call.submissionDate || call.created_at || call.desiredInspectionDate;
    const formattedDate = rawDate
        ? (String(rawDate).includes('T') ? String(rawDate).split('T')[0] : String(rawDate))
        : new Date().toLocaleDateString('en-GB');
    drawRow('Date', formattedDate, { rowH: 9 });

    // TO row
    const getRioAddress = () => {
        const scrCodeToRio = {
            'ECR': 'ERIO', 'ER': 'ERIO', 'SER': 'ERIO', 'ECOR': 'ERIO',
            'NR': 'NRIO', 'NWR': 'NRIO', 'NFR': 'NRIO', 'NER': 'NRIO',
            'NCR': 'CRIO', 'CR': 'CRIO', 'WCR': 'CRIO',
            'WR': 'WRIO', 'SWR': 'WRIO',
            'SR': 'SRIO', 'SCR': 'SRIO',
        };
        const rawScrCode = String(call.scrCode || call.rlyShortName || '').trim().toUpperCase();
        const rioFromScr = rawScrCode ? (scrCodeToRio[rawScrCode] || null) : null;
        let rioName = String(call.rio || call.rioCode || call.rioName || rioFromScr || 'CRIO').toUpperCase();

        if (rioName.includes('CRIO') || rioName.includes('CR') || rioName.includes('CENTRAL')) {
            return [
                '(SBU Head/CRIO)',
                'CENTRAL REGION INSPECTION OFFICE',
                'RITES LTD. (A Govt. of India Enterprise)',
                '50, EXPANSION BUIDING,BHILAI STEEL PLANT AREA',
                'BHILAI -490001',
                '0788-2227365, sbu.cinsp@rites.com'
            ].join('\n');
        } else if (rioName.includes('ERIO') || rioName.includes('ER')) {
            return [
                '(SBU Head, ERIO)',
                'Eastern Region Inspection Office',
                'RITES LTD. (A Govt. of India Enterprise)',
                'OJAS BHAWAN, 7TH FLOOR, PLOT NO. DJ/20, STREET NO.326,',
                'ACTION AREA 1D, NEW TOWN, KOLKATA - 700 156',
                '033-23572946, sbu.einsp@rites.com'
            ].join('\n');
        } else if (rioName.includes('WRIO') || rioName.includes('WR')) {
            return [
                '(SBU Head/WRIO)',
                'WESTERN REGION INSPECTION OFFICE',
                'RITES LTD. (A Govt. of India Enterprise)',
                '5TH FLOOR, REGENT CHAMBER, ABOVE STATUS RESTAURANT,',
                'NARIMAN POINT, MUMBAI - 400021',
                '022-22026130, sbu.winsp@rites.com'
            ].join('\n');
        } else if (rioName.includes('SRIO') || rioName.includes('SR')) {
            return [
                '(SBU Head/SRIO)',
                'SOUTHERN REGION INSPECTION OFFICE',
                'RITES LTD. (A Govt. of India Enterprise)',
                'CTS BUILDING - 2ND FLOOR, BSNL COMPLEX, NO. 16,',
                'GREAMS ROAD CHENNAI - 600006',
                '044-28292728, sbu.sinsp@rites.com'
            ].join('\n');
        }
        return [
            '(SBU Head/NRIO)',
            'NORTHERN REGION INSPECTION OFFICE',
            'RITES LTD. (A Govt. of India Enterprise)',
            '12TH FLOOR, CORE-2, SCOPE MINAR,',
            'LAXMI NAGAR, DELHI-110092',
            '011-22402502, sbu.ninsp@rites.com'
        ].join('\n');
    };
    drawRow('To', getRioAddress(), { color: DARK });

    // Body text block
    y += 1;
    const bodyText = 'Dear Sir,\nPlease arrange to inspect following goods lying ready with us. It is certified that the stores offered conform to governing specifications.';
    drawFullRow(bodyText, { rowH: 12 });

    // Inspection Call Number
    drawRow('Inspection Call Number', callNumberStr, { rowH: 9 });

    // Case Number
    const rawCaseNo = call.caseNo || call.case_no || call.ibsCaseNo || call.poCaseNo;
    const resolvedCaseNo = resolveSleeperCaseNo(rawCaseNo, call.rio || call.rioCode || (typeof localStorage !== 'undefined' && localStorage.getItem('plantRio')));
    drawRow('Case No.', val(resolvedCaseNo || rawCaseNo), { rowH: 9 });

    // IE
    const rawIeName = call.assignedIeName || call.ieName || call.assignedIE;
    const isIeAssigned = rawIeName && rawIeName !== 'Not Assigned' && rawIeName !== '-';
    const ieMobile = call.assignedIeMobile || call.ieMobile;
    const ieValue = isIeAssigned
        ? `${rawIeName}${ieMobile ? ' (' + ieMobile + ')' : ''}`
        : '-';
    drawRow('IE', ieValue, { rowH: 9 });

    // Stage of Inspection
    drawRow('Stage of Inspection', { text: 'Final Inspection', color: DARK }, { rowH: 9 });

    // PO Number & Date
    let poBase = '-';
    if (call.rlyPoSr && call.rlyPoSr !== '-') {
        poBase = call.rlyPoSr;
    } else {
        let rawPo = String(call.poNumber || call.poNo || '').trim();
        let rly = String(call.rlyShortName || '').trim();
        let sr = String(call.poSerialNo || call.srNo || call.itemSrNo || '').trim();
        
        if (rly && rawPo.toUpperCase().startsWith(rly.toUpperCase() + ' /')) {
            rawPo = rawPo.substring(rly.length + 2).trim();
        } else if (rly && rawPo.toUpperCase().startsWith(rly.toUpperCase() + '/')) {
            rawPo = rawPo.substring(rly.length + 1).trim();
        }
        
        if (sr && (rawPo.endsWith('/ ' + sr) || rawPo.endsWith('/' + sr))) {
            sr = '';
        }

        const parts = [
            rly && rly !== '-' ? rly : null,
            rawPo && rawPo !== '-' ? rawPo : null,
            sr && sr !== '-' ? sr : null
        ].filter(Boolean);
        poBase = parts.join(' / ') || '-';
    }
    // Deduplicate any repeated railway prefix e.g. "WR / WR / 26265431204011 / 022" -> "WR / 26265431204011 / 022"
    poBase = poBase.replace(/^([A-Za-z]+)\s*\/\s*\1\s*\//, '$1 /');
    const poValue = [
        poBase,
        call.poDate ? `Date of PO: ${call.poDate}` : ''
    ].filter(Boolean).join('\n');
    drawRow('PO Number & Date', poValue);

    // PO Sr. No Item Description
    const itemDescText = val(call.itemDesc || call.itemDescription || 'MANUFACTURE AND SUPPLY OF PRESTRESSED MONO-BLOCK CONCRETE LINE SLEEPERS (RT-8746) (PRETENSIONED TYPE) FOR BROAD GAUGE(1673 MM)');
    drawRow('PO Sr. No Item Description', itemDescText);

    // Product Selected By Vendor
    const prodName = call.productType || call.productSelectedByVendor || call.product || call.sleeperType || 'Prestressed Concrete Sleepers';
    drawRow('Product Selected By Vendor', val(prodName), { rowH: 9 });

    // Quantity formatter
    const isSetType = (str) => {
        const s = String(str || '').toUpperCase();
        return s.includes('SET') || s.includes('PNC') || s.includes('TURNOUT') || s.includes('4865') || s.includes('9790') || s.includes('4218') || s.includes('4732') || s.includes('DERAIL');
    };
    const rawUom = call.uom || call.unit || call.callUnit;
    // A UOM configured in QTY_UOM_RULES (e.g. RMT / Mtr) is a measured quantity: never a Set call, shown in the PO's own UOM
    const qtyRule = getQtyUomRule(call.uom, call.callUnit, call.unit);
    // The PO item's own UOM decides when it is known; the sleeper type / description is only a guess
    // (e.g. "Sleepers SEJ ... for Turnouts" is ordered in Nos.).
    const hasExplicitUom = rawUom != null && String(rawUom).trim() !== '';
    const isSetUom = !qtyRule && (hasExplicitUom
        ? String(rawUom).toUpperCase().includes('SET')
        : (isSetType(call.sleeperType) || isSetType(call.itemDesc) || isSetType(prodName)));
    const effectiveUom = isSetUom ? 'Set' : (rawUom || 'Nos.');
    const formatQtyWithUom = (qtyVal, defaultUom = effectiveUom) => {
        if (qtyVal === null || qtyVal === undefined || String(qtyVal).trim() === '') return '-';
        const str = String(qtyVal).trim();
        if (/[a-zA-Z]/.test(str)) return str;
        return `${str} ${defaultUom}`;
    };

    // PO Sr. No. Qty
    const rawPoSrQty = (call.poQty !== undefined && call.poQty !== null && String(call.poQty).trim() !== '' && String(call.poQty) !== '-')
        ? call.poQty
        : (call.poSrQty
            ? call.poSrQty
            : (call.orderedQty
                ? call.orderedQty
                : (call.poQuantity ? call.poQuantity : '-')));
    drawRow('PO Sr. No. Qty', formatQtyWithUom(rawPoSrQty), { rowH: 9 });

    // Call Qty
    let callQtyDisplay;
    if (qtyRule) {
        // Measured UOM: Call Qty is the declared offered qty (decimals kept), not a sleeper count
        const measuredSource = (call.callQty !== undefined && call.callQty !== null && String(call.callQty).trim() !== '')
            ? call.callQty
            : call.totalOffered;
        callQtyDisplay = (measuredSource !== undefined && measuredSource !== null && String(measuredSource).trim() !== '')
            ? `${roundQty(parseQty(measuredSource), qtyRule.decimals).toFixed(qtyRule.decimals)} ${effectiveUom}`
            : '-';
    } else if (isSetUom) {
        // If UOM = Set: show total offered quantity (in sets)
        let setQty = 1;
        if (call.offeredSetsQuantity != null && Number(call.offeredSetsQuantity) > 0) {
            setQty = Number(call.offeredSetsQuantity);
        } else if (call.toBeOffered != null && Number(call.toBeOffered) > 0) {
            setQty = Number(call.toBeOffered);
        } else if (call.totalOffered != null && Number(call.totalOffered) > 0) {
            setQty = Number(call.totalOffered);
        } else if (call.callQty != null && Number(String(call.callQty).replace(/\D/g, '')) > 0) {
            setQty = Number(String(call.callQty).replace(/\D/g, ''));
        }
        callQtyDisplay = `${setQty} Set`;
    } else {
        // If UOM = Nos: show total offered + total rejected
        let totalNos;
        const totalOfferedVal = (call.totalOffered != null && !isNaN(Number(call.totalOffered)) && Number(call.totalOffered) > 0)
            ? Number(call.totalOffered)
            : null;
        const totalRejectedVal = (call.totalRejected != null && !isNaN(Number(call.totalRejected)))
            ? Number(call.totalRejected)
            : (call.rejectedCount != null ? Number(call.rejectedCount) : (call.rejectedQty != null ? Number(call.rejectedQty) : 0));

        // The call-letter API counts the call's own offered sleepers (good + rejected) after any modification;
        // it sends that as callQty with callUnit "Nos." and wins over list-row totals, which can be stale.
        const apiCallQty = String(call.callUnit || '').toLowerCase().startsWith('nos')
            && call.callQty != null && !isNaN(Number(call.callQty)) && Number(call.callQty) > 0
            ? Number(call.callQty) : null;

        if (apiCallQty != null) {
            totalNos = apiCallQty;
        } else if (totalOfferedVal != null) {
            totalNos = totalOfferedVal + totalRejectedVal;
        } else if (call.heatDetails && Array.isArray(call.heatDetails) && call.heatDetails.length > 0) {
            let sumOffered = 0;
            let sumRejected = 0;
            call.heatDetails.forEach(h => {
                const g = h.goodCount != null ? Number(h.goodCount) : (h.goodSleepers ? (Array.isArray(h.goodSleepers) ? h.goodSleepers.length : Number(h.goodSleepers)) : 0);
                const r = h.badCount != null ? Number(h.badCount) : (h.badSleepers ? (Array.isArray(h.badSleepers) ? h.badSleepers.length : Number(h.badSleepers)) : 0);
                sumOffered += (g || 0);
                sumRejected += (r || 0);
            });
            totalNos = sumOffered + sumRejected;
        } else if (call.batchesSelected && Array.isArray(call.batchesSelected) && call.batchesSelected.length > 0) {
            let sumOffered = 0;
            let sumRejected = 0;
            call.batchesSelected.forEach(b => {
                const g = b.goodSleepers ? (Array.isArray(b.goodSleepers) ? b.goodSleepers.length : Number(b.goodSleepers)) : (Number(b.goodSleepersCount || 0));
                const r = b.badSleepers ? (Array.isArray(b.badSleepers) ? b.badSleepers.length : Number(b.badSleepers)) : (Number(b.badSleepersCount || 0));
                sumOffered += (g || 0);
                sumRejected += (r || 0);
            });
            totalNos = sumOffered + sumRejected;
        } else if (call.callQty && !isNaN(Number(String(call.callQty).replace(/\D/g, '')))) {
            totalNos = Number(String(call.callQty).replace(/\D/g, ''));
        } else if (call.qtyOffered && !isNaN(Number(call.qtyOffered))) {
            totalNos = Number(call.qtyOffered) + totalRejectedVal;
        } else {
            let acceptedCount = Number(call.acceptedQty || call.acceptedCount || call.goodSleepersCount || 0);
            let rejectedCount = Number(call.rejectedQty || call.rejectedCount || call.badSleepersCount || call.totalRejected || 0);
            totalNos = (acceptedCount + rejectedCount > 0) ? (acceptedCount + rejectedCount) : '-';
        }

        callQtyDisplay = (totalNos !== '-' && totalNos != null) ? `${totalNos} Nos.` : '-';
    }

    drawRow('Call Qty', callQtyDisplay, { rowH: 9 });

    // DP Dates
    drawRow('Original DP Date', val(call.deliveryDate || call.originalDeliveryDate || call.origDp || call.dpDate), { rowH: 9 });
    drawRow('Ext DP Date', val(call.extendedDeliveryDate || call.extDp || call.extDpDate), { rowH: 9 });
    drawRow('Desired Date of Inspection', val(call.desiredInspectionDate || call.callDate || formattedDate), { rowH: 9 });

    // Purchaser / Consignee / Bill Paying Authority
    const formatTildeStr = (str) => {
        if (!str) return '-';
        return String(str).includes('~')
            ? String(str).split('~').map(s => s.trim()).filter(s => s && s !== '#').join(', ')
            : String(str);
    };
    drawRow('Purchaser', formatTildeStr(call.purchaserDetail || call.purchasingAuthority), { rowH: 9 });
    drawRow('Consignee', formatTildeStr(call.consigneeDetail || call.consignee || call.consigneeName), { rowH: 9 });
    drawRow('Bill Paying Authority', formatTildeStr(call.billPayOffDesc || call.billPayingOfficer || call.billPayingAuthority), { rowH: 9 });

    // Manufacturer
    drawRow("Manufacturer's Name", val(call.manufacturerName || call.vendorName || call.vendor?.name), { rowH: 9 });

    // Place of Inspection
    const poiVal = call.placeOfInspection || call.plantName || call.plantId || rawAddress || '-';
    drawRow('Place of Inspection', val(poiVal), { rowH: 9 });

    // Offered Installment Number
    drawRow('Offered Installment Number', val(call.submissionCount || call.offeredInstallmentNo || '1'), { rowH: 9 });

    // Raw Material & Accepted Qty
    drawRow('Raw Material Qty Already Passed for this PO Sr. No.', val(call.rawMaterialQtyPassed, 'N/A'), { rowH: 9 });
    const resolvedFinalAccepted = (call.finalAcceptedQty && call.finalAcceptedQty !== '0 Nos.' && call.finalAcceptedQty !== '0')
        ? call.finalAcceptedQty
        : (call.acceptedQty != null
            ? `${call.acceptedQty} ${effectiveUom}`
            : (call.goodSleepersCount != null
                ? `${call.goodSleepersCount} ${effectiveUom}`
                : (call.finalAcceptedQty || '0 Nos.')));
    drawRow('Final Accepted Qty of this PO Sr. No.', formatQtyWithUom(resolvedFinalAccepted), { rowH: 9 });
    drawRow('Total PO Quantity', formatQtyWithUom(call.totalPoQty || call.poQuantity || call.poQty), { rowH: 9 });
    drawRow('Total PO Value', val(call.totalPoValue || call.poValue), { rowH: 9 });

    // Batches Details
    let batchDisplay = '-';
    if (call.heatDetails && call.heatDetails.length > 0) {
        batchDisplay = call.heatDetails.map(h => {
            const good = h.goodCount != null ? Number(h.goodCount) : (h.goodSleepers ? (Array.isArray(h.goodSleepers) ? h.goodSleepers.length : Number(h.goodSleepers)) : null);
            const rej = h.badCount != null ? Number(h.badCount) : (h.badSleepers ? (Array.isArray(h.badSleepers) ? h.badSleepers.length : Number(h.badSleepers)) : 0);
            const total = (good != null) ? (good + (rej || 0)) : (h.qtyOffered || '-');
            
            let tc = val(h.tcNo);
            if (tc && tc.includes('Good:')) {
                tc = tc.replace(/Good:/g, 'Accepted:');
            }
            if (tc && (tc.includes('Accepted:') || tc.includes('Good:'))) {
                return `${h.heatNo || 'Batch'}: ${tc}, Total Offered: ${val(total)} Nos.`;
            }
            return `${h.heatNo || 'Batch'}: Accepted: ${good != null ? good : '-'}${rej > 0 ? ' | Rejected: ' + rej : ''}, Total Offered: ${val(total)} Nos.`;
        }).join('\n');
    } else if (call.batchesSelected && call.batchesSelected.length > 0) {
        batchDisplay = call.batchesSelected.map(b => {
            const good = b.goodSleepers ? (Array.isArray(b.goodSleepers) ? b.goodSleepers.length : Number(b.goodSleepers)) : 0;
            const rej = b.badSleepers ? (Array.isArray(b.badSleepers) ? b.badSleepers.length : Number(b.badSleepers)) : 0;
            const total = good + rej;
            return `Batch ${b.batchNo}: Accepted: ${good}${rej > 0 ? ' | Rejected: ' + rej : ''}, Total Offered: ${total} Nos.`;
        }).join('\n');
    } else if (call.batches) {
        batchDisplay = `Total Batches Offered: ${call.batches} | Total Sleepers: ${call.qtyOffered || call.totalOffered || '-'}`;
    }
    drawRow('Batches / Stores Details to be offered', batchDisplay);

    // Remarks
    drawRow('Remarks', val(call.remarks || call.remark), { rowH: 9 });

    // Terms & Closing
    drawFullRow('I hereby accept all the Terms and Conditions.', { rowH: 8, bold: false });
    y += 2;
    drawFullRow('Thanking you,', { rowH: 7 });
    drawFullRow('Yours Faithfully,', { rowH: 7 });

    const cleanContactName = formatTildeStr(call.contactPersonName || call.vendorName || call.vendor?.name);
    drawRow('Name', val(cleanContactName), { rowH: 9 });
    drawRow('Mobile', val(call.contactMobile || call.mobile || call.contactPhone), { rowH: 9 });
    drawRow('Vendor Email', val(call.contactEmail || call.email), { rowH: 9 });

    // Save
    if (shouldDownload) {
        const filename = `Call_Letter_${String(callNumberStr).replace(/[^a-zA-Z0-9-_]/g, '_')}.pdf`;
        doc.save(filename);
    }
    return doc;
};

export default generateCallLetterPDF;
