/* eslint-disable */
import React, { useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { Button, DatePicker, Radio, Select, Table, message } from 'antd'
import { CloseCircleOutlined, FileExcelOutlined, FilePdfOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import Btn from '../../../components/DKG_Btn'
import SubHeader from '../../../components/DKG_SubHeader'
import QuickAccess from '../../../components/DKG_QuickAccess'
import { fetchWeldingTestSampleReport } from '../../../services/weldingTestSampleService'
import { exportReportExcel, exportReportPdf } from './reportExport'

const dash = (v) => (v === null || v === undefined || v === '' ? '-' : v)
const toDay = (d) => (d ? dayjs(d, 'DD/MM/YYYY') : null)

/** Client-side filters: field → label; options come from the loaded rows */
const FILTERS = [
  { field: 'mill', label: 'Mill' },
  { field: 'inspectionWorkspot', label: 'Inspection Workspot' },
  { field: 'weldingMachineNumber', label: 'Welding Machine No.' },
  { field: 'railSection', label: 'Rail Section' },
  { field: 'railGrade', label: 'Rail Grade' },
  { field: 'railLength', label: 'Rail Length used for Welding' },
  { field: 'manufacturer', label: 'Manufacturer' },
]

/** Rail lengths of the joint, e.g. "13 / 13" → each counts for the rail length filter */
const railLengths = (r) => [r.railLength1, r.railLength2].filter((v) => v !== null && v !== undefined).map(String)

/** Leaf columns in display order (table + exports); `group` = upper header */
const leafColumns = (dayWise) => [
  { key: 'markingDate', label: 'Date', value: (r) => r.markingDate },
  ...(dayWise ? [] : [{ key: 'markingShift', label: 'Shift', value: (r) => r.markingShift }]),
  { key: 'ieName', label: 'IE', value: (r) => r.ieName },
  { key: 'manufacturer', label: 'Manufacturer', value: (r) => r.manufacturer },
  { key: 'mill', label: 'Mill', value: (r) => r.mill },
  { key: 'railSection', label: 'Rail Section', value: (r) => r.railSection },
  { key: 'railGrade', label: 'Rail Grade', value: (r) => r.railGrade },
  { key: 'inspectionWorkspot', label: 'Inspection Workspot', value: (r) => r.inspectionWorkspot },
  { key: 'weldingMachineNumber', label: 'Welding Machine Number', value: (r) => r.weldingMachineNumber },
  { key: 'railLength', label: 'Rail Length used for Welding', value: (r) => railLengths(r).join(' / ') },

  { group: 'TLT', key: 'tltJointNo', label: 'TLT Joint No', value: (r) => r.tltJointNo },
  { group: 'TLT', key: 'tltMarkingDateShift', label: dayWise ? 'Marking Date' : 'Marking Date & Shift', value: (r) => (dayWise ? (r.tltJointNo ? r.markingDate : null) : r.tltMarkingDateShift) },
  { group: 'TLT', key: 'tltTestingStatus', label: 'Testing Status', value: (r) => r.tltTestingStatus },
  { group: 'TLT', key: 'tltLoadDeflection', label: 'Load Applied (T) / Deflection (mm)', value: (r) => r.tltLoadDeflection },
  { group: 'TLT', key: 'tltRemark', label: 'Remark', value: (r) => r.tltRemark },

  { group: 'HARDNESS', key: 'hardnessJointNo', label: 'Hardness Joint No', value: (r) => r.hardnessJointNo },
  { group: 'HARDNESS', key: 'hardnessMarkingDate', label: 'Marking Date', value: (r) => r.hardnessMarkingDate },
  { group: 'HARDNESS', key: 'hardnessTestingStatus', label: 'Testing Status', value: (r) => r.hardnessTestingStatus },
  { group: 'HARDNESS', key: 'hardnessDeviation', label: 'Deviation (20 HB max) Left / Right', value: (r) => r.hardnessDeviation },
  { group: 'HARDNESS', key: 'hardnessRemark', label: 'Remark', value: (r) => r.hardnessRemark },

  { group: 'MACRO / MICRO', key: 'macroMicroJointNo', label: 'Macro / Micro Joint No', value: (r) => (r.macroMicroJointNo ? `${r.macroMicroJointNo} (${r.testType})` : null) },
  { group: 'MACRO / MICRO', key: 'macroMicroMarkingDate', label: 'Marking Date', value: (r) => r.macroMicroMarkingDate },
  { group: 'MACRO / MICRO', key: 'macroMicroTestingStatus', label: 'Testing Status', value: (r) => r.macroMicroTestingStatus },
  { group: 'MACRO / MICRO', key: 'macroMicroHazFullRailFoot', label: 'HAZ Full Rail of the Foot (mm)', value: (r) => r.macroMicroHazFullRailFoot },
  { group: 'MACRO / MICRO', key: 'macroMicroHazOneSideFoot', label: 'HAZ One Side of the Foot (mm)', value: (r) => r.macroMicroHazOneSideFoot },
  { group: 'MACRO / MICRO', key: 'microResult', label: 'Micro', value: (r) => r.microResult },
  { group: 'MACRO / MICRO', key: 'macroMicroRemark', label: 'Remark', value: (r) => r.macroMicroRemark },

  { group: 'Total No. of Joints Since Last Marking', key: 'jointsSinceTltHardness', label: 'TLT / HRD', value: (r) => r.jointsSinceTltHardness },
  { group: 'Total No. of Joints Since Last Marking', key: 'jointsSinceMacro', label: 'Macro', value: (r) => r.jointsSinceMacro },
]

/** antd columns with grouped headers built from the leaf list */
const toTableColumns = (leaves) => {
  const out = []
  leaves.forEach((c) => {
    const col = { title: c.label, key: c.key, render: (_, r) => dash(c.value(r)) }
    if (!c.group) return out.push(col)
    const last = out[out.length - 1]
    if (last && last.title === c.group && last.children) last.children.push(col)
    else out.push({ title: c.group, key: `g-${c.group}`, children: [col] })
  })
  return out
}

const WeldingTestSampleReport = () => {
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
  const columns = useMemo(() => toTableColumns(leaves), [leaves])

  const options = useMemo(() => {
    const o = {}
    FILTERS.forEach(({ field }) => {
      const values = field === 'railLength' ? rows.flatMap(railLengths) : rows.map((r) => r[field])
      o[field] = [...new Set(values.filter((v) => v !== null && v !== undefined && v !== ''))].sort()
    })
    return o
  }, [rows])

  const shown = useMemo(() => {
    const kept = rows.filter((r) => FILTERS.every(({ field }) => {
      const want = filters[field]
      if (!want || !want.length) return true
      return field === 'railLength' ? railLengths(r).some((v) => want.includes(v)) : want.includes(r[field])
    }))
    if (!dayWise) return kept
    // Day wise: same rows grouped by date (date order, then mill / line / joint as returned)
    return [...kept].sort((a, b) => (toDay(a.markingDate)?.valueOf() || 0) - (toDay(b.markingDate)?.valueOf() || 0))
  }, [rows, filters, dayWise])

  const search = async () => {
    if (!from || !to) return message.error('Select From and To dates')
    if (to.isBefore(from, 'day')) return message.error('To date is before From date')
    setLoading(true)
    try {
      setRows(await fetchWeldingTestSampleReport(token, { startDate: from.format('DD/MM/YYYY'), endDate: to.format('DD/MM/YYYY') }))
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
    const fileName = `Weld_Joint_Periodic_Test_${range.replace(/ /g, '_')}`
    const cols = leaves.map((c) => ({ label: c.group ? `${c.group} - ${c.label}` : c.label, value: (r) => dash(c.value(r)) }))
    setExporting(true)
    try {
      if (kind === 'xlsx') await exportReportExcel(shown, cols, fileName, 'Weld Joint Periodic Test')
      else await exportReportPdf(shown, cols, fileName, 'Weld Joint Periodic Test', `${range} · ${dayWise ? 'Day wise' : 'Shift wise'}`)
    } catch (error) {
      message.error('Export failed')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 md:gap-2 bg-white p-4 w-full min-h-screen">
      <QuickAccess />
      <SubHeader title="Weld Joint Periodic Test" link="/sms/record/welding" />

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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 p-2">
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

        <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-2">
          <span className="text-sm text-gray-600">{shown.length} of {rows.length} test samples</span>
          <div className="flex gap-2">
            <Button icon={<FileExcelOutlined />} disabled={!shown.length || exporting} onClick={() => doExport('xlsx')}>Excel</Button>
            <Button icon={<FilePdfOutlined />} disabled={!shown.length || exporting} onClick={() => doExport('pdf')}>PDF</Button>
          </div>
        </div>

        <Table
          dataSource={shown}
          columns={columns}
          loading={loading}
          rowKey={(r, i) => `${r.testType}|${r.tltJointNo || r.hardnessJointNo || r.macroMicroJointNo}|${r.markingDate}|${i}`}
          scroll={{ x: 'max-content' }}
          pagination={{ pageSize: 20, showSizeChanger: true, pageSizeOptions: ['20', '50', '100'] }}
          bordered
          size="small"
        />
      </div>
    </div>
  )
}

export default WeldingTestSampleReport
