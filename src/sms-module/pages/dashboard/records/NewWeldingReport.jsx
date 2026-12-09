/* eslint-disable */
import React, { useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { Button, DatePicker, Pagination, Select, Table, message } from 'antd'
import { CloseCircleOutlined, FileExcelOutlined, FilePdfOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import Btn from '../../../components/DKG_Btn'
import SubHeader from '../../../components/DKG_SubHeader'
import QuickAccess from '../../../components/DKG_QuickAccess'
import { fetchWeldingInspectionReport } from '../../../services/weldingInspectionReportService'
import { exportReportExcel, exportReportPdf } from './reportExport'

const dash = (v) => (v === null || v === undefined || v === '' ? '-' : v)

/** Welding machine is the joint number's suffix, e.g. 03421124BSP1 → BSP1 */
const machineOf = (r) => (String(r.jointNo || '').match(/(BSP\d+)$/i)?.[1] || '').toUpperCase() || null
const railLengths = (r) => [r.weldingRailLength1, r.weldingRailLength2].filter((v) => v !== null && v !== undefined).map(String)
const panelKey = (r) => `${r.date}|${r.shift}|${r.panelId}`

const FILTERS = [
  { field: 'inspectionWorkspot', label: 'Inspection Workspot', get: (r) => [r.inspectionWorkspot] },
  { field: 'machine', label: 'Welding Machine No.', get: (r) => [machineOf(r)] },
  { field: 'railSection', label: 'Rail Section', get: (r) => [r.railSection] },
  { field: 'railGrade', label: 'Rail Grade', get: (r) => [r.railGrade] },
  { field: 'railLength', label: 'Rail Length used for Welding', get: railLengths },
  { field: 'manufacturer', label: 'Manufacturer', get: (r) => [r.manufacturer] },
]

/** Columns as in the sheet; `panel` columns are shown once per panel (merged over its joints) */
const LEAVES = [
  { key: 'dateShift', label: 'Date & Shift', panel: true, value: (r) => `${dash(r.date)} & ${dash(r.shift)}` },
  { key: 'ieName', label: 'IE', panel: true, value: (r) => r.ieName },
  { key: 'manufacturer', label: 'Manufacturer', panel: true, value: (r) => r.manufacturer },
  { key: 'inspectionWorkspot', label: 'Inspection Workspot', panel: true, value: (r) => r.inspectionWorkspot },
  { key: 'railSection', label: 'Rail Section', panel: true, value: (r) => r.railSection },
  { key: 'railGrade', label: 'Rail Grade', panel: true, value: (r) => r.railGrade },
  { key: 'panelId', label: 'Panel ID', panel: true, value: (r) => r.panelId },
  { key: 'jointNo', label: 'Joint Number', value: (r) => r.jointNo },
  { group: 'Weld Joint Inspection', key: 'weldJointResult', label: 'Result', value: (r) => r.weldJointResult },
  { group: 'Weld Joint Inspection', key: 'weldJointReason', label: 'Reason, if rejected', value: (r) => r.weldJointReason },
  { group: 'Weld Joint Inspection', key: 'weldJointRemark', label: 'Remark', value: (r) => r.weldJointRemark },
  { group: 'Rail IDs used for weld Joint', key: 'railId1', label: 'Rail ID 1', value: (r) => r.railId1 },
  { group: 'Rail IDs used for weld Joint', key: 'railId2', label: 'Rail ID 2', value: (r) => r.railId2 },
  { key: 'panelLength', label: 'Panel Length', panel: true, value: (r) => r.panelLength },
  { key: 'panelDecision', label: 'Panel Decision', panel: true, value: (r) => r.panelDecision },
  { key: 'panelRemark', label: 'Remark', panel: true, value: (r) => r.panelRemark },
]

const PANELS_PER_PAGE = 20

const NewWeldingReport = () => {
  const { token } = useSelector((state) => state.auth)
  const [from, setFrom] = useState(null)
  const [to, setTo] = useState(null)
  const [rows, setRows] = useState([])
  const [filters, setFilters] = useState({})
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)

  const options = useMemo(() => {
    const o = {}
    FILTERS.forEach(({ field, get }) => {
      o[field] = [...new Set(rows.flatMap(get).filter((v) => v !== null && v !== undefined && v !== ''))].sort()
    })
    return o
  }, [rows])

  const shown = useMemo(
    () => rows.filter((r) => FILTERS.every(({ field, get }) => !filters[field]?.length || get(r).some((v) => filters[field].includes(v)))),
    [rows, filters]
  )

  /** Joints grouped per panel (rows arrive ordered by date, shift, panel, joint) */
  const panels = useMemo(() => {
    const map = new Map()
    shown.forEach((r) => {
      const k = panelKey(r)
      if (!map.has(k)) map.set(k, [])
      map.get(k).push(r)
    })
    return [...map.values()]
  }, [shown])

  /** Current page's joints with rowSpan for the merged panel cells */
  const pageRows = useMemo(
    () => panels
      .slice((page - 1) * PANELS_PER_PAGE, page * PANELS_PER_PAGE)
      .flatMap((joints, p) => joints.map((r, i) => ({ ...r, _span: i === 0 ? joints.length : 0, _key: `${p}|${i}|${panelKey(r)}|${r.jointNo}` }))),
    [panels, page]
  )

  const columns = useMemo(() => {
    const out = []
    LEAVES.forEach((c) => {
      const col = {
        title: c.label,
        key: c.key,
        render: (_, r) => dash(c.value(r)),
        ...(c.panel ? { onCell: (r) => ({ rowSpan: r._span }) } : {}),
      }
      if (!c.group) return out.push(col)
      const last = out[out.length - 1]
      if (last && last.title === c.group && last.children) last.children.push(col)
      else out.push({ title: c.group, key: `g-${c.group}`, children: [col] })
    })
    return out
  }, [])

  const search = async () => {
    if (!from || !to) return message.error('Select From and To dates')
    if (to.isBefore(from, 'day')) return message.error('To date is before From date')
    setLoading(true)
    try {
      setRows(await fetchWeldingInspectionReport(token, { startDate: from.format('DD/MM/YYYY'), endDate: to.format('DD/MM/YYYY') }))
      setFilters({})
      setPage(1)
    } catch (error) {
      message.error(error?.message || 'Could not load the report')
    } finally {
      setLoading(false)
    }
  }

  const reset = () => {
    setFrom(null)
    setTo(null)
    setRows([])
    setFilters({})
    setPage(1)
  }

  const doExport = async (kind) => {
    const range = `${from.format('DD-MM-YYYY')} to ${to.format('DD-MM-YYYY')}`
    const fileName = `Welding_Inspection_${range.replace(/ /g, '_')}`
    const cols = LEAVES.map((c) => ({ label: c.group ? `${c.group} - ${c.label}` : c.label, value: (r) => dash(c.value(r)) }))
    setExporting(true)
    try {
      if (kind === 'xlsx') await exportReportExcel(shown, cols, fileName, 'Welding Inspection')
      else await exportReportPdf(shown, cols, fileName, 'Welding Inspection', range)
    } catch (error) {
      message.error('Export failed')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 md:gap-2 bg-white p-4 w-full min-h-screen">
      <QuickAccess />
      <SubHeader title="Welding Inspection" link="/sms/record/welding" />

      <div className="mt-4 border border-darkBlueHover p-2 py-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 items-center p-2 pt-0">
          <DatePicker value={from} onChange={setFrom} format="DD/MM/YYYY" placeholder="From date" className="w-full" disabledDate={(d) => d && d.isAfter(dayjs(), 'day')} />
          <DatePicker value={to} onChange={setTo} format="DD/MM/YYYY" placeholder="To date" className="w-full" disabledDate={(d) => d && d.isAfter(dayjs(), 'day')} />
          <Btn onClick={search} className="w-full" disabled={loading}>Search</Btn>
          <Button className="flex gap-2 items-center justify-center border-darkBlue text-darkBlue" onClick={reset}>
            <CloseCircleOutlined />
            <span>Reset</span>
          </Button>
        </div>

        {rows.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 p-2">
            {FILTERS.map(({ field, label }) => (
              <Select
                key={field}
                mode="multiple"
                allowClear
                showSearch
                maxTagCount="responsive"
                placeholder={`${label} (all)`}
                value={filters[field] || []}
                onChange={(v) => { setFilters((prev) => ({ ...prev, [field]: v })); setPage(1) }}
                options={(options[field] || []).map((v) => ({ value: v, label: v }))}
                className="w-full"
              />
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-2">
          <span className="text-sm text-gray-600">{panels.length} panels · {shown.length} joints</span>
          <div className="flex gap-2">
            <Button icon={<FileExcelOutlined />} disabled={!shown.length || exporting} onClick={() => doExport('xlsx')}>Excel</Button>
            <Button icon={<FilePdfOutlined />} disabled={!shown.length || exporting} onClick={() => doExport('pdf')}>PDF</Button>
          </div>
        </div>

        <Table
          dataSource={pageRows}
          columns={columns}
          loading={loading}
          rowKey="_key"
          scroll={{ x: 'max-content' }}
          pagination={false}
          bordered
          size="small"
        />
        {panels.length > PANELS_PER_PAGE && (
          <div className="flex justify-end p-2">
            <Pagination current={page} pageSize={PANELS_PER_PAGE} total={panels.length} onChange={setPage} showSizeChanger={false} size="small" />
          </div>
        )}
      </div>
    </div>
  )
}

export default NewWeldingReport
