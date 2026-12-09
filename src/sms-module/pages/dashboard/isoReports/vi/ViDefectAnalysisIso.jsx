import { Button, Input } from "antd";
import React, { useMemo, useRef, useState } from "react";
import { useReactToPrint } from "react-to-print";
import { useSelector } from "react-redux";
import SearchFilter from "../sms/SearchFilter";
import { apiCall } from "../../../../utils/CommonFunctions";
import { ieNamesOf } from "../isoNames";
import "./ViOnlineInspection.css";

/*
 * Defect Analysis For Long Rail Visual Inspection (RSM/URM) – rejection analysis sheet.
 * Cells = rails with that defect: 52 Kg (IRS52) / 60 Kg (60E1, UIC 60, 60E1A1), 13M (<= 13 m) / long rail.
 */
const LEFT_CODES = ["NMI", "MDF", "MDM", "HS", "LS", "HH", "LH", "NF", "WF", "OHT", "UHT", "TNW", "TKW", "LAP", "GM", "BR", "TF(+)", "TF(-)", "HF(+)", "HF(-)"];
const RIGHT_CODES = ["KK", "WY", "TW", "C-R/C", "NS", "OL", "SL", "BM", "OS", "NHN", "ASY", "BE", "US", "DS", "HNP", "UT", "FBC", "FBCX", "CP"];
const BLOCKS = [
  { section: "52", title: "52 Kg", longLabel: "78 M" },
  { section: "60", title: "60 Kg", longLabel: "65/130M" },
];

const ViDefectAnalysisIso = () => {
  const { token } = useSelector((state) => state.auth);
  const [filter, setFilter] = useState({ date: "", shift: "", mill: "" });
  const [cells, setCells] = useState([]);
  const [round, setRound] = useState("");

  const repRef = useRef();
  const handlePrint = useReactToPrint({
    contentRef: repRef,
    documentTitle: "vi_defect_analysis",
    pageStyle: "@page { size: A4 landscape; margin: 0; }",
  });

  const onFinish = async (f) => {
    try {
      const { data } = await apiCall("POST", "/iso/getViDefectAnalysisIso", token, f);
      setFilter({ date: f.date || "", shift: f.shift || "", mill: f.mill || "" });
      setCells(data?.responseData || []);
    } catch (error) {}
  };

  // "CODE|52|SHORT" -> rails
  const count = useMemo(() => {
    const m = {};
    cells.forEach((c) => { m[`${c.code}|${c.section}|${c.length}`] = c.rails; });
    return (code, section, length) => m[`${code}|${section}|${length}`] || "";
  }, [cells]);

  const rows = Math.max(LEFT_CODES.length, RIGHT_CODES.length);

  return (
    <>
      <SearchFilter showOrganisation showDate showShift showMill onFinish={onFinish} />
      <div className="flex items-center gap-2 my-2 max-w-xs">
        <span className="text-sm whitespace-nowrap">Round</span>
        <Input value={round} onChange={(e) => setRound(e.target.value)} placeholder="Round (printed on the sheet)" />
      </div>

      <div className="vi-iso-scroll">
        <div className="vi-iso vi-da" ref={repRef}>
          <div className="vi-da-title">
            <div className="b u">लंबी रेल दृश्य निरीक्षण (आरएसएम/यूआरएम) के लिए दोष विश्लेषण</div>
            <div className="b u">Defect Analysis For Long Rail Visual Inspection(RSM/URM)</div>
          </div>
          <div className="vi-da-meta b">
            <span>Date: {filter.date}</span>
            <span>Shift: {filter.shift}</span>
            <span>Visual: {filter.mill}</span>
            <span>Round: {round}</span>
          </div>

          <table className="vi-iso-grid vi-da-grid">
            <thead>
              <tr><th colSpan={12}>REJECTION ANALYSIS</th></tr>
              <tr>{BLOCKS.map((b) => <th key={b.section} colSpan={6}>{b.title}</th>)}</tr>
              <tr>
                {BLOCKS.map((b) => (
                  <React.Fragment key={b.section}>
                    <th className="left">REASON</th><th>13M</th><th>{b.longLabel}</th>
                    <th className="left">REASON</th><th>13M</th><th>{b.longLabel}</th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: rows }).map((_, i) => (
                <tr key={i}>
                  {BLOCKS.map((b) => [LEFT_CODES[i], RIGHT_CODES[i]].map((code, side) => (
                    <React.Fragment key={`${b.section}-${side}`}>
                      <td className="left">{code || ""}</td>
                      <td>{code ? count(code, b.section, "SHORT") : ""}</td>
                      <td>{code ? count(code, b.section, "LONG") : ""}</td>
                    </React.Fragment>
                  )))}
                </tr>
              ))}
              <tr className="vi-da-sign">
                <td colSpan={12}>
                  <div><span className="b">Signature:</span></div>
                  <div><span className="b">Name:</span> {ieNamesOf(cells)}</div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <Button onClick={handlePrint} className="my-8 w-full mx-auto bg-darkBlueHover text-white">
        Print
      </Button>
    </>
  );
};

export default ViDefectAnalysisIso;
