import { useCallback, useEffect, useRef, useState } from 'react';
import { getShiftAnnexureSheets } from '../services/shiftAnnexureService';
import { splitSheetsByLocation } from '../utils/shiftAnnexureLocations';

const INITIAL_STATE = { sheets: [], loading: false, error: '', request: null, context: null };

/**
 * Loads annexure sheets, one per date + shift + location (RITES: separate report per shed). A new load (or unmount) aborts the previous request and its late answer is ignored.
 * context: what the screen/PDF needs to describe the loaded data (plant, range), kept with the result.
 */
const useShiftAnnexure = () => {
    const [state, setState] = useState(INITIAL_STATE);
    const controllerRef = useRef(null);

    useEffect(() => () => controllerRef.current?.abort(), []);

    const load = useCallback(async (request, context) => {
        controllerRef.current?.abort();
        const controller = new AbortController();
        controllerRef.current = controller;
        setState((prev) => ({ ...prev, loading: true, error: '', request, context }));
        try {
            const sheets = splitSheetsByLocation(await getShiftAnnexureSheets(request, controller.signal));
            if (!controller.signal.aborted) setState({ sheets, loading: false, error: '', request, context });
        } catch (err) {
            // The shared client turns a cancel into a plain Error, so the signal tells a cancel apart
            if (controller.signal.aborted) return;
            setState({ sheets: [], loading: false, error: err?.message || 'Could not load the annexure.', request, context });
        }
    }, []);

    const { request, context } = state;
    const reload = useCallback(() => {
        if (request) load(request, context);
    }, [load, request, context]);

    return { ...state, requested: request !== null, load, reload };
};

export default useShiftAnnexure;
