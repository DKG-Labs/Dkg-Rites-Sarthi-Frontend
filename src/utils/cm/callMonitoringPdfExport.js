import { formatDate } from '../helpers';

const formatIstTimestamp = () => {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date());
  } catch {
    return new Date().toLocaleString();
  }
};

const formatDatePair = (primary, secondary) => {
  const first = formatDate(primary);
  if (!secondary) return first;
  const second = formatDate(secondary);
  return second && second !== '-' ? `${first}\n(${second})` : first;
};

const formatDocsSummary = (call) => {
  const parts = [];
  if (call?.docs?.po) parts.push('PO');
  if (call?.docs?.ic) parts.push('IC');
  const annexCount = Number(call?.annexureCount || (call?.docs?.annexure ? 1 : 0));
  if (annexCount > 0) parts.push(`Anx ${annexCount}`);
  return parts.length > 0 ? parts.join(', ') : '-';
};

/**
 * Exports the filtered & sorted Call Monitoring List (SBU Head, CM, RITES Management)
 * to an A4 landscape PDF using dynamically imported jspdf and jspdf-autotable.
 */
export async function exportCallMonitoringListPdf({
  calls = [],
  totalLoadedCount = 0,
  filterLabel = 'All Calls',
  roleLabel = '',
  filterSummary = '',
  isOverdueFn = () => false,
}) {
  if (!Array.isArray(calls) || calls.length === 0) {
    throw new Error('No inspection calls available to export.');
  }

  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 28;

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(22, 101, 52);
  doc.text(`SARTHI - Call Monitoring List (${filterLabel})`, marginX, 30);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const metaLine = [
    `Generated: ${formatIstTimestamp()} IST`,
    roleLabel ? `Role: ${roleLabel}` : null,
    `Records: ${calls.length}${totalLoadedCount ? ` of ${totalLoadedCount}` : ''}`,
  ]
    .filter(Boolean)
    .join('   |   ');
  doc.text(metaLine, marginX, 45);

  let tableStartY = 58;
  if (filterSummary) {
    const wrappedFilter = doc.splitTextToSize(`Filters: ${filterSummary}`, pageWidth - marginX * 2);
    doc.setFontSize(8);
    doc.text(wrappedFilter, marginX, 57);
    tableStartY = 57 + wrappedFilter.length * 10 + 4;
  }

  const head = [[
    'S.No.',
    'Call Number',
    'PO Number',
    'DP Date &\nExt. DP Date',
    'Vendor Name',
    'Desired Insp. &\nCall Date',
    'IE Name',
    'CM Name',
    'Status',
    'Docs',
  ]];

  const body = calls.map((call, idx) => {
    const ieText = call?.ieName
      ? call.ieName.split(',').map((s) => s.trim()).filter(Boolean).join(', ')
      : 'Unassigned';
    const statusText = call?.subStatus
      ? `${call.status || ''}-${call.subStatus}`
      : (call?.status || '-');
    const overdueTag = isOverdueFn(call) ? ' (Overdue)' : '';

    return [
      idx + 1,
      `${call?.callNumber || '-'}${overdueTag}`,
      call?.poNumber || '-',
      formatDatePair(call?.dpDate, call?.extDpDate),
      call?.vendorName || '-',
      formatDatePair(call?.desiredInspectionDate, call?.callDate),
      ieText,
      call?.cmName || '-',
      statusText,
      formatDocsSummary(call),
    ];
  });

  autoTable(doc, {
    startY: tableStartY,
    margin: { left: marginX, right: marginX, bottom: 28 },
    head,
    body,
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 3.5,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.4,
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [240, 253, 244],
      textColor: [22, 101, 52],
      fontStyle: 'bold',
      halign: 'left',
      lineColor: [187, 247, 208],
      lineWidth: 0.6,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 28, halign: 'center' },
      1: { cellWidth: 82, fontStyle: 'bold' },
      2: { cellWidth: 74 },
      3: { cellWidth: 64 },
      4: { cellWidth: 118 },
      5: { cellWidth: 68 },
      6: { cellWidth: 96 },
      7: { cellWidth: 86 },
      8: { cellWidth: 96 },
      9: { cellWidth: 68 },
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const call = calls[data.row.index];
        if (isOverdueFn(call)) {
          data.cell.styles.fillColor = [254, 242, 242];
        }
      }
    },
  });

  const totalPages = doc.internal.getNumberOfPages();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Page ${i} of ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 12,
      { align: 'right' }
    );
  }

  const slug = String(filterLabel || 'all')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const todayIst = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  doc.save(`Call_Monitoring_List_${slug || 'all'}_${todayIst}.pdf`);
}
