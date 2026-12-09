import { api } from '../../../services/api';

/**
 * Process annexure sheets of a plant: one bulk call for every stage, grouped by date + shift on the server.
 * Dates are dd/MM/yyyy. Shifts go comma-joined because axios would send an array as shifts[]=.
 * Errors arrive as Error(<backend message>) from the shared client.
 */
export const getShiftAnnexureSheets = async ({ plantId, vendorCode, fromDate, toDate, shifts }, signal) => {
    const res = await api.get('/sleeper-shift-annexure/sheets', {
        params: { plantId, vendorCode, fromDate, toDate, shifts: shifts.join(',') },
        signal,
    });
    return Array.isArray(res?.responseData) ? res.responseData : [];
};
