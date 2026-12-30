import React, { useState, useMemo } from 'react';
import { apiService } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import './CriticalDimensionForm.css'; // Reusing styles if applicable or ensuring consistency

const VisualInspectionForm = ({ batch, onSave, onCancel, shift }) => {
    const toast = useToast();
    // Sleeper data from batch details
    const initialSleepers = useMemo(() => {
        const rawList = batch?.sleepers || batch?.sleeperCheckDto || [];

        const mapped = rawList.map(s => {
            const statusUpper = s.status?.toUpperCase() || 'PENDING';
            const uniqueId = s.sleeperId ? String(s.sleeperId) : (s.benchNo ? `${s.benchNo}_${s.sleeperNo}` : (s.id || s.sleeperNo));
            return {
                ...s,
                id: uniqueId,
                displayNo: s.sleeperNo || s.sleeperId,
                status: statusUpper === 'REJECTED' ? 'rejected' : 
                        (statusUpper === 'OK' || statusUpper === 'PASSED' ? 'passed' : 'pending')
            };
        });

        const typeLower = (batch?.sleeperType || '').toLowerCase();
        const isSingleBenchType = ['pnc', 'turnout', 'dc', 'scc', 'curved', 'dcs', 'ds'].some(kw => typeLower.includes(kw));

        // Deduplicate only when records share the exact same sleeperId / bench identity
        const sleeperMap = new Map();
        mapped.forEach(s => {
            const key = String(s.id || '').trim().toUpperCase();
            if (!key) return;
            if (!sleeperMap.has(key)) {
                sleeperMap.set(key, s);
            } else {
                const existing = sleeperMap.get(key);
                if (existing.status === 'pending' && s.status !== 'pending') {
                    sleeperMap.set(key, s);
                }
            }
        });
        return Array.from(sleeperMap.values());
    }, [batch]);

    const deriveBenchFromSleeper = (sleeperNo) => {
        if (!sleeperNo) return null;
        const str = String(sleeperNo).trim();
        // Match everything before trailing letter(s) (e.g. "5 71A" -> "5 71", "1088A" -> "1088", "10 70A" -> "10 70")
        const suffixMatch = str.match(/^(.*?)\s*[-/_]?\s*([A-Za-z]+)$/);
        if (suffixMatch && suffixMatch[1] && suffixMatch[1].trim()) {
            return suffixMatch[1].trim();
        }
        const numMatch = str.match(/^([\d\s\-_/]+)/);
        if (numMatch && numMatch[1] && numMatch[1].trim()) {
            return numMatch[1].trim();
        }
        return str;
    };

    const [sleepers, setSleepers] = useState(initialSleepers);
    const [searchTerm, setSearchTerm] = useState('');

    const MODULE_NAMES = {
        1: 'Visual and Check Measurements',
        2: 'Critical Dimensions',
        3: 'Non-Critical Dimensions',
        4: 'Demoulding'
    };

    const isLockedRejectedElsewhere = (s) => {
        if (!s) return false;
        const mId = s.moduleId != null ? Number(s.moduleId) : null;
        return s.status === 'rejected' && mId !== null && mId !== 1;
    };

    const [selectedSleepers, setSelectedSleepers] = useState(() => 
        // Select passed sleepers and rejected sleepers from THIS module (1) only.
        // Sleepers rejected in Demoulding or another section are auto-reflected as rejected and locked.
        initialSleepers
            .filter(s => s.status === 'passed' || (s.status === 'rejected' && !isLockedRejectedElsewhere(s)))
            .map(s => s.id)
    );
    const [saving, setSaving] = useState(false);

    const filteredSleepers = useMemo(() => {
        if (!searchTerm) return sleepers;
        const lowTerm = searchTerm.toLowerCase();
        return sleepers.filter(s => s.displayNo?.toString().toLowerCase().includes(lowTerm));
    }, [sleepers, searchTerm]);

    const renderSleeperList = (list, type) => {
        const typeLower = batch?.sleeperType?.toLowerCase() || '';
        const isSingleBenchType = ['pnc', 'turnout', 'dc', 'scc', 'curved', 'dcs', 'ds'].some(kw => typeLower.includes(kw));
        const defaultBenchName = batch?.benchNo || batch?.gangs?.[0]?.gangNo || batch?.chambers?.[0]?.benchNo || '1';

        const groups = {};
        list.forEach(s => {
            let b = s.benchNo;
            if (!b) {
                if (isSingleBenchType) {
                    b = defaultBenchName;
                } else {
                    b = deriveBenchFromSleeper(s.displayNo || s.sleeperNo) || 'Batch Items';
                }
            }
            if (!groups[b]) groups[b] = [];
            groups[b].push(s);
        });

        const sortedBenches = Object.keys(groups).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

        if (list.length === 0) return <div style={{ fontSize: '10px', color: '#94a3b8', fontStyle: 'italic', padding: '10px' }}>No sleepers found</div>;

        return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                {sortedBenches.map(bench => (
                    <div key={bench}>
                        <div style={{ fontSize: '9px', fontWeight: '800', color: type === 'rejected' ? '#ef4444' : type === 'passed' ? '#15803d' : '#64748b', textTransform: 'uppercase', marginBottom: '8px', borderBottom: '1px solid currentColor', paddingBottom: '2px', opacity: 0.7 }}>
                            Bench: {bench} ({groups[bench].length})
                        </div>
                        <div 
                            className="custom-scrollbar"
                            style={{ 
                                display: 'flex', 
                                flexWrap: 'wrap', 
                                gap: '6px', 
                                paddingBottom: '8px'
                            }}
                        >
                            {groups[bench]
                                .sort((a, b) => {
                                    const valA = (a.displayNo || '').toString();
                                    const valB = (b.displayNo || '').toString();
                                    const isNumA = /^\d+$/.test(valA);
                                    const isNumB = /^\d+$/.test(valB);
                                    
                                    if (!isNumA && isNumB) return -1;
                                    if (isNumA && !isNumB) return 1;
                                    
                                    return valA.localeCompare(valB, undefined, { numeric: true });
                                })
                                .map(s => {
                                    const isLocked = isLockedRejectedElsewhere(s);
                                    const isSelected = selectedSleepers.includes(s.id);
                                    let bg = isLocked ? '#fee2e2' : '#fff';
                                    let fg = type === 'rejected' ? '#b91c1c' : type === 'passed' ? '#15803d' : '#475569';
                                    let border = type === 'rejected' ? '#fca5a5' : type === 'passed' ? '#86efac' : '#cbd5e1';

                                    if (isSelected && !isLocked) {
                                        bg = type === 'rejected' ? '#ef4444' : type === 'passed' ? '#22c55e' : '#42818c';
                                        fg = '#fff';
                                        border = 'transparent';
                                    }

                                    const lockTitle = isLocked
                                        ? `Rejected in ${MODULE_NAMES[Number(s.moduleId)] || 'another section'} — not available to check here`
                                        : undefined;

                                    return (
                                        <div
                                            key={s.id}
                                            title={lockTitle}
                                            onClick={() => !saving && toggleSleeperSelection(s.id)}
                                            style={{
                                                padding: '4px 8px', borderRadius: '4px', fontSize: '10px', fontWeight: '700',
                                                cursor: (saving || isLocked) ? 'not-allowed' : 'pointer',
                                                background: bg, color: fg, border: `1px solid ${border}`,
                                                boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                                                minWidth: '32px', textAlign: 'center',
                                                flexShrink: 0,
                                                opacity: isLocked ? 0.85 : 1
                                            }}
                                        >
                                            {isLocked ? `🔒 ${s.displayNo}` : s.displayNo}
                                        </div>
                                    );
                                })}
                        </div>
                    </div>
                ))}
            </div>
        );
    };

    const initiallyRejectedIds = useMemo(() => {
        return new Set(initialSleepers.filter(s => s.status === 'rejected').map(s => s.id));
    }, [initialSleepers]);

    const [manuallyResetIds, setManuallyResetIds] = useState(() => new Set());

    const toggleSleeperSelection = async (id) => {
        const sleeper = sleepers.find(s => s.id === id);
        if (!sleeper) return;

        // Sleepers rejected in Demoulding or another section are locked and cannot be checked/modified here
        if (isLockedRejectedElsewhere(sleeper)) {
            toast.error(`Cannot check or modify: Sleeper ${sleeper.displayNo} was rejected in ${MODULE_NAMES[Number(sleeper.moduleId)] || 'another module'}.`);
            return;
        }

        const isCurrentlySelected = selectedSleepers.includes(id);

        if (isCurrentlySelected) {
            // DESELECTING: If it's already inspected (status passed/rejected), 
            // check if it belongs to this specific module (1 for Visual)
            if (sleeper.status !== 'pending') {
                if (sleeper.moduleId && sleeper.moduleId !== 1) {
                    const moduleMap = { 2: 'Critical Dimensions', 3: 'Non-Critical Dimensions', 4: 'Demoulding' };
                    alert(`Cannot deselect: This sleeper was inspected in ${moduleMap[sleeper.moduleId] || 'another module'}. You can only deselect Visual and Check Measurements sleepers here.`);
                    return;
                }

                const confirmReset = window.confirm(`Deselecting will reset Sleeper ${sleeper.displayNo} to PENDING. Continue?`);
                if (!confirmReset) return;

                try {
                    setSaving(true);
                    const payload = {
                        batchId: batch.batchId,
                        moduleId: 1,
                        sleeperType: batch.sleeperType,
                        shift: shift || 'General',
                        createdBy: parseInt(localStorage.getItem('userId'), 10) || null,
                        sleepers: [{
                            sleeperId: !isNaN(Number(sleeper.sleeperId ?? id)) && Number(sleeper.sleeperId ?? id) > 0 ? Number(sleeper.sleeperId ?? id) : null,
                            sleeperNo: sleeper.displayNo || sleeper.sleeperNo,
                            result: 'PENDING',
                            rejectionReason: '',
                            parameters: []
                        }]
                    };
                    await apiService.updateInspectionSleepers(payload);
                    
                    setManuallyResetIds(prev => new Set([...prev, id]));
                    setSleepers(prev => prev.map(s => s.id === id ? { ...s, status: 'pending', moduleId: null } : s));
                    setSelectedSleepers(prev => prev.filter(sid => sid !== id));
                    setSectionStates(prev => {
                        const updated = { ...prev };
                        Object.keys(updated).forEach(secId => {
                            if (updated[secId].failedSleepers.includes(id)) {
                                updated[secId] = {
                                    ...updated[secId],
                                    failedSleepers: updated[secId].failedSleepers.filter(fid => fid !== id)
                                };
                            }
                        });
                        return updated;
                    });
                } catch (error) {
                    toast.error('Failed to reset sleeper status: ' + error.message);
                } finally {
                    setSaving(false);
                }
            } else {
                // If it's just a newly selected pending sleeper, hide it from current selection
                setSelectedSleepers(prev => prev.filter(sid => sid !== id));
            }
        } else {
            // Selecting: Add to current selection state and mark passed
            setSelectedSleepers(prev => [...prev, id]);
            setSleepers(prev => prev.map(s => s.id === id ? { ...s, status: 'passed' } : s));
        }
    };

    const filteredPendingSleepers = useMemo(() => filteredSleepers.filter(s => s.status === 'pending'), [filteredSleepers]);
    const allPendingSelected = useMemo(() => {
        if (filteredPendingSleepers.length === 0) return false;
        return filteredPendingSleepers.every(s => selectedSleepers.includes(s.id));
    }, [filteredPendingSleepers, selectedSleepers]);

    const handleSelectAllPending = (e) => {
        const checked = e.target.checked;
        if (checked) {
            const idsToAdd = filteredPendingSleepers.map(s => s.id);
            setSelectedSleepers(prev => [...new Set([...prev, ...idsToAdd])]);
        } else {
            const idsToRemove = filteredPendingSleepers.map(s => s.id);
            setSelectedSleepers(prev => prev.filter(id => !idsToRemove.includes(id)));
        }
    };

    const filteredPassedSleepers = useMemo(() => filteredSleepers.filter(s => s.status === 'passed'), [filteredSleepers]);
    const allPassedSelected = useMemo(() => {
        if (filteredPassedSleepers.length === 0) return false;
        return filteredPassedSleepers.every(s => selectedSleepers.includes(s.id));
    }, [filteredPassedSleepers, selectedSleepers]);

    const handleSelectAllPassed = async (e) => {
        const checked = e.target.checked;
        if (checked) {
            const idsToAdd = filteredPassedSleepers.map(s => s.id);
            setSelectedSleepers(prev => [...new Set([...prev, ...idsToAdd])]);
        } else {
            const count = filteredPassedSleepers.length;
            if (count === 0) return;

            const confirmReset = window.confirm(`Deselecting all will reset ${count} VERIFIED / PASSED sleeper(s) to PENDING. Continue?`);
            if (!confirmReset) return;

            try {
                setSaving(true);
                const payload = {
                    batchId: batch.batchId,
                    moduleId: 1,
                    sleeperType: batch.sleeperType,
                    shift: shift || 'General',
                    createdBy: parseInt(localStorage.getItem('userId'), 10) || null,
                    sleepers: filteredPassedSleepers.map(s => {
                        const sidNum = Number(s.sleeperId ?? s.id);
                        return {
                            sleeperId: !isNaN(sidNum) && sidNum > 0 ? sidNum : null,
                            sleeperNo: s.displayNo || s.sleeperNo,
                            result: 'PENDING',
                            rejectionReason: '',
                            parameters: []
                        };
                    })
                };
                await apiService.updateInspectionSleepers(payload);
                
                const resetIds = new Set(filteredPassedSleepers.map(s => s.id));
                setSleepers(prev => prev.map(s => resetIds.has(s.id) ? { ...s, status: 'pending', moduleId: null } : s));
                setSelectedSleepers(prev => prev.filter(id => !resetIds.has(id)));
                toast.success(`${count} verified sleeper(s) reset to PENDING.`);
            } catch (error) {
                toast.error('Failed to reset sleepers: ' + error.message);
            } finally {
                setSaving(false);
            }
        }
    };

    const filteredRejectedSleepers = useMemo(() => filteredSleepers.filter(s => s.status === 'rejected'), [filteredSleepers]);
    const editableRejectedSleepers = useMemo(() => filteredRejectedSleepers.filter(s => !isLockedRejectedElsewhere(s)), [filteredRejectedSleepers]);
    const allRejectedSelected = useMemo(() => {
        if (editableRejectedSleepers.length === 0) return false;
        return editableRejectedSleepers.every(s => selectedSleepers.includes(s.id));
    }, [editableRejectedSleepers, selectedSleepers]);

    const handleSelectAllRejected = async (e) => {
        const checked = e.target.checked;
        if (editableRejectedSleepers.length === 0) {
            if (filteredRejectedSleepers.length > 0) {
                toast.error('These sleepers were rejected in another section (e.g. Demoulding) and cannot be selected or reset here.');
            }
            return;
        }
        if (checked) {
            const idsToAdd = editableRejectedSleepers.map(s => s.id);
            setSelectedSleepers(prev => [...new Set([...prev, ...idsToAdd])]);
        } else {
            const count = editableRejectedSleepers.length;
            if (count === 0) return;

            const confirmReset = window.confirm(`Deselecting all will reset ${count} REJECTED sleeper(s) from this section to PENDING. Continue?`);
            if (!confirmReset) return;

            try {
                setSaving(true);
                const payload = {
                    batchId: batch.batchId,
                    moduleId: 1,
                    sleeperType: batch.sleeperType,
                    shift: shift || 'General',
                    createdBy: parseInt(localStorage.getItem('userId'), 10) || null,
                    sleepers: editableRejectedSleepers.map(s => {
                        const sidNum = Number(s.sleeperId ?? s.id);
                        return {
                            sleeperId: !isNaN(sidNum) && sidNum > 0 ? sidNum : null,
                            sleeperNo: s.displayNo || s.sleeperNo,
                            result: 'PENDING',
                            rejectionReason: '',
                            parameters: []
                        };
                    })
                };
                await apiService.updateInspectionSleepers(payload);
                
                const resetIds = new Set(editableRejectedSleepers.map(s => s.id));
                setManuallyResetIds(prev => new Set([...prev, ...resetIds]));
                setSleepers(prev => prev.map(s => resetIds.has(s.id) ? { ...s, status: 'pending', moduleId: null } : s));
                setSelectedSleepers(prev => prev.filter(id => !resetIds.has(id)));
                toast.success(`${count} rejected sleeper(s) reset to PENDING.`);
            } catch (error) {
                toast.error('Failed to reset sleepers: ' + error.message);
            } finally {
                setSaving(false);
            }
        }
    };

    const sections = [
        { id: 'visual', label: 'Visual Checking', section: 'Section 1' },
        { id: 'dimension', label: 'Dimension Checking', section: 'Section 2' },
        { id: 'ftc', label: 'FTC', section: 'Section 3' },
    ];

    const [sectionStates, setSectionStates] = useState(() => {
        return sections.reduce((acc, s) => ({
            ...acc,
            [s.id]: {
                allChecked: initialSleepers.some(sl => sl.status === 'passed' || sl.status === 'rejected'),
                result: 'all-ok',
                failedSleepers: [],
                rejectionDetails: {},
                globalReason: '',
                globalSubReason: ''
            }
        }), {});
    });

    const handleSectionChange = (sectionId, field, value) => {
        setSectionStates(prev => {
            const newState = {
                ...prev,
                [sectionId]: {
                    ...prev[sectionId],
                    [field]: value
                }
            };

            // If switching to all-rejected, automatically fail all selected sleepers
            if (field === 'result' && value === 'all-rejected') {
                newState[sectionId].failedSleepers = selectedSleepers.filter(id => {
                    const sl = sleepers.find(item => item.id === id);
                    // Only include in failure list if not already rejected in another module
                    return sl && (sl.status !== 'rejected' || sl.moduleId === 1);
                });
            } else if (field === 'result' && value === 'all-ok') {
                newState[sectionId].failedSleepers = [];
            }

            return newState;
        });

        // Update sleeper statuses based on all sections
        if (field !== 'globalReason' && field !== 'globalSubReason' && field !== 'rejectionDetails') {
            updateSleeperStatuses(sectionId, field, value);
        }
    };

    const handleSleeperRejectionUpdate = (sectionId, sleeperId, field, value) => {
        setSectionStates(prev => ({
            ...prev,
            [sectionId]: {
                ...prev[sectionId],
                rejectionDetails: {
                    ...prev[sectionId].rejectionDetails,
                    [sleeperId]: {
                        ...(prev[sectionId].rejectionDetails[sleeperId] || { reason: '', subReason: '' }),
                        [field]: value,
                        ...(field === 'reason' ? { subReason: '' } : {})
                    }
                }
            }
        }));
    };

    const updateSleeperStatuses = (changedSectionId, field, value) => {
        setSleepers(prevSleepers => {
            return prevSleepers.map(sleeper => {
                // Never overwrite a sleeper rejected in Demoulding or another module
                if (isLockedRejectedElsewhere(sleeper)) {
                    return sleeper;
                }

                let isRejected = false;
                let isAllChecked = true;

                sections.forEach(s => {
                    const state = s.id === changedSectionId ? { ...sectionStates[s.id], [field]: value } : sectionStates[s.id];

                    if (!state.allChecked) isAllChecked = false;

                    if (state.result === 'all-rejected') {
                        isRejected = true;
                    } else if (state.result === 'partial-ok' && state.failedSleepers.includes(sleeper.id)) {
                        isRejected = true;
                    }
                });

                if (isRejected) return { ...sleeper, status: 'rejected', moduleId: 1 };
                
                // If a sleeper was initially rejected and not explicitly reset to pending, keep it rejected!
                const isInitiallyRejected = initiallyRejectedIds.has(sleeper.id) && !manuallyResetIds.has(sleeper.id);
                if (isInitiallyRejected || (sleeper.status === 'rejected' && sleeper.moduleId && sleeper.moduleId !== 1)) {
                    return { ...sleeper, status: 'rejected' };
                }

                // FIX: Only sleepers currently selected for verification move to 'passed'
                if (selectedSleepers.includes(sleeper.id)) {
                    return { ...sleeper, status: 'passed' };
                }

                // If not selected, it stays in its current status ('pending' if deselected/pending)
                return { 
                    ...sleeper, 
                    status: 'pending' 
                };
            });
        });
    };

    const getStatusColor = (status, isSelected) => {
        if (!isSelected) return '#d1d5db'; // Greyed out if not selected
        switch (status) {
            case 'passed': return '#22c55e'; // Green
            case 'rejected': return '#ef4444'; // Red
            default: return '#f59e0b'; // Yellow (Pending)
        }
    };

    const getRejectionOptions = (sectionId) => {
        if (sectionId === 'visual') return [
            'Surface Defect',
            'Honeycomb',
            'Crack',
            'Insert Missing / Tilt / Sink',
            'Dowel Missing / Tilt / Sink',
            'Wire Slippage'
        ];
        if (sectionId === 'dimension') return [
            'Outer Gauge'
        ];
        return null;
    };

    const getSubReasons = (sectionId, reason) => {
        if (!reason) return [];
        if (sectionId === 'visual') {
            switch (reason) {
                case 'Surface Defect': return ['Rail Seat Damage', 'End Damage', 'Surface damage'];
                case 'Honeycomb': return ['Rail Seat Honeycomb', 'End Honeycomb'];
                case 'Crack': return ['Horizontal Crack', 'Vertical Crack'];
                case 'Insert Missing / Tilt / Sink': return ['Insert Missing', 'Insert Tilt', 'Insert Sink'];
                case 'Dowel Missing / Tilt / Sink': return ['Dowel Missing', 'Dowel Tilt', 'Dowel Sink', 'Dowel Jam'];
                case 'Wire Slippage': return [];
                default: return ['Others'];
            }
        }
        if (sectionId === 'dimension') {
            switch (reason) {
                case 'Outer Gauge': return ['Outer Gauge (+)', 'Outer Gauge (-)'];
                case 'Depth': return ['Depth (+)', 'Depth (-)'];
                case 'Width': return ['Width (+)', 'Width (-)'];
                case 'Length of Sleeper': return ['Length (+)', 'Length (-)'];
                case 'Wind Gauge': return ['Wind Gauge (+)', 'Wind Gauge (-)'];
                case 'Camber Check': return ['Camber Check (+)', 'Camber Check (-)'];
                default: return ['+ve Deviation', '-ve Deviation'];
            }
        }
        return ['General Defect'];
    };

    const handleSave = async () => {
        if (selectedSleepers.length === 0) {
            toast.error('Please select at least one sleeper for testing.');
            return;
        }

        let hasMissingReason = false;
        sections.forEach(sect => {
            const sectState = sectionStates[sect.id];
            if (sectState.result === 'all-rejected' || sectState.result === 'partial-ok') {
                sectState.failedSleepers.forEach(fid => {
                     if (sect.id === 'ftc') return; // FTC defaults to NFTC payload, no validation needed
                     const details = sectState.rejectionDetails[fid] || {};
                     if (!details.reason) hasMissingReason = true;
                     else {
                         const subs = getSubReasons(sect.id, details.reason);
                         if (subs.length > 0 && !details.subReason) hasMissingReason = true;
                     }
                });
            }
        });

        if (hasMissingReason) {
            toast.error('Please provide a Reason and Sub-Reason for all rejected sleepers.');
            return;
        }

        try {
            setSaving(true);
            const payload = {
                batchId: batch.batchId,
                moduleId: 1,
                sleeperType: batch.sleeperType,
                shift: shift || 'General',
                createdBy: parseInt(localStorage.getItem('userId'), 10) || null,
                sleepers: sleepers.filter(s => {
                    if (!selectedSleepers.includes(s.id)) return false;
                    if (isLockedRejectedElsewhere(s)) return false;
                    return true;
                }).map(s => {
                    const currentIsRejected = sections.some(sect => {
                        const sectState = sectionStates[sect.id];
                        return sectState.result === 'all-rejected' || sectState.failedSleepers.includes(s.id);
                    });

                    const isInitiallyRejected = initiallyRejectedIds.has(s.id) && !manuallyResetIds.has(s.id);
                    const isRejected = currentIsRejected || s.status === 'rejected' || isInitiallyRejected;

                    const sleeperParams = sections.map((sect, idx) => {
                        const sectState = sectionStates[sect.id];
                        let paramResult = 'OK';
                        if (sectState.result === 'all-rejected') paramResult = 'REJECTED';
                        else if (sectState.result === 'partial-ok' && sectState.failedSleepers.includes(s.id)) paramResult = 'REJECTED';
                        else if (isRejected && !currentIsRejected) paramResult = 'REJECTED';

                        return {
                            parameterId: idx + 1,
                            result: paramResult
                        };
                    });

                    let rejectionReason = '';
                    if (currentIsRejected) {
                        sections.forEach(sect => {
                            const sectState = sectionStates[sect.id];
                            if (sectState.failedSleepers.includes(s.id)) {
                                const details = sectState.rejectionDetails[s.id] || {};
                                let reason = details.reason || (sectState.result === 'all-rejected' ? sectState.globalReason : '');
                                let subReason = details.subReason || (sectState.result === 'all-rejected' ? sectState.globalSubReason : '');
                                
                                if (sect.id === 'ftc') {
                                    reason = 'NFTC';
                                    subReason = '';
                                }

                                if (reason) {
                                    rejectionReason += `${sect.label}: ${reason}${subReason ? ' (' + subReason + ')' : ''}; `;
                                } else {
                                    rejectionReason += `${sect.label}: Rejected; `;
                                }
                            }
                        });
                    } else if (isRejected) {
                        rejectionReason = s.rejectionReason || 'Previously Rejected';
                    }

                    const sidNum = Number(s.sleeperId ?? s.id);
                    return {
                        sleeperId: !isNaN(sidNum) && sidNum > 0 ? sidNum : null,
                        sleeperNo: s.displayNo || s.sleeperNo,
                        result: isRejected ? 'REJECTED' : 'OK',
                        rejectionReason: rejectionReason.trim().replace(/;$/, ''),
                        parameters: sleeperParams
                    };
                })
            };

            await apiService.saveFinalInspection(payload);
            toast.success('Visual Inspection results saved successfully.');
            onSave();
        } catch (error) {
            console.error('Save failed:', error);
            toast.error('Failed to save inspection results');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="visual-inspection-form critical-dimension-form">
            <div className="critical-form-body">
                {/* 1. Initial Declaration */}
                <section className="critical-section">
                    <h4 className="section-label">1. Initial Declaration</h4>
                    <div className="declaration-grid">
                        <div className="declaration-item">
                            <span className="item-label">BATCH NUMBER</span>
                            <span className="item-value">{batch.batchNumber}</span>
                        </div>
                        <div className="declaration-item">
                            <span className="item-label">DATE OF CASTING</span>
                            <span className="item-value">{batch.castingDate || '-'}</span>
                        </div>
                        <div className="declaration-item">
                            <span className="item-label">SLEEPER TYPE</span>
                            <span className="item-value">{batch.sleeperType || 'N/A'}</span>
                        </div>
                        <div className="declaration-item">
                            <span className="item-label">TOTAL IN BATCH</span>
                            <span className="item-value">{batch.totalSleepers ?? batch.noOfSleepers ?? batch.totalBatchQty ?? '—'}</span>
                        </div>
                    </div>
                </section>

                {/* 2. Sleeper Pool (Grouped Divisions) */}
                <section className="critical-section">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                        <h4 className="section-label" style={{ margin: 0 }}>2. Sleeper Pool & Verification Status</h4>
                        <div style={{ position: 'relative' }}>
                            <input 
                                type="text"
                                placeholder="Search Sleeper No..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                style={{
                                    padding: '6px 12px 6px 30px',
                                    fontSize: '12px',
                                    borderRadius: '20px',
                                    border: '1px solid #cbd5e1',
                                    width: '200px',
                                    outline: 'none',
                                    background: '#fff'
                                }}
                            />
                            <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', fontSize: '12px', color: '#94a3b8' }}>🔍</span>
                        </div>
                    </div>
                    
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '14px' }}>
                        
                        {/* Column 1: Rejected Sleepers */}
                        <div style={{ background: '#fef2f2', padding: '12px', borderRadius: '8px', border: '1px solid #fee2e2', display: 'flex', flexDirection: 'column' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#b91c1c', fontWeight: '700', fontSize: '11px', marginBottom: '15px', borderBottom: '1px solid #fecaca', paddingBottom: '4px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <input 
                                        type="checkbox" 
                                        checked={allRejectedSelected} 
                                        onChange={handleSelectAllRejected}
                                        title={allRejectedSelected ? "Deselect All Rejected" : "Select All Rejected"}
                                        style={{ cursor: 'pointer', width: '13px', height: '13px' }}
                                    />
                                    <span>REJECTED SLEEPERS</span>
                                </div>
                                <span>{sleepers.filter(s => s.status === 'rejected').length}</span>
                            </div>
                            <div style={{ height: '300px', overflowY: 'auto', paddingRight: '4px' }} className="custom-scrollbar">
                                {renderSleeperList(filteredSleepers.filter(s => s.status === 'rejected'), 'rejected')}
                            </div>
                        </div>

                        {/* Column 2: Verified Sleepers */}
                        <div style={{ background: '#f0fdf4', padding: '12px', borderRadius: '8px', border: '1px solid #dcfce7', display: 'flex', flexDirection: 'column' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#15803d', fontWeight: '700', fontSize: '11px', marginBottom: '15px', borderBottom: '1px solid #bbf7d0', paddingBottom: '4px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <input 
                                        type="checkbox" 
                                        checked={allPassedSelected} 
                                        onChange={handleSelectAllPassed}
                                        title={allPassedSelected ? "Deselect All Passed" : "Select All Passed"}
                                        style={{ cursor: 'pointer', width: '13px', height: '13px' }}
                                    />
                                    <span>VERIFIED / PASSED</span>
                                </div>
                                <span>{sleepers.filter(s => s.status === 'passed').length}</span>
                            </div>
                            <div style={{ height: '300px', overflowY: 'auto', paddingRight: '4px' }} className="custom-scrollbar">
                                {renderSleeperList(filteredSleepers.filter(s => s.status === 'passed'), 'passed')}
                            </div>
                        </div>

                        {/* Column 3: Pending Sleepers */}
                        <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '8px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#64748b', fontWeight: '700', fontSize: '11px', marginBottom: '15px', borderBottom: '1px solid #e2e8f0', paddingBottom: '4px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <input 
                                        type="checkbox" 
                                        checked={allPendingSelected} 
                                        onChange={handleSelectAllPending}
                                        title="Select All Pending"
                                        style={{ cursor: 'pointer', width: '13px', height: '13px' }}
                                    />
                                    <span>PENDING INSPECTION</span>
                                </div>
                                <span>{sleepers.filter(s => s.status === 'pending').length}</span>
                            </div>
                            <div style={{ height: '300px', overflowY: 'auto', paddingRight: '4px' }} className="custom-scrollbar">
                                {renderSleeperList(filteredPendingSleepers, 'pending')}
                            </div>
                        </div>

                    </div>
                    <div style={{ marginTop: '12px', fontSize: '11px', color: '#64748b', display: 'flex', gap: '15px' }}>
                        <span>• Click a sleeper to select/deselect for your current session.</span>
                        <span style={{ color: '#42818c', fontWeight: '700' }}>Selected: {selectedSleepers.length}</span>
                    </div>
                </section>

                {/* 3. Inspection Sections */}
                <section className="critical-section-white">
                    <h4 className="section-label">3. Inspection Checkpoints</h4>
                    <div style={{ overflowX: 'auto' }}>
                        <table className="ui-table" style={{ fontSize: '12px' }}>
                            <thead>
                                <tr style={{ background: '#f8fafc' }}>
                                    <th style={{ width: '200px' }}>Data Field</th>
                                    <th style={{ width: '100px' }}>Source</th>
                                    <th>Inspection Results</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sections.map(s => (
                                    <tr key={s.id}>
                                        <td style={{ fontWeight: '600', color: '#1e293b' }}>{s.label}</td>
                                        <td style={{ color: '#64748b' }}>{s.section}</td>
                                        <td>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                                                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '11px', whiteSpace: 'nowrap' }}>
                                                        <input
                                                            type="checkbox"
                                                            checked={sectionStates[s.id].allChecked}
                                                            onChange={(e) => handleSectionChange(s.id, 'allChecked', e.target.checked)}
                                                            disabled={selectedSleepers.length === 0}
                                                        />
                                                        All Sleepers Checked
                                                    </label>

                                                    <div style={{ display: 'flex', background: '#f1f5f9', padding: '2px', borderRadius: '6px' }}>
                                                        {[
                                                            { id: 'all-ok', label: 'All OK' },
                                                            { id: 'partial-ok', label: 'Partially OK' },
                                                            { id: 'all-rejected', label: 'All Rejected' }
                                                        ].map(opt => (
                                                            <button
                                                                key={opt.id}
                                                                onClick={() => handleSectionChange(s.id, 'result', opt.id)}
                                                                disabled={selectedSleepers.length === 0 || saving}
                                                                style={{
                                                                    padding: '4px 12px',
                                                                    fontSize: '10px',
                                                                    border: 'none',
                                                                    borderRadius: '4px',
                                                                    background: sectionStates[s.id].result === opt.id ? '#42818c' : 'transparent',
                                                                    color: sectionStates[s.id].result === opt.id ? '#fff' : '#64748b',
                                                                    cursor: 'pointer',
                                                                    fontWeight: '600',
                                                                    opacity: selectedSleepers.length === 0 ? 0.5 : 1
                                                                }}
                                                            >
                                                                {opt.label}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>

                                                {(sectionStates[s.id].result === 'all-rejected' || sectionStates[s.id].result === 'partial-ok') && (
                                                    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px', marginTop: '8px' }}>
                                                        <div style={{ marginBottom: '12px' }}>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                                                <span style={{ color: '#42818c', fontWeight: '700', fontSize: '11px' }}>
                                                                    {sectionStates[s.id].result === 'all-rejected' ? 'All Sleepers Rejected' : 'Select Rejected Sleepers:'}
                                                                </span>
                                                                <span style={{ fontSize: '10px', color: '#94a3b8' }}>{sectionStates[s.id].failedSleepers.length} Sleeper(s)</span>
                                                            </div>
                                                            
                                                            {sectionStates[s.id].result === 'partial-ok' && (
                                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                                                    {sleepers.filter(sl => selectedSleepers.includes(sl.id)).map(sl => {
                                                                        const isRejectedElsewhere = sections.some(otherSect => 
                                                                            otherSect.id !== s.id && 
                                                                            (sectionStates[otherSect.id].result === 'all-rejected' || sectionStates[otherSect.id].failedSleepers.includes(sl.id))
                                                                        );
                                                                        const isCurrentlyRejected = sectionStates[s.id].failedSleepers.includes(sl.id);
                                                                        return (
                                                                            <div
                                                                                key={sl.id}
                                                                                onClick={() => {
                                                                                    if (isRejectedElsewhere) return;
                                                                                    const failed = sectionStates[s.id].failedSleepers;
                                                                                    const newVal = failed.includes(sl.id) ? failed.filter(fid => fid !== sl.id) : [...failed, sl.id];
                                                                                    handleSectionChange(s.id, 'failedSleepers', newVal);
                                                                                }}
                                                                                style={{
                                                                                    padding: '2px 8px', borderRadius: '4px', fontSize: '10px', fontWeight: '600',
                                                                                    cursor: isRejectedElsewhere ? 'not-allowed' : 'pointer',
                                                                                    border: '1px solid',
                                                                                    borderColor: isCurrentlyRejected ? '#ef4444' : '#e2e8f0',
                                                                                    background: isCurrentlyRejected ? '#fee2e2' : isRejectedElsewhere ? '#f1f5f9' : '#fff',
                                                                                    color: isCurrentlyRejected ? '#b91c1c' : isRejectedElsewhere ? '#94a3b8' : '#64748b'
                                                                                }}
                                                                            >
                                                                                {sl.displayNo}
                                                                            </div>
                                                                        );
                                                                    })}
                                                                </div>
                                                            )}
                                                        </div>

                                                        {sectionStates[s.id].failedSleepers.length > 0 && (
                                                            <div style={{ marginTop: '10px', borderTop: '1px solid #f1f5f9', paddingTop: '10px' }}>
                                                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px' }}>
                                                                    <thead>
                                                                        <tr style={{ color: '#64748b', textAlign: 'left' }}>
                                                                            <th style={{ padding: '4px' }}>Sleeper</th>
                                                                            <th style={{ padding: '4px' }}>Reason</th>
                                                                            <th style={{ padding: '4px' }}>Sub-Reason</th>
                                                                        </tr>
                                                                    </thead>
                                                                    <tbody>
                                                                        {sectionStates[s.id].failedSleepers.map(fid => {
                                                                            const sl = sleepers.find(item => item.id === fid);
                                                                            const details = sectionStates[s.id].rejectionDetails[fid] || { reason: '', subReason: '' };
                                                                            return (
                                                                                <tr key={fid} style={{ borderBottom: '1px dotted #f1f5f9' }}>
                                                                                    <td style={{ padding: '4px', fontWeight: '700', color: '#334155' }}>#{sl?.displayNo}</td>
                                                                                    <td style={{ padding: '4px' }}>
                                                                                        {s.id === 'ftc' ? (
                                                                                            <span style={{ fontWeight: '600', color: '#b91c1c' }}>NFTC</span>
                                                                                        ) : (
                                                                                            <select 
                                                                                                style={{ width: '100%', padding: '4px', fontSize: '10px', borderRadius: '4px', border: '1px solid #e2e8f0' }}
                                                                                                value={details.reason}
                                                                                                onChange={(e) => handleSleeperRejectionUpdate(s.id, fid, 'reason', e.target.value)}
                                                                                            >
                                                                                                <option value="">-- Reason --</option>
                                                                                                {getRejectionOptions(s.id)?.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                                                                            </select>
                                                                                        )}
                                                                                    </td>
                                                                                    <td style={{ padding: '4px' }}>
                                                                                        {s.id === 'ftc' ? (
                                                                                            <span style={{ color: '#94a3b8', fontSize: '10px', fontStyle: 'italic' }}>No sub-reason</span>
                                                                                        ) : getSubReasons(s.id, details.reason).length > 0 ? (
                                                                                            <select 
                                                                                                style={{ width: '100%', padding: '4px', fontSize: '10px', borderRadius: '4px', border: '1px solid #e2e8f0' }}
                                                                                                value={details.subReason}
                                                                                                onChange={(e) => handleSleeperRejectionUpdate(s.id, fid, 'subReason', e.target.value)}
                                                                                                disabled={!details.reason}
                                                                                            >
                                                                                                <option value="">-- Sub Reason --</option>
                                                                                                {getSubReasons(s.id, details.reason).map(sub => <option key={sub} value={sub}>{sub}</option>)}
                                                                                            </select>
                                                                                        ) : (
                                                                                            <span style={{ color: '#94a3b8', fontSize: '10px', fontStyle: 'italic' }}>No sub-reason</span>
                                                                                        )}
                                                                                    </td>
                                                                                </tr>
                                                                            );
                                                                        })}
                                                                    </tbody>
                                                                </table>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>

            <div style={{ display: 'flex', gap: '12px', marginTop: '16px', flexWrap: 'wrap', padding: '0 32px 32px 32px' }}>
                <button
                    className="btn-verify"
                    style={{ flex: '1 1 200px', height: '44px', opacity: (saving || selectedSleepers.length === 0) ? 0.7 : 1 }}
                    onClick={handleSave}
                    disabled={saving || selectedSleepers.length === 0}
                >
                    {saving ? 'Saving...' : 'Save Visual Inspection Results'}
                </button>
                <button 
                    className="btn-save" 
                    style={{ flex: '1 1 200px', background: '#f1f5f9', color: '#64748b', border: 'none', height: '44px' }} 
                    onClick={onCancel} 
                    disabled={saving}
                >
                    Cancel
                </button>
            </div>
        </div>
    );
};

export default VisualInspectionForm;
