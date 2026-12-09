import { useCallback, useEffect, useState } from 'react';
import { apiService } from '../../../services/api';
import { buildUnitOptions } from '../utils/shiftAnnexureUtils';

const readUserId = () => {
    try {
        return localStorage.getItem('userId') || '';
    } catch {
        return '';
    }
};

/**
 * The logged-in user's mapped plants (sleeper POI-IE mapping), read through the shared cached client.
 * Read-only: never writes duty unit / vendor code to the context or storage.
 */
const useMappedPlants = () => {
    const [userId] = useState(readUserId);
    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState({ key: '', plants: [], error: '' });
    const requestKey = `${userId}#${attempt}`;

    useEffect(() => {
        if (!userId) return undefined;
        let ignore = false;
        apiService.getCompanyUnitsByUser(userId)
            .then((res) => {
                if (!ignore) setResult({ key: requestKey, plants: buildUnitOptions(res?.responseData ?? res), error: '' });
            })
            .catch((err) => {
                if (!ignore) setResult({ key: requestKey, plants: [], error: err?.message || 'Could not load your mapped plants.' });
            });
        return () => {
            ignore = true;
        };
    }, [userId, requestKey]);

    const reload = useCallback(() => setAttempt((n) => n + 1), []);

    if (!userId) {
        return { plants: [], loading: false, error: 'Your user id was not found. Please log in again.', reload };
    }
    const loading = result.key !== requestKey;
    return { plants: result.plants, loading, error: loading ? '' : result.error, reload };
};

export default useMappedPlants;
