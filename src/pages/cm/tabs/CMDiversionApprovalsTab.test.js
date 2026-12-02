import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import CMDiversionApprovalsTab from './CMDiversionApprovalsTab';
import diversionService from '../../../services/diversionService';

jest.mock('axios', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
  get: jest.fn(),
  post: jest.fn(),
}));

global.IS_REACT_ACT_ENVIRONMENT = true;

const mountWithAct = async (rootInstance, element) => {
  const commitToRoot = rootInstance.render.bind(rootInstance);
  await act(async () => {
    commitToRoot(element);
  });
};

describe('CMDiversionApprovalsTab ERC queue', () => {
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

  test('hides SBU Head text and button in ERC CM queue while preserving Approve and Return workflows', async () => {
    const sampleRequest = {
      id: 42,
      requestNo: 'DIV-ERC-0042',
      companyName: 'ABC Fasteners',
      vendorCode: ':V101',
      stage: 'RAW_MATERIAL',
      sourceIcNo: 'IC-1001',
      sourcePoSrNo: 'PO-1/01',
      targetPoSrNo: 'PO-2/01',
      rioId: 'WR',
      totalDiversionQty: 150,
      status: 'PENDING_CM_APPROVAL',
      createdDate: '2026-12-01T10:00:00',
      items: [],
    };

    jest.spyOn(diversionService, 'getPendingCmRequests').mockResolvedValue({ responseData: [sampleRequest] });
    jest.spyOn(diversionService, 'getPendingCmApprovedRequests').mockResolvedValue({ responseData: [] });
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        responseData: [{ userId: 77, fullName: 'IE User', employeeCode: '10724', roleName: 'IE' }],
      }),
    });

    await mountWithAct(root, <CMDiversionApprovalsTab cmUserId={101} />);

    expect(container.textContent).toContain('Review, approve, or return vendor diversion requests.');
    expect(container.textContent).not.toContain('SBU Head');

    const viewBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('View Detail')
    );
    expect(viewBtn).toBeTruthy();

    await act(async () => {
      viewBtn.click();
    });

    expect(container.textContent).toContain('↩ Return');
    expect(container.textContent).toContain('✓ Approve');
    expect(container.textContent).not.toContain('SBU Head');

    const approveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('✓ Approve')
    );
    expect(approveBtn).toBeTruthy();
    await act(async () => {
      approveBtn.click();
    });

    expect(container.textContent).toContain('Assign Inspection Engineer');
  });
});
