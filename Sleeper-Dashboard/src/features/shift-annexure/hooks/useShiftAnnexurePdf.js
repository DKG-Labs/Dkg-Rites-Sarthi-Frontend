import { useState } from 'react';
import { useToast } from '../../../context/ToastContext';

// How long a preview's blob URL is kept, so the new tab can finish reading it
const PREVIEW_URL_TTL_MS = 60 * 1000;
const LOAD_FAILED = 'Could not load the PDF generator. Check your connection and try again.';

// jsPDF is loaded only when the user asks for a PDF
const loadPdfModule = () => import('../utils/shiftAnnexurePdf.js');

/** Preview / Export of annexure sheets. busyAction: '' | 'preview' | 'export'. */
const useShiftAnnexurePdf = () => {
    const toast = useToast();
    const [busyAction, setBusyAction] = useState('');

    const exportPdf = async (sheets, meta) => {
        setBusyAction('export');
        try {
            let pdf;
            try {
                pdf = await loadPdfModule();
            } catch {
                toast.error(LOAD_FAILED);
                return;
            }
            if (pdf.downloadShiftAnnexurePdf(sheets, meta)) toast.success('Annexure PDF downloaded.');
        } catch (err) {
            toast.error(err?.message || 'Could not build the annexure PDF.');
        } finally {
            setBusyAction('');
        }
    };

    const previewPdf = async (sheets, meta) => {
        // Opened before any await so the browser does not treat it as an unrequested pop-up
        const previewWindow = window.open('', '_blank');
        if (!previewWindow) {
            toast.warning('Allow pop-ups for this site to preview the PDF.');
            return;
        }
        previewWindow.opener = null;
        setBusyAction('preview');
        try {
            let pdf;
            try {
                pdf = await loadPdfModule();
            } catch {
                previewWindow.close();
                toast.error(LOAD_FAILED);
                return;
            }
            const url = pdf.getShiftAnnexurePdfBlobUrl(sheets, meta);
            if (!url) {
                previewWindow.close();
                return;
            }
            previewWindow.location.href = url;
            setTimeout(() => URL.revokeObjectURL(url), PREVIEW_URL_TTL_MS);
        } catch (err) {
            previewWindow.close();
            toast.error(err?.message || 'Could not build the annexure PDF.');
        } finally {
            setBusyAction('');
        }
    };

    return { busyAction, exportPdf, previewPdf };
};

export default useShiftAnnexurePdf;
