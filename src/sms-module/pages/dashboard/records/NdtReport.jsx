import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Button, DatePicker, Empty, Segmented, Select, Skeleton, Table, message } from 'antd';
import { FileExcelOutlined, FilePdfOutlined, SearchOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import SubHeader from '../../../components/DKG_SubHeader';
import { fetchNdtReport } from '../../../services/ndtReportService';
import { leafColumns } from './ndtReport/ndtReportColumns';
import { exportNdtExcel, exportNdtPdf } from './ndtReport/ndtReportExport';
import './ndtReport/NdtReport.css';

const DATE_FMT = 'DD/MM/YYYY';
const EMPTY_OPTIONS = { ndtStations: [], railSections: [], railGrades: [], railLengths: [] };

/** Antd columns with a two-row header for grouped columns (Body Straightness, AI Analysis). */
const toTableColumns = (leaves) => {
  const out = [];
  leaves.forEach((c) => {
    const col = {
      title: c.label, key: c.key, align: c.numeric ? 'right' : 'left', width: c.numeric ? 96 : 120,
      render: (_, r) => c.value(r),
      ...(c.numeric ? { sorter: (a, b) => (a[c.key] ?? -1) - (b[c.key] ?? -1) } : {}),
      ...(c.key === 'date' ? { fixed: 'left', sorter: (a, b) => String(a.date).localeCompare(String(b.date)) } : {}),
    };
    const parent = c.group && out.find((g) => g.title === c.group && g.children);
    if (parent) parent.children.push(col);
    else if (c.group) out.push({ title: c.group, key: c.group, children: [col] });
    else out.push(col);
  });
  return out;
};

const NdtReport = () => {
  const { token } = useSelector((state) => state.auth);
  const [view, setView] = useState('SHIFT');
  const [range, setRange] = useState([dayjs().startOf('month'), dayjs()]);
  const [filters, setFilters] = useState({ ndtStations: [], railSections: [], railGrades: [], railLengths: [] });
  const [options, setOptions] = useState(EMPTY_OPTIONS);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    if (!range?.[0] || !range?.[1]) {
      message.error('Select From and To dates');
      return;
    }
    setLoading(true);
    try {
      const res = await fetchNdtReport(token, {
        startDate: range[0].format(DATE_FMT), endDate: range[1].format(DATE_FMT), view, ...filters,
      });
      setRows(res.rows || []);
      setOptions({
        ndtStations: res.ndtStations || [], railSections: res.railSections || [],
        railGrades: res.railGrades || [], railLengths: res.railLengths || [],
      });
    } catch {
      message.error('Could not load NDT report');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [token, range, view, filters]);

  useEffect(() => { load(); }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  const leaves = useMemo(() => leafColumns(view), [view]);
  const columns = useMemo(() => toTableColumns(leaves), [leaves]);

  const totals = useMemo(() => rows.reduce((t, r) => ({
    tested: t.tested + (r.railsTested || 0),
    suspected: t.suspected + (r.utMarkedSuspected || 0),
    rejected: t.rejected + (r.utRejected || 0),
    ect: t.ect + (r.ectSuspected || 0),
  }), { tested: 0, suspected: 0, rejected: 0, ect: 0 }), [rows]);

  const fileName = `NDT_Report_${view === 'DAY' ? 'Daywise' : 'Shiftwise'}_${range[0]?.format('DDMMYYYY')}_${range[1]?.format('DDMMYYYY')}`;
  const doExport = async (kind) => {
    setExporting(true);
    try {
      if (kind === 'xlsx') await exportNdtExcel(rows, leaves, fileName);
      else await exportNdtPdf(rows, leaves, fileName,
        `${view === 'DAY' ? 'Day wise' : 'Shift wise'} · ${range[0].format(DATE_FMT)} to ${range[1].format(DATE_FMT)}`);
      message.success('Report downloaded');
    } catch {
      message.error('Export failed');
    } finally {
      setExporting(false);
    }
  };

  const setFilter = (key) => (value) => setFilters((f) => ({ ...f, [key]: value }));
  const multi = (key, list, suffix = '') => (
    <Select
      mode="multiple" allowClear showSearch maxTagCount="responsive" placeholder="All"
      value={filters[key]} onChange={setFilter(key)} listHeight={240} className="ndt-select"
      options={list.map((v) => ({ value: v, label: `${v}${suffix}` }))}
    />
  );

  return (
    <div className="container ndt-report">
      <SubHeader title="NDT Report" link="/sms" />

      <div className="ndt-filters">
        <div className="ndt-field ndt-field-wide">
          <label>Date range</label>
          <DatePicker.RangePicker value={range} onChange={setRange} format={DATE_FMT} allowClear={false}
            disabledDate={(d) => d.isAfter(dayjs(), 'day')} />
        </div>
        <div className="ndt-field"><label>NDT station</label>{multi('ndtStations', options.ndtStations)}</div>
        <div className="ndt-field"><label>Rail section</label>{multi('railSections', options.railSections)}</div>
        <div className="ndt-field"><label>Rail grade</label>{multi('railGrades', options.railGrades)}</div>
        <div className="ndt-field"><label>Std. length</label>{multi('railLengths', options.railLengths, ' m')}</div>
        <div className="ndt-field ndt-actions">
          <Button type="primary" icon={<SearchOutlined />} onClick={load} loading={loading}>Search</Button>
        </div>
      </div>

      <div className="ndt-toolbar">
        <Segmented value={view} onChange={setView} disabled={loading}
          options={[{ label: 'Shift wise', value: 'SHIFT' }, { label: 'Day wise', value: 'DAY' }]} />
        <div className="ndt-export">
          <Button icon={<FileExcelOutlined />} disabled={!rows.length || exporting} onClick={() => doExport('xlsx')}>Excel</Button>
          <Button icon={<FilePdfOutlined />} disabled={!rows.length || exporting} onClick={() => doExport('pdf')}>PDF</Button>
        </div>
      </div>

      <div className="ndt-kpis">
        {[
          ['Rails tested on-line', totals.tested],
          ['Marked suspected (UTNP)', totals.suspected],
          ['Rejected (UTR)', totals.rejected],
          ['ECT suspected', totals.ect],
        ].map(([label, value]) => (
          <div className="ndt-kpi" key={label}>
            <span>{label}</span>
            <strong>{loading ? <Skeleton.Input active size="small" /> : value.toLocaleString('en-IN')}</strong>
          </div>
        ))}
      </div>

      <div className="ndt-table">
        {loading ? <Skeleton active paragraph={{ rows: 8 }} /> : (
          <Table
            rowKey={(r) => `${r.date}|${r.shift || ''}|${r.ndtStation}`}
            columns={columns} dataSource={rows} bordered size="small"
            scroll={{ x: 'max-content' }}
            pagination={{ pageSize: 20, showSizeChanger: true, pageSizeOptions: [20, 50, 100], showTotal: (t) => `${t} rows` }}
            locale={{ emptyText: <Empty description="No NDT data for the selected filters" /> }}
          />
        )}
      </div>
    </div>
  );
};

export default NdtReport;
