import { API_BASE_URL, getAuthHeaders, handleResponse } from './apiConfig';
import {
    getRmIcSaveChanges, getRmIcEditData, getFinalIcSaveChanges, getFinalIcEditData,
    generateRawMaterialCertificate, generateFinalCertificate, generateProcessMaterialCertificate,
    getProcessIcEditData, getProcessIcSaveChanges
} from './certificateService';
import { fetchProcessInitiationData } from './processInitiationDataService';
import {
    getMicrostructureTestByCall, getDepthOfDecarburizationByCall, getFreedomFromDefectsTestByCall
} from './finalInspectionSubmoduleService';
import { buildRawMaterialObservations, buildFinalObservations, rmIcStatement, processIcStatement } from '../utils/itpObservations';
import { getItpObservationEdits } from './itpObservationService';

const firstFilled = (...vals) => vals.find(v => v !== null && v !== undefined && String(v).trim() !== '') ?? '';
const sumOf = (rows = [], key) => {
    const total = (rows || []).reduce((s, r) => s + (parseFloat(r?.[key]) || 0), 0);
    return total ? +total.toFixed(3) : '';
};

/** GET an annexure endpoint; unwrapped body, or null when missing/failed (one bad test must not blank the ITP). */
const getAnnexureSafe = async (path, callNo) => {
    try {
        const res = await fetch(`${API_BASE_URL}/api/annexures/${path}/${encodeURIComponent(callNo)}`, { headers: getAuthHeaders() });
        if (!res.ok) return null;
        const body = await res.json();
        return primeErcType(callNo, body?.responseData || body);
    } catch {
        return null;
    }
};

const FINAL_RESULT_PATHS = ['final-chemical-analysis', 'final-inclusion', 'final-hardness-test', 'final-toe-load-test',
    'final-weight-test', 'final-dimensional-inspection', 'final-application-deflection'];
const RM_RESULT_PATHS = ['chemical-analysis', 'dimensional-check'];

/** Saved test results the ITP Observation column is built from (RM for ER calls, final for EF calls). */
const getItpResults = async (callNo, isFinal) => {
    if (!isFinal) {
        const [chem, dim] = await Promise.all(RM_RESULT_PATHS.map(p => getAnnexureSafe(p, callNo)));
        return { chem, dim };
    }
    // Microstructure / decarb / freedom are saved in their own tables → read them from their own endpoints
    const listOf = (fn) => fn(callNo).then(r => r?.responseData || r || []).catch(() => []);
    const [[chem, inclusion, hardness, toeLoad, weight, dimension, deflection], micro, decarbTests, freedom] = await Promise.all([
        Promise.all(FINAL_RESULT_PATHS.map(p => getAnnexureSafe(p, callNo))),
        listOf(getMicrostructureTestByCall),
        listOf(getDepthOfDecarburizationByCall),
        listOf(getFreedomFromDefectsTestByCall)
    ]);
    return { chem, inclusion, hardness, toeLoad, weight, dimension, deflection, micro, decarbTests, freedom };
};

/** Book/Set of the RM IC a final call is made from (IC edit first, else save-changes draft). */
const getRmIcBookSet = async (rmIcNo) => {
    if (!rmIcNo) return {};
    const edit = await getRmIcEditData(rmIcNo).catch(() => null);
    if (edit?.bookNo || edit?.setNo) return edit;
    return (await getRmIcSaveChanges(rmIcNo).catch(() => null)) || {};
};

/** Process ICs linked to a final call: { icNo, icDate, bookNo, setNo } each (IC edit first, else save-changes draft). */
const getProcessIcs = async (cert = {}) => {
    const list = (v) => String(v || '').split(',').map(x => x.trim());
    const nos = list(cert.processIcNo).filter(Boolean);
    const dates = list(cert.processIcDates || cert.processIcDate);
    return Promise.all(nos.map(async (icNo, i) => {
        const edit = await getProcessIcEditData(icNo).catch(() => null);
        const ic = (edit?.bookNo || edit?.setNo) ? edit : ((await getProcessIcSaveChanges(icNo).catch(() => null)) || {});
        return { icNo, icDate: dates[i] || icDateOf(ic), bookNo: ic.bookNo || '', setNo: ic.setNo || '' };
    }));
};

/** Process call ITP Part A: one RM IC statement per RM IC the call's lots come from (no / date / book / set). */
const getProcessRmIcStatement = async (callNo) => {
    const init = await fetchProcessInitiationData(callNo).catch(() => null);
    const nos = [...new Set([init?.rmIcNumber, ...(init?.lotDetailsList || []).map(l => l?.rmIcNumber)]
        .flatMap(v => String(v || '').split(',')).map(v => v.trim()).filter(Boolean))];
    const ics = await Promise.all((nos.length ? nos : ['']).map(async (rmIcNo) => {
        const rec = await getRmIcBookSet(rmIcNo);
        return rmIcStatement({ rmIcNo, rmIcDate: icDateOf(rec), bookNo: rec.bookNo, setNo: rec.setNo });
    }));
    return ics.join('\n');
};

/** IC record date (created on) as dd.MM.yyyy, the same date the backend prints for linked ICs. */
const icDateOf = (rec) => {
    const d = rec?.createdAt ? new Date(rec.createdAt) : null;
    if (!d || Number.isNaN(d.getTime())) return '';
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
};

/** IC preview data (place, dates, offered qty) for the call; {} when not available. */
const getIcPreview = async (callNo, isFinal, isProcess) => {
    try {
        const generate = isFinal ? generateFinalCertificate : (isProcess ? generateProcessMaterialCertificate : generateRawMaterialCertificate);
        const res = await generate(callNo);
        return primeErcType(callNo, res?.responseData || res || {});
    } catch {
        return {};
    }
};

/**
 * ITP header (Case No, Book/Set, date, place, lot, sample) for an ERC call.
 * Book/Set: IC "edit" table first, else IC "save changes" (draft) (ER = RM IC, EF = Final IC).
 * Save-changes rows are keyed by the exact IC number the IC screen used, so the call's IC no / call no are tried;
 * the edit tables also match by call no inside the IC number.
 */
// ERC type raised in the call: 'MK-III' | 'MK-V' | 'ERC-J' ('' when not identifiable)
const resolveErcType = (...values) => {
    for (const v of values) {
        const s = String(v || '').toUpperCase();
        if (/MK[\s-]*(III|3)\b|T-?3701/.test(s)) return 'MK-III';
        if (/MK[\s-]*(V|5)\b|T-?5919/.test(s)) return 'MK-V';
        if (/ERC[\s-]*J\b|\bJ[\s-]*TYPE|MK[\s-]*J\b|^J$|T-?8258/.test(s)) return 'ERC-J';
    }
    return '';
};

// ERC type of one call (MK-III / MK-V / ERC-J) from the call row, else its IC preview (inspection call erc_type).
// One lookup per call no for the session: every annexure header asks for it.
const ercTypeByCall = new Map();
// Every annexure API response carries the call's ercType: keep it so the header needs no preview call
const primeErcType = (callNo, data) => {
    const t = resolveErcType(data?.ercType);
    if (t && callNo) ercTypeByCall.set(String(callNo), Promise.resolve(t));
    return data;
};
const getCallErcType = (call = {}) => {
    const callNo = String(call.call_no || call.callNo || '');
    if (!/^E[RPF]/i.test(callNo)) return Promise.resolve(''); // ERC calls only (ER / EP / EF)
    if (!ercTypeByCall.has(callNo)) {
        ercTypeByCall.set(callNo, lookupCallErcType(call).catch(() => { ercTypeByCall.delete(callNo); return ''; }));
    }
    return ercTypeByCall.get(callNo);
};
const lookupCallErcType = async (call = {}) => {
    const callNo = String(call.call_no || call.callNo || '');
    const fromCall = resolveErcType(call.ercType, call.erc_type, call.typeOfErc, call.productType, call.product_type);
    if (fromCall || !callNo) return fromCall;
    const up = callNo.toUpperCase();
    // The preview is keyed by IC number; the call no is the last resort
    const keys = [...new Set([call.ic_number, call.icNo, call.icNumber, call.certificateNo, call.certificate_no, callNo]
        .filter(k => k && String(k).trim()))];
    for (const k of keys) {
        const cert = await getIcPreview(k, up.startsWith('EF'), up.startsWith('EP'));
        const t = resolveErcType(cert.ercType, cert.typeOfErc, cert.productType, cert.description, cert.drgNo);
        if (t) return t;
    }
    return '';
};

const getItpHeader = async (call = {}) => {
    const callNo = call.call_no || call.callNo || '';
    const isFinal = callNo.toUpperCase().startsWith('EF');
    const isProcess = callNo.toUpperCase().startsWith('EP');
    const getSaved = isFinal ? getFinalIcSaveChanges : (isProcess ? getProcessIcSaveChanges : getRmIcSaveChanges);
    const getEdit = isFinal ? getFinalIcEditData : (isProcess ? getProcessIcEditData : getRmIcEditData);

    const keys = [...new Set([call.ic_number, call.icNo, call.icNumber, call.certificateNo, call.certificate_no, callNo]
        .filter(k => k && String(k).trim()))];

    // First IC record found under any of the call's keys
    const firstRecord = async (getter) => {
        for (const k of keys) {
            const rec = await getter(k).catch(() => null);
            if (rec && typeof rec === 'object' && Object.keys(rec).length) return rec;
        }
        return null;
    };
    // IC edit (final, signed values) first; each field falls back to the IC save-changes draft
    const [edit, saved] = await Promise.all([firstRecord(getEdit), firstRecord(getSaved)]);
    const fromIc = (...fields) => firstFilled(...fields.map(f => edit?.[f]), ...fields.map(f => saved?.[f]));
    const ic = { bookNo: fromIc('bookNo'), setNo: fromIc('setNo') };

    // Call rows from the IC/closed lists carry no date/place/qty → use the IC preview for this call
    const isRm = callNo.toUpperCase().startsWith('ER');
    const [cert, results] = callNo
        ? await Promise.all([getIcPreview(callNo, isFinal, isProcess), (isFinal || isRm) ? getItpResults(callNo, isFinal) : null])
        : [{}, null];
    const lot = firstFilled(call.call_qty, call.offered_qty, call.offeredQty, call.quantity, call.qty_offered,
        isFinal ? firstFilled(cert.qtyNowOffered, sumOf(cert.lotDetails, 'offeredQty'))
                : (isProcess ? sumOf(cert.lots, 'totalProcessed') : sumOf(cert.heatDetails, 'weightOfferedMt')));

    // Observation column: ER → Part A results; EF → Part B results + one RM IC statement for Part A
    let obs = {};
    if (results && isFinal) {
        const [rmIc, processIcs] = await Promise.all([getRmIcBookSet(cert.rmIcNo), getProcessIcs(cert)]);
        obs = {
            processStatement: processIcStatement(processIcs),
            partB: buildFinalObservations(results, lot),
            rmIcStatement: rmIcStatement({ rmIcNo: cert.rmIcNo, rmIcDate: cert.rmIcDate, bookNo: rmIc.bookNo, setNo: rmIc.setNo })
        };
    } else if (results) {
        obs = { partA: buildRawMaterialObservations(results.chem, results.dim) };
    } else if (isProcess && callNo) {
        // EP → Part A: RM IC(s) the lots come from; Part B: this call's process IC; Part C: N/A
        const [rmStatement, processIcs] = await Promise.all([
            getProcessRmIcStatement(callNo),
            getProcessIcs({ processIcNo: firstFilled(cert.certificateNo, ...keys) })
        ]);
        obs = { rmIcStatement: rmStatement, processStatement: processIcStatement(processIcs) };
    }
    // IE-edited observations (saved per stage: ER raw material / EP process / EF final) replace the system text
    const itpStage = isFinal ? 'EF' : (isRm ? 'ER' : (isProcess ? 'EP' : ''));
    const edits = itpStage ? await getItpObservationEdits(callNo, itpStage) : {};
    const systemObservations = JSON.parse(JSON.stringify(obs));
    Object.entries(edits).forEach(([rowKey, text]) => {
        const [part, key] = rowKey.split('.');
        if (key && obs[part]) obs[part][key] = text;
        else if (['rmIcStatement', 'processStatement'].includes(rowKey) && obs[rowKey] !== undefined) obs[rowKey] = text;
    });
    return {
        itpStage,
        systemObservations,
        editedRows: Object.keys(edits),
        caseNo: callNo,
        // IBS case no. of the call's PO: call row from the IC lists, else the IC preview
        ibsCaseNo: firstFilled(...[call.ibsCaseNo, call.ibs_case_no, cert.ibsCaseNo].filter(v => v && v !== '-')),
        bookNo: ic?.bookNo || cert.bookNo || '',
        setNo: ic?.setNo || cert.setNo || '',
        // RM IC stores inspectionDate / visitsNo; Final IC stores datesOfInspection / noOfVisits
        inspectionDate: firstFilled(fromIc('inspectionDate', 'datesOfInspection', 'dateOfInspection'), call.inspection_date,
            call.inspectionDate, cert.datesOfInspection, cert.inspectionDates, cert.dateOfInspection,
            call.desired_inspection_date, call.desiredInspectionDate),
        minVisits: firstFilled(fromIc('visitsNo', 'noOfVisits'), cert.noOfVisits),
        inspectionPlace: firstFilled(call.place_of_inspection, call.placeOfInspection, call.poi, cert.placeOfInspection),
        lotSize: lot === '' ? '' : `${lot} ${isFinal || isProcess ? 'Nos.' : 'MT'}`,
        sampleSize: 'As per below table',
        ercType: resolveErcType(call.ercType, call.erc_type, call.productType, call.product_type, call.typeOfErc,
            cert.ercType, cert.productType, cert.typeOfErc, call.description, call.drgNo, cert.description, cert.drgNo),
        observations: obs
    };
};

/**
 * Service for fetching Annexure-related data from the backend
 */
export const annexureService = {
    getItpHeader,
    getCallErcType,
    /**
     * Fetches Chemical Analysis data for a specific Inspection Call
     * @param {string} callNo - The inspection call number
     * @returns {Promise<Object>} The chemical analysis report data
     */
    getChemicalAnalysis: async (callNo) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/annexures/chemical-analysis/${callNo}`, {
                method: 'GET',
                headers: getAuthHeaders()
            });
            return primeErcType(callNo, await handleResponse(response));
        } catch (error) {
            console.error(`Error fetching Chemical Analysis for call ${callNo}:`, error);
            throw error;
        }
    },

    /**
     * Fetches Dimensional Check data for a specific Inspection Call
     * @param {string} callNo - The inspection call number
     * @returns {Promise<Object>} The dimensional check report data
     */
    getDimensionalCheck: async (callNo) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/annexures/dimensional-check/${callNo}`, {
                method: 'GET',
                headers: getAuthHeaders()
            });
            return primeErcType(callNo, await handleResponse(response));
        } catch (error) {
            console.error(`Error fetching Dimensional Check for call ${callNo}:`, error);
            throw error;
        }
    },

    /**
     * Fetches Final chemical Analysis data (Annexure-VI)
     * @param {string} callNo - The inspection call number
     * @returns {Promise<Object>} The final chemical analysis data
     */
    getFinalChemicalAnalysis: async (callNo) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/annexures/final-chemical-analysis/${callNo}`, {
                headers: getAuthHeaders()
            });
            return primeErcType(callNo, await handleResponse(response));
        } catch (error) {
            console.error('Error fetching final chemical analysis:', error);
            throw error;
        }
    },

    /**
     * Fetches Final Hardness Test data (Annexure-VIII)
     * @param {string} callNo - The inspection call number
     * @returns {Promise<Object>} The final hardness test data
     */
    getFinalHardnessTest: async (callNo) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/annexures/final-hardness-test/${callNo}`, {
                headers: getAuthHeaders()
            });
            return primeErcType(callNo, await handleResponse(response));
        } catch (error) {
            console.error(`Error fetching Final Hardness Test for call ${callNo}:`, error);
            throw error;
        }
    },

    /**
     * Fetches Final Toe Load Test data (Annexure-XI)
     * @param {string} callNo - The inspection call number
     * @returns {Promise<Object>} The final toe load test data
     */
    getFinalToeLoadTest: async (callNo) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/annexures/final-toe-load-test/${callNo}`, {
                headers: getAuthHeaders()
            });
            return primeErcType(callNo, await handleResponse(response));
        } catch (error) {
            console.error(`Error fetching Final Toe Load Test for call ${callNo}:`, error);
            throw error;
        }
    },

    getFinalWeightTest: async (callNo) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/annexures/final-weight-test/${callNo}`, {
                headers: getAuthHeaders()
            });
            return primeErcType(callNo, await handleResponse(response));
        } catch (error) {
            console.error("Error fetching Final Weight Test data:", error);
            throw error;
        }
    },

    getFinalInclusion: async (callNo) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/annexures/final-inclusion/${callNo}`, {
                headers: getAuthHeaders()
            });
            return primeErcType(callNo, await handleResponse(response));
        } catch (error) {
            console.error("Error fetching Final Inclusion Annexure data:", error);
            throw error;
        }
    },

    getFinalApplicationDeflection: async (callNo) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/annexures/final-application-deflection/${callNo}`, {
                headers: getAuthHeaders()
            });
            return primeErcType(callNo, await handleResponse(response));
        } catch (error) {
            console.error("Error fetching Final Application & Deflection data:", error);
            throw error;
        }
    },

    getFinalDimensionalInspection: async (callNo) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/annexures/final-dimensional-inspection/${callNo}`, {
                headers: getAuthHeaders()
            });
            return primeErcType(callNo, await handleResponse(response));
        } catch (error) {
            console.error("Error fetching Final Dimensional Inspection data:", error);
            throw error;
        }
    },

    /**
     * Fetches Process Inspection Register data (Annexure)
     * @param {string} callNo - The inspection call number
     * @param {string} date - Date of inspection
     * @param {string} shift - Shift code
     * @returns {Promise<Array>} List of register data objects
     */
    getProcessInspectionRegister: async (callNo, date, shift) => {
        try {
            let url = `${API_BASE_URL}/api/process-annexure/register?callNo=${callNo}`;
            if (date) url += `&date=${date}`;
            if (shift) url += `&shift=${shift}`;
            
            const response = await fetch(url, {
                headers: getAuthHeaders()
            });
            return await handleResponse(response);
        } catch (error) {
            console.error("Error fetching Process Inspection Register:", error);
            throw error;
        }
    },

    /**
     * Fetches available Date/Shift/Lot entries for Process Inspection Register
     * @param {string} callNo - The inspection call number
     * @returns {Promise<Array>} List of available entry objects
     */
    getProcessAvailableEntries: async (callNo) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/process-annexure/available-entries?callNo=${callNo}`, {
                headers: getAuthHeaders()
            });
            return await handleResponse(response);
        } catch (error) {
            console.error("Error fetching available process entries:", error);
            throw error;
        }
    },

    /**
     * Updates remarks for a specific process inspection entry
     */
    updateProcessRemarks: async (params) => {
        try {
            const userId = localStorage.getItem('userId') || localStorage.getItem('userName') || 'testUser';
            const { callNo, shift, lineNo, lotNo, remarks } = params;
            
            const url = `${API_BASE_URL}/api/process-annexure/update-remarks?callNo=${callNo}&shift=${shift}&lineNo=${lineNo}&lotNo=${lotNo}&remarks=${encodeURIComponent(remarks)}&createdBy=${userId}`;
            
            const response = await fetch(url, {
                method: 'POST',
                headers: getAuthHeaders()
            });
            return await handleResponse(response);
        } catch (error) {
            console.error("Error updating process remarks:", error);
            throw error;
        }
    }
};
