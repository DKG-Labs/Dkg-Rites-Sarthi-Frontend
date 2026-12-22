/*
 * In-memory cache for the system-generated monthly report data (ERC / Sleeper / Rail Pad), per product + month.
 * - Past months are closed and rarely change: kept 30 min. The running month: 5 min.
 * - Same request already in flight → the same promise is reused (no duplicate calls on quick month switches).
 * - Failed requests are not cached. Cleared by "Refresh Data" (clearGlobalReportCache) and on page reload.
 */
import { currentUserKey } from '../../utils/requestCache';

const PAST_TTL_MS = 30 * 60 * 1000;
const CURRENT_TTL_MS = 5 * 60 * 1000;
const MAX_ENTRIES = 36;

const store = new Map(); // key -> { at, ttl, promise }

const isCurrentMonth = (month) => {
    const t = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
    return month === `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`;
};

/** Cached load(): key = product + month (+ part), month = 'yyyy-MM'. */
export const cachedMonthly = (product, month, part, load) => {
    const key = `${currentUserKey()}|${product}|${month}|${part}`; // per logged-in user
    const hit = store.get(key);
    if (hit && Date.now() - hit.at < hit.ttl) return hit.promise;
    const promise = Promise.resolve().then(load);
    store.set(key, { at: Date.now(), ttl: isCurrentMonth(month) ? CURRENT_TTL_MS : PAST_TTL_MS, promise });
    promise.catch(() => { if (store.get(key)?.promise === promise) store.delete(key); });
    if (store.size > MAX_ENTRIES) store.delete(store.keys().next().value); // drop the oldest
    return promise;
};

export const clearMonthlyReportCache = () => store.clear();
