import axios from 'axios';

const isLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
export const API_BASE_URL = isLocal
    ? "http://localhost:8080/sarthi-backend/api"
    : "https://sarthibackendservice-bfe2eag3byfkbsa6.canadacentral-01.azurewebsites.net/sarthi-backend/api";
//export const API_BASE_URL = 'https://sarthibackendservice-bfe2eag3byfkbsa6.canadacentral-01.azurewebsites.net/sarthi-backend/api';

const BASE_URL = API_BASE_URL;

export const api = axios.create({
    baseURL: BASE_URL,
    timeout: 120000, // 120-second timeout to accommodate large batch saves
    headers: {
        'Content-Type': 'application/json',
    },
});

// Request interceptor to add authentication token
api.interceptors.request.use(
    (config) => {
        // A write invalidates only the cached list of the resource it touches, so unrelated saves
        // (wire tensioning, compaction...) don't force the heavy lists to be downloaded again
        if (config.method && config.method.toLowerCase() !== 'get') {
            invalidateRecentLists(config.url);
        }
        const candidates = [
            localStorage.getItem('sleeper_token'),
            localStorage.getItem('authToken'),
            localStorage.getItem('token'),
            localStorage.getItem('railpad_token'),
            sessionStorage.getItem('sleeper_token'),
            sessionStorage.getItem('authToken'),
            sessionStorage.getItem('token')
        ];
        let token = '';
        for (const c of candidates) {
            if (c) {
                const trimmed = String(c).trim();
                const lower = trimmed.toLowerCase();
                if (lower !== '' && lower !== 'null' && lower !== 'undefined' && lower !== 'bearer' && lower !== 'bearer null' && lower !== 'bearer undefined') {
                    token = trimmed.replace(/^Bearer\s+/i, '').trim();
                    break;
                }
            }
        }
        if (token) {
            const existing = config.headers?.Authorization || config.headers?.authorization;
            const isInvalid = !existing || String(existing).includes('null') || String(existing).includes('undefined');
            if (isInvalid) {
                if (config.headers && typeof config.headers.set === 'function') {
                    config.headers.set('Authorization', `Bearer ${token}`);
                } else {
                    config.headers = config.headers || {};
                    config.headers.Authorization = `Bearer ${token}`;
                }
            }
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// Simple promise-based cache to prevent redundant simultaneous requests
const pendingRequests = new Map();

// Short-lived result cache for the heavy list endpoints below. A write to the same resource clears
// it (see request interceptor), as does session expiry, so it only absorbs repeated reads between edits.
// TTL per cached URL. Live lists are short (other devices' saves show within 30 s);
// master data (sheds, benches, mix designs, company mapping) rarely changes during a shift.
const LIVE_TTL_MS = 30000;
const MASTER_TTL_MS = 30 * 60 * 1000;
const CACHE_TTL_BY_URL = {
    '/MoistureAnalysis/list': LIVE_TTL_MS,
    '/bench-mould-inspection/get-all-lite': LIVE_TTL_MS,
    '/stress-bench/getAll': MASTER_TTL_MS,
    '/plant-profile/sheds': MASTER_TTL_MS,
    '/mix-design/approvedMixDesign': MASTER_TTL_MS,
    '/sleeper-mapping/company-units': MASTER_TTL_MS
};
const recentListCache = new Map();

const resourceOf = (url) => '/' + String(url || '').split('?')[0].split('/').filter(Boolean)[0];
// Listeners told about every write (POST/PUT/PATCH/DELETE) so screen-level caches can mark data stale
const writeListeners = new Set();
export const onApiWrite = (listener) => {
    writeListeners.add(listener);
    return () => writeListeners.delete(listener);
};
function invalidateRecentLists(writeUrl) {
    const resource = resourceOf(writeUrl);
    for (const key of Array.from(recentListCache.keys())) {
        if (resourceOf(key) === resource) recentListCache.delete(key);
    }
    writeListeners.forEach((l) => { try { l(writeUrl); } catch (e) { /* ignore */ } });
}
// Drop cached responses: all of them, or only URLs starting with one of the given prefixes
export const clearApiCache = (prefixes) => {
    if (!prefixes) { recentListCache.clear(); return; }
    for (const key of Array.from(recentListCache.keys())) {
        if (prefixes.some((p) => key.startsWith(p))) recentListCache.delete(key);
    }
};

// Bench/mould checks have no plant column, so the list is limited by age instead
const BENCH_MOULD_WINDOW_DAYS = 90;
// History windows (days) for the other heavy lists; older rows are no longer returned
const MOISTURE_WINDOW_DAYS = 30;
const WATER_CUBE_WINDOW_DAYS = 60;
const PRODUCTION_WINDOW_DAYS = 60;

// Plant of the current duty, so list endpoints return only that plant's rows (undefined = no filter)
const getDutyPlant = () => {
    try {
        return localStorage.getItem('dutyUnit') || undefined;
    } catch (e) {
        return undefined;
    }
};
// An explicit casting-date range (yyyy-MM-dd) replaces the default history window
const windowParams = (range, defaultDays) =>
    range && (range.fromDate || range.toDate)
        ? { fromDate: range.fromDate || undefined, toDate: range.toDate || undefined }
        : { days: defaultDays };
if (typeof window !== 'undefined') {
    window.addEventListener('sarthi:session_expired', () => recentListCache.clear());
}

// cacheId: optional stable key used for the TTL lookup when the real URL carries path variables
const getWithCache = (url, options, cacheId) => {
    const cacheKey = options?.params ? `${url}?${JSON.stringify(options.params)}` : url;
    const ttl = CACHE_TTL_BY_URL[cacheId || url];
    const cacheable = !!ttl;
    if (cacheable) {
        const hit = recentListCache.get(cacheKey);
        if (hit && Date.now() - hit.time < ttl) {
            return Promise.resolve(hit.data);
        }
    }
    if (pendingRequests.has(cacheKey)) {
        return pendingRequests.get(cacheKey);
    }
    const promise = api.get(url, options).then((data) => {
        if (cacheable) recentListCache.set(cacheKey, { time: Date.now(), data });
        return data;
    }).finally(() => {
        // Clear cache after a short delay to allow fresh fetches later
        setTimeout(() => pendingRequests.delete(cacheKey), 2000);
    });
    pendingRequests.set(cacheKey, promise);
    return promise;
};

// Shares one network call between identical GETs that are in flight at the same time
// (e.g. React StrictMode's double effect run). Nothing is reused once the call settles.
const inFlightGets = new Map();
const getDeduped = (url) => {
    if (inFlightGets.has(url)) return inFlightGets.get(url);
    const promise = api.get(url).finally(() => inFlightGets.delete(url));
    inFlightGets.set(url, promise);
    return promise;
};

// Response interceptor for standardized error handling
// A finished write also marks data stale, so a refresh that started while the save was running cannot hide it
const isWrite = (cfg) => !!(cfg && cfg.method && cfg.method.toLowerCase() !== "get");
api.interceptors.response.use(
    (response) => {
        if (isWrite(response.config)) invalidateRecentLists(response.config.url);
        return response.data;
    },
    (error) => {
        if (isWrite(error && error.config)) invalidateRecentLists(error.config.url);
        const status = error?.response?.status;
        if (status === 401 && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('sarthi:session_expired', {
                detail: { message: 'Authentication token expired or invalid (401)' }
            }));
            if (window.parent && window.parent !== window) {
                try {
                    window.parent.postMessage({ type: 'sarthi:session_expired' }, '*');
                } catch (e) {}
            }
        }
        const message =
            error.response?.data?.responseStatus?.message ||
            error.response?.data?.message ||
            error.message ||
            'An unexpected error occurred';
        console.error('API Error:', message, error.config?.url);
        return Promise.reject(new Error(message));
    }
);

export const apiService = {
    // ================= Moisture Analysis =================
    // Slim list (only the fields list screens read). Optional plantId narrows server-side.
    getAllMoistureAnalysis: (plantId) =>
        getWithCache('/MoistureAnalysis/list', { params: { plantId: plantId || getDutyPlant(), days: MOISTURE_WINDOW_DAYS } }),
    getMoistureAnalysisById: (id) => api.get(`/MoistureAnalysis/${id}`),
    getLastFiveMoisture: () => getWithCache('/MoistureAnalysis/lastFiveMoisture'),
    createMoistureAnalysis: (payload) => api.post('/MoistureAnalysis/create', payload),
    updateMoistureAnalysis: (id, payload) => api.put(`/MoistureAnalysis/update/${id}`, payload),
    deleteMoistureAnalysis: (id) => api.delete(`/MoistureAnalysis/${id}`),

    // ================= HTS Wire Placement =================
    getAllHtsWirePlacement: () => getWithCache('/HtsWirePlacement/all'),
    getHtsWirePlacementById: (id) => api.get(`/HtsWirePlacement/${id}`),
    createHtsWirePlacement: (payload) => api.post('/HtsWirePlacement/create', payload),
    updateHtsWirePlacement: (id, payload) => api.put(`/HtsWirePlacement/update/${id}`, payload),
    deleteHtsWirePlacement: (id) => api.delete(`/HtsWirePlacement/delete/${id}`),
    getHtsWireTodayRecord: (params) => api.get('/HtsWirePlacement/htsTodayRecord', { params }),

    // ================= Demoulding Inspection =================
    getAllDemouldingInspection: () => getWithCache('/DemouldingInspection/all'),
    getDemouldingInspectionByBatch: (batchNo) => api.get(`/DemouldingInspection/byBatch?batchNo=${encodeURIComponent(batchNo)}`),
    getDemouldingInspectionById: (id) => api.get(`/DemouldingInspection/${id}`),
    createDemouldingInspection: (payload) => api.post('/DemouldingInspection/create', payload),
    updateDemouldingInspection: (id, payload) => api.put(`/DemouldingInspection/update/${id}`, payload),
    deleteDemouldingInspection: (id) => api.delete(`/DemouldingInspection/delete/${id}`),
    getDemouldingTodayRecord: (params) => api.get('/DemouldingInspection/demouldingTodayRecord', { params }),

    // ================= Mould Preparation =================
    getAllMouldPreparations: () => getWithCache('/MouldPreparation/all'),
    getMouldPreparationById: (id) => api.get(`/MouldPreparation/${id}`),
    createMouldPreparation: (data) => api.post('/MouldPreparation/create', data),
    updateMouldPreparation: (id, payload) => api.put(`/MouldPreparation/update/${id}`, payload),
    deleteMouldPreparation: (id) => api.delete(`/MouldPreparation/delete/${id}`),
    getMouldPreparationTodayRecord: (params) => api.get('/MouldPreparation/mouldPreparationTodayRecord', { params }),

    // ================= Steam Cube Testing =================
    waterCubeSamples: {
        create: (data) => api.post('/water-cube-sample/create', data),
        getAll: () => getWithCache('/water-cube-sample/getAll'),
        getById: (id) => api.get(`/water-cube-sample/getById/${id}`),
        update: (id, data) => api.put(`/water-cube-sample/update/${id}`, data),
        delete: (id) => api.delete(`/water-cube-sample/delete/${id}`),
        getByUser: (userId) => api.get(`/water-cube-sample/getByUser/${userId}`),
        saveTestResult: (data) => api.post('/water-cube-sample/save-test-result', data),
        getTestResultsByUser: (userId) => api.get(`/water-cube-sample/test-results/user/${userId}`),
        getAllTests: () => getWithCache('/water-cube-sample/getAllTestsLite', { params: { plantId: getDutyPlant(), days: WATER_CUBE_WINDOW_DAYS } })
    },
    getAllWaterCubeTests: (range) => getWithCache('/water-cube-sample/getAllTestsLite', { params: { plantId: getDutyPlant(), ...windowParams(range, WATER_CUBE_WINDOW_DAYS) } }),

    // ================= Water Quality Testing =================
    waterQuality: {
        create: (payload) => api.post('/water-quality', payload),
        getAll: () => getWithCache('/water-quality'),
        getById: (id) => api.get(`/water-quality/${id}`),
        update: (id, payload) => api.put(`/water-quality/${id}`, payload),
        delete: (id) => api.delete(`/water-quality/${id}`),
        getByUser: (userId) => api.get(`/water-quality/user/${userId}`)
    },
    getAllSteamCubes: () => getWithCache('/SteamCube/get-all'),
    getSteamCubeById: (id) => api.get(`/SteamCube/get/${id}`),
    createSteamCube: (payload) => api.post('/SteamCube/create', payload),
    updateSteamCube: (id, payload) => api.put(`/SteamCube/update/${id}`, payload),
    deleteSteamCube: (id) => api.delete(`/SteamCube/delete/${id}`),
    getSteamCubeData: (params) => api.get('/SteamCube/steamCubeData', { params }),

    // ================= Steam Cube Test Results =================
    steamCubeResults: {
        create: (payload) => api.post('/steam-cube-testing/create', payload),
        update: (id, payload) => api.put(`/steam-cube-testing/update/${id}`, payload),
        delete: (id) => api.delete(`/steam-cube-testing/delete/${id}`),
        getResults: (params) => api.get('/steam-cube-testing/steamCubeTestingData', { params }),
    },

    // ================= Stress Bench / Mould Master =================
    getAllStressBenches: () => getWithCache('/stress-bench/getAll'),
    getStressBenchById: (id) => api.get(`/stress-bench/get/${id}`),
    createStressBench: (payload) => api.post('/stress-bench/create', payload),
    updateStressBench: (id, payload) => api.put(`/stress-bench/update/${id}`, payload),
    deleteStressBench: (id) => api.delete(`/stress-bench/delete/${id}`),

    // ================= Bench / Mould Shift Inspection =================
    getAllBenchMouldInspections: () => getWithCache('/bench-mould-inspection/get-all-lite', { params: { days: BENCH_MOULD_WINDOW_DAYS } }),
    getBenchMouldInspectionById: (id) => api.get(`/bench-mould-inspection/get/${id}`),
    createBenchMouldInspection: (payload) => api.post('/bench-mould-inspection/create', payload),
    updateBenchMouldInspection: (id, payload) => api.put(`/bench-mould-inspection/update/${id}`, payload),
    deleteBenchMouldInspection: (id) => api.delete(`/bench-mould-inspection/delete/${id}`),

    // ================= Stress Bench / Long Line Update (IE Verification) =================
    getBenchMouldStressLongLineById: (id) => api.get(`/bench-mould-stress-longline/get/${id}`),
    updateBenchMouldStressLongLine: (id, payload) => api.put(`/bench-mould-stress-longline/update/${id}`, payload),

    // ================= Wire Tensioning =================
    getAllWireTensioning: () => getWithCache('/wire-tensioning/get-all'),
    getWireTensioningById: (id) => api.get(`/wire-tensioning/get/${id}`),
    createWireTensioning: (payload) => api.post('/wire-tensioning/create', payload),
    updateWireTensioning: (id, payload) => api.put(`/wire-tensioning/update/${id}`, payload),
    deleteWireTensioning: (id) => api.delete(`/wire-tensioning/delete/${id}`),
    getWireTensioningTodayRecord: (params) => api.get('/wire-tensioning/wireTensioningData', { params }),

    // ================= Compaction (Vibrator Report) =================
    getAllCompaction: () => getWithCache('/compaction/getAll'),
    getCompactionById: (id) => api.get(`/compaction/${id}`),
    createCompaction: (payload) => api.post('/compaction/create', payload),
    updateCompaction: (id, payload) => api.put(`/compaction/update/${id}`, payload),
    deleteCompaction: (id) => api.delete(`/compaction/delete/${id}`),
    getCompactionTodayRecord: (params) => api.get('/compaction/compactionData', { params }),

    // ================= Steam Curing =================
    getAllSteamCuring: () => getWithCache('/steam-curing/getAll'),
    getSteamCuringById: (id) => api.get(`/steam-curing/${id}`),
    createSteamCuring: (payload) => api.post('/steam-curing/create', payload),
    updateSteamCuring: (id, payload) => api.put(`/steam-curing/update/${id}`, payload),
    deleteSteamCuring: (id) => api.delete(`/steam-curing/delete/${id}`),
    getSteamCuringTodayRecord: (params) => api.get('/steam-curing/steamCuringData', { params }),

    // ================= Batch Weighment =================
    getAllBatchWeighment: () => getWithCache('/batch-weighment/get-all'),
    getBatchWeighmentById: (id) => api.get(`/batch-weighment/get/${id}`),
    createBatchWeighment: (payload) => api.post('/batch-weighment/create', payload),
    updateBatchWeighment: (id, payload) => api.put(`/batch-weighment/update/${id}`, payload),
    deleteBatchWeighment: (id) => api.delete(`/batch-weighment/delete/${id}`),
    getBatchWeighmentTodayRecord: (params) => api.get('/batch-weighment/batchWeighmentData', { params }),

    // ================= Login mode (ACTIVE within 1500 m of a mapped plant, else PASSIVE) =================
    getMyLoginMode: () => api.get('/active-logins/me'),

    // ================= Sleeper plant calibration (vendor-registered, read-only for IE) =================
    getSleeperPlantCalibration: (plantId) =>
        api.get(`/vendor/calibration/by-vendor?vendorCode=${encodeURIComponent(plantId)}`),

    // ================= RM Inventory summary (IE cards) =================
    getRmInventorySummary: (plantId = '') =>
        getDeduped(`/sleeper-workflow/rm-inventory-summary${plantId ? `?plantId=${encodeURIComponent(plantId)}` : ''}`),

    // ================= Inventory – Cement =================
    getAllCementInventory: () => api.get('/cement'),
    getCementInventoryById: (id) => api.get(`/inventory/cement/${id}`),
    createCementInventory: (payload) => api.post('/inventory/cement/create', payload),
    updateCementInventory: (id, payload) => api.put(`/inventory/cement/update/${id}`, payload),
    deleteCementInventory: (id) => api.delete(`/inventory/cement/delete/${id}`),

    // ================= Inventory – HTS Wire =================
    getAllHtsWireInventory: () => api.get('/hts-wire'),
    getHtsWireInventoryById: (id) => api.get(`/inventory/hts-wire/${id}`),
    createHtsWireInventory: (payload) => api.post('/inventory/hts-wire/create', payload),
    updateHtsWireInventory: (id, payload) => api.put(`/inventory/hts-wire/update/${id}`, payload),
    deleteHtsWireInventory: (id) => api.delete(`/inventory/hts-wire/delete/${id}`),

    // ================= Inventory – Aggregate =================
    getAllAggregateInventory: () => api.get('/aggregates'),
    getAggregateInventoryById: (id) => api.get(`/inventory/aggregate/${id}`),
    createAggregateInventory: (payload) => api.post('/inventory/aggregate/create', payload),
    updateAggregateInventory: (id, payload) => api.put(`/inventory/aggregate/update/${id}`, payload),
    deleteAggregateInventory: (id) => api.delete(`/inventory/aggregate/delete/${id}`),

    // // ================= Inventory – Admixture =================
    // getAllAdmixtureInventory: () => api.get('/inventory/admixture/all'),
    // getAdmixtureInventoryById: (id) => api.get(`/inventory/admixture/${id}`),
    // createAdmixtureInventory: (payload) => api.post('/inventory/admixture/create', payload),
    // updateAdmixtureInventory: (id, payload) => api.put(`/inventory/admixture/update/${id}`, payload),
    // deleteAdmixtureInventory: (id) => api.delete(`/inventory/admixture/delete/${id}`),

    // ================= Inventory – SGCI Insert =================
    getAllSgciInventory: () => api.get('/sgci-insert'),
    getAllAdmixtureInventory: () => api.get('/admixture'),
    getSgciInventoryById: (id) => api.get(`/inventory/sgci/${id}`),
    createSgciInventory: (payload) => api.post('/inventory/sgci/create', payload),
    updateSgciInventory: (id, payload) => api.put(`/inventory/sgci/update/${id}`, payload),
    deleteSgciInventory: (id) => api.delete(`/inventory/sgci/delete/${id}`),

    // ================= Sleeper Workflow =================

    /**
     * Initiates workflow when vendor submits a form record.
     * Called from VENDOR side only, NOT from IE dashboard.
     */
    initiateWorkflow: (requestId, moduleId, workflowId, createdBy) =>
        api.post(
            `/sleeper-workflow/initiateWorkflow?requestId=${requestId}&moduleId=${moduleId}&workflowId=${workflowId}&createdBy=${createdBy}`,
            null
        ),

    /**
     * IE Dashboard: fetch all pending workflow transitions for a given role.
     * @param {string} roleName - e.g. "IE"
     * Returns: [{ workflowTransitionId, moduleId, requestId, assignedTo, ... }]
     */
    getAllPendingWorkflowTransitions: (roleName = 'IE', userId = '', plantId = '') =>
        api.get(`/sleeper-workflow/allPendingWorkflowTransition?roleName=${roleName}${userId ? `&assignedTo=${userId}` : ''}${plantId ? `&plantId=${plantId}` : ''}`),

    getAllPendingWorkflowTransitionsModuleWise: (roleName = 'IE', moduleId, plantId, page = 0, size = 10) =>
        getDeduped(`/sleeper-workflow/allPendingWorkflowTransitionModuelWise?roleName=${roleName}&moduleId=${moduleId}${plantId ? `&plantId=${plantId}` : ''}&page=${page}&size=${size}`),

    getAllCompletedWorkflowTransitionsModuleWise: (moduleId, plantId, page = 0, size = 10) =>
        getDeduped(`/sleeper-workflow/allCompletedWorkflowTransitionModuleWise?moduleId=${moduleId}${plantId ? `&plantId=${plantId}` : ''}&page=${page}&size=${size}`),

    /**
     * IE Action: Verify or Request Change on a workflow transition.
     * @param {object} payload - { workflowTransitionId, action, actionBy, remarks }
     *   action = "VERIFY" | "REQUEST_BACK"
     */
    performTransitionAction: (payload) =>
        api.post('/sleeper-workflow/performTransitionAction', payload),

    getCompletedFinalCalls: (plantId = '', userId = '') => {
        const params = [];
        if (plantId) params.push(`plantId=${encodeURIComponent(plantId)}`);
        if (userId) {
            params.push(`assignedTo=${encodeURIComponent(userId)}`);
            params.push(`userId=${encodeURIComponent(userId)}`);
        }
        const query = params.length > 0 ? `?${params.join('&')}` : '';
        return api.get(`/sleeper-workflow/allFInalCallCompletedCalls${query}`);
    },

    getClosedFinalCalls: (plantId, userId) =>
        api.get(`/sleeper-workflow/allClosedCalls?${plantId ? `plantId=${encodeURIComponent(plantId)}&` : ''}${userId ? `userId=${userId}` : ''}`),

    // ── Module getById APIs (used by IE dashboard to fetch record details) ──
    // moduleId=1  PLANT_PROFILE
    // getPlantProfileById:       (id) => api.get(`/plant-profile/getById/${id}`),
    getPlantProfileById: (id) => api.get(`/plant-profile/${id}`),
    getDistinctShedsByVendorCode: (vendorCode) => api.get(`/plant-profile/vendor/${vendorCode}/sheds`),
    getPlantSheds: (vendorId, plantId) => getWithCache(`/plant-profile/vendor/%7BvendorId%7D/%7BplantId%7D/sheds?vendorId=${vendorId}&plantId=${encodeURIComponent(plantId)}`, undefined, '/plant-profile/sheds'),

    // moduleId=2  STRESS_BENCH_MASTER
    getBenchMouldMasterById: (id) => api.get(`/stress-bench/get/${id}`),

    // moduleId=3  RAW_MATERIAL_SOURCE
    getRawMaterialSourceById: (id) => api.get(`/raw-material-source/${id}`),

    // moduleId=4  MIX_DESIGN
    getMixDesignById: (id) => api.get(`/mix-design/${id}`),
    getVerifiedMixDesignIdentifications: () => api.get('/mix-design/verified-identifications'),
    getApprovedMixDesigns: (moduleId = 4, vendorId = '', plantId = '') => getWithCache(`/mix-design/approvedMixDesign?moduleId=${moduleId}${vendorId ? `&vendorId=${vendorId}` : ''}${plantId ? `&plantId=${plantId}` : ''}`, undefined, '/mix-design/approvedMixDesign'),

    // moduleId=5  PRODUCTION_DECLARATION
    getProductionDeclarationById: (id) => api.get(`/production-declaration/${id}`),

    // moduleId=5  HTS Wire
    getHtsWireRecordById: (id) => api.get(`/hts-wire/${id}`),

    // moduleId=6  Cement
    getCementRecordById: (id) => api.get(`/cement/${id}`),

    // moduleId=7  Admixture
    getAdmixtureRecordById: (id) => api.get(`/admixture/${id}`),

    // moduleId=8  Aggregates
    getAggregateRecordById: (id) => api.get(`/aggregates/${id}`),

    // moduleId=9  SGCI Insert
    getSgciRecordById: (id) => api.get(`/sgci-insert/${id}`),

    // moduleId=10 Dowel
    getDowelRecordById: (id) => api.get(`/dowel/${id}`),

    getProductionDeclarationRecordById: (id) => api.get(`/production-declaration/${id}`),
    getAllProductionDeclarations: (range) => getWithCache('/production-declaration/getAllLite', { params: { plantId: getDutyPlant(), ...windowParams(range, PRODUCTION_WINDOW_DAYS) } }),
    getVerifiedProductionDeclarations: () => getWithCache('/production-declaration/verified-declarations'),
    getAllVerifedWaterBatchs: (params = {}) => getWithCache('/production-declaration/getAllVerifedWaterBatchsLite', { params: { plantId: params.plantId || getDutyPlant(), ...windowParams(params, PRODUCTION_WINDOW_DAYS) } }),
    getAllProductionBatches: (vendorId, castingDate, plantId, productionUnit) =>
        api.get('/production-declaration/getAll/batches', {
            params: { vendorId, castingDate, plantId, productionUnit }
        }),
    getProductionBatchesWithId: (vendorId, castingDate, plantId, productionUnit) =>
        api.get('/production-declaration/getAll/batchesWithId', {
            params: { vendorId, castingDate, plantId, productionUnit }
        }),
    getAllProductionBenches: (batchNo, productionUnit, castingDate) => api.get('/production-declaration/getAll/benches', { params: { batchNo, productionUnit, castingDate } }),
    getAllProductionSleeperTypes: (batchNo, benchNo, productionUnit) => api.get('/production-declaration/getAll/sleeper-types', { params: { batchNo, benchNo, productionUnit } }),
    getAllProductionSleepers: (batchNo, benchNo, sleeperType, productionUnit) => api.get('/production-declaration/getAll/sleepers', { params: { batchNo, benchNo, sleeperType, productionUnit } }),

    getAllCompletedWorkflowTransitions: (userId = '', plantId = '') =>
        api.get(`/sleeper-workflow/allCompletedCalls?roleName=IE${userId ? `&assignedTo=${userId}` : ''}${plantId ? `&plantId=${plantId}` : ''}`),


    // ================= POI IE Mapping ================= //
    getCompanyUnitsByUser: (userId) => getWithCache(`/sleeper-mapping/company-units/${userId}`, undefined, '/sleeper-mapping/company-units'),

    // ================= Final Inspection Controller ================= //
    getFinalInspectionBatches: (moduleId = 1, params = {}) => api.get('/FinalInspectionController/inspection/batches', {
        params: { ...params, moduleId }
    }),
    getFinalInspectionBatchDetail: (batchId, moduleId = 1, sleeperType) => api.get(`/FinalInspectionController/inspection/batch?batchId=${batchId}&moduleId=${moduleId}&sleeperType=${encodeURIComponent(sleeperType || '')}`),
    saveFinalInspection: (payload) => api.post('/FinalInspectionController/save', payload),
    updateInspectionSleepers: (payload) => api.put('/FinalInspectionController/updateInspectionSleepers', payload),
    submitInspectionCall: (payload) => api.post('/FinalInspectionController/submit-inspection-call', payload),
    getInspectionCalls: (userId) => api.get(`/FinalInspectionController/inspection-calls?userId=${userId}`),
    getCompletedBatches: (sleeperType, userId) => api.get(`/FinalInspectionController/completed-batches?sleeperType=${sleeperType}&userId=${userId}`),
    scheduleCall: (payload) => api.post('/FinalCallinspection/scheduleingCall', payload),
    updateScheduleCall: (payload) => api.put('/FinalCallinspection/UpdatescheduleingCall', payload),
    getSchedule: (callNo) => api.get(`/FinalCallinspection/schedule/${callNo}`),
    getSection1Details: (callNo) => api.get(`/FinalCallinspection/section1/${callNo}`),
    getSection2Details: (callNo) => api.get(`/FinalCallinspection/section2/${callNo}`),
    saveSection1: (payload) => api.post('/FinalCallinspection/section1', payload),
    saveSection2: (payload) => api.post('/FinalCallinspection/section2', payload),
    getInspectionCallSummary: (callNo) => api.get(`/main-ie/inspection-call-summary/${callNo}`),
    getCallLetterDetails: (requestId) => api.get(`/call-letter/details?requestId=${encodeURIComponent(requestId)}`),
    getBatchWiseDetails: (callNo) => api.get(`/main-ie/inspection-call/batch-wise/${callNo}`),
    saveMainIeInspectionBatch: (payload) => api.post('/MainIe-finalcallsleeperInspection', payload),
    saveMainIeInspectionHeader: (payload) => api.post('/MainIe-finalcallsleeperInspection/finalCallHeader/save', payload),
    getSavedMainIeHeader: (callNo) => api.get(`/MainIe-finalcallsleeperInspection/finalCallHeader/${callNo}`),
    getSavedMainIeBatches: (callNo) => api.get(`/MainIe-finalcallsleeperInspection/call-no/${callNo}`),
    saveSleeperFinalResult: (payload) => api.post('/MainIe-finalcallsleeperInspection/saveFinalResult', payload),
    getSleeperFinalResult: (callNo) => api.get(`/MainIe-finalcallsleeperInspection/getFinalResult/${callNo}`),

    // ================= Moment of Resistance (MR) =================
    createMRRecord: (payload) => api.post('/moment-of-resistance/create', payload),
    updateMRRecord: (id, payload) => api.put(`/moment-of-resistance/update/${id}`, payload),
    getMRRecordById: (id) => api.get(`/moment-of-resistance/${id}`),
    getMRTodayRecords: (params) => api.get('/moment-of-resistance/mrTodayRecord', { params }),
    getAllMRRecords: () => getWithCache('/moment-of-resistance/all'),
    deleteMRRecord: (id) => api.delete(`/moment-of-resistance/delete/${id}`),

    // ================= Moment of Resistance Testing (MR Testing) =================
    createMRTest: (payload) => api.post('/mr-testing/create', payload),
    updateMRTest: (id, payload) => api.put(`/mr-testing/update/${id}`, payload),
    getMRTestById: (id) => api.get(`/mr-testing/${id}`),
    getMRTestTodayRecords: (params) => api.get('/mr-testing/mrTestTodayRecord', { params }),
    getAllMRTests: () => getWithCache('/mr-testing/all'),
    deleteMRTest: (id) => api.delete(`/mr-testing/delete/${id}`),

    // ================= Modulus of Rupture (MOR) =================
    // Sample Declaration
    getAllMORSamples: () => getWithCache('/FinalInspectionController'),
    getMORSampleById: (id) => api.get(`/FinalInspectionController/${id}`),
    createMORSample: (payload) => api.post('/FinalInspectionController', payload),
    updateMORSample: (id, payload) => api.put(`/FinalInspectionController/${id}`, payload),
    deleteMORSample: (id) => api.delete(`/FinalInspectionController/${id}`),

    // Test Results
    getAllMORTests: () => getWithCache('/mor-test'),
    getMORTestById: (id) => api.get(`/mor-test/${id}`),
    createMORTest: (payload) => api.post('/mor-test', payload),
    updateMORTest: (id, payload) => api.put(`/mor-test/${id}`, payload),
    deleteMORTest: (id) => api.delete(`/mor-test/${id}`),

    // ================= Modulus of Failure (MF) =================
    // Sample Declaration
    getAllMFSamples: () => api.get('/modulus-of-failure'),
    getMFSampleById: (id) => api.get(`/modulus-of-failure/${id}`),
    createMFSample: (payload) => api.post('/modulus-of-failure', payload),
    updateMFSample: (id, payload) => api.put(`/modulus-of-failure/${id}`, payload),
    deleteMFSample: (id) => api.delete(`/modulus-of-failure/${id}`),

    // Test Details
    getAllMFTests: () => api.get('/mf-test-details'),
    getMFTestById: (id) => api.get(`/mf-test-details/${id}`),
    createMFTest: (payload) => api.post('/mf-test-details', payload),
    updateMFTest: (id, payload) => api.put(`/mf-test-details/${id}`, payload),
    deleteMFTest: (id) => api.delete(`/mf-test-details/${id}`),

    // ================= Epoxy Treated Sleepers (ET) =================
    getAllETLogs: (params) => api.get('/et', { params }),
    getETById: (id) => api.get(`/et/${id}`),
    createETRecord: (payload) => api.post('/et', payload),
    updateETRecord: (id, payload) => api.put(`/et/${id}`, payload),
    deleteETRecord: (id) => api.delete(`/et/${id}`),
    getETBatchSummary: (params) => api.get('/et/batch-summary', { params }),
    getEtBatchSleepers: (batchId) => api.get(`/FinalInspectionController/inspection/Etbatch?batchId=${batchId}`),

    // ================= RM Consumption Verification =================
    /**
     * Fetch paginated RM consumption records for a given plantId.
     * GET /rm-consumption/by-plant?plantId=...&page=0&size=5
     */
    getRMConsumptionByPlant: (plantId, page = 0, size = 5) =>
        api.get(`/rm-consumption/by-plant`, { params: { plantId, page, size } }),

    /** Fetch paginated RM consumption records filtered by material for a plant */
    getRMConsumptionByPlantAndMaterial: (plantId, material, page = 0, size = 5) =>
        api.get(`/rm-consumption/by-plant-material`, { params: { plantId, material, page, size } }),

    getRMConsumptionByPlantAll: (plantId) =>
        api.get(`/rm-consumption/by-plant`, { params: { plantId, page: 0, size: 1000 } }),

    // ================= Sleeper IC =================
    getSleeperIc: (callNo) => api.get(`/sleeper-dashboard/sleeperIc/${callNo}`),

    // ================= Photo Inspection Records =================
    getInspectionImages: (callNo, typeOfCall = 'SLEEPER') =>
        api.get(`/images/call/${callNo}`, { params: { typeOfCall } }),
    saveInspectionImages: (callNo, payload) =>
        api.post(`/images/call/${callNo}`, payload),
    revertToInspection: (callNo, deletedBy) =>
        api.delete(`/sleeper-workflow/back-to-inspection/${encodeURIComponent(callNo)}`, { params: { deletedBy } }),
    revertToIcIssuance: (callNo, deletedBy) =>
        api.delete(`/sleeper-workflow/back-to-ic-issuance/${encodeURIComponent(callNo)}`, { params: { deletedBy } }),
};
