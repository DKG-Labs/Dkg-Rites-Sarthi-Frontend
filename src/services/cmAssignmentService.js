import { API_BASE_URL, getAuthHeaders } from './apiConfig';
import {
  getCallProductAndIeRole,
  getEffectiveCallDeskRio,
  isProductAndIeRoleMatching,
  isRioMatching,
  normalizeRio,
  toDisplayRioName,
} from '../call-desk-module/src/utils/helpers';
import {
  fetchRemapPoiDetails,
  fetchRemapAssignedUser,
  fetchRemapAvailableEmployees,
  submitRemapIe,
  fetchSleeperRemapAvailableUsers,
  submitSleeperRemap,
  fetchRailpadRemapAvailableUsers,
  submitRailpadRemap,
} from '../call-desk-module/src/services/remapIeApi';

const CM_CALLS_API = `${API_BASE_URL}/api/cm/calls`;

// Remember within the current browser session if the running backend lacks /api/cm/calls/*
// so subsequent opens fall back directly without logging repeated 500/404 network errors.
let cmAvailableIesEndpointUnavailable = false;
let cmBulkAssignEndpointUnavailable = false;

export const resetCmEndpointFallbackCache = () => {
  cmAvailableIesEndpointUnavailable = false;
  cmBulkAssignEndpointUnavailable = false;
};

const parseJsonSafe = async (response) => {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { message: text || `HTTP ${response.status}` };
  }
};

const isEndpointUnavailableError = (response, json) => {
  if (!response) return true;
  if (response.status === 404 || response.status === 405) return true;
  if (response.status >= 500) {
    const msg = String(json?.responseStatus?.message || json?.message || '').toLowerCase();
    return (
      !msg ||
      msg.includes('unexpected error') ||
      msg.includes('no static resource') ||
      msg.includes('no handler found')
    );
  }
  return false;
};

const normalizeIeItem = (emp, teamUserIdSet) => {
  const userId = emp?.userId ?? emp?.id ?? null;
  const employeeCode = emp?.employeeCode || emp?.empCode || '';
  const fullName = emp?.fullName || emp?.employeeName || emp?.name || employeeCode || 'Unknown';
  const roleName = emp?.roleName || emp?.role || '';
  const underMyTeam = Boolean(emp?.underMyTeam) || (userId != null && teamUserIdSet.has(String(userId)));
  return {
    userId,
    employeeCode,
    fullName,
    roleName,
    roleNames: emp?.roleNames || (roleName ? String(roleName).split(',').map((r) => r.trim()) : []),
    productType: emp?.productType || '',
    rio: emp?.rio || '',
    controllingManagerId: emp?.controllingManagerId ?? null,
    underMyTeam,
  };
};

const fetchTeamIeUserIds = async () => {
  const cmUserId = typeof window !== 'undefined' ? localStorage.getItem('userId') : null;
  if (!cmUserId || !/^\d+$/.test(String(cmUserId))) {
    return { teamSet: new Set(), teamList: [] };
  }
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/api/ies-by-cm/${cmUserId}`, {
      method: 'GET',
      headers: getAuthHeaders(),
    });
    const json = await parseJsonSafe(res);
    const list = Array.isArray(json?.responseData) ? json.responseData : [];
    const teamSet = new Set(list.map((u) => String(u.userId ?? u.id ?? '')).filter(Boolean));
    return { teamSet, teamList: list };
  } catch {
    return { teamSet: new Set(), teamList: [] };
  }
};

/**
 * Employee codes (lower case) of the IEs mapped to the logged-in CM (user_master.controlling_manager_id),
 * plus the CM's own code (a CM may also be an IE). null when the list cannot be loaded, so callers keep
 * their unfiltered behaviour instead of showing an empty list.
 */
export const fetchMyMappedIeCodes = async () => {
  const cmUserId = typeof window !== 'undefined' ? localStorage.getItem('userId') : null;
  if (!cmUserId || !/^\d+$/.test(String(cmUserId))) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/api/ies-by-cm/${cmUserId}`, { method: 'GET', headers: getAuthHeaders() });
    if (!res.ok) return null;
    const json = await parseJsonSafe(res);
    if (!Array.isArray(json?.responseData)) return null;
    const codes = new Set(json.responseData.map((u) => String(u.employeeCode || '').trim().toLowerCase()).filter(Boolean));
    const ownCode = String(localStorage.getItem('employeeCode') || '').trim().toLowerCase();
    if (ownCode) codes.add(ownCode);
    return codes;
  } catch {
    return null;
  }
};

const fetchAvailableIesFallback = async ({ product, stage, rio, teamOnly }) => {
  const targetProduct = String(product || 'ERC').toUpperCase().includes('SLEEPER')
    ? 'SLEEPER'
    : String(product || 'ERC').toUpperCase().includes('RAIL')
      ? 'RAILPAD'
      : 'ERC';
  const targetRole = String(stage || '').toUpperCase().includes('PROCESS') ? 'PROCESS_IE' : 'MAIN_IE';

  const { teamSet, teamList } = await fetchTeamIeUserIds();

  let rawList = [];
  try {
    if (targetProduct === 'SLEEPER') {
      const res = await fetchSleeperRemapAvailableUsers(rio || undefined, targetRole);
      rawList = Array.isArray(res?.responseData) ? res.responseData : [];
    } else if (targetProduct === 'RAILPAD') {
      const res = await fetchRailpadRemapAvailableUsers(rio || undefined, targetRole);
      rawList = Array.isArray(res?.responseData) ? res.responseData : [];
    } else {
      const stageCode = targetRole === 'PROCESS_IE' ? 'EP' : 'EF';
      const res = await fetchRemapAvailableEmployees(stageCode, rio || undefined);
      rawList = Array.isArray(res?.responseData) ? res.responseData : [];
    }
  } catch {
    rawList = [];
  }

  // Filter strictly by the active RIO (call RIO or logged-in CM RIO) + matching product & IE role
  const effectiveRio = (rio && String(rio).trim()) ? String(rio).trim() : getEffectiveCallDeskRio('');

  // Merge CM team IEs as well in case they match the target RIO, product, and IE role
  const mergedById = new Map();
  [...rawList, ...teamList].forEach((emp) => {
    const item = normalizeIeItem(emp, teamSet);
    if (!item.userId) return;
    if (effectiveRio && !isRioMatching(effectiveRio, item.rio)) return;
    if (!isProductAndIeRoleMatching(item, targetProduct, targetRole)) return;
    const key = String(item.userId);
    const existing = mergedById.get(key);
    if (!existing) {
      mergedById.set(key, item);
    } else if (item.underMyTeam && !existing.underMyTeam) {
      mergedById.set(key, { ...existing, underMyTeam: true });
    }
  });

  let finalList = Array.from(mergedById.values());
  if (teamOnly) {
    finalList = finalList.filter((ie) => ie.underMyTeam);
  }
  finalList.sort((a, b) => {
    if (a.underMyTeam !== b.underMyTeam) return a.underMyTeam ? -1 : 1;
    return String(a.fullName || '').localeCompare(String(b.fullName || ''));
  });
  return finalList;
};

const bulkAssignFallback = async ({ callItems = [], callNumbers = [], targetIe, targetUserId }) => {
  const itemByCallNo = new Map();
  (callItems || []).forEach((c) => {
    if (c?.callNumber) itemByCallNo.set(c.callNumber, c);
  });

  const uniqueCallNos = Array.from(new Set((callNumbers || []).filter(Boolean)));
  const newEmpCode = targetIe?.employeeCode || String(targetUserId);
  const targetDisplay = `${targetIe?.employeeCode ? `${targetIe.employeeCode} - ` : ''}${targetIe?.fullName || ''}`.trim();

  const results = [];
  let successCount = 0;
  let failureCount = 0;

  for (const callNo of uniqueCallNos) {
    const callObj = itemByCallNo.get(callNo) || { callNumber: callNo };
    const cat = getCallCategoryInfo(callObj);
    const upper = String(callNo).toUpperCase();

    try {
      const currentIeDisplay =
        (callObj.ieName && callObj.ieName !== '-' ? callObj.ieName : '') ||
        (callObj.assignedIE && callObj.assignedIE !== '-' ? callObj.assignedIE : '');
      let prevDisplay = currentIeDisplay || 'Unassigned';

      if (cat.product === 'Sleeper') {
        const res = await submitSleeperRemap({
          callNo,
          plantId: callObj.plantId ?? null,
          oldUserId: callObj.assignedToUser ?? null,
          newUserId: Number(targetUserId),
          updatePlantMapping: String(callObj.status || '').toLowerCase().includes('verification'),
        });
        if (res?.responseStatus?.statusCode !== 0) {
          throw new Error(res?.responseStatus?.message || res?.message || 'Sleeper reassignment failed');
        }
      } else if (cat.product === 'Rail Pad') {
        const isPendingVerif = String(callObj.status || '').toLowerCase().includes('verification');
        let res;
        if (isPendingVerif) {
          const r = await fetch(`${API_BASE_URL}/api/railpad-workflow/remap-pending`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({
              callNo,
              plantId: callObj.plantId ?? null,
              oldUserId: callObj.assignedToUser ?? null,
              newUserId: Number(targetUserId),
            }),
          });
          res = await parseJsonSafe(r);
        } else {
          res = await submitRailpadRemap({
            callNo,
            plantId: callObj.plantId ?? null,
            oldUserId: callObj.assignedToUser ?? null,
            newUserId: Number(targetUserId),
          });
        }
        if (res?.responseStatus?.statusCode !== 0) {
          throw new Error(res?.responseStatus?.message || res?.message || 'Rail Pad reassignment failed');
        }
      } else {
        const stageCode = upper.startsWith('EP') ? 'EP' : upper.startsWith('EF') ? 'EF' : 'ER';
        let poiCode = '';
        let prevEmpCode = '';

        try {
          const poiRes = await fetchRemapPoiDetails(callNo);
          if (poiRes?.responseStatus?.statusCode === 0 && poiRes?.responseData?.poiCode) {
            poiCode = poiRes.responseData.poiCode;
            const assignedRes = await fetchRemapAssignedUser(callNo, stageCode, poiCode);
            if (assignedRes?.responseStatus?.statusCode === 0 && assignedRes?.responseData) {
              prevEmpCode = assignedRes.responseData.currentMappedEmployeeCode || '';
              if (assignedRes.responseData.currentMappedEmployeeName) {
                prevDisplay = `${prevEmpCode ? `${prevEmpCode} - ` : ''}${assignedRes.responseData.currentMappedEmployeeName}`;
              }
            }
          }
        } catch {
          // Proceed with backend fallback POI/old-user resolution in submitRemap
        }

        if (prevEmpCode && newEmpCode && String(prevEmpCode).trim() === String(newEmpCode).trim()) {
          throw new Error(`Call ${callNo} is already assigned to ${targetDisplay}.`);
        }

        const res = await submitRemapIe({
          callNo,
          poiCode: poiCode || undefined,
          previousEmpCode: prevEmpCode || undefined,
          newEmpCode,
          stage: stageCode,
        });
        if (res?.responseStatus?.statusCode !== 0) {
          throw new Error(res?.message || res?.responseStatus?.message || 'ERC reassignment failed');
        }
      }

      results.push({
        callNumber: callNo,
        product: cat.product,
        success: true,
        message: 'Assigned successfully',
        previousIe: prevDisplay,
        newIe: targetDisplay,
      });
      successCount++;
    } catch (err) {
      results.push({
        callNumber: callNo,
        product: cat.product,
        success: false,
        message: err?.message || 'Assignment failed',
        previousIe: null,
        newIe: null,
      });
      failureCount++;
    }
  }

  return {
    totalRequested: uniqueCallNos.length,
    successCount,
    failureCount,
    targetUserId: Number(targetUserId),
    targetIeName: targetIe?.fullName || '',
    targetEmployeeCode: targetIe?.employeeCode || '',
    results,
  };
};

export const isCallEligibleForCmAssign = (call) => {
  if (!call || !call.callNumber) return false;
  const statusTokens = [
    call.status,
    call.originalStatus,
    call.jobStatus,
    call.action,
  ]
    .map((v) => String(v || '').trim().toLowerCase())
    .filter(Boolean);

  const blockedSubstrings = [
    'completed',
    'cancel',
    'withdraw',
    'reject',
    'ic issue',
    'ic issuance',
    'ic_issue',
    'ic_generation',
    'ic_pending',
    'billing_pending',
    'payment_pending',
    'send_call_to_ibs',
    'sent_to_ibs',
    'inspection_complete',
    'generate_ic',
    'dsc_sign_ic',
    'disposed',
  ];

  for (const token of statusTokens) {
    if (token === 'closed' || blockedSubstrings.some((b) => token.includes(b))) {
      return false;
    }
  }
  return true;
};

export const getCallRioInfo = (call) => {
  const raw = String(call?.ritesRio || call?.rio || call?.region || '').trim();
  const code = normalizeRio(raw);
  const display = code ? toDisplayRioName(code) : '';
  return { code, display };
};

export const getCallCategoryInfo = (call) => {
  const { product: canonicalProduct, ieRole } = getCallProductAndIeRole(call);

  let product = 'ERC';
  if (canonicalProduct === 'SLEEPER') {
    product = 'Sleeper';
  } else if (canonicalProduct === 'RAILPAD') {
    product = 'Rail Pad';
  }

  const labelByKey = {
    'ERC::MAIN_IE': 'ERC Main IE',
    'ERC::PROCESS_IE': 'ERC Process IE',
    'Sleeper::MAIN_IE': 'Sleeper Main IE',
    'Sleeper::PROCESS_IE': 'Sleeper Process IE',
    'Rail Pad::MAIN_IE': 'Rail Main IE',
    'Rail Pad::PROCESS_IE': 'Rail Process IE',
  };
  const key = `${product}::${ieRole}`;
  return {
    key,
    product,
    ieRole,
    stageParam: ieRole === 'PROCESS_IE' ? 'Process' : 'Final',
    label: labelByKey[key] || `${product} ${ieRole === 'PROCESS_IE' ? 'Process IE' : 'Main IE'}`,
  };
};

export const fetchCmAvailableIes = async ({ product, stage, rio, callNumbers = [], teamOnly = false } = {}) => {
  const cleanRio = rio ? String(rio).trim() : '';
  const filterByRio = (list) => (cleanRio ? list.filter((ie) => isRioMatching(cleanRio, ie?.rio)) : list);

  if (cmAvailableIesEndpointUnavailable) {
    const fallbackList = await fetchAvailableIesFallback({ product, stage, rio: cleanRio, teamOnly });
    return filterByRio(fallbackList);
  }

  const params = new URLSearchParams();
  if (product) params.set('product', product);
  if (stage) params.set('stage', stage);
  if (cleanRio) {
    params.set('rio', cleanRio);
  }
  if (Array.isArray(callNumbers) && callNumbers.length > 0) {
    const sampleCalls = callNumbers.filter(Boolean).slice(0, 10);
    if (sampleCalls.length > 0) {
      params.set('callNumbers', sampleCalls.join(','));
    }
  }
  params.set('teamOnly', String(Boolean(teamOnly)));

  const response = await fetch(`${CM_CALLS_API}/available-ies?${params.toString()}`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });
  const json = await parseJsonSafe(response);

  if (!response.ok || (json?.responseStatus && json.responseStatus.statusCode !== 0)) {
    if (isEndpointUnavailableError(response, json)) {
      cmAvailableIesEndpointUnavailable = true;
      const fallbackList = await fetchAvailableIesFallback({ product, stage, rio: cleanRio, teamOnly });
      return filterByRio(fallbackList);
    }
    throw new Error(json?.message || json?.responseStatus?.message || 'Failed to load Inspection Engineers');
  }
  const list = Array.isArray(json?.responseData) ? json.responseData : [];
  return filterByRio(list);
};

export const bulkAssignCmCalls = async ({ callNumbers, callItems = [], targetUserId, targetIe = null, remarks = '', overrideConfirmed = false }) => {
  if (cmBulkAssignEndpointUnavailable) {
    return bulkAssignFallback({ callItems, callNumbers, targetIe, targetUserId });
  }

  const response = await fetch(`${CM_CALLS_API}/bulk-assign`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify({
      callNumbers,
      targetUserId: Number(targetUserId),
      remarks: remarks || '',
      overrideConfirmed: overrideConfirmed === true,
    }),
  });
  const json = await parseJsonSafe(response);
  if (!response.ok || (json?.responseStatus && json.responseStatus.statusCode !== 0)) {
    if (isEndpointUnavailableError(response, json)) {
      cmBulkAssignEndpointUnavailable = true;
      return bulkAssignFallback({ callItems, callNumbers, targetIe, targetUserId });
    }
    throw new Error(json?.message || json?.responseStatus?.message || 'Bulk assignment failed');
  }
  return json?.responseData;
};
