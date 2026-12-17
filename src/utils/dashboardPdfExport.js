import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

/**
 * Helper to get readable active tab label
 */
export const getActiveTabLabel = (activeMainCard, activeReport = '') => {
    switch (activeMainCard) {
        case 'summary':
            return 'Dashboard Summary';
        case 'quality':
            return 'Quality Analysis';
        case 'lifecycle':
            return 'PO Lifecycle';
        case 'performance':
            return 'Performance Matrix';
        case 'reports':
            switch (activeReport) {
                case 'mpr':
                    return 'Monthly Progress Report (MPR)';
                case 'mau':
                    return 'Monthly Analysis of Units - Final Inspection';
                case 'lwcl':
                    return 'Lot Wise Closed Loop (LWCL)';
                case 'swp':
                    return 'Shift Wise Production (SWP)';
                case 'qrp':
                    return 'Quality of Rubber Pad Report';
                case 'mpia':
                case 'vwpqr':
                    return 'Vendor Wise Process Quality Report';
                case 'pwmr':
                    return 'PO Wise Quality Report';
                case 'sqr':
                    return 'Quality of PSC Sleepers Report';
                case 'ic_annexures':
                    return 'Download IC & Annexures';
                default:
                    return 'Reports';
            }
        case 'sqc':
            return 'SQC Analysis';
        case 'scada':
            return 'SCADA Monitor';
        case 'feedback':
            return 'Feedback Management';
        case 'sleeper-anomaly':
            return 'AI Anomaly Engine';
        case 'cm-module':
            return 'Controlling Manager Module';
        default:
            return 'Railway Board Dashboard';
    }
};

/**
 * Exports the complete dashboard screen as a 1-page professional Landscape A4 PDF.
 *
 * @param {HTMLElement|string} elementOrId - DOM Element or ID to capture
 * @param {Object} metadata - Context metadata (product, activeTab, filters, etc.)
 */
export async function exportDashboardScreenToPdf(elementOrId, metadata = {}) {
    const {
        product = 'ERC',
        activeMainCard = 'summary',
        activeReport = '',
        fromDate = '',
        toDate = '',
        zone = 'all',
        rio = 'all',
        customFileName = null,
    } = metadata;

    const element = typeof elementOrId === 'string'
        ? document.getElementById(elementOrId)
        : elementOrId;

    if (!element) {
        throw new Error('Dashboard element not found for export.');
    }

    // Ensure all web fonts are loaded
    if (document.fonts && document.fonts.ready) {
        try {
            await document.fonts.ready;
        } catch (e) {
            console.warn('Font readiness check warning:', e);
        }
    }

    // The PDF uses the plain solid dashboard design, not the on-screen glass look. html2canvas reads
    // ::before/::after styles from the live page, so the glass class is removed from the live page
    // for the moment of capture and put back afterwards.
    const glassEls = Array.from(document.querySelectorAll('.rps-glass'));
    glassEls.forEach((el) => el.classList.remove('rps-glass'));
    document.documentElement.classList.add('pdf-exporting');

    // Pause to allow charts and animations to settle
    await new Promise((resolve) => setTimeout(resolve, 400));

    // Capture using html2canvas with high DPI and explicit print cleanup
    let canvas;
    try {
    canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
        scrollX: 0,
        scrollY: 0,
        windowWidth: Math.max(element.scrollWidth || 1350, 1350),
        onclone: (clonedDoc) => {
            // Re-inject host stylesheets to preserve all base formatting
            const hostStyles = document.querySelectorAll('style, link[rel="stylesheet"]');
            hostStyles.forEach((styleTag) => {
                try {
                    clonedDoc.head.appendChild(styleTag.cloneNode(true));
                } catch {
                    // Ignore duplicate styles
                }
            });

            // Target cloned element and normalize dimensions
            const clonedEl = clonedDoc.getElementById(element.id) || clonedDoc.body;
            if (clonedEl) {
                clonedEl.style.overflow = 'visible';
                clonedEl.style.height = 'auto';
                clonedEl.style.maxHeight = 'none';
                clonedEl.style.background = '#ffffff';
                clonedEl.style.padding = '10px';
            }

            // Inject targeted print style fixes for clean rasterization & hiding filter bar
            const printFixStyle = clonedDoc.createElement('style');
            printFixStyle.innerHTML = `
                /* HIDE TOP FILTER BOX COMPLETELY IN PDF */
                .global-filters,
                #prof-topbar,
                .filter-bar,
                .sub-tabs,
                .global-filters-container,
                [class*="global-filters"],
                .no-pdf-export,
                .sidebar-toggle-btn-small,
                .btn-apply,
                .btn-reset,
                .ant-pagination-options {
                    display: none !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    height: 0 !important;
                    min-height: 0 !important;
                    visibility: hidden !important;
                }

                /* Disable all transitions and animations so numbers never render at partial opacity or offset */
                *, *::before, *::after {
                    animation: none !important;
                    transition: none !important;
                    -webkit-animation: none !important;
                    -webkit-transition: none !important;
                    transform: none !important;
                    -webkit-transform: none !important;
                    box-shadow: none !important;
                    text-shadow: none !important;
                }

                .fade-in, .animate-up, .fadeIn, .slideUp {
                    opacity: 1 !important;
                    transform: none !important;
                }

                /* Ensure card values and labels never get clipped by line-height or overflow */
                .prof-card {
                    overflow: visible !important;
                    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08) !important;
                }

                .prof-card * {
                    overflow: visible !important;
                }

                .kpi-lbl {
                    font-size: 13px !important;
                    font-weight: 700 !important;
                    line-height: 1.3 !important;
                    overflow: visible !important;
                    opacity: 0.9 !important;
                    margin-bottom: 2px !important;
                }

                .kpi-val {
                    font-size: 28px !important;
                    font-weight: 800 !important;
                    line-height: 1.25 !important;
                    overflow: visible !important;
                    text-overflow: clip !important;
                    white-space: normal !important;
                    display: block !important;
                    padding: 2px 0 !important;
                    margin: 2px 0 !important;
                    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
                }

                .kpi-sub {
                    font-size: 11px !important;
                    font-weight: 600 !important;
                    line-height: 1.2 !important;
                    overflow: visible !important;
                }

                /* Solid High-Contrast Card Colors for Print */
                .card-dark-green {
                    background: #064e3b !important;
                    background-color: #064e3b !important;
                    color: #ffffff !important;
                }
                .card-dark-green .kpi-lbl,
                .card-dark-green .kpi-val,
                .card-dark-green .kpi-sub,
                .card-dark-green div,
                .card-dark-green span {
                    color: #ffffff !important;
                    opacity: 1 !important;
                }

                .card-ocean {
                    background: #0369a1 !important;
                    background-color: #0369a1 !important;
                    color: #ffffff !important;
                }
                .card-ocean .kpi-lbl,
                .card-ocean .kpi-val,
                .card-ocean .kpi-sub,
                .card-ocean div,
                .card-ocean span {
                    color: #ffffff !important;
                    opacity: 1 !important;
                }

                .card-indigo {
                    background: #4338ca !important;
                    background-color: #4338ca !important;
                    color: #ffffff !important;
                }
                .card-indigo .kpi-lbl,
                .card-indigo .kpi-val,
                .card-indigo .kpi-sub,
                .card-indigo div,
                .card-indigo span {
                    color: #ffffff !important;
                    opacity: 1 !important;
                }

                /* Ensure scrollable table containers are fully expanded in clone */
                .table-responsive, .prof-table-container, [style*="overflow-x"] {
                    overflow: visible !important;
                    width: 100% !important;
                    max-width: 100% !important;
                }

                /* ---- Modern Rail Pad / IC / Lifecycle / Feedback screens ---- */
                /* scroll boxes with max-height would cut rows: expand fully */
                .piq-table-wrapper, .rplc-table-wrap, .ic-table-wrapper, .searchable-dropdown-options-list {
                    overflow: visible !important;
                    max-height: none !important;
                    height: auto !important;
                }
                /* sticky headers inside expanded boxes */
                .piq-table-wrapper thead, .piq-table-wrapper thead th, .rplc-table thead th {
                    position: static !important;
                }
                /* html2canvas can't paint gradient-clipped text: use solid colour */
                .piq-heading, .ica-hero-title, .rplc-title, .fb-head-title, .scada-soon-title, .rbrs-modern .rbrs-title {
                    background: none !important;
                    -webkit-background-clip: border-box !important;
                    background-clip: border-box !important;
                    color: #166534 !important;
                    -webkit-text-fill-color: #166534 !important;
                }
                /* blur/backdrop effects aren't supported: render as solid white cards */
                .rpq-glass, .rplc-shell, .ica-hero, .fb-modern, .scada-soon, .rbf-bar,
                .rp-kpi, .rplc-kpi, .ica-kpi, .mau-kpi, .lwcl-filter-card, .lwcl-result-card,
                .rbrs-wrap.rbrs-modern, .rbrs-modern .rbrs-kpi-card, .rbrs-modern .rbrs-filters {
                    backdrop-filter: none !important;
                    -webkit-backdrop-filter: none !important;
                    background: #ffffff !important;
                }
                .scada-soon-glow, .scada-soon-pulse, .rpq-loading-overlay { display: none !important; }
                /* table header text colour override survives (pastel headers stay readable) */
                .rpq-glass .piq-table-wrapper thead th { -webkit-text-fill-color: var(--rpq-th, #334155) !important; }
            `;
            clonedDoc.head.appendChild(printFixStyle);

            // Count-up numbers may still be mid-animation (or not started for cards below the fold): print the final value
            clonedDoc.querySelectorAll('.countup[data-final]').forEach((el) => {
                el.textContent = el.getAttribute('data-final');
            });

            // Plain print design: no icon badges, count-up numbers as plain text
            const plainPrintFix = clonedDoc.createElement('style');
            plainPrintFix.innerHTML = `
                .rps-icon { display: none !important; }
                .countup, .countup__rise { overflow: visible !important; display: inline !important; }
            `;
            clonedDoc.head.appendChild(plainPrintFix);
        },
    });
    } finally {
        document.documentElement.classList.remove('pdf-exporting');
        glassEls.forEach((el) => el.classList.add('rps-glass'));
    }

    if (!canvas || canvas.width === 0 || canvas.height === 0) {
        throw new Error('Canvas rendering produced an empty image.');
    }

    // Initialize jsPDF in Landscape A4 (297mm x 210mm)
    const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
        compress: true,
    });

    const pageWidth = pdf.internal.pageSize.getWidth();   // 297 mm
    const pageHeight = pdf.internal.pageSize.getHeight(); // 210 mm

    const marginX = 10;        // 10mm left and right margin
    const usableWidth = pageWidth - (marginX * 2); // 277 mm

    const p1HeaderSpace = 18;  // mm top space for header
    const footerSpace = 10;    // mm bottom space for footer

    const usableHeight = pageHeight - p1HeaderSpace - footerSpace; // 182 mm

    const tabLabel = getActiveTabLabel(activeMainCard, activeReport);
    const dateFormatted = new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

    let filterDetails = `Product: ${product} | Section: ${tabLabel}`;
    if (zone && zone !== 'all') filterDetails += ` | Zone: ${zone}`;
    if (rio && rio !== 'all') filterDetails += ` | RIO: ${rio}`;
    if (fromDate && toDate) filterDetails += ` | Period: ${fromDate} to ${toDate}`;

    // Official SARTHI header + footer, drawn on every page
    const drawFrame = (pageNo, pageCount) => {
        pdf.setFillColor(20, 83, 45); // Forest green #14532d
        pdf.rect(marginX, 5, 3, 8, 'F');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(11);
        pdf.setTextColor(20, 83, 45);
        pdf.text('SARTHI - Railway Board Dashboard', marginX + 5, 10);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.setTextColor(75, 107, 75);
        pdf.text(filterDetails, marginX + 5, 14.5);
        pdf.setFontSize(7.5);
        pdf.setTextColor(100, 116, 139);
        pdf.text(`Generated: ${dateFormatted}`, pageWidth - marginX, 10, { align: 'right' });
        pdf.setDrawColor(34, 197, 94);
        pdf.setLineWidth(0.4);
        pdf.line(marginX, 16.5, pageWidth - marginX, 16.5);

        const footerY = pageHeight - 5;
        pdf.setDrawColor(226, 232, 240);
        pdf.setLineWidth(0.3);
        pdf.line(marginX, pageHeight - 8, pageWidth - marginX, pageHeight - 8);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(6.5);
        pdf.setTextColor(100, 116, 139);
        pdf.text('Confidential - For Official Use Only | System for Automated Review, Tracking & Holistic Inspection (SARTHI)', marginX, footerY);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.5);
        pdf.setTextColor(55, 65, 81);
        pdf.text(`Page ${pageNo} of ${pageCount}`, pageWidth - marginX, footerY, { align: 'right' });
    };

    const topY = p1HeaderSpace + 1;
    const widthScale = usableWidth / canvas.width; // mm per canvas px when the capture fills the page width

    if (canvas.height * widthScale <= usableHeight) {
        // Fits on one page: same as before, centred
        const scaleFactor = Math.min(widthScale, usableHeight / canvas.height);
        const finalWidth = canvas.width * scaleFactor;
        const finalHeight = canvas.height * scaleFactor;
        drawFrame(1, 1);
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.96), 'JPEG',
            marginX + (usableWidth - finalWidth) / 2, topY + (usableHeight - finalHeight) / 2,
            finalWidth, finalHeight, undefined, 'FAST');
    } else {
        // Long screens (e.g. call lists): full page width, continued over as many pages as needed
        const slicePx = Math.floor(usableHeight / widthScale);
        const pageCount = Math.ceil(canvas.height / slicePx);
        const slice = document.createElement('canvas');
        slice.width = canvas.width;
        const ctx = slice.getContext('2d');
        for (let i = 0; i < pageCount; i++) {
            const y = i * slicePx;
            const h = Math.min(slicePx, canvas.height - y);
            slice.height = h;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, slice.width, h);
            ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
            if (i > 0) pdf.addPage();
            drawFrame(i + 1, pageCount);
            pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', marginX, topY,
                usableWidth, h * widthScale, undefined, 'FAST');
        }
    }

    // Filename generation
    const sanitizedTab = tabLabel.replace(/[^a-zA-Z0-9]/g, '_');
    const todayStr = new Date().toISOString().split('T')[0];
    const fileName = customFileName || `RailwayBoard_${product}_${sanitizedTab}_${todayStr}.pdf`;

    pdf.save(fileName);
    return fileName;
}
