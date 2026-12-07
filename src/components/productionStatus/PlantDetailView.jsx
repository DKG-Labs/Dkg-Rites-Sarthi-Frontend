import React, { useCallback, useEffect, useMemo, useState } from 'react';
import SearchSelect from '../railway-board/SearchSelect';
import ProductionKpis from './ProductionKpis';
import ReportToolbar from './ReportToolbar';
import StatusTable from './StatusTable';
import Pager from './Pager';
import ReportFilters from './ReportFilters';
import usePlantDetail from './usePlantDetail';
import { DETAIL_COLUMNS, ENTRY_TYPES, HAS_DRAWING, formatDate, sortRows } from './productionStatusFormat';
import { exportExcel, exportPdf } from './productionStatusExport';
import { getAllPlantRows } from '../../services/productionStatusService';

/** One plant's date-wise production and Final IC rows with filters, search, paging and export. */
export default function PlantDetailView({ product, plant, range, onRange, filters, onFilters, onBack, notify }) {
  const [entryType, setEntryType] = useState('');
  const [search, setSearch] = useState(''); // own search: the summary's plant-name search would empty this table
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);
  const [sort, setSort] = useState({ key: '', dir: 'desc' });
  const [exporting, setExporting] = useState('');

  const { zone, productType, drawingNo } = filters;
  useEffect(() => { setPage(0); }, [entryType, zone, productType, drawingNo, search, range.from, range.to, size]);

  const onFilterChange = useCallback(({ q, ...rest }) => { setSearch(q); onFilters({ ...rest, q: filters.q }); },
    [onFilters, filters.q]);
  const params = { product, plantKey: plant.plantKey, from: range.from, to: range.to, entryType, zone, productType, drawingNo, q: search };
  const { data, loading, error, reload } = usePlantDetail({ ...params, page, size });
  const rows = useMemo(() => sortRows(data?.rows || [], sort), [data, sort]);
  const totalRows = data?.totalRows || 0;
  const columns = HAS_DRAWING[product] ? DETAIL_COLUMNS : DETAIL_COLUMNS.filter((c) => c.key !== 'drawingNo');
  const toggleSort = (key) => setSort((prev) => ({ key, dir: prev.key === key && prev.dir === 'asc' ? 'desc' : 'asc' }));

  const handleExport = async (kind) => {
    setExporting(kind);
    try {
      const all = await getAllPlantRows(params);
      const title = `${plant.plantName} – ${formatDate(range.from)} to ${formatDate(range.to)}`;
      const args = { title, fileName: `${product}_${plant.plantKey}_${range.from}_${range.to}`.replace(/[^\w-]+/g, '_'),
        columns, rows: all };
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
      <div className="ps-detail-head">
        <button type="button" className="ps-btn" onClick={onBack}>← All plants</button>
        <h3 className="ps-plant-name">{plant.plantName}</h3>
      </div>
      <ReportToolbar from={range.from} to={range.to} onRange={onRange} exporting={exporting}
        canExport={totalRows > 0} onExport={handleExport}>
        <div className="ps-field ps-field--select">
          <SearchSelect label="Entry Type" value={entryType} onChange={setEntryType} options={ENTRY_TYPES} placeholder="All" />
        </div>
        <ReportFilters product={product} filters={{ ...filters, q: search }} onChange={onFilterChange}
          options={data?.options} placeholder="PO, IC, drawing no." />
      </ReportToolbar>
      <ProductionKpis kpis={data?.kpis} loading={loading} />
      <StatusTable
        columns={columns}
        rows={rows}
        rowKey={(r, i) => `${r.date}-${r.entryType}-${r.poNo}-${r.productType}-${r.shift || ''}-${r.icNo || ''}-${i}`}
        loading={loading}
        error={error}
        onRetry={reload}
        emptyText="No production or Final IC for these filters."
        sort={sort}
        onSort={toggleSort}
        startIndex={page * size}
      />
      <Pager page={page} size={size} total={totalRows} disabled={loading} onPage={setPage} onSize={setSize} />
    </>
  );
}
