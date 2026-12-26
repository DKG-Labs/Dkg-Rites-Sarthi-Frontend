import React, { useEffect, useState } from 'react';
import reportService from '../../../../services/reportService';
import { fmtQty, plantLabel, unwrapList } from './sleeperProcessQualityUtils';
import { useTableControls, TableFilterBar, SortTh } from '../../common/TableControls';

const ModalLoading = ({ text }) => (
    <div className="piq-loading-state"><div className="piq-spinner"></div><p>{text}</p></div>
);

const ModalError = ({ text }) => (
    <div className="piq-alert-error"><i className="fa-solid fa-triangle-exclamation mr-2"></i>{text}</div>
);

/** Plant click → PO-wise details → open inspection calls (same flow as ERC). */
const SleeperPlantPoModal = ({ plant, onClose }) => {
    const [poList, setPoList] = useState([]);
    const [poLoading, setPoLoading] = useState(true);
    const [poError, setPoError] = useState(null);

    const [selectedPo, setSelectedPo] = useState(null);
    const [calls, setCalls] = useState([]);
    const [callsLoading, setCallsLoading] = useState(false);
    const [callsError, setCallsError] = useState(null);
    const poTable = useTableControls(poList, { searchKeys: ['poNumber', 'poDate'] });
    const callTable = useTableControls(calls, { searchKeys: ['callNo', 'callDate', 'desiredDate', 'stage', 'status', 'placeOfInspection'] });

    useEffect(() => {
        let active = true;
        reportService.getSleeperProcessQualityPoDetails({ plantId: plant.plantId })
            .then(res => active && setPoList(unwrapList(res)))
            .catch(err => active && setPoError(err?.message || 'Failed to load PO details.'))
            .finally(() => active && setPoLoading(false));
        return () => { active = false; };
    }, [plant]);

    const openCalls = async (poNo) => {
        setSelectedPo(poNo);
        setCallsLoading(true);
        setCallsError(null);
        try {
            const res = await reportService.getSleeperProcessQualityOpenCalls({ poNo, plantId: plant.plantId });
            setCalls(unwrapList(res));
        } catch (err) {
            setCalls([]);
            setCallsError(err?.message || 'Failed to load open calls.');
        } finally {
            setCallsLoading(false);
        }
    };

    return (
        <>
            <div className="piq-modal-overlay" onClick={onClose}>
                <div className="piq-modal-container piq-po-details-modal" onClick={(e) => e.stopPropagation()}>
                    <div className="piq-modal-header">
                        <div>
                            <h3 className="piq-modal-title">
                                <i className="fa-solid fa-file-contract text-blue-600 mr-2"></i>
                                PO Wise Details: {plantLabel(plant)}
                            </h3>
                            <p className="piq-modal-subtitle">PO serial items supplied from this plant and their open inspection calls</p>
                        </div>
                        <button className="piq-modal-close" onClick={onClose}>×</button>
                    </div>
                    <div className="piq-modal-body">
                        {poLoading ? <ModalLoading text="Loading PO details..." /> : poError ? <ModalError text={poError} /> : (
                            <div className="table-responsive">
                                <TableFilterBar controls={poTable} placeholder="Search PO number, date..." />
                                <table className="piq-modal-table piq-po-details-table">
                                    <thead>
                                        <tr>
                                            <SortTh controls={poTable} sortKey="poNumber" className="text-left">PO Number / Sr. & PO Date</SortTh>
                                            <SortTh controls={poTable} sortKey="poQuantity" className="text-right">PO Quantity (PO unit)</SortTh>
                                            <SortTh controls={poTable} sortKey="openInspectionCalls" className="text-center">Open Inspection Calls</SortTh>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {poTable.rows.map(po => (
                                            <tr key={po.poNumber}>
                                                <td>
                                                    <div className="text-blue-700 font-bold">{po.poNumber}</div>
                                                    <div className="text-xs text-slate-400">Date: {po.poDate || '-'}</div>
                                                </td>
                                                <td className="text-right font-medium text-slate-700">{fmtQty(po.poQuantity)}</td>
                                                <td className="text-center">
                                                    {Number(po.openInspectionCalls || 0) > 0 ? (
                                                        <button className="piq-open-calls-badge" title="Click to view open inspection calls" onClick={() => openCalls(po.poNumber)}>
                                                            {po.openInspectionCalls} {Number(po.openInspectionCalls) === 1 ? 'Call' : 'Calls'}
                                                            <i className="fa-solid fa-chevron-right ml-1 text-[10px]"></i>
                                                        </button>
                                                    ) : <span className="text-xs text-slate-400 font-semibold">0</span>}
                                                </td>
                                            </tr>
                                        ))}
                                        {poTable.rows.length === 0 && (
                                            <tr><td colSpan="3" className="p-8 text-center text-slate-400 italic">No PO records found for this plant.</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                    <div className="piq-modal-footer">
                        <button className="piq-btn-close-modal" onClick={onClose}>Close</button>
                    </div>
                </div>
            </div>

            {selectedPo && (
                <div className="piq-submodal-overlay" onClick={() => setSelectedPo(null)}>
                    <div className="piq-submodal-container" onClick={(e) => e.stopPropagation()}>
                        <div className="piq-submodal-header">
                            <div>
                                <h4 className="piq-submodal-title">
                                    <i className="fa-solid fa-list-check text-emerald-600 mr-2"></i>
                                    Open Inspection Calls for PO: {selectedPo}
                                </h4>
                                <p className="piq-submodal-subtitle">Calls not yet completed, cancelled or withdrawn</p>
                            </div>
                            <button className="piq-modal-close" onClick={() => setSelectedPo(null)}>×</button>
                        </div>
                        <div className="piq-submodal-body">
                            {callsLoading ? <ModalLoading text="Loading open calls..." /> : callsError ? <ModalError text={callsError} /> : (
                                <div className="table-responsive">
                                    <TableFilterBar controls={callTable} placeholder="Search call, status, place..." />
                                    <table className="piq-modal-table">
                                        <thead>
                                            <tr>
                                                <SortTh controls={callTable} sortKey="callNo">Call Number</SortTh>
                                                <SortTh controls={callTable} sortKey="callDate">Call Date</SortTh>
                                                <SortTh controls={callTable} sortKey="desiredDate">Desired Date</SortTh>
                                                <SortTh controls={callTable} sortKey="offeredQty" className="text-right">Offered Qty</SortTh>
                                                <SortTh controls={callTable} sortKey="stage">Stage</SortTh>
                                                <SortTh controls={callTable} sortKey="status">Status</SortTh>
                                                <SortTh controls={callTable} sortKey="placeOfInspection">Place of Inspection</SortTh>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {callTable.rows.map(call => (
                                                <tr key={call.callNo}>
                                                    <td className="font-bold text-blue-700">{call.callNo}</td>
                                                    <td className="text-slate-600">{call.callDate}</td>
                                                    <td className="text-slate-600">{call.desiredDate}</td>
                                                    <td className="text-right font-semibold text-slate-800">{fmtQty(call.offeredQty)}</td>
                                                    <td><span className="piq-stage-tag">{call.stage}</span></td>
                                                    <td><span className="piq-status-badge">{call.status}</span></td>
                                                    <td className="text-slate-600 font-medium">{call.placeOfInspection}</td>
                                                </tr>
                                            ))}
                                            {callTable.rows.length === 0 && (
                                                <tr><td colSpan="7" className="p-8 text-center text-slate-400 italic">No open inspection calls found for this PO.</td></tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                        <div className="piq-submodal-footer">
                            <button className="piq-btn-close-modal" onClick={() => setSelectedPo(null)}>Back to PO List</button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default SleeperPlantPoModal;
