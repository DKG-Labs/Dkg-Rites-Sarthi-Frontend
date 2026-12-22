import { useEffect, useState } from 'react';
import { apiService } from '../services/api';

/**
 * The logged-in IE's login mode (same rule as the Railway Board Active/Passive Login pages):
 * ACTIVE = logged in within 1500 m of a mapped plant, PASSIVE = further away or not measurable.
 * A PASSIVE IE cannot start shift duty.
 *
 * Returns { loading, error, isPassive, info }.
 */
const useLoginMode = (enabledProp = true) => {
    // Only Process IEs are checked; Main IEs are never blocked.
    const isProcessIE = /process/i.test(localStorage.getItem('roleName') || '');
    // Local development (vite dev server / localhost): the PASSIVE check is skipped
    const isLocal = import.meta.env.DEV || ['localhost', '127.0.0.1'].includes(window.location.hostname);
    const enabled = enabledProp && isProcessIE && !isLocal;
    const [state, setState] = useState({ loading: enabled, error: null, isPassive: false, info: null });

    useEffect(() => {
        if (!enabled) return;
        let cancelled = false;
        setState(s => ({ ...s, loading: true, error: null }));
        apiService.getMyLoginMode()
            .then(info => {
                if (!cancelled) setState({ loading: false, error: null, isPassive: info?.loginMode !== 'ACTIVE', info });
            })
            .catch(err => {
                if (!cancelled) setState({ loading: false, error: err.message || 'Could not check your login location.', isPassive: true, info: null });
            });
        return () => { cancelled = true; };
    }, [enabled]);

    return state;
};

/** Human-readable reason shown to a PASSIVE IE. */
export const passiveMessage = (info) => {
    const radius = info?.activeRadiusMeters ?? 1500;
    if (info?.distanceMeters != null) {
        return `You are logged in ${info.distanceMeters} m from your mapped plant${info.plantName ? ` (${info.plantName})` : ''}. Duty can only be started within ${radius} m of the plant.`;
    }
    const reason = info?.modeReason || 'Your login location could not be verified';
    return `${reason}. Duty can only be started when you log in within ${radius} m of your mapped plant.`;
};

export default useLoginMode;
