/* eslint-disable */
import React, { useState } from "react";
import { useSelector } from "react-redux";
import { Button, DatePicker, Select, message } from "antd";
import { CloseCircleOutlined, FileExcelOutlined, FilePdfOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import TableComponent from "../../../components/DKG_Table";
import SubHeader from "../../../components/DKG_SubHeader";
import Btn from "../../../components/DKG_Btn";
import QuickAccess from "../../../components/DKG_QuickAccess";
import { ORGANISATION_LIST } from "../../../utils/railMillDutyRules";
import { fetchQctMonthlyRecord } from "../../../services/qctRecordService";
import { exportQctExcel, exportQctPdf } from "./qctRecordExport";

/** Cells hold one line per sample ("heat-strand : value") */
const lines = (v) => (v ? <span style={{ whiteSpace: "pre-line" }}>{v}</span> : "-");

const columns = [
  { title: "S.No.", key: "sNo", render: (_, __, i) => i + 1 },
  { title: "Sample Month & Year", dataIndex: "sampleMonth", key: "sampleMonth" },
  { title: "Manufacturer", dataIndex: "manufacturer", key: "manufacturer", render: (v) => v || "-" },
  { title: "IE", dataIndex: "ieName", key: "ieName", render: (v) => v || "-" },
  { title: "Mill", dataIndex: "mill", key: "mill" },
  { title: "Rail Grade", dataIndex: "railGrade", key: "railGrade" },
  { title: "Rail Section", dataIndex: "railSection", key: "railSection" },
  { title: "QCT - Residual Stress", dataIndex: "residualStress", key: "residualStress", render: lines },
  { title: "QCT - Fracture Toughness", dataIndex: "fractureToughness", key: "fractureToughness", render: lines },
  { title: "QCT - Fatigue", dataIndex: "fatigue", key: "fatigue", render: lines },
  { title: "QCT - FCGR", dataIndex: "fcgr", key: "fcgr", render: lines },
  { title: "QCT - Centreline Hardness", dataIndex: "centrelineHardness", key: "centrelineHardness", render: lines },
  { title: "Test Results", dataIndex: "testResults", key: "testResults", render: lines },
];

/** Same columns for Excel / PDF */
const exportColumns = columns.map((c) => ({
  label: c.title,
  value: (r, i) => (c.key === "sNo" ? i + 1 : r[c.dataIndex] || "-"),
}));

const QctRecord1 = () => {
  const { token } = useSelector((state) => state.auth);
  const [from, setFrom] = useState(null);
  const [to, setTo] = useState(null);
  const [plant, setPlant] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const doExport = async (kind) => {
    const range = `${from.format("DD-MM-YYYY")} to ${to.format("DD-MM-YYYY")}`;
    const fileName = `QCT_Record_${range.replace(/ /g, "_")}`;
    setExporting(true);
    try {
      if (kind === "xlsx") await exportQctExcel(rows, exportColumns, fileName);
      else await exportQctPdf(rows, exportColumns, fileName, `${range}${plant ? ` · ${plant}` : ""}`);
    } catch (error) {
      message.error("Export failed");
    } finally {
      setExporting(false);
    }
  };

  const search = async () => {
    if (!from || !to) {
      message.error("Select From and To dates");
      return;
    }
    if (to.isBefore(from, "day")) {
      message.error("To date is before From date");
      return;
    }
    setLoading(true);
    try {
      setRows(await fetchQctMonthlyRecord(token, {
        startDate: from.format("DD/MM/YYYY"),
        endDate: to.format("DD/MM/YYYY"),
        organisation: plant,
      }));
    } catch (error) {
      message.error(error?.message || "Could not load QCT record");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setFrom(null);
    setTo(null);
    setPlant(null);
    setRows([]);
  };

  return (
    <div className="flex flex-col gap-4 md:gap-2 bg-white p-4 w-full min-h-screen">
      <QuickAccess />
      <SubHeader title="QCT Record" link="/sms/record/qct" />

      <div className="mt-4 border border-darkBlueHover p-2 py-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2 items-center p-2 pt-0">
          <DatePicker value={from} onChange={setFrom} format="DD/MM/YYYY" placeholder="From date" className="w-full" disabledDate={(d) => d && d.isAfter(dayjs(), "day")} />
          <DatePicker value={to} onChange={setTo} format="DD/MM/YYYY" placeholder="To date" className="w-full" disabledDate={(d) => d && d.isAfter(dayjs(), "day")} />
          <Select
            allowClear
            showSearch
            placeholder="Manufacturer (all)"
            value={plant}
            onChange={(v) => setPlant(v || null)}
            options={ORGANISATION_LIST.map((o) => ({ value: o.key, label: o.value }))}
            className="w-full"
          />
          <Btn onClick={search} className="w-full" disabled={loading}>Search</Btn>
          <Button className="flex gap-2 items-center justify-center border-darkBlue text-darkBlue" onClick={reset}>
            <CloseCircleOutlined />
            <span>Reset</span>
          </Button>
        </div>

        <div className="flex flex-wrap justify-end gap-2 px-2">
          <Button icon={<FileExcelOutlined />} disabled={!rows.length || exporting} onClick={() => doExport("xlsx")}>Excel</Button>
          <Button icon={<FilePdfOutlined />} disabled={!rows.length || exporting} onClick={() => doExport("pdf")}>PDF</Button>
        </div>

        <TableComponent dataSource={rows} columns={columns} loading={loading} hideExport />
      </div>
    </div>
  );
};

export default QctRecord1;
