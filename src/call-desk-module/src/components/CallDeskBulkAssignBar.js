import React, { useEffect, useMemo, useState } from 'react';
import BulkAssignIeModal from '../../../pages/cm/components/BulkAssignIeModal';
import {
  getCallCategoryInfo,
  getCallRioInfo,
  isCallEligibleForCmAssign,
} from '../../../services/cmAssignmentService';

/**
 * Shared bulk-selection action toolbar + BulkAssignIeModal controller for Call Desk tabs.
 */
const CallDeskBulkAssignBar = ({
  calls = [],
  filteredCalls = [],
  selectedCallNumbers = [],
  onSelectionChange,
  onRefresh,
  showNotification,
}) => {
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  const callsByNumber = useMemo(() => {
    const map = new Map();
    calls.forEach((call) => {
      if (call?.callNumber) {
        map.set(call.callNumber, call);
      }
    });
    return map;
  }, [calls]);

  // Prune selections that disappear or become ineligible after a refresh.
  useEffect(() => {
    if (!selectedCallNumbers.length) return;
    const valid = selectedCallNumbers.filter((callNumber) => {
      const call = callsByNumber.get(callNumber);
      return call && isCallEligibleForCmAssign(call);
    });
    if (valid.length !== selectedCallNumbers.length) {
      onSelectionChange(valid);
    }
  }, [callsByNumber, selectedCallNumbers, onSelectionChange]);

  const selectedCalls = useMemo(
    () => selectedCallNumbers.map((callNumber) => callsByNumber.get(callNumber)).filter(Boolean),
    [selectedCallNumbers, callsByNumber]
  );

  const eligibleFilteredCallNumbers = useMemo(
    () => filteredCalls.filter(isCallEligibleForCmAssign).map((call) => call.callNumber).filter(Boolean),
    [filteredCalls]
  );

  const unselectedFilteredEligibleCount = useMemo(() => {
    const selectedSet = new Set(selectedCallNumbers);
    return eligibleFilteredCallNumbers.filter((callNo) => !selectedSet.has(callNo)).length;
  }, [eligibleFilteredCallNumbers, selectedCallNumbers]);

  const handleSelectAllFilteredEligible = () => {
    if (!eligibleFilteredCallNumbers.length) return;
    onSelectionChange(Array.from(new Set([...selectedCallNumbers, ...eligibleFilteredCallNumbers])));
  };

  const handleKeepCategory = (categoryKey) => {
    onSelectionChange((previous) =>
      previous.filter((callNumber) => {
        const call = callsByNumber.get(callNumber);
        return call && getCallCategoryInfo(call).key === categoryKey;
      })
    );
  };

  const handleKeepRio = (rioCode) => {
    onSelectionChange((previous) =>
      previous.filter((callNumber) => {
        const call = callsByNumber.get(callNumber);
        return call && getCallRioInfo(call).code === rioCode;
      })
    );
  };

  const handleBulkCompleted = ({ response, targetIe, keepOpen }) => {
    const successCount = Number(response?.successCount || 0);
    const failureCount = Number(response?.failureCount || 0);
    const ieLabel = targetIe
      ? `${targetIe.employeeCode ? `${targetIe.employeeCode} - ` : ''}${targetIe.fullName}`
      : 'selected IE';

    if (failureCount === 0) {
      showNotification?.(`Assigned ${successCount} call(s) to ${ieLabel}.`, 'success');
      onSelectionChange([]);
      setBulkModalOpen(false);
    } else {
      showNotification?.(`Assigned ${successCount} call(s); ${failureCount} failed.`, 'warning');
      const succeededCallSet = new Set(
        (response?.results || []).filter((item) => item.success).map((item) => item.callNumber)
      );
      onSelectionChange((previous) => previous.filter((callNumber) => !succeededCallSet.has(callNumber)));
      if (!keepOpen) {
        setBulkModalOpen(false);
      }
    }

    onRefresh?.();
  };

  return (
    <>
      {selectedCalls.length > 0 && (
        <div className="cm-bulk-toolbar" role="region" aria-label="Bulk call assignment actions">
          <div className="cm-bulk-toolbar-left">
            <span className="cm-bulk-selected-badge">
              {selectedCalls.length} call{selectedCalls.length === 1 ? '' : 's'} selected
            </span>
            {unselectedFilteredEligibleCount > 0 && (
              <button
                type="button"
                className="cm-bulk-toolbar-link"
                onClick={handleSelectAllFilteredEligible}
              >
                Select all {eligibleFilteredCallNumbers.length} filtered eligible calls
              </button>
            )}
            <button
              type="button"
              className="cm-bulk-toolbar-link"
              onClick={() => onSelectionChange([])}
            >
              Clear selection
            </button>
          </div>
          <div className="cm-bulk-toolbar-right">
            <button
              type="button"
              className="cm-bulk-assign-cta"
              onClick={() => setBulkModalOpen(true)}
            >
              Assign / Reassign IE ({selectedCalls.length})
            </button>
          </div>
        </div>
      )}

      <BulkAssignIeModal
        isOpen={bulkModalOpen}
        selectedCalls={selectedCalls}
        onClose={() => setBulkModalOpen(false)}
        onRemoveCall={(callNumber) =>
          onSelectionChange((previous) => previous.filter((number) => number !== callNumber))
        }
        onKeepCategory={handleKeepCategory}
        onKeepRio={handleKeepRio}
        onCompleted={handleBulkCompleted}
        eyebrowLabel="Call Desk • Controlling Manager Assignment"
      />
    </>
  );
};

export default CallDeskBulkAssignBar;
