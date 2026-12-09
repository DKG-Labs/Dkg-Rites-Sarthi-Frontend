/* eslint-disable */
import React, { useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { Button, DatePicker, Radio, Select, Table, message } from 'antd'
import { CloseCircleOutlined, FileExcelOutlined, FilePdfOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import Btn from '../../../components/DKG_Btn'
import SubHeader from '../../../components/DKG_SubHeader'
import QuickAccess from '../../../components/DKG_QuickAccess'
import { fetchWeldingSummary } from '../../../services/weldingSummaryService'
import { exportReportExcel, exportReportPdf } from './reportExport'

const dash = (v) => (v === null || v === undefined || v === '' ? '-' : v)

const FILTERS = [
  { field: 'inspectionWorkspot', label: 'Inspection Workspot' },
  { field: 'weldingMachineNumber', label: 'Welding Machine No.' },
  { field: 'railSection', label: 'Rail Section' },
  { field: 'railGrade', label: 'Rail Grade' },
  { field: 'railLength', label: 'Rail Length used for Welding' },
  { field: 'manufacturer', label: 'Manufacturer' },
]

const COUNTS = [
  'numberOfJointsOfferedForInspection', 'dimensionalCheckAccepted', 'dimensionalCheckRejected',
  'utCheckAccepted', 'utCheckRejected', 'numberOfJointsAccepted', 'numberOfJointsRejected',
]

/** Leaf columns in display order (table + exports); `group` = upper header */
const leafColumns = (dayWise) => [
  { key: 'date', label: 'Date', value: (r) => r.date },
  ...(dayWise ? [] : [{ key: 'shift', label: 'Shift', value: (r) => r.shift }]),
  { key: 'ieName', label: 'IE', value: (r) => r.ieName },
  { key: 'manufacturer', label: 'Manufacturer', value: (r) => r.manufacturer },
  { key: 'railSection', label: 'Rail Section', value: (r) => r.railSection },
  { key: 'railGrade', label: 'Rail Grade', value: (r) => r.railGrade },
  { key: 'inspectionWorkspot', label: 'Inspection Workspot', value: (r) => r.inspectionWorkspot },
  { key: 'weldingMachineNumber', label: 'Welding Machine Number', value: (r) => r.weldingMachineNumber },
  { key: 'jointsOffered', label: 'No. of Joints Offered for Inspection', value: (r) => r.numberOfJointsOfferedForInspection, num: true },
  { key: 'panelsOffered', label: 'No. of Panels Offered for Inspection', value: (r) => r.numberOfPanelsOfferedForInspection, num: true },
  { group: 'Result of Dimensional Check', key: 'dimA', label: 'No. of Joints Accepted', value: (r) => r.dimensionalCheckAccepted, num: true },
  { group: 'Result of Dimensional Check', key: 'dimR', label: 'No. of Joints Rejected', value: (r) => r.dimensionalCheckRejected, num: true },
  { group: 'Result of UT Check', key: 'utA', label: 'No. of Joints Accepted', value: (r) => r.utCheckAccepted, num: true },
  { group: 'Result of UT Check', key: 'utR', label: 'No. of Joints Rejected', value: (r) => r.utCheckRejected, num: true },
  { key: 'jointsA', label: 'No. of Joints Accepted', value: (r) => r.numberOfJointsAccepted, num: true },
  { key: 'jointsR', label: 'No. of Joints Rejected', value: (r) => r.numberOfJointsRejected, num: true },
  { key: 'panelsA', label: 'No. of Panels Accepted', value: (r) => r.numberOfPanelsAccepted, num: true },
  { key: 'panelsR', label: 'No. of Panels Rejected', value: (r) => r.numberOfPanelsRejected, num: true },
]

const join = (values) => [...new Set(values.flatMap((v) => (v ? String(v).split(', ') : [])))].join(', ')

/** Sums the backend rows for the chosen view; panels are counted once via their ids */
const aggregate = (rows, dayWise) => {
  const map = new Map()
  rows.forEach((r) => {
    const key = [r.date, dayWise ? '' : r.shift, r.railSection, r.railGrade, r.inspectionWorkspot, r.weldingMachineNumber, r.manufacturer].join('|')
    if (!map.has(key)) map.set(key, { ...r, _key: key, _ies: [], _panels: new Set(), _acc: new Set(), _rej: new Set(), ...Object.fromEntries(COUNTS.map((c) => [c, 0])) })
    const g = map.get(key)
    COUNTS.forEach((c) => { g[c] += r[c] || 0 })
    g._ies.push(r.ieName)
    ;(r.panelIds || []).forEach((p) => g._panels.add(p))
    ;(r.acceptedPanelIds || []).forEach((p) => g._acc.add(p))
    ;(r.rejectedPanelIds || []).forEach((p) => g._rej.add(p))
  })
  return [...map.values()].map((g) => ({
    ...g,
    shift: dayWise ? null : g.shift,
    ieName: join(g._ies),
    numberOfPanelsOfferedForInspection: g._panels.size,
    numberOfPanelsAccepted: g._acc.size,
    numberOfPanelsRejected: g._rej.size,
  }))
}

const WeldingSummaryReport = () => {
  const { token } = useSelector((state) => state.auth)
  const [from, setFrom] = useState(null)
  const [to, setTo] = useState(null)
  const [view, setView] = useState('SHIFT')
  const [rows, setRows] = useState([])
  const [filters, setFilters] = useState({})
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)

  const dayWise = view === 'DAY'
  const leaves = useMemo(() => leafColumns(dayWise), [dayWise])

  const columns = useMemo(() => {
    const out = []
    leaves.forEach((c) => {
      const col = { title: c.label, key: c.key, align: c.num ? 'right' : undefined, render: (_, r) => dash(c.value(r)) }
      if (!c.group) return out.push(col)
      const last = out[out.length - 1]
      if (last && last.title === c.group && last.children) last.children.push(col)
      else out.push({ title: c.group, key: `g-${c.group}`, children: [col] })
    })
    return out
  }, [leaves])

  const options = useMemo(() => {
    const o = {}
    FILTERS.forEach(({ field }) => {
      o[field] = [...new Set(rows.map((r) => r[field]).filter((v) => v !== null && v !== undefined && v !== ''))].sort()
    })
    return o
  }, [rows])

  const shown = useMemo(() => {
    const kept = rows.filter((r) => FILTERS.every(({ field }) => !filters[field]?.length || filters[field].includes(r[field])))
    return aggregate(kept, dayWise)
  }, [rows, filters, dayWise])

  const search = async () => {
    if (!from || !to) return message.error('Select From and To dates')
    if (to.isBefore(from, 'day')) return message.error('To date is before From date')
    setLoading(true)
    try {
      setRows(await fetchWeldingSummary(token, { startDate: from.format('DD/MM/YYYY'), endDate: to.format('DD/MM/YYYY') }))
      setFilters({})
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
    setView('SHIFT')
  }

  const doExport = async (kind) => {
    const range = `${from.format('DD-MM-YYYY')} to ${to.format('DD-MM-YYYY')}`
    const fileName = `Welding_Summary_${range.replace(/ /g, '_')}`
    const cols = leaves.map((c) => ({ label: c.group ? `${c.group} - ${c.label}` : c.label, value: (r) => dash(c.value(r)) }))
    setExporting(true)
    try {
      if (kind === 'xlsx') await exportReportExcel(shown, cols, fileName, 'Welding Summary')
      else await exportReportPdf(shown, cols, fileName, 'Welding Summary', `${range} · ${dayWise ? 'Day wise' : 'Shift wise'}`)
    } catch (error) {
      message.error('Export failed')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 md:gap-2 bg-white p-4 w-full min-h-screen">
      <QuickAccess />
      <SubHeader title="Welding Summary" link="/sms/record/welding" />

      <div className="mt-4 border border-darkBlueHover p-2 py-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2 items-center p-2 pt-0">
          <DatePicker value={from} onChange={setFrom} format="DD/MM/YYYY" placeholder="From date" className="w-full" disabledDate={(d) => d && d.isAfter(dayjs(), 'day')} />
          <DatePicker value={to} onChange={setTo} format="DD/MM/YYYY" placeholder="To date" className="w-full" disabledDate={(d) => d && d.isAfter(dayjs(), 'day')} />
          <Radio.Group value={view} onChange={(e) => setView(e.target.value)} optionType="button" buttonStyle="solid" className="flex">
            <Radio.Button value="SHIFT">Shift wise</Radio.Button>
            <Radio.Button value="DAY">Day wise</Radio.Button>
          </Radio.Group>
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
                onChange={(v) => setFilters((prev) => ({ ...prev, [field]: v }))}
                options={(options[field] || []).map((v) => ({ value: v, label: v }))}
                className="w-full"
              />
            ))}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 px-2 py-2">
          <Button icon={<FileExcelOutlined />} disabled={!shown.length || exporting} onClick={() => doExport('xlsx')}>Excel</Button>
          <Button icon={<FilePdfOutlined />} disabled={!shown.length || exporting} onClick={() => doExport('pdf')}>PDF</Button>
        </div>

        <Table
          dataSource={shown}
          columns={columns}
          loading={loading}
          rowKey="_key"
          scroll={{ x: 'max-content' }}
          pagination={{ pageSize: 20, showSizeChanger: true, pageSizeOptions: ['20', '50', '100'] }}
          bordered
          size="small"
        />
      </div>
    </div>
  )
}

export default WeldingSummaryReport
