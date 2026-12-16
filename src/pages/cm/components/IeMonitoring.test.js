/* eslint-disable testing-library/no-unnecessary-act -- this suite renders with React's createRoot, not Testing Library; React's act() is required around root.render */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import CMDashboardPage from '../CMDashboardPage';
import reportService from '../../../services/reportService';
import { cachedRequest } from '../../../utils/requestCache';
import { clearGlobalReportCache } from '../../../hooks/useReportData';

jest.mock('axios', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
  get: jest.fn(),
  post: jest.fn(),
}));

jest.mock('jspdf', () => jest.fn());
jest.mock('jspdf-autotable', () => jest.fn());
jest.mock('../../../components/railway-board/ProfessionalCardSection', () => () => null);
jest.mock('../../../components/railway-board/LevelRows', () => ({
  Level1Row: () => null,
}));
jest.mock('../../../call-desk-module/src/utils/generateCallLetterPDF', () => ({
  generateCallLetterPDF: jest.fn(),
}));

jest.mock('../../../utils/requestCache', () => ({
  cachedRequest: jest.fn((_key, fn, arg) => fn(arg)),
  clearRequestCache: jest.fn(),
  currentUserKey: jest.fn(() => global.localStorage?.getItem('employeeCode') || 'test-user'),
}));

global.IS_REACT_ACT_ENVIRONMENT = true;

const makeSampleCalls = () => {
  const today = new Date();
  const fmtIsoDate = (daysAgo) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  return {
    erc: [
      {
        callNumber: 'EF-26120001',
        productAndStageOfInspection: 'Final',
        poNumber: 'NR-1001-01',
        vendorName: 'Alpha Forgings',
        inspectionDesiredDate: fmtIsoDate(10),
        callDate: `${fmtIsoDate(15)}T10:00:00`,
        ieName: 'RAJESH KUMAR - 2001',
        cmName: '11055 - T VIJAY SHANKAR',
        ritesRio: 'NRIO',
        status: 'Pending - Assigned to IE',
        hasIc: false,
        annexureCount: 0,
      },
      {
        callNumber: 'EP-26120002',
        productAndStageOfInspection: 'Process',
        poNumber: 'NR-1002-01',
        vendorName: 'Alpha Forgings',
        inspectionDesiredDate: fmtIsoDate(3),
        callDate: `${fmtIsoDate(5)}T10:00:00`,
        ieName: 'RAJESH KUMAR - 2001',
        cmName: '11055 - T VIJAY SHANKAR',
        ritesRio: 'NRIO',
        status: 'Pending for IC Issue',
        workflowStatus: 'INSPECTION_COMPLETE_CONFIRM',
        hasIc: false,
        annexureCount: 1,
      },
      {
        callNumber: 'EF-26120003',
        productAndStageOfInspection: 'Final',
        poNumber: 'NR-1003-01',
        vendorName: 'Beta Metals',
        inspectionDesiredDate: fmtIsoDate(4),
        callDate: `${fmtIsoDate(8)}T10:00:00`,
        ieName: 'PRIYA SHARMA - 2002',
        cmName: '11056 - A K VERMA',
        ritesRio: 'NRIO',
        status: 'Pending for IC Issue',
        workflowStatus: 'DSC_SIGN_IC',
        hasIc: true,
        icNumber: 'IC-26120003',
        annexureCount: 1,
      },
    ],
    ercOverdue: [
      {
        callNumber: 'EF-26120001',
        productAndStageOfInspection: 'Final',
        poNumber: 'NR-1001-01',
        vendorName: 'Alpha Forgings',
        inspectionDesiredDate: fmtIsoDate(10),
        callDate: `${fmtIsoDate(15)}T10:00:00`,
        ieName: 'RAJESH KUMAR - 2001',
        cmName: '11055 - T VIJAY SHANKAR',
        ritesRio: 'NRIO',
        status: 'Pending - Assigned to IE',
        hasIc: false,
      },
      {
        callNumber: 'ER-26120004',
        productAndStageOfInspection: 'Raw Material',
        poNumber: 'WR-2001-01',
        vendorName: 'Western Springs',
        inspectionDesiredDate: fmtIsoDate(2),
        callDate: `${fmtIsoDate(6)}T10:00:00`,
        ieName: 'AMIT PATEL - 2003',
        cmName: '11057 - S K MEHTA',
        ritesRio: 'WRIO',
        status: 'Pending - Assigned to IE',
        hasIc: false,
      },
    ],
    sleeper: [
      {
        callNumber: 'SF-26120005',
        productAndStageOfInspection: 'Sleeper - Final',
        poNumber: 'WR-3001-01',
        vendorName: 'Sleeper Corp',
        inspectionDesiredDate: fmtIsoDate(2),
        callDate: `${fmtIsoDate(6)}T10:00:00`,
        ieName: 'AMIT PATEL - 2003',
        cmName: '11057 - S K MEHTA',
        ritesRio: 'WRIO',
        status: 'Under Inspection',
        hasIc: false,
      },
    ],
    rail: [],
  };
};

const flushMicrotasks = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
  });
};

describe('IE Monitoring (SBU Head / CM / RITES Management)', () => {
  let container = null;
  let root = null;

  beforeEach(() => {
    clearGlobalReportCache();
    localStorage.clear();
    localStorage.setItem('roleName', 'SBU Head');
    localStorage.setItem('employeeCode', 'K1234');
    localStorage.setItem('userName', 'MAKAM JAYA KISHORE');
    localStorage.setItem('cm_activeTab', 'IE wise Call Status');

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    const sample = makeSampleCalls();
    cachedRequest.mockImplementation((_key, fn, arg) => fn(arg));
    jest.spyOn(reportService, 'getCmInspectionCalls').mockResolvedValue({ responseData: sample.erc });
    jest.spyOn(reportService, 'getCmErcOverdueCalls').mockResolvedValue({ responseData: sample.ercOverdue });
    jest.spyOn(reportService, 'getCmSleeperInspectionCalls').mockResolvedValue({ responseData: sample.sleeper });
    jest.spyOn(reportService, 'getCmSleeperOverdueCalls').mockResolvedValue({ responseData: [] });
    jest.spyOn(reportService, 'getCmRailInspectionCalls').mockResolvedValue({ responseData: sample.rail });
    jest.spyOn(reportService, 'getCmRailOverdueCalls').mockResolvedValue({ responseData: [] });
    jest.spyOn(reportService, 'getCmIeWiseCallStatus').mockResolvedValue({ responseStatus: { statusCode: 0 }, responseData: [] });
    jest.spyOn(reportService, 'getCmSleeperIeWiseCallStatus').mockResolvedValue({ responseStatus: { statusCode: 0 }, responseData: [] });
    jest.spyOn(reportService, 'getCmCompletedCallsAnalysis').mockResolvedValue({ responseStatus: { statusCode: 0 }, responseData: [] });
    jest.spyOn(reportService, 'getCmSleeperCompletedCallsAnalysis').mockResolvedValue({ responseStatus: { statusCode: 0 }, responseData: [] });
  });

  afterEach(async () => {
    await act(async () => {
      if (root) root.unmount();
    });
    container?.remove();
    container = null;
    root = null;
    jest.restoreAllMocks();
  });

  test('renders cascading filter sequence, Calls Pending for Closure column, overdue days datum, and Call Monitoring popup', async () => {
    await act(async () => {
      root.render(<CMDashboardPage />);
    });
    await flushMicrotasks();

    // 1. Verify filter sequence: Date -> RIO -> Product -> Stage of Inspection -> CM -> IE -> Overdue Days
    const filterBar = container.querySelector('.cm-global-filters');
    expect(filterBar).not.toBeNull();
    const filterButtons = Array.from(filterBar.querySelectorAll('button'))
      .map((b) => b.textContent.trim())
      .filter((t) => !t.startsWith('Reset'));
    expect(filterButtons[0]).toMatch(/^Dates:/);
    expect(filterButtons[1]).toMatch(/^RIO:/);
    // SBU Head order: Date -> RIO -> CM -> IE -> Product -> Stage of Inspection
    expect(filterButtons[2]).toMatch(/^CM:/);
    expect(filterButtons[3]).toMatch(/^IE:/);
    expect(filterButtons[4]).toMatch(/^Product:/);
    expect(filterButtons[5]).toMatch(/^Stage of Inspection:/);

    // 2. Verify Calls Pending for Closure column exists alongside the existing columns
    const headers = Array.from(container.querySelectorAll('table.cm-table thead th')).map((th) => th.textContent.trim());
    expect(headers).toEqual([
      'IE ID',
      'IE Name',
      'No. of Calls Pending',
      'No. of Calls Under Inspection',
      'No. of Call Pending for IC',
      'Calls Pending for Closure',
      'No. of Calls Overdue',
    ]);

    // 3. Verify rows for SBU Head show live IE counts including Calls Pending for Closure (Priya Sharma has 1 DSC_SIGN_IC call)
    const bodyRows = Array.from(container.querySelectorAll('table.cm-table tbody tr'));
    expect(bodyRows.length).toBe(3);

    const priyaRow = bodyRows.find((tr) => tr.textContent.includes('PRIYA SHARMA'));
    expect(priyaRow).not.toBeUndefined();
    const priyaCells = Array.from(priyaRow.querySelectorAll('td')).map((td) => td.textContent.trim());
    // IE ID=2002, Name=PRIYA SHARMA, Pending=0, UnderInsp=0, PendingForIC=0, PendingForClosure=1, Overdue=0
    expect(priyaCells[0]).toBe('2002');
    expect(priyaCells[4]).toBe('0');
    expect(priyaCells[5]).toBe('1');

    // 4. Click on Calls Pending for Closure number (1) -> opens Call Monitoring table popup
    const closureLink = priyaRow.querySelectorAll('td')[5].querySelector('.cm-table-link');
    expect(closureLink).not.toBeNull();
    await act(async () => {
      closureLink.click();
    });

    const modal = document.body.querySelector('.cm-modal-call-monitoring');
    expect(modal).not.toBeNull();
    expect(modal.textContent).toContain('Pending for Closure Calls');
    expect(modal.textContent).toContain('EF-26120003');
    expect(modal.textContent).toContain('Beta Metals');
    expect(modal.textContent).toContain('Pending for Closure');
    const modalHeaders = Array.from(modal.querySelectorAll('thead th')).map((th) => th.textContent.trim());
    expect(modalHeaders.some((h) => h.startsWith('Call Number'))).toBe(true);
    expect(modalHeaders.some((h) => h.startsWith('PO Number'))).toBe(true);
    expect(modalHeaders.some((h) => h.startsWith('Documents'))).toBe(true);
    expect(modalHeaders.some((h) => h.startsWith('Call Letter'))).toBe(true);

    // Close modal
    const closeBtn = modal.querySelector('button[aria-label="Close"]');
    await act(async () => {
      closeBtn.click();
    });
    expect(document.body.querySelector('.cm-modal-call-monitoring')).toBeNull();

    // 5. Overdue Days datum dynamically filters overdue calls:
    // At 0 days: Rajesh (desired 10d ago) = 1 overdue, Amit (desired 2d ago) = 1 overdue
    const rajeshRowBefore = Array.from(container.querySelectorAll('table.cm-table tbody tr')).find((tr) =>
      tr.textContent.includes('RAJESH KUMAR')
    );
    const amitRowBefore = Array.from(container.querySelectorAll('table.cm-table tbody tr')).find((tr) =>
      tr.textContent.includes('AMIT PATEL')
    );
    expect(rajeshRowBefore.querySelectorAll('td')[6].textContent).toContain('1');
    expect(amitRowBefore.querySelectorAll('td')[6].textContent).toContain('1');

    // Enter 5 days as overdue datum -> Amit (2 days ago) drops to 0, Rajesh (10 days ago) stays 1
    const overdueInput = container.querySelector('#ie-overdue-days-input');
    expect(overdueInput).not.toBeNull();
    const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    await act(async () => {
      nativeSetter.call(overdueInput, '5');
      overdueInput.dispatchEvent(new Event('input', { bubbles: true }));
      overdueInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flushMicrotasks();

    const rajeshRowAfter = Array.from(container.querySelectorAll('table.cm-table tbody tr')).find((tr) =>
      tr.textContent.includes('RAJESH KUMAR')
    );
    const amitRowAfter = Array.from(container.querySelectorAll('table.cm-table tbody tr')).find((tr) =>
      tr.textContent.includes('AMIT PATEL')
    );
    expect(rajeshRowAfter.querySelectorAll('td')[6].textContent).toContain('1');
    expect(amitRowAfter.querySelectorAll('td')[6].textContent).toBe('0');

    // 6. Cascading filters: selecting ONLY RIO = WRIO dynamically removes NRIO products/stages/CMs/IEs
    const rioBtn = Array.from(filterBar.querySelectorAll('button')).find((b) => b.textContent.startsWith('RIO:'));
    await act(async () => {
      rioBtn.click();
    });
    const nrioOption = Array.from(filterBar.querySelectorAll('.cm-filter-dropdown-item')).find((el) =>
      el.textContent.trim() === 'NRIO'
    );
    await act(async () => {
      nrioOption.click();
    });
    await flushMicrotasks();

    // Only WRIO remains -> Product has ERC + Sleeper (all WRIO products), CM updates to 11057 - S K MEHTA, IE updates to 2003 - AMIT PATEL
    const updatedButtons = Array.from(filterBar.querySelectorAll('button')).map((b) => b.textContent.trim());
    expect(updatedButtons.find((t) => t.startsWith('RIO:'))).toBe('RIO: WRIO');
    expect(updatedButtons.find((t) => t.startsWith('Product:'))).toBe('Product: All Products');
    expect(updatedButtons.find((t) => t.startsWith('CM:'))).toBe('CM: 11057 - S K MEHTA');
    expect(updatedButtons.find((t) => t.startsWith('IE:'))).toBe('IE: 2003 - AMIT PATEL');

    // Narrow Product to Sleeper -> Stage dynamically narrows to Sleeper - Final only
    const prodBtn = Array.from(filterBar.querySelectorAll('button')).find((b) => b.textContent.startsWith('Product:'));
    await act(async () => {
      prodBtn.click();
    });
    const ercOption = Array.from(filterBar.querySelectorAll('.cm-filter-dropdown-item')).find((el) =>
      el.textContent.trim() === 'ERC'
    );
    await act(async () => {
      ercOption.click();
    });
    await flushMicrotasks();

    const stageUpdatedButtons = Array.from(filterBar.querySelectorAll('button')).map((b) => b.textContent.trim());
    expect(stageUpdatedButtons.find((t) => t.startsWith('Product:'))).toBe('Product: Sleeper');
    expect(stageUpdatedButtons.find((t) => t.startsWith('Stage of Inspection:'))).toBe('Stage of Inspection: Sleeper - Final');
  });

  test('works identically when embedded for RITES Management (Rites ADMin)', async () => {
    localStorage.setItem('roleName', 'Rites ADMin');
    localStorage.setItem('employeeCode', 'ADMIN1');
    await act(async () => {
      root.render(<CMDashboardPage isEmbedded={true} activeTabFromProps="IE wise Call Status" />);
    });
    await flushMicrotasks();

    const bodyRows = Array.from(container.querySelectorAll('table.cm-table tbody tr'));
    expect(bodyRows.length).toBe(3);
    expect(reportService.getCmIeWiseCallStatus).not.toHaveBeenCalledWith('ADMIN1');
  });

  test('auto-selects logged-in CM and preserves 0-call baseline IEs for CM role', async () => {
    localStorage.setItem('roleName', 'CM');
    localStorage.setItem('employeeCode', '11055');
    localStorage.setItem('userName', 'T VIJAY SHANKAR');

    const sample = makeSampleCalls();
    reportService.getCmInspectionCalls.mockResolvedValue({
      responseData: sample.erc.filter((c) => c.cmName.includes('11055')),
    });
    reportService.getCmErcOverdueCalls.mockResolvedValue({
      responseData: sample.ercOverdue.filter((c) => c.cmName.includes('11055')),
    });
    reportService.getCmSleeperInspectionCalls.mockResolvedValue({ responseData: [] });
    reportService.getCmIeWiseCallStatus.mockResolvedValue({
      responseStatus: { statusCode: 0 },
      responseData: [
        { ieId: '2001', ieName: 'RAJESH KUMAR' },
        { ieId: '2099', ieName: 'ZERO CALL IE' },
      ],
    });

    await act(async () => {
      root.render(<CMDashboardPage />);
    });
    await flushMicrotasks();
    await flushMicrotasks();

    expect(reportService.getCmIeWiseCallStatus).toHaveBeenCalledWith('11055');

    const filterBar = container.querySelector('.cm-global-filters');
    const buttons = Array.from(filterBar.querySelectorAll('button')).map((b) => b.textContent.trim());
    expect(buttons.find((t) => t.startsWith('CM:'))).toBe('CM: 11055 - T VIJAY SHANKAR');

    const bodyRows = Array.from(container.querySelectorAll('table.cm-table tbody tr'));
    expect(bodyRows.length).toBe(2);
    expect(bodyRows.some((tr) => tr.textContent.includes('ZERO CALL IE'))).toBe(true);
  });

  test('loads IE Performance Monitoring data for SBU Head without filtering by SBU employeeCode and merges ERC + Sleeper', async () => {
    localStorage.setItem('roleName', 'SBU Head');
    localStorage.setItem('employeeCode', 'K1234');
    localStorage.setItem('cm_activeTab', 'IE Performance Monitoring');

    reportService.getCmCompletedCallsAnalysis.mockImplementation((param) =>
      Promise.resolve({
        responseStatus: { statusCode: 0 },
        responseData: param ? [] : [
          {
            ieId: '2001',
            ieName: 'RAJESH KUMAR',
            totalCalls: 4,
            overdueCallsAttended: 1,
            callsCancelled: 0,
            callsAccepted: 3,
            callsRejected: 0,
            callsPartiallyAcceptedRejected: 0,
            callsWithheld: 0,
            icIssued: 3,
          },
        ],
      })
    );

    reportService.getCmSleeperCompletedCallsAnalysis.mockImplementation((param) =>
      Promise.resolve({
        responseStatus: { statusCode: 0 },
        responseData: param ? [] : [
          {
            ieId: '2003',
            ieName: 'AMIT PATEL',
            totalCalls: 5,
            overdueCallsAttended: 0,
            callsAccepted: 4,
            callsRejected: 1,
            callsPartiallyAcceptedRejected: 0,
            icIssued: 4,
          },
        ],
      })
    );

    await act(async () => {
      root.render(<CMDashboardPage />);
    });
    await flushMicrotasks();
    await flushMicrotasks();

    expect(reportService.getCmCompletedCallsAnalysis).toHaveBeenCalledWith(null);
    expect(reportService.getCmSleeperCompletedCallsAnalysis).toHaveBeenCalledWith(null);

    const perfRows = Array.from(container.querySelectorAll('table.cm-performance-table tbody tr'));
    expect(perfRows.length).toBe(2);
    expect(container.querySelector('table.cm-performance-table').textContent).toContain('RAJESH KUMAR');
    expect(container.querySelector('table.cm-performance-table').textContent).toContain('AMIT PATEL');
  });

  test('preserves CM employeeCode scoping on IE Performance Monitoring', async () => {
    localStorage.setItem('roleName', 'CM');
    localStorage.setItem('employeeCode', '11055');
    localStorage.setItem('cm_activeTab', 'IE Performance Monitoring');

    await act(async () => {
      root.render(<CMDashboardPage />);
    });
    await flushMicrotasks();
    expect(reportService.getCmCompletedCallsAnalysis).toHaveBeenCalledWith('11055');
  });

  test('renders IE wise Call Status for RITES Management even when calls lack CM/RIO metadata', async () => {
    localStorage.setItem('roleName', 'RITES Management');
    localStorage.setItem('employeeCode', 'RM01');
    localStorage.setItem('cm_activeTab', 'IE wise Call Status');
    reportService.getCmInspectionCalls.mockResolvedValue({ responseData: [] });
    reportService.getCmErcOverdueCalls.mockResolvedValue({ responseData: [] });
    reportService.getCmSleeperInspectionCalls.mockResolvedValue({
      responseData: [
        {
          callNumber: 'SF-26120099',
          productAndStageOfInspection: 'Sleeper - Final',
          poNumber: 'WR-9001-01',
          vendorName: 'Sleeper Works',
          inspectionDesiredDate: '2026-12-01',
          callDate: '2026-12-05T10:00:00',
          ieName: '3001 - UNMAPPED CM IE',
          cmName: '',
          ritesRio: '',
          status: 'Pending - Assigned to IE',
        },
      ],
    });

    await act(async () => {
      root.render(<CMDashboardPage isEmbedded={true} activeTabFromProps="IE wise Call Status" />);
    });
    await flushMicrotasks();
    await flushMicrotasks();

    const tableText = container.querySelector('table.cm-table tbody').textContent;
    expect(tableText).toContain('UNMAPPED CM IE');
  });

  test('displays "Pending for Closure" status badge in Pending for Closure tab while keeping "Pending for IC Issue" in IC Issuance tab', async () => {
    localStorage.setItem('roleName', 'Rites Admin');
    localStorage.setItem('employeeCode', 'ADMIN1');
    localStorage.setItem('cm_activeTab', 'Dashboard');

    await act(async () => {
      root.render(<CMDashboardPage isEmbedded={true} activeTabFromProps="Dashboard" />);
    });
    await flushMicrotasks();
    await flushMicrotasks();

    const cards = Array.from(container.querySelectorAll('.cm-kpi-card'));
    const closureCard = cards.find((c) => c.textContent.includes('Pending for Closure'));
    const icCard = cards.find((c) => c.textContent.includes('Pending for IC Issuance'));
    expect(closureCard).toBeDefined();
    expect(icCard).toBeDefined();

    await act(async () => {
      closureCard.click();
    });
    await flushMicrotasks();

    const closureBadges = Array.from(container.querySelectorAll('table.cm-table tbody .cm-status-badge'))
      .map((el) => el.textContent.trim());
    expect(closureBadges).toEqual(['Pending for Closure']);
    expect(container.querySelector('table.cm-table tbody').textContent).toContain('EF-26120003');

    await act(async () => {
      icCard.click();
    });
    await flushMicrotasks();

    const icBadges = Array.from(container.querySelectorAll('table.cm-table tbody .cm-status-badge'))
      .map((el) => el.textContent.trim());
    expect(icBadges).toEqual(['Pending for IC Issue']);
    expect(container.querySelector('table.cm-table tbody').textContent).toContain('EP-26120002');
  });
});
