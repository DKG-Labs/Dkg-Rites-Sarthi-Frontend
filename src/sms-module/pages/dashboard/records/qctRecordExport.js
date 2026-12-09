import { exportReportExcel, exportReportPdf } from './reportExport';

/** QCT Record exports (shared report export helper). */
export const exportQctExcel = (rows, columns, filename) => exportReportExcel(rows, columns, filename, 'QCT');

export const exportQctPdf = (rows, columns, filename, subtitle) => exportReportPdf(rows, columns, filename, 'QCT Record', subtitle);
