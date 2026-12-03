import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import VerifiedOpenCallsTab from '../VerifiedOpenCallsTab';
import * as cmAssignmentService from '../../../../services/cmAssignmentService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const mountWithAct = async (rootInstance, element) => {
  const commitToRoot = rootInstance.render.bind(rootInstance);
  await act(async () => {
    commitToRoot(element);
  });
};

const makeCall = (idx, overrides = {}) => ({
  id: idx + 1,
  callNumber: `ER-2612${String(idx + 1).padStart(4, '0')}`,
  vendor: { name: `Vendor ${idx + 1}` },
  vendorName: `Vendor ${idx + 1}`,
  // Keep lower idx newer so initialSortColumn="submissionDateTime" desc places ER-26120001 first on page 1
  submissionDateTime: new Date(Date.UTC(2026, 11, 2, 12, 0, 0) - idx * 60000).toISOString(),
  poNumber: `PO-${1000 + idx}`,
  poSerialNo: '001',
  rlyShortName: 'WR',
  rlyPoSr: `WR/PO-${1000 + idx}/001`,
  product: 'ERC',
  productStage: 'Raw Material',
  stage: 'Raw Material',
  desiredInspectionDate: '2026-12-10',
  placeOfInspection: `Plant ${idx + 1}`,
  status: 'under_inspection',
  originalStatus: 'UNDER_INSPECTION',
  assignedIE: 'Old IE',
  ieName: 'Old IE',
  assignedToUser: 900,
  rio: 'WR',
  ritesRio: 'WR',
  ...overrides,
});

describe('VerifiedOpenCallsTab bulk assignment, pagination, and state preservation', () => {
  let container = null;
  let root = null;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    jest.restoreAllMocks();
  });

  afterEach(async () => {
    await act(async () => {
      if (root) root.unmount();
    });
    container?.remove();
    container = null;
    root = null;
  });

  test('defaults to 50 calls per page, supports individual and page Select All excluding ineligible rows, and bulk assigns via modal', async () => {
    const fetchSpy = jest.spyOn(cmAssignmentService, 'fetchCmAvailableIes').mockResolvedValue([
      { userId: 201, employeeCode: '10724', fullName: 'Target IE', roleName: 'ERC IE', rio: 'WR', underMyTeam: true },
    ]);
    const bulkSpy = jest.spyOn(cmAssignmentService, 'bulkAssignCmCalls').mockResolvedValue({
      totalRequested: 2,
      successCount: 2,
      failureCount: 0,
      targetUserId: 201,
      targetIeName: 'Target IE',
      targetEmployeeCode: '10724',
      results: [],
    });
    const onRefresh = jest.fn();
    const showNotification = jest.fn();

    const calls = Array.from({ length: 65 }, (_, idx) =>
      makeCall(idx, idx === 0 ? { status: 'ic_pending', originalStatus: 'GENERATE_IC' } : {})
    );

    await mountWithAct(
      root,
      <VerifiedOpenCallsTab
        callType="ERC"
        calls={calls}
        kpis={{}}
        onViewHistory={jest.fn()}
        onRefresh={onRefresh}
        showNotification={showNotification}
      />
    );

    // Default pagination is 50 / page
    expect(container.textContent).toContain('Showing 1 to 50 of 65 entries');
    expect(container.textContent).toContain('Page 1 of 2');
    const pageSizeSelects = Array.from(container.querySelectorAll('select[aria-label="Rows per page"]'));
    expect(pageSizeSelects.length).toBeGreaterThan(0);
    expect(pageSizeSelects[0].value).toBe('50');

    // First row (ic_pending) checkbox must be disabled; second row checkbox enabled
    const firstRowCheckbox = container.querySelector('input[aria-label="Select call ER-26120001"]');
    const secondRowCheckbox = container.querySelector('input[aria-label="Select call ER-26120002"]');
    expect(firstRowCheckbox.disabled).toBe(true);
    expect(secondRowCheckbox.disabled).toBe(false);

    // Individual checkbox selection
    await act(async () => {
      secondRowCheckbox.click();
    });
    expect(container.textContent).toContain('1 call selected');

    // Page Select All skips disabled ineligible row on page 1 (so 49 eligible on page 1)
    const selectAllCheckbox = container.querySelector('input[aria-label="Select all eligible calls on this page"]');
    await act(async () => {
      selectAllCheckbox.click();
    });
    expect(container.textContent).toContain('49 calls selected');

    // Select across all filtered pages using toolbar link
    const selectAllFilteredBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Select all 64 filtered eligible calls')
    );
    expect(selectAllFilteredBtn).toBeTruthy();

    // Deselect page, keep 2 specific calls, open modal and submit
    const clearBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Clear selection')
    );
    await act(async () => {
      clearBtn.click();
    });
    expect(container.textContent).not.toContain('selected');

    await act(async () => {
      container.querySelector('input[aria-label="Select call ER-26120002"]').click();
      container.querySelector('input[aria-label="Select call ER-26120003"]').click();
    });
    expect(container.textContent).toContain('2 calls selected');

    const assignBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Assign / Reassign IE (2)')
    );
    await act(async () => {
      assignBtn.click();
    });

    expect(fetchSpy).toHaveBeenCalled();
    expect(container.textContent).toContain('10724 - Target IE');

    const ieOption = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('10724 - Target IE')
    );
    await act(async () => {
      ieOption.click();
    });

    const confirmBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.trim() === 'Assign / Reassign (2)'
    );
    await act(async () => {
      confirmBtn.click();
    });

    expect(bulkSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        callNumbers: ['ER-26120002', 'ER-26120003'],
        targetUserId: 201,
      })
    );
    expect(onRefresh).toHaveBeenCalled();
    expect(showNotification).toHaveBeenCalledWith(expect.stringContaining('Assigned 2 call(s)'), 'success');
  });

  test('preserves search criteria, status filter, and current page when call list refreshes', async () => {
    const initialCalls = Array.from({ length: 120 }, (_, idx) =>
      makeCall(
        idx,
        idx % 2 === 0
          ? { status: 'under_inspection', originalStatus: 'UNDER_INSPECTION' }
          : { status: 'scheduled', originalStatus: 'SCHEDULED' }
      )
    );

    await mountWithAct(
      root,
      <VerifiedOpenCallsTab
        callType="ERC"
        calls={initialCalls}
        kpis={{}}
        onViewHistory={jest.fn()}
        onRefresh={jest.fn()}
        showNotification={jest.fn()}
      />
    );

    // Apply search + status filter and advance to page 2
    const searchInput = container.querySelector('input[placeholder*="Search by call no"]');
    const statusSelect = Array.from(container.querySelectorAll('select')).find((sel) =>
      sel.textContent.includes('All Statuses')
    );

    const setInputValue = (input, value) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };

    const setSelectValue = (select, value) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
      setter.call(select, value);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    };

    await act(async () => {
      setInputValue(searchInput, 'Vendor');
      setSelectValue(statusSelect, 'under_inspection');
    });

    // 60 matching under_inspection calls -> 2 pages at 50/page
    expect(container.textContent).toContain('Showing 1 to 50 of 60 entries');
    expect(container.textContent).toContain('Page 1 of 2');

    const nextBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Next');
    await act(async () => {
      nextBtn.click();
    });
    expect(container.textContent).toContain('Page 2 of 2');
    expect(container.textContent).toContain('Showing 51 to 60 of 60 entries');

    // Simulate data refresh returning updated call list while staying mounted
    const refreshedCalls = initialCalls.map((c, idx) =>
      idx === 10 ? { ...c, assignedIE: 'Updated IE', ieName: 'Updated IE' } : { ...c }
    );

    await mountWithAct(
      root,
      <VerifiedOpenCallsTab
        callType="ERC"
        calls={refreshedCalls}
        kpis={{}}
        onViewHistory={jest.fn()}
        onRefresh={jest.fn()}
        showNotification={jest.fn()}
      />
    );

    expect(searchInput.value).toBe('Vendor');
    expect(statusSelect.value).toBe('under_inspection');
    expect(container.textContent).toContain('Page 2 of 2');
    expect(container.textContent).toContain('Showing 51 to 60 of 60 entries');
  });
});
