import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useShift } from '../../../context/ShiftContext';
import { useToast } from '../../../context/ToastContext';
import { getStoredUser } from '../../../services/authService';
import { formatToIST } from '../../../utils/helpers';
import useMappedPlants from '../hooks/useMappedPlants';
import useShiftAnnexure from '../hooks/useShiftAnnexure';
import useShiftAnnexurePdf from '../hooks/useShiftAnnexurePdf';
import ShiftAnnexureFilters from './ShiftAnnexureFilters';
import ShiftAnnexureToolbar from './ShiftAnnexureToolbar';
import ShiftAnnexureContent from './ShiftAnnexureContent';
import {
    ALL_SHIFTS,
    buildRequest,
    defaultRange,
    normalizeRange,
    pickDefaultPlant,
    sheetKey,
    validateFilters,
    VIEW_SINGLE,
    VIEW_STACKED,
} from '../utils/shiftAnnexureUtils';
import './ShiftAnnexureModal.css';

const DIALOG_LABEL = 'Annexure Daily Report';
// Picking a value in the Plant or Shift dropdown fetches straight away; the dates still wait for Reload
const AUTO_FETCH_FIELDS = ['plant', 'shift'];

const readUserName = () => {
    try {
        return getStoredUser()?.userName || localStorage.getItem('userName') || '';
    } catch {
        return '';
    }
};

/**
 * Annexure Daily Report of the sleeper process: every IE's records of a mapped plant, one sheet per date + shift.
 * Mount it only while open; it loads on open (last 7 days, all shifts) and aborts its request on close.
 */
const ShiftAnnexureModal = ({ onClose }) => {
    const { dutyStarted, dutyUnit, dutyDate, selectedShift } = useShift();
    const toast = useToast();
    const plantsState = useMappedPlants();
    const annexure = useShiftAnnexure();
    const { busyAction, exportPdf, previewPdf } = useShiftAnnexurePdf();
    const dialogRef = useRef(null);
    const [initialRange] = useState(() => defaultRange());
    // plant null = not chosen yet, so the duty plant (or the only plant) is used
    const [filters, setFilters] = useState(() => ({ plant: null, ...initialRange, shift: ALL_SHIFTS }));
    const [viewMode, setViewMode] = useState(VIEW_SINGLE);
    const [activeKey, setActiveKey] = useState('');

    const { plants } = plantsState;
    const plantValue = filters.plant ?? pickDefaultPlant(plants, dutyStarted, dutyUnit);
    const plantOption = useMemo(() => plants.find((p) => p.value === plantValue) || null, [plants, plantValue]);
    const { sheets, requested, context, load } = annexure;
    const activeSheet = sheets.find((s) => sheetKey(s) === activeKey) || sheets[0];
    // The running duty's sheet gets the "Active" tag, as in the Railpad annexure
    const activeDuty = dutyStarted && dutyDate && selectedShift
        ? { date: dutyDate, shift: String(selectedShift).toUpperCase() }
        : null;

    useEffect(() => {
        if (requested || !plantOption || validateFilters(plantOption, initialRange.fromDate, initialRange.toDate)) return;
        load(buildRequest(plantOption, initialRange, ALL_SHIFTS), { plant: plantOption, ...initialRange });
    }, [requested, plantOption, initialRange, load]);

    useEffect(() => {
        dialogRef.current?.focus();
    }, []);

    useEffect(() => {
        const onKeyDown = (e) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    // From / To keep each other in order as they are picked, like the Railpad annexure
    const handleFilterChange = (field, value) => setFilters((prev) => {
        const next = { ...prev, [field]: value };
        if (field === 'fromDate' && value && prev.toDate && value > prev.toDate) next.toDate = value;
        if (field === 'toDate' && value && prev.fromDate && value < prev.fromDate) next.fromDate = value;
        return next;
    });

    const handleReload = () => {
        const range = normalizeRange(filters.fromDate, filters.toDate);
        setFilters((prev) => ({ ...prev, ...range }));
        const problem = validateFilters(plantOption, range.fromDate, range.toDate);
        if (problem) {
            toast.warning(problem);
            return;
        }
        setActiveKey('');
        load(buildRequest(plantOption, range, filters.shift), { plant: plantOption, ...range });
    };

    // Same as handleFilterChange, then fetches at once when the Plant or Shift dropdown changes
    const handleChangeWithAutoFetch = (field, value) => {
        handleFilterChange(field, value);
        if (!AUTO_FETCH_FIELDS.includes(field)) return;
        const next = { ...filters, [field]: value };
        const option = plants.find((p) => p.value === (next.plant ?? plantValue)) || null;
        const range = normalizeRange(next.fromDate, next.toDate);
        const problem = validateFilters(option, range.fromDate, range.toDate);
        if (problem) {
            toast.warning(problem);
            return;
        }
        setActiveKey('');
        load(buildRequest(option, range, next.shift), { plant: option, ...range });
    };

    const pdfArgs = () => [
        viewMode === VIEW_STACKED ? sheets : [activeSheet],
        {
            plant: context.plant.value,
            vendorCode: context.plant.vendorCode,
            companyName: context.plant.companyName,
            fromDate: context.fromDate,
            toDate: context.toDate,
            generatedBy: readUserName(),
            generatedOn: formatToIST(null, 'full'),
        },
    ];

    const hasSheets = !annexure.loading && !annexure.error && sheets.length > 0;

    return createPortal(
        <div className="sa-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
            <div className="sa-dialog" role="dialog" aria-modal="true" aria-label={DIALOG_LABEL} tabIndex={-1} ref={dialogRef}>
                <ShiftAnnexureFilters
                    filters={{ ...filters, plant: plantValue }}
                    plants={plants}
                    plantOption={plantOption}
                    plantsLoading={plantsState.loading}
                    loading={annexure.loading}
                    onChange={handleChangeWithAutoFetch}
                    onReload={handleReload}
                />
                <ShiftAnnexureToolbar
                    viewMode={viewMode}
                    sheetCount={sheets.length}
                    busyAction={busyAction}
                    disabled={!hasSheets || !activeSheet}
                    onViewChange={setViewMode}
                    onPreview={() => previewPdf(...pdfArgs())}
                    onExport={() => exportPdf(...pdfArgs())}
                    onClose={onClose}
                />
                <ShiftAnnexureContent
                    plantsState={plantsState}
                    annexure={annexure}
                    viewMode={viewMode}
                    activeSheet={activeSheet}
                    activeDuty={activeDuty}
                    onSelectSheet={setActiveKey}
                />
            </div>
        </div>,
        document.body
    );
};

export default ShiftAnnexureModal;
