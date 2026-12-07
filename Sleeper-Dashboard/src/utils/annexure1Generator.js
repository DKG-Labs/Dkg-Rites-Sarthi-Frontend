import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

// Helper for formatting date as DD.MM.YYYY
export const formatIcDate = (val) => {
    if (!val) return '-';
    const s = String(val).trim();
    if (/^\d{2}\.\d{2}\.\d{4}$/.test(s)) return s;
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return s.replace(/\//g, '.');
    try {
        const d = new Date(s);
        if (!isNaN(d.getTime())) {
            const day = String(d.getDate()).padStart(2, '0');
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const year = d.getFullYear();
            return `${day}.${month}.${year}`;
        }
    } catch (_) {}
    return s.split('T')[0] || s;
};

// Helper for Drawing No. (preserves exact drawing number e.g. "WB: RT-8746")
export const cleanDrawingNo = (val) => {
    if (!val) return '-';
    return String(val).trim() || '-';
};

// Helper for mapping defect/rejection reason to standard abbreviation
export const mapDefectToAbbr = (defectStr, defaultAbbr = 'SD') => {
    if (!defectStr) return defaultAbbr;
    const s = String(defectStr).toUpperCase().trim();

    // Check direct 2-4 letter abbreviation codes
    if (/^[A-Z]{2,4}$/.test(s)) return s;

    // Check if bracketed abbreviation already exists like "(OGL)" or "(SD)"
    const pMatch = s.match(/\(([A-Z]{2,4})\)/);
    if (pMatch) return pMatch[1].trim();

    // Rail Seat / Toe Gap / Outer Gauge with a side: "(+)" = Loose, "(-)" = Tight.
    // Same rule as the backend's mapSidedDimensionCode; only the parameter part (before ':') is matched.
    const isPlus = s.includes('(+)');
    const isMinus = s.includes('(-)');
    if (isPlus !== isMinus) {
        const param = s.includes(':') ? s.slice(0, s.indexOf(':')).trim() : s;
        if (param.includes('OUTER') && param.includes('GAUGE')) return isPlus ? 'OGL' : 'OGT';
        if (param.includes('SEAT')) return isPlus ? 'RSL' : 'RST';
        if (param.includes('TOE') && param.includes('GAP')) return isPlus ? 'TGL' : 'TGT';
    }

    // Outer Gauge check (+ / - / loose / tight)
    if (s.includes('OUTER') && s.includes('GAUGE') && (s.includes('LOOSE') || s.includes('+'))) return 'OGL';
    if (s.includes('OUTER') && s.includes('GAUGE') && (s.includes('TIGHT') || s.includes('-'))) return 'OGT';

    // Rail seat checks
    if (s.includes('TIGHT') && s.includes('SEAT')) return 'RST';
    if (s.includes('LOOSE') && s.includes('SEAT')) return 'RSL';
    if (s.includes('SEAT') && (s.includes('DEFECT') || s.includes('DAMAGE') || s.includes('SLOPE'))) return 'RSD';

    // Toe gap checks
    if (s.includes('TOE') && s.includes('GAP') && (s.includes('LOOSE') || s.includes('+'))) return 'TGL';
    if (s.includes('TOE') && s.includes('GAP') && (s.includes('TIGHT') || s.includes('-'))) return 'TGT';

    // Inserts
    if (s.includes('INSERT') && s.includes('TILT')) return 'IT';
    if (s.includes('INSERT') && (s.includes('OUT') || s.includes('MISSING'))) return 'IO';
    if (s.includes('INSERT') && s.includes('SINK')) return 'IS';

    // End damage / broken
    if (s.includes('END') && (s.includes('BROKEN') || s.includes('BREAK'))) return 'EB';
    if (s.includes('END') && (s.includes('DAMAGE') || s.includes('DAMAGED'))) return 'ED';

    // Track circuit
    if (s.includes('FTC') || s.includes('TRACK CIRCUIT') || s.includes('NFTC')) return 'NFTC';

    // Honeycombing
    if (s.includes('END') && s.includes('HONEY')) return 'EHC';
    if (s.includes('SURFACE') && s.includes('HONEY')) return 'SHC';
    if (s.includes('HONEY')) return 'SHC';

    // General Surface (Visual Checking / Surface Defect / Surface Damage)
    if (s.includes('SURFACE') || s.includes('VISUAL') || s.includes('SD')) return 'SD';

    // Cracks & Demoulding
    if (s.includes('CRACK') || s.includes('RC')) return 'RC';
    if (s.includes('DEMOULD') || s.includes('RD') || s.includes('DAMAGE')) return 'RD';

    // MOR / Static Bending Test / Moment of Failure
    if (s.includes('FAILURE') || s.includes('MF') || s.includes('MOR') || s.includes('STATIC BEND') || s.includes('SBT') || s.includes('MOMENT OF')) return 'MF';

    // General Dimension
    if (s.includes('GAUGE') || s.includes('DIMENSION') || s.includes('DIM') || s.includes('CRITICAL') || s.includes('NON-CRITICAL')) return 'RSD';

    // Epoxy
    if (s.includes('EPOXY') || s.includes('ET')) return 'ET';

    return defaultAbbr;
};

// Categorize defect into 'sbt', 'dim', 'surf', or 'oth'
export const classifyRejection = (defectStr, abbr = '') => {
    const a = (abbr || mapDefectToAbbr(defectStr, '')).toUpperCase().trim();
    const s = String(defectStr || '').toUpperCase().trim();

    // 1. SBT (Moment of Resistance / Static Bending Test / Moment of Failure)
    if (['MF', 'SBT'].includes(a) || s.includes('MOR') || s.includes('STATIC BEND') || s.includes('SBT') || s.includes('MOMENT OF') || s.includes('FAILURE')) {
        return 'sbt';
    }

    // 2. Dim (Dimensional Rejection)
    if (['OGL', 'OGT', 'RSD', 'RSL', 'RST', 'TGL', 'TGT', 'RG'].includes(a) ||
        s.includes('DIMENSION') || s.includes('GAUGE') || s.includes('RAIL SEAT') || s.includes('TOE GAP') || s.includes('OUTER GAUGE') || s.includes('CRITICAL DIM')) {
        return 'dim';
    }

    // 3. Surf (Surface Defect Rejection)
    if (['SD', 'SHC', 'EHC', 'RC', 'RD'].includes(a) ||
        s.includes('SURFACE') || s.includes('VISUAL') || s.includes('HONEY') || s.includes('CRACK') || s.includes('DEMOULD') || s.includes('DAMAGE')) {
        return 'surf';
    }

    // 4. Oth (Other: Insert tilt/sink/out, broken end, track circuit, epoxy, etc.)
    return 'oth';
};

// Format sleeper rejection entry as sleeperNo (ABBR)
export const formatRejectionSleeper = (item) => {
    if (!item) return '';
    if (typeof item === 'string') {
        const trimmed = item.trim();
        if (/\([A-Z]{2,4}\)\s*$/i.test(trimmed)) return trimmed; // already "12A (TGL)"; "12A Rail Seat (+)" is mapped below
        const parts = trimmed.split(/\s+/);
        if (parts.length > 1) {
            const sleeperNo = parts[0];
            const reasonStr = parts.slice(1).join(' ');
            return `${sleeperNo} (${mapDefectToAbbr(reasonStr)})`;
        }
        return `${trimmed} (SD)`;
    }
    if (typeof item === 'object') {
        const sleeperNo = item.sleeperNo || item.id || item.displayNo || '';
        const reason = item.rejectionReason || item.reason || item.defect || item.subReason || item.defectType || '';
        const fallbackAbbr = item.moduleId === 6 ? 'MF' : (item.moduleId === 2 || item.moduleId === 3 ? 'RSD' : (item.moduleId === 4 ? 'RD' : 'SD'));
        const abbr = mapDefectToAbbr(reason, fallbackAbbr);
        return `${sleeperNo} (${abbr})`;
    }
    return String(item);
};

// Cleans compound MF sample representations like "Shed 2 + 22 + A" into standard sleeper format "22A"
export const cleanMfSleeperNo = (s) => {
    if (!s) return '';
    const trimmed = String(s).trim();
    if (trimmed.includes('+')) {
        const parts = trimmed.split('+').map(p => p.trim());
        let bench = '';
        let mould = '';
        for (const p of parts) {
            if (/^shed/i.test(p)) continue;
            if (/^\d+$/.test(p)) bench = p;
            else if (/^[a-zA-Z]$/.test(p)) mould = p.toUpperCase();
            else if (/^\d+[a-zA-Z]+$/.test(p)) return p.toUpperCase();
        }
        if (bench || mould) return `${bench}${mould}`;
    }
    return trimmed;
};

// ---- Main IE rejections added while issuing the IC ----
// The call letter's batches hold only what was offered; the Main IE's own rejections are saved separately
// (GET /MainIe-finalcallsleeperInspection/call-no/{callNo}). Each such sleeper moves from the batch's good
// list to its rejection list, so Offered totals stay the same.
const BATCH_PREFIX = /^batch\s*[-_:]*\s*/i; // same prefix rule as CallLetterServiceImpl
const CODE_WITH_ABBR = /^([^(]+)\s*\(([^)]+)\)$/; // "12A (RSD)"

const normBatchNo = (b) => String(b || '').trim().replace(BATCH_PREFIX, '').toUpperCase();

// Sleeper number as written in a list entry: "12A", "12A (RSD)" or { sleeperNo / sleeperCode }
const sleeperEntryText = (entry) => {
    const raw = entry && typeof entry === 'object'
        ? (entry.sleeperNo || entry.sleeperCode || entry.displayNo || '')
        : entry;
    const s = String(raw ?? '').trim();
    const m = s.match(CODE_WITH_ABBR);
    return m ? m[1].trim() : s;
};
const sleeperCode = (entry) => sleeperEntryText(entry).replace(/\s+/g, '').toUpperCase();
const mfSleeperCode = (entry) => sleeperCode(cleanMfSleeperNo(sleeperEntryText(entry)));

const castDateKey = (d) => { const f = formatIcDate(d); return f === '-' ? '' : f; };
const csvToList = (csv) => String(csv || '').split(',').map(s => s.trim()).filter(Boolean);

// Removes the first entry with that sleeper code (a number can repeat in a turnout batch)
const withoutOne = (list, code, toCode = sleeperCode) => {
    const idx = list.findIndex(e => toCode(e) === code);
    return idx === -1 ? list : [...list.slice(0, idx), ...list.slice(idx + 1)];
};

// The annexure reads an accepted count only when Number(count) >= 0, so only such values are adjusted
const minusOne = (val) => (Number(val) >= 0 ? Math.max(0, Number(val) - 1) : val);

const findMainIeBatch = (batch, mainIeBatches, batchNoCount) => {
    const key = normBatchNo(batch.batchNo || batch.name);
    const sameNo = key ? mainIeBatches.filter(ie => normBatchNo(ie?.batchNo) === key) : [];
    if (sameNo.length === 0) return null;
    const date = castDateKey(batch.castDate || batch.castingDate || batch.date);
    const sameDate = date ? sameNo.find(ie => castDateKey(ie.dateCasted) === date) : null;
    if (sameDate) return sameDate;
    // Batch numbers can repeat (cast on different dates): match on the number alone only when it is unique
    return batchNoCount[key] === 1 ? sameNo[sameNo.length - 1] : null;
};

// Takes the sleeper out of the accepted bucket it was counted in (ET, MF or normal)
const releaseAcceptedSleeper = (next, code) => {
    const inList = (csv, arr, toCode) =>
        (typeof csv === 'string' && csvToList(csv).some(e => toCode(e) === code)) ||
        (Array.isArray(arr) && arr.some(e => toCode(e) === code));

    if (inList(next.etNo, next.etSleepers, sleeperCode)) {
        next.etAccepted = minusOne(next.etAccepted);
        if (typeof next.etNo === 'string') next.etNo = withoutOne(csvToList(next.etNo), code).join(', ');
        if (Array.isArray(next.etSleepers)) next.etSleepers = withoutOne(next.etSleepers, code);
    } else if (inList(next.mfNo, next.mfSleepers, mfSleeperCode)) {
        next.mftAccepted = minusOne(next.mftAccepted);
        if (typeof next.mfNo === 'string') next.mfNo = withoutOne(csvToList(next.mfNo), code, mfSleeperCode).join(', ');
        if (Array.isArray(next.mfSleepers)) next.mfSleepers = withoutOne(next.mfSleepers, code, mfSleeperCode);
    } else {
        next.normAccepted = minusOne(next.normAccepted);
    }
};

const mergeMainIeRejections = (batch, ieBatch) => {
    const goodList = Array.isArray(batch.goodSleepersList) ? batch.goodSleepersList
        : (Array.isArray(batch.goodSleepers) ? batch.goodSleepers : null);
    const isGoodCountable = Array.isArray(batch.goodSleepers) || typeof batch.goodSleepers === 'number';
    const isBadCountable = Array.isArray(batch.badSleepers) || typeof batch.badSleepers === 'number';
    const hasRejList = typeof batch.rejNo === 'string' || Array.isArray(batch.badSleepersList) || Array.isArray(batch.badSleepers);
    // A batch whose counts cannot be kept consistent is left as it is
    if (!goodList || !isGoodCountable || !isBadCountable || !hasRejList) return batch;

    // Same list the annexure reads its rejections from
    const existing = (batch.rejNo && typeof batch.rejNo === 'string') ? csvToList(batch.rejNo)
        : (Array.isArray(batch.badSleepersList) ? batch.badSleepersList
            : (Array.isArray(batch.badSleepers) ? batch.badSleepers : []));
    const alreadyRejected = new Map();
    existing.forEach(e => { const c = sleeperCode(e); if (c) alreadyRejected.set(c, (alreadyRejected.get(c) || 0) + 1); });

    let remainingGood = goodList;
    const added = [];
    (ieBatch.rejectedSleepers || []).forEach(r => {
        const code = sleeperCode(r);
        if (!code || code === '0') return;
        const left = alreadyRejected.get(code) || 0;
        if (left > 0) { alreadyRejected.set(code, left - 1); return; } // already in the annexure
        const goodEntry = remainingGood.find(e => sleeperCode(e) === code);
        if (goodEntry === undefined) return; // not one of this batch's accepted sleepers
        remainingGood = withoutOne(remainingGood, code);
        added.push({ code, text: sleeperEntryText(goodEntry), reason: r?.reason });
    });
    if (added.length === 0) return batch;

    const entries = added.map(a => `${a.text} (${mapDefectToAbbr(a.reason)})`);
    const next = { ...batch };
    if (Array.isArray(batch.goodSleepersList)) next.goodSleepersList = added.reduce((l, a) => withoutOne(l, a.code), batch.goodSleepersList);
    next.goodSleepers = Array.isArray(batch.goodSleepers)
        ? added.reduce((l, a) => withoutOne(l, a.code), batch.goodSleepers)
        : Math.max(0, batch.goodSleepers - added.length);

    if (typeof batch.rejNo === 'string') next.rejNo = batch.rejNo.trim() ? `${batch.rejNo}, ${entries.join(', ')}` : entries.join(', ');
    if (Array.isArray(batch.badSleepersList)) next.badSleepersList = [...batch.badSleepersList, ...entries];
    next.badSleepers = Array.isArray(batch.badSleepers) ? [...batch.badSleepers, ...entries] : batch.badSleepers + added.length;

    added.forEach(a => releaseAcceptedSleeper(next, a.code));
    return next;
};

/**
 * Adds the sleepers the Main IE rejected while issuing the IC to the annexure batches.
 * Returns new batch objects; batches with no Main IE data or no match are returned as they are.
 */
export const applyMainIeRejections = (batches, mainIeBatches) => {
    if (!Array.isArray(batches) || batches.length === 0 || !Array.isArray(mainIeBatches) || mainIeBatches.length === 0) return batches;
    const batchNoCount = {};
    batches.forEach(b => { const k = normBatchNo(b?.batchNo || b?.name); if (k) batchNoCount[k] = (batchNoCount[k] || 0) + 1; });
    return batches.map(batch => {
        if (!batch || typeof batch !== 'object') return batch;
        const ieBatch = findMainIeBatch(batch, mainIeBatches, batchNoCount);
        return ieBatch ? mergeMainIeRejections(batch, ieBatch) : batch;
    });
};

/**
 * Prepares parsed table data, header information, and footer structure from a call object.
 */
export const extractAnnexure1Data = (call) => {
    if (!call) return null;

    const mfrName = (call.manufacturerName || call.vendorName || call.companyName || call.plantName || call.unitName || '').trim();
    const displayMfr = mfrName ? mfrName.toUpperCase() : '';

    const consigneeVal = call.consignee || call.consigneeDetail || call.conigness || '-';
    const cleanConsignee = consigneeVal.includes('~') ? consigneeVal.split('~')[0].trim() : consigneeVal;

    let rawBatches = call.batchesSelected || [];
    if ((!rawBatches || rawBatches.length === 0) && Array.isArray(call.heatDetails) && call.heatDetails.length > 0) {
        rawBatches = call.heatDetails.map(h => ({
            batchNo: h.heatNo,
            castDate: formatIcDate(h.castDate),
            totalCasted: h.totalCasted !== undefined ? h.totalCasted : (parseInt(h.qtyOffered) || 0),
            previouslyOffered: h.previouslyOffered || 0,
            goodSleepers: h.goodSleepers || h.goodCount || parseInt(h.qtyOffered) || 0,
            badSleepers: h.badSleepers || h.badCount || 0,
            etNo: h.etNo || '',
            rejNo: h.rejNo || '',
            mfNo: h.mfNo || '',
            normAccepted: h.normAccepted || 0,
            etAccepted: h.etAccepted || 0,
            mftAccepted: h.mftAccepted || 0,
            rejSurf: h.rejSurf || 0,
            rejDim: h.rejDim || 0,
            rejOth: h.rejOth !== undefined ? h.rejOth : (Array.isArray(h.badSleepers) ? h.badSleepers.length : (h.badCount || 0)),
            rejSbt: h.rejSbt || 0,
            notOffered: h.notOffered || 0
        }));
    }

    let batchRange = '-';
    if (rawBatches.length > 0) {
        const first = rawBatches[0].batchNo || rawBatches[0];
        const last = rawBatches[rawBatches.length - 1].batchNo || rawBatches[rawBatches.length - 1];
        batchRange = first === last ? `${first}` : `${first} To ${last}`;
    }

    // Resolve Book No, Set No, IC No, and IC Date accurately
    const rawBookNo = call.bookNo || call.book_no;
    const rawSetNo = call.setNo || call.set_no;
    const rawIcNo = call.certificateNo || call.certificate_no || call.icNo || call.ic_no || call.callNo || call.callNumber || call.requestId;
    const rawIcDate = call.certificateDate || call.icDate || call.date || call.callDate || call.submissionDate || call.desiredInspectionDate;

    const header = {
        mfrName: displayMfr,
        poNo: call.poNo || call.poNumber || call.rlyPoSrNo || '-',
        poDate: formatIcDate(call.poDate),
        consignee: cleanConsignee,
        bookNo: (rawBookNo && String(rawBookNo).trim()) ? String(rawBookNo).trim() : '-',
        drawingNo: cleanDrawingNo(call.drawingNo || call.sleeperType || call.product_type || call.productType),
        setNo: (rawSetNo && String(rawSetNo).trim()) ? String(rawSetNo).trim() : '-',
        shed1BatchNo: call.shed1BatchNo || batchRange,
        shed2BatchNo: call.shed2BatchNo || '-',
        icNo: (rawIcNo && String(rawIcNo).trim()) ? String(rawIcNo).trim() : '-',
        icDate: formatIcDate(rawIcDate)
    };

    let tableRows = [];
    const allRejectionsGrouped = {};

    if (rawBatches.length > 0) {
        tableRows = rawBatches.map((batch, index) => {
            const rawBatchNo = batch.batchNo || batch.name || `Batch ${index + 1}`;
            const batchNo = String(rawBatchNo).startsWith('Batch ') ? String(rawBatchNo) : `Batch ${rawBatchNo}`;
            const castDate = formatIcDate(batch.castDate || batch.castingDate || batch.date || call.callDate);
            
            const goodCount = Array.isArray(batch.goodSleepers) 
                ? batch.goodSleepers.length 
                : (typeof batch.goodSleepers === 'number' ? batch.goodSleepers : (batch.qtyOffered || batch.totalOffered || call.qtyOffered || 0));
                
            const badCount = Array.isArray(batch.badSleepers)
                ? batch.badSleepers.length 
                : (typeof batch.badSleepers === 'number' ? batch.badSleepers : (batch.totalRejected || (typeof batch.badSleepersCount === 'number' ? batch.badSleepersCount : 0)));

            const totalCast = batch.totalCasted !== undefined && batch.totalCasted !== null && Number(batch.totalCasted) > 0
                ? Number(batch.totalCasted)
                : ((goodCount + badCount) || goodCount);

            const prevOffrd = Number(batch.previouslyOffered) || 0;
            const nowOffrd = goodCount + badCount;

            const etAccepted = Number(batch.etAccepted) >= 0 ? Number(batch.etAccepted) : (batch.acceptedEt || (Array.isArray(batch.etSleepers) ? new Set(batch.etSleepers).size : 0));
            const mftAccepted = Number(batch.mftAccepted) >= 0 ? Number(batch.mftAccepted) : (batch.acceptedMft || (Array.isArray(batch.mfSleepers) ? new Set(batch.mfSleepers).size : (batch.mfNo ? batch.mfNo.split(',').filter(Boolean).length : 0)));
            const normAccepted = Number(batch.normAccepted) >= 0 
                ? Number(batch.normAccepted) 
                : Math.max(0, goodCount - etAccepted - mftAccepted);

            // Remarks columns with deduplication
            let etList = [];
            if (batch.etNo && typeof batch.etNo === 'string') {
                etList = batch.etNo.split(',').map(s => s.trim()).filter(Boolean);
            } else if (Array.isArray(batch.etSleepers)) {
                etList = batch.etSleepers.map(s => String(s).trim()).filter(Boolean);
            }
            const etNoStr = Array.from(new Set(etList)).join(', ');

            let rejList = [];
            if (batch.rejNo && typeof batch.rejNo === 'string') {
                rejList = batch.rejNo.split(',').map(s => formatRejectionSleeper(s)).filter(Boolean);
            } else if (Array.isArray(batch.badSleepersList)) {
                rejList = batch.badSleepersList.map(s => formatRejectionSleeper(s)).filter(Boolean);
            } else if (Array.isArray(batch.badSleepers)) {
                rejList = batch.badSleepers.map(s => formatRejectionSleeper(s)).filter(Boolean);
            }
            const distinctRejList = Array.from(new Set(rejList));
            const rejNoStr = distinctRejList.join(', ');

            // Dynamic rejection categorization: Surf, Dim, Oth, SBT
            let surfRej = 0;
            let dimRej = 0;
            let othRej = 0;
            let sbtRej = 0;

            const badItems = Array.isArray(batch.badSleepers) && batch.badSleepers.length > 0 && typeof batch.badSleepers[0] === 'object'
                ? batch.badSleepers
                : distinctRejList;

            if (badItems.length > 0) {
                badItems.forEach(item => {
                    let reasonStr = '';
                    let abbrStr = '';
                    if (typeof item === 'string') {
                        reasonStr = item;
                        const m = item.match(/\(([^)]+)\)/);
                        if (m) abbrStr = m[1].trim();
                    } else if (typeof item === 'object') {
                        reasonStr = item.rejectionReason || item.reason || item.defect || item.subReason || item.defectType || '';
                        if (item.moduleId === 6) abbrStr = 'MF';
                        else if (item.moduleId === 2 || item.moduleId === 3) abbrStr = 'RSD';
                        else if (item.moduleId === 1) abbrStr = 'SD';
                        else if (item.moduleId === 4) abbrStr = 'RD';
                    }
                    const cat = classifyRejection(reasonStr, abbrStr);
                    if (cat === 'sbt') sbtRej++;
                    else if (cat === 'dim') dimRej++;
                    else if (cat === 'surf') surfRej++;
                    else othRej++;
                });
            } else if (batch.rejSurf !== undefined || batch.rejDim !== undefined || batch.rejSbt !== undefined) {
                surfRej = Number(batch.rejSurf) || 0;
                dimRej = Number(batch.rejDim) || 0;
                sbtRej = Number(batch.rejSbt) || 0;
                othRej = batch.rejOth !== undefined ? Number(batch.rejOth) : Math.max(0, badCount - surfRej - dimRej - sbtRej);
            }

            // Balance total count with badCount
            const totalClassified = surfRej + dimRej + othRej + sbtRej;
            if (badCount > 0 && totalClassified < badCount) {
                othRej += (badCount - totalClassified);
            }

            const notOffrd = batch.notOffered !== undefined 
                ? Number(batch.notOffered) 
                : Math.max(0, totalCast - nowOffrd - prevOffrd);

            let mfList = [];
            if (batch.mfNo && typeof batch.mfNo === 'string') {
                mfList = batch.mfNo.split(',').map(s => cleanMfSleeperNo(s.trim())).filter(Boolean);
            } else if (Array.isArray(batch.mfSleepers)) {
                mfList = batch.mfSleepers.map(s => cleanMfSleeperNo(String(s).trim())).filter(Boolean);
            }
            const mfNoStr = Array.from(new Set(mfList)).join(', ');

            // Collect for footer abbreviation summary
            distinctRejList.forEach(item => {
                const trimmed = String(item).trim();
                const match = trimmed.match(/^([^(]+)\s*\(([^)]+)\)$/);
                if (match) {
                    const sNo = match[1].trim();
                    const abbr = match[2].trim();
                    if (!allRejectionsGrouped[abbr]) allRejectionsGrouped[abbr] = new Set();
                    allRejectionsGrouped[abbr].add(sNo);
                } else if (trimmed) {
                    if (!allRejectionsGrouped['SD']) allRejectionsGrouped['SD'] = new Set();
                    allRejectionsGrouped['SD'].add(trimmed);
                }
            });

            return [
                (index + 1).toString().padStart(2, '0'),
                batchNo,
                castDate,
                totalCast.toString(),
                prevOffrd.toString(),
                nowOffrd.toString(),
                normAccepted.toString(),
                etAccepted.toString(),
                mftAccepted.toString(),
                surfRej.toString(),
                dimRej.toString(),
                othRej.toString(),
                sbtRej.toString(),
                notOffrd.toString(),
                etNoStr,
                rejNoStr,
                mfNoStr
            ];
        });
    } else {
        const totalQty = call.qtyOffered || call.totalOffered || call.offeredQty || 0;
        tableRows = [[
            '01',
            call.batchNo || (batchRange !== '-' ? batchRange : 'Batch-1'),
            formatIcDate(call.callDate),
            totalQty.toString(),
            '0',
            totalQty.toString(),
            (call.status === 'Accepted' || call.status === 'COMPLETED' ? totalQty : 0).toString(),
            '0', '0',
            '0', '0', (call.totalRejected || 0).toString(), '0',
            '0',
            '', '', ''
        ]];
    }

    const sumCol = (colIdx) => tableRows.reduce((acc, row) => acc + (parseInt(row[colIdx]) || 0), 0);
    const totals = {
        totalCast: sumCol(3),
        prevOffrd: sumCol(4),
        nowOffrd: sumCol(5),
        normAccepted: sumCol(6),
        etAccepted: sumCol(7),
        mftAccepted: sumCol(8),
        surfRej: sumCol(9),
        dimRej: sumCol(10),
        othRej: sumCol(11),
        sbtRej: sumCol(12),
        notOffrd: sumCol(13)
    };

    const rejEntries = Object.entries(allRejectionsGrouped).map(([abbr, set]) => `${abbr}: ${Array.from(set).join(', ')}`);
    const rejSummaryText = rejEntries.length > 0 ? rejEntries.join(' | ') : 'Nil';
    const ieName = call.assignedIeName || call.ieName || call.assignedIE || 'Mukesh Kumar';

    return {
        header,
        tableRows,
        totals,
        rawBatches,
        allRejectionsGrouped,
        rejSummaryText,
        ieName
    };
};

/**
 * Builds jsPDF instance for Annexure 1 to IC.
 * Heading changed from "OFFER LIST" to "ANNEXURE 1 TO IC".
 */
export const buildAnnexure1Doc = (call, customHeading = 'ANNEXURE 1 TO IC') => {
    if (!call) return null;

    const data = extractAnnexure1Data(call);
    if (!data) return null;

    const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
    });

    const RED = [220, 0, 0];
    const BLACK = [0, 0, 0];

    const setBold = () => doc.setFont('helvetica', 'bold');
    const setTextColor = (color) => doc.setTextColor(color[0], color[1], color[2]);
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setDrawColor(0, 0, 0);

    // 1. Header: Heading Title "ANNEXURE 1 TO IC" (Manufacturer name hidden)
    doc.setLineWidth(0.4);
    doc.rect(10, 7, pageWidth - 20, 12);

    // Main Title: "ANNEXURE 1 TO IC"
    doc.setFontSize(14);
    setBold();
    setTextColor(BLACK);
    doc.text(customHeading, pageWidth / 2, 14.5, { align: 'center' });

    doc.setFontSize(9);

    // 2. Information Section
    const boxTop = 22;
    const startY = boxTop + 4;
    const rowH = 5.17;
    const col1 = 12;
    const col2 = 48;
    const col3 = 115;
    const col4 = 135;

    const drawRow = (label, value, rowIdx, vCol = col2) => {
        const y = startY + (rowIdx * rowH);
        setTextColor(BLACK); setBold(); doc.text(label, col1, y);
        const cleanVal = String(value || '-').startsWith(':') ? value : `: ${value || '-'}`;
        setTextColor(RED); setBold(); doc.text(cleanVal, vCol, y);
    };

    const drawRowRight = (label, value, rowIdx) => {
        const y = startY + (rowIdx * rowH);
        setTextColor(BLACK); setBold(); doc.text(label, col3, y);
        const cleanVal = String(value || '-').startsWith(':') ? value : `: ${value || '-'}`;
        setTextColor(RED); setBold(); doc.text(cleanVal, col4, y);
    };

    drawRow('Purchase Order No.', data.header.poNo, 0);
    drawRow('PO Date', data.header.poDate, 1);
    drawRow('Consignee', data.header.consignee, 2);
    drawRowRight('BOOK NO.', data.header.bookNo, 2);
    drawRow('Drawing No.', data.header.drawingNo, 3);
    drawRowRight('SET NO.', data.header.setNo, 3);
    drawRow('Shed-1 Batch No.', data.header.shed1BatchNo, 4);
    drawRowRight('IC NO.', data.header.icNo, 4);
    drawRow('Shed-2 Batch No.', data.header.shed2BatchNo, 5);
    drawRowRight('IC DATE.', data.header.icDate, 5);

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.4);
    doc.rect(10, boxTop, pageWidth - 20, 31);

    doc.setLineWidth(0.2);
    for (let i = 1; i <= 5; i++) {
        const lineY = boxTop + (i * 5.17);
        doc.line(10, lineY, pageWidth - 10, lineY);
    }
    doc.line(110, boxTop, 110, boxTop + 31);

    // 3. Prepare table with Total Row
    const tableBody = [...data.tableRows];
    const totalRow = [
        'Total', '', '',
        data.totals.totalCast.toString(),
        data.totals.prevOffrd.toString(),
        data.totals.nowOffrd.toString(),
        data.totals.normAccepted.toString(),
        data.totals.etAccepted.toString(),
        data.totals.mftAccepted.toString(),
        data.totals.surfRej.toString(),
        data.totals.dimRej.toString(),
        data.totals.othRej.toString(),
        data.totals.sbtRej.toString(),
        data.totals.notOffrd.toString(),
        '', '', ''
    ];
    tableBody.push(totalRow);

    autoTable(doc, {
        startY: boxTop + 34,
        head: [[
            'Sl. No.', 'Batch No.', 'Date of Casting', 'Nos. Cast', 'Prev- offrd', 'Now offrd', 
            'Accepted Sleepers', '', '', 
            'Rejection', '', '', '', 
            'Not Offrd', 
            'REMARKS', '', ''
        ], [
            '', '', '', '', '', '', 
            'Norm', 'E.T.', 'M.F.T', 
            'Surf', 'Dim', 'Oth', 'SBT', 
            '', 
            'ET No', 'Rej No', 'MF No'
        ]],
        body: tableBody,
        theme: 'grid',
        styles: { 
            fontSize: 6, 
            halign: 'center', 
            valign: 'middle', 
            textColor: RED, 
            fontStyle: 'bold', 
            lineWidth: 0.3, 
            cellPadding: 0.6, 
            lineColor: [0, 0, 0],
            minCellHeight: 6
        },
        headStyles: { fillColor: [255, 255, 255], textColor: BLACK, fontStyle: 'bold', lineWidth: 0.3, lineColor: [0, 0, 0] },
        columnStyles: {
            0: { cellWidth: 8, textColor: BLACK },
            1: { cellWidth: 18 },
            2: { cellWidth: 18 },
            3: { cellWidth: 9 },
            4: { cellWidth: 9 },
            5: { cellWidth: 9 },
            6: { cellWidth: 8 },
            7: { cellWidth: 8 },
            8: { cellWidth: 8 },
            9: { cellWidth: 7 },
            10: { cellWidth: 7 },
            11: { cellWidth: 7 },
            12: { cellWidth: 7 },
            13: { cellWidth: 9 },
            14: { cellWidth: 14 },
            15: { cellWidth: 27, fontSize: 5.2 },
            16: { cellWidth: 13 },
        },
        didParseCell: function(dataCell) {
            if (dataCell.section === 'head' && dataCell.row.index === 0) {
                if (dataCell.column.index === 6) dataCell.cell.colSpan = 3;
                if (dataCell.column.index === 9) dataCell.cell.colSpan = 4;
                if (dataCell.column.index === 14) dataCell.cell.colSpan = 3;
                
                if ([7, 8, 10, 11, 12, 15, 16].includes(dataCell.column.index)) {
                    dataCell.cell.styles.fontSize = 0;
                    dataCell.cell.content = '';
                }
            }
            if (dataCell.section === 'body' && dataCell.row.index === tableBody.length - 1) {
                dataCell.cell.styles.textColor = BLACK;
                dataCell.cell.styles.fontStyle = 'bold';
            }
        },
        margin: { left: 10, right: 10 }
    });

    // 4. Footer with border
    const finalY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : 180) + 4;
    const footerWidth = pageWidth - 20;

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.4);
    doc.rect(10, finalY, footerWidth, 42);

    doc.setLineWidth(0.3);
    doc.line(10, finalY + 22, pageWidth - 10, finalY + 22);
    doc.line(10, finalY + 32, pageWidth - 10, finalY + 32);

    // Abbreviation Legend
    doc.setFontSize(6.8);
    setTextColor(BLACK);
    setBold(); doc.text('Abbreviation:', 12, finalY + 4);
    const abbrev = '-ET= Epoxy Treated, MF= Moment of Failure, RD= Reject by Damage, RC=Reject By Crack, RG=Reject By Gauge, SD- Surface Defect, RSL- Rail Seat loose, RST- Rail Seat Tight, RSD- Rail Seat Defect, TGL- Toe Gap Loose, TGT- Toe Gap Tight, IT- Insert Tilt, IO- Insert Out, IS-Insert Sink, OGL- Outer Gauge Loose, OGT- Outer Gauge Tight, EB- End Broken, ED- End Damage, NFTC- Not Fit For Track Circuit, SHC- Surface Honey Combe, EHC- End Honey Comb.';
    const splitAbbrev = doc.splitTextToSize(abbrev, footerWidth - 6);
    setBold();
    doc.text(splitAbbrev, 12, finalY + 7.5);

    // Rejection Details
    doc.setFontSize(7.2);
    setTextColor(BLACK); setBold(); doc.text('Rejection Sleepers:', 12, finalY + 18);
    setTextColor(RED); setBold(); doc.text(data.rejSummaryText, 38, finalY + 18);

    // Remarks
    const remarksY = finalY + 28;
    setTextColor(BLACK); setBold(); doc.text('Remarks :', 12, remarksY);
    setTextColor(RED); setBold(); doc.text('Stores offered conforms to governing specification.', 26, remarksY);

    // Inspecting Engineer
    const ieY = finalY + 38;
    setTextColor(BLACK); setBold(); doc.text('Inspecting Engineer:', 12, ieY);
    setTextColor(RED); setBold(); doc.text(data.ieName, 42, ieY);

    const safeCallNo = (call.callNo || call.callNumber || call.requestId || 'Call').replace(/[^a-zA-Z0-9-_]/g, '_');
    const filename = `Annexure_1_to_IC_${safeCallNo}.pdf`;

    return { doc, filename, data };
};

/**
 * Downloads Annexure 1 to IC PDF
 */
export const generateAnnexure1PDF = (call, customHeading = 'ANNEXURE 1 TO IC') => {
    const built = buildAnnexure1Doc(call, customHeading);
    if (!built) return;
    built.doc.save(built.filename);
};

/**
 * Returns blob URL for Annexure 1 to IC PDF
 */
export const getAnnexure1PDFBlob = (call, customHeading = 'ANNEXURE 1 TO IC') => {
    const built = buildAnnexure1Doc(call, customHeading);
    if (!built) return null;
    return built.doc.output('bloburl');
};
