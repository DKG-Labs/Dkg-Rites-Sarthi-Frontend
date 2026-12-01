import {
  isCallEligibleForCmAssign,
  getCallCategoryInfo,
  fetchCmAvailableIes,
  resetCmEndpointFallbackCache,
} from './cmAssignmentService';

describe('cmAssignmentService helpers', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    localStorage.clear();
    resetCmEndpointFallbackCache();
  });
  test('isCallEligibleForCmAssign allows pending, under inspection, returned, and blocks completed/ic-pending', () => {
    expect(isCallEligibleForCmAssign({ callNumber: 'EF-26110604', status: 'Under Inspection' })).toBe(true);
    expect(isCallEligibleForCmAssign({ callNumber: 'ER-26110601', status: 'Pending - Assigned to IE' })).toBe(true);
    expect(isCallEligibleForCmAssign({ callNumber: 'ER-26110602', status: 'Pending - Schedule' })).toBe(true);
    expect(isCallEligibleForCmAssign({ callNumber: 'ER-26110603', status: 'Pending for Call Desk Verification' })).toBe(true);
    expect(isCallEligibleForCmAssign({ callNumber: 'SF-1001', status: 'Returned' })).toBe(true);

    expect(isCallEligibleForCmAssign({ callNumber: 'EF-26110001', status: 'Completed' })).toBe(false);
    expect(isCallEligibleForCmAssign({ callNumber: 'EF-26110002', status: 'Completed (Cancelled)' })).toBe(false);
    expect(isCallEligibleForCmAssign({ callNumber: 'EF-26110003', status: 'Completed (Withdrawn)' })).toBe(false);
    expect(isCallEligibleForCmAssign({ callNumber: 'EF-26110004', status: 'Completed (Rejected)' })).toBe(false);
    expect(isCallEligibleForCmAssign({ callNumber: 'EF-26110005', status: 'Pending for IC Issue' })).toBe(false);
    expect(isCallEligibleForCmAssign({ callNumber: 'EF-26110006', status: 'IC Issuance Pending' })).toBe(false);
    expect(isCallEligibleForCmAssign(null)).toBe(false);
  });

  test('getCallCategoryInfo classifies ERC, Sleeper, and Rail Pad Main vs Process IE calls accurately', () => {
    expect(getCallCategoryInfo({ callNumber: 'EF-26110604', product: 'ERC', stage: 'Final' })).toMatchObject({
      key: 'ERC::MAIN_IE',
      product: 'ERC',
      ieRole: 'MAIN_IE',
      label: 'ERC Main IE',
    });
    expect(getCallCategoryInfo({ callNumber: 'ER-26110604', product: 'ERC', stage: 'Raw Material' })).toMatchObject({
      key: 'ERC::MAIN_IE',
      product: 'ERC',
      ieRole: 'MAIN_IE',
      label: 'ERC Main IE',
    });
    expect(getCallCategoryInfo({ callNumber: 'EP-26110604', product: 'ERC', stage: 'Process' })).toMatchObject({
      key: 'ERC::PROCESS_IE',
      product: 'ERC',
      ieRole: 'PROCESS_IE',
      label: 'ERC Process IE',
    });
    expect(getCallCategoryInfo({ callNumber: 'SF-1001', product: 'Sleeper', stage: 'Sleeper - Final' })).toMatchObject({
      key: 'Sleeper::MAIN_IE',
      product: 'Sleeper',
      ieRole: 'MAIN_IE',
      label: 'Sleeper Main IE',
    });
    expect(getCallCategoryInfo({ callNumber: 'SR-1001', product: 'Sleeper', stage: 'Raw Material' })).toMatchObject({
      key: 'Sleeper::MAIN_IE',
      product: 'Sleeper',
      ieRole: 'MAIN_IE',
      label: 'Sleeper Main IE',
    });
    expect(getCallCategoryInfo({ callNumber: 'SP-1001', product: 'Sleeper', stage: 'Process' })).toMatchObject({
      key: 'Sleeper::PROCESS_IE',
      product: 'Sleeper',
      ieRole: 'PROCESS_IE',
      label: 'Sleeper Process IE',
    });
    expect(getCallCategoryInfo({ callNumber: 'RPF-0805001', product: 'Rail Pad', stage: 'Rail Pad - Final' })).toMatchObject({
      key: 'Rail Pad::MAIN_IE',
      product: 'Rail Pad',
      ieRole: 'MAIN_IE',
      label: 'Rail Main IE',
    });
    expect(getCallCategoryInfo({ callNumber: 'RF-0805001' })).toMatchObject({
      key: 'Rail Pad::MAIN_IE',
      product: 'Rail Pad',
      ieRole: 'MAIN_IE',
      label: 'Rail Main IE',
    });
    expect(getCallCategoryInfo({ callNumber: 'RPP-0805001', product: 'Rail Pad', stage: 'Rail Pad - Process' })).toMatchObject({
      key: 'Rail Pad::PROCESS_IE',
      product: 'Rail Pad',
      ieRole: 'PROCESS_IE',
      label: 'Rail Process IE',
    });
    expect(getCallCategoryInfo({ callNumber: 'RP-0805001' })).toMatchObject({
      key: 'Rail Pad::PROCESS_IE',
      product: 'Rail Pad',
      ieRole: 'PROCESS_IE',
      label: 'Rail Process IE',
    });
  });

  test('fetchCmAvailableIes filters fallback and direct results strictly by target RIO', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockImplementation(async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        responseStatus: { statusCode: 0 },
        responseData: [
          { userId: 10, employeeCode: '13132', fullName: 'ER IE', roleName: 'IE', rio: 'ERIO' },
          { userId: 11, employeeCode: '12342', fullName: 'NR IE', roleName: 'IE', rio: 'NRIO' },
          { userId: 12, employeeCode: '9134', fullName: 'SR IE', roleName: 'IE, Rail Main IE', rio: 'SRIO' },
        ],
      }),
    }));

    const list = await fetchCmAvailableIes({ product: 'ERC', stage: 'Final', rio: 'ERIO', teamOnly: false });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('rio=ERIO'),
      expect.any(Object)
    );
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ employeeCode: '13132', rio: 'ERIO' });
  });

  test('fetchCmAvailableIes falls back cleanly to Call Desk + ies-by-cm APIs when /api/cm/calls is not yet loaded', async () => {
    localStorage.setItem('userId', '500');
    const fetchMock = jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('/api/cm/calls/available-ies')) {
        return {
          ok: false,
          status: 500,
          text: async () => JSON.stringify({
            responseStatus: {
              statusCode: 500,
              message: 'An unexpected error occurred while processing your request. Please try again later or contact support.',
            },
          }),
        };
      }
      if (u.includes('/api/auth/api/ies-by-cm/500')) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({
            responseStatus: { statusCode: 0 },
            responseData: [{ userId: 10, employeeCode: '10724', fullName: 'Team IE', roleName: 'IE', rio: 'SR' }],
          }),
        };
      }
      if (u.includes('/api/call-desk/remap-available-employees')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            responseStatus: { statusCode: 0 },
            responseData: [
              { userId: 10, employeeCode: '10724', employeeName: 'Team IE', roleName: 'IE', rio: 'SR' },
              { userId: 11, employeeCode: '10799', employeeName: 'Rio IE', roleName: 'ERC Main IE', rio: 'SR' },
            ],
          }),
        };
      }
      throw new Error('Unexpected fetch URL: ' + u);
    });

    const list = await fetchCmAvailableIes({ product: 'ERC', stage: 'Final', teamOnly: false });
    expect(fetchMock).toHaveBeenCalled();
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ userId: 10, employeeCode: '10724', underMyTeam: true });
    expect(list[1]).toMatchObject({ userId: 11, employeeCode: '10799', underMyTeam: false });

    // Second fetch in same session goes directly to fallback without hitting /api/cm/calls/available-ies again
    const callsBefore = fetchMock.mock.calls.length;
    await fetchCmAvailableIes({ product: 'ERC', stage: 'Final', teamOnly: false });
    const newCalls = fetchMock.mock.calls.slice(callsBefore).map(([u]) => String(u));
    expect(newCalls.some((u) => u.includes('/api/cm/calls/available-ies'))).toBe(false);
  });
});
