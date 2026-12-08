import React, { useEffect, useMemo, useState } from 'react';
import ProductionKpis from './ProductionKpis';
import ReportToolbar from './ReportToolbar';
import StatusTable from './StatusTable';
import Pager from './Pager';
import ReportFilters from './ReportFilters';
import useProductionSummary from './useProductionSummary';
import { formatDate, sortRows, summaryColumns } from './productionStatusFormat';
import { exportExcel, exportPdf } from './productionStatusExport';

/** Summary per plant x product type x zonal railway; clicking a row opens that plant's detail for the same type / railway. */
export default function PlantSummaryView({ product, productLabel, range, onRange, filters, onFilters, onOpenPlant, notify }) {
  const { data, loading, error, reload } = useProductionSummary(product, range.from, range.to, filters);
  const [sort, setSort] = useState({ key: 'plantName', dir: 'asc' });
  const [exporting, setExporting] = useState('');
  // Drawing No. column only when drawing nos. are picked in the filter (the full list per plant is too long)
  const drawingPicked = [].concat(filters?.drawingNo || []).filter(Boolean).length > 0;
  const columns = useMemo(
    () => summaryColumns(product).filter((c) => c.key !== 'drawingNo' || drawingPicked),
    [product, drawingPicked]
  );
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);

  const plants = useMemo(() => sortRows(data?.plants || [], sort), [data, sort]);
  const pageRows = plants.slice(page * size, (page + 1) * size);
  useEffect(() => { setPage(0); }, [data, sort, size]);
  const toggleSort = (key) => setSort((prev) => ({ key, dir: prev.key === key && prev.dir === 'asc' ? 'desc' : 'asc' }));

  const handleExport = async (kind) => {
    setExporting(kind);
    try {
      const title = `${productLabel} Production Status – ${formatDate(range.from)} to ${formatDate(range.to)}`;
      const args = { title, fileName: `${product}_Production_Status_${range.from}_${range.to}`,
        columns, rows: plants, totalRow: data?.total };
      await (kind === 'excel' ? exportExcel(args) : exportPdf(args));
      notify('Report downloaded');
    } catch (e) {
      notify(e?.message || 'Export failed', 'error');
    } finally {
      setExporting('');
    }
  };

  return (
    <>
      <ReportToolbar from={range.from} to={range.to} onRange={onRange} exporting={exporting}
        canExport={plants.length > 0} onExport={handleExport}>
        <ReportFilters product={product} filters={filters} onChange={onFilters} options={data?.options} />
      </ReportToolbar>
      <ProductionKpis kpis={data?.total} loading={loading} />
      <StatusTable
        columns={columns}
        rows={pageRows}
        rowKey={(r) => `${r.plantKey}|${r.productType}|${r.drawingNo}|${r.railway}`}
        loading={loading}
        error={error}
        onRetry={reload}
        emptyText="No production or Final IC for these filters. Try a wider date range or clear a filter."
        sort={sort}
        onSort={toggleSort}
        onRowClick={onOpenPlant}
        totalRow={data?.total}
        startIndex={page * size}
      />
      <Pager page={page} size={size} total={plants.length} unit="plants" onPage={setPage} onSize={setSize} />
    </>
  );
}
