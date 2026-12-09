/* eslint-disable testing-library/no-unnecessary-act -- this suite renders with React's createRoot, not Testing Library; React's act() is required around root.render */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import BulkAssignIeModal from './BulkAssignIeModal';
import * as cmAssignmentService from '../../../services/cmAssignmentService';

global.IS_REACT_ACT_ENVIRONMENT = true;

describe('BulkAssignIeModal', () => {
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

  test('warns when mixed product/role calls are selected and lets user keep one category', async () => {
    const fetchSpy = jest.spyOn(cmAssignmentService, 'fetchCmAvailableIes').mockResolvedValue([]);
    const onKeepCategory = jest.fn();

    await act(async () => {
      root.render(
        <BulkAssignIeModal
          isOpen={true}
          selectedCalls={[
            { callNumber: 'EF-26110604', product: 'ERC', stage: 'Final', vendorName: 'V1', ieName: 'IE1', status: 'Under Inspection' },
            { callNumber: 'EP-26110605', product: 'ERC', stage: 'Process', vendorName: 'V1', ieName: 'IE2', status: 'Pending' },
          ]}
          onClose={jest.fn()}
          onRemoveCall={jest.fn()}
          onKeepCategory={onKeepCategory}
          onCompleted={jest.fn()}
        />
      );
    });

    expect(container.textContent).toContain('Mixed Product / Stage Categories Selected');
    expect(fetchSpy).not.toHaveBeenCalled();

    const keepMainBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Keep only ERC Main IE (1)')
    );
    expect(keepMainBtn).toBeTruthy();

    await act(async () => {
      keepMainBtn.click();
    });
    expect(onKeepCategory).toHaveBeenCalledWith('ERC::MAIN_IE');
  });

  test('loads eligible IEs, allows searching/selecting team IE, and submits bulk assignment', async () => {
    jest.spyOn(cmAssignmentService, 'fetchCmAvailableIes').mockResolvedValue([
      { userId: 20, employeeCode: '10724', fullName: 'Rajesh Kumar', roleName: 'ERC IE', rio: 'SR', underMyTeam: true },
      { userId: 21, employeeCode: '10799', fullName: 'Other IE', roleName: 'ERC IE', rio: 'NR', underMyTeam: false },
    ]);
    const submitSpy = jest.spyOn(cmAssignmentService, 'bulkAssignCmCalls').mockResolvedValue({
      totalRequested: 2,
      successCount: 2,
      failureCount: 0,
      targetUserId: 20,
      targetIeName: 'Rajesh Kumar',
      targetEmployeeCode: '10724',
      results: [],
    });
    const onCompleted = jest.fn();

    await act(async () => {
      root.render(
        <BulkAssignIeModal
          isOpen={true}
          selectedCalls={[
            { callNumber: 'EF-26110604', product: 'ERC', stage: 'Final', vendorName: 'Puran Metal', ieName: '10723 - Brijveer', status: 'Under Inspection' },
            { callNumber: 'EF-26110605', product: 'ERC', stage: 'Final', vendorName: 'KSF Elec', ieName: '10723 - Brijveer', status: 'Pending - Schedule' },
          ]}
          onClose={jest.fn()}
          onRemoveCall={jest.fn()}
          onKeepCategory={jest.fn()}
          onCompleted={onCompleted}
        />
      );
    });

    expect(container.textContent).toContain('10724 - Rajesh Kumar');
    expect(container.textContent).not.toContain('10799 - Other IE'); // teamOnly default when team IEs exist
    expect(container.textContent).toContain('1 Under Inspection');

    const ieOption = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('10724 - Rajesh Kumar')
    );
    await act(async () => {
      ieOption.click();
    });

    const submitBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Assign / Reassign (2)')
    );
    expect(submitBtn.disabled).toBe(false);

    await act(async () => {
      submitBtn.click();
    });

    expect(submitSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        callNumbers: ['EF-26110604', 'EF-26110605'],
        targetUserId: 20,
        remarks: '',
      })
    );
    expect(onCompleted).toHaveBeenCalledWith(
      expect.objectContaining({ keepOpen: false })
    );
  });

  test('does not re-fetch eligible IEs when parent re-renders with new selectedCalls array in same category', async () => {
    const fetchSpy = jest.spyOn(cmAssignmentService, 'fetchCmAvailableIes').mockResolvedValue([
      { userId: 20, employeeCode: '10724', fullName: 'Rajesh Kumar', roleName: 'ERC IE', rio: 'SR', underMyTeam: true },
    ]);
    const callObj = { callNumber: 'ER-26111101', product: 'ERC', stage: 'Raw Material', vendorName: 'KSF', ieName: '10723 - Brijveer', status: 'Under Inspection' };

    await act(async () => {
      root.render(
        <BulkAssignIeModal
          isOpen={true}
          selectedCalls={[callObj]}
          onClose={jest.fn()}
          onRemoveCall={jest.fn()}
          onKeepCategory={jest.fn()}
          onCompleted={jest.fn()}
        />
      );
    });

    await act(async () => {
      root.render(
        <BulkAssignIeModal
          isOpen={true}
          selectedCalls={[{ ...callObj }]}
          onClose={jest.fn()}
          onRemoveCall={jest.fn()}
          onKeepCategory={jest.fn()}
          onCompleted={jest.fn()}
        />
      );
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  test('passes call RIO to fetchCmAvailableIes and blocks mixed RIO selection until resolved', async () => {
    const fetchSpy = jest.spyOn(cmAssignmentService, 'fetchCmAvailableIes').mockResolvedValue([
      { userId: 20, employeeCode: '13132', fullName: 'ABHISHEK MAURYA', roleName: 'IE', rio: 'ERIO', underMyTeam: false },
    ]);
    const onKeepRio = jest.fn();

    await act(async () => {
      root.render(
        <BulkAssignIeModal
          isOpen={true}
          selectedCalls={[
            { callNumber: 'ER-26111101', product: 'ERC', stage: 'Raw Material', ritesRio: 'ERIO', vendorName: 'KSF', ieName: '11469', status: 'Under Inspection' },
            { callNumber: 'ER-26111102', product: 'ERC', stage: 'Raw Material', ritesRio: 'WRIO', vendorName: 'V2', ieName: '10431', status: 'Pending' },
          ]}
          onClose={jest.fn()}
          onRemoveCall={jest.fn()}
          onKeepCategory={jest.fn()}
          onKeepRio={onKeepRio}
          onCompleted={jest.fn()}
        />
      );
    });

    expect(container.textContent).toContain('Mixed RIOs Selected');
    expect(fetchSpy).not.toHaveBeenCalled();

    const keepErioBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Keep only ERIO (1)')
    );
    expect(keepErioBtn).toBeTruthy();
    await act(async () => {
      keepErioBtn.click();
    });
    expect(onKeepRio).toHaveBeenCalledWith('ER');

    await act(async () => {
      root.render(
        <BulkAssignIeModal
          isOpen={true}
          selectedCalls={[
            { callNumber: 'ER-26111101', product: 'ERC', stage: 'Raw Material', ritesRio: 'ERIO', vendorName: 'KSF', ieName: '11469', status: 'Under Inspection' },
          ]}
          onClose={jest.fn()}
          onRemoveCall={jest.fn()}
          onKeepCategory={jest.fn()}
          onKeepRio={onKeepRio}
          onCompleted={jest.fn()}
        />
      );
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        product: 'ERC',
        stage: 'Final',
        rio: 'ERIO',
      })
    );
    expect(container.textContent).toContain('RIO: ERIO');
    expect(container.textContent).toContain('All ERIO IEs (1)');
  });

  test('formats raw IE role labels clearly and passes callNumbers when any selected call lacks RIO', async () => {
    const fetchSpy = jest.spyOn(cmAssignmentService, 'fetchCmAvailableIes').mockResolvedValue([
      { userId: 30, employeeCode: '9134', fullName: 'ADI RAMAKRISHNA REDDY', roleName: 'IE,Rail Main IE', rio: 'SRIO', underMyTeam: false },
    ]);

    await act(async () => {
      root.render(
        <BulkAssignIeModal
          isOpen={true}
          selectedCalls={[
            { callNumber: 'EF-1', product: 'ERC', stage: 'Final', ritesRio: 'SRIO', vendorName: 'V1', ieName: 'IE1', status: 'Pending' },
            { callNumber: 'EF-2', product: 'ERC', stage: 'Final', ritesRio: '', vendorName: 'V2', ieName: 'IE2', status: 'Pending' },
          ]}
          onClose={jest.fn()}
          onRemoveCall={jest.fn()}
          onKeepCategory={jest.fn()}
          onKeepRio={jest.fn()}
          onCompleted={jest.fn()}
        />
      );
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        rio: 'SRIO',
        callNumbers: ['EF-1', 'EF-2'],
      })
    );
    expect(container.textContent).toContain('ERC Main IE, Rail Pad Main IE');
  });
});
