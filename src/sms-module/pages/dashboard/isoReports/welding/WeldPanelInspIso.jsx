import React, { useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useReactToPrint } from "react-to-print";
import { Button, message } from "antd";
import SearchFilter from "../sms/SearchFilter";
import { apiCall } from "../../../../utils/CommonFunctions";
import "../vi/ViOnlineInspection.css";

/*
 * Weld Panel – Inspection Report (RITES Ltd. – Central Region, Bhilai), landscape.
 * Filled from data: date, shift, section, joints of the panel(s), latest TLT / Hardness / Macro joint + date,
 * joints since last TLT / Macro. Electrode status, hole Go/No-Go gauges and chamfering are not captured -> hand entry.
 */
const MIN_ROWS = 15;
const v = (x) => (x === null || x === undefined ? "" : x);

const WeldPanelInspIso = () => {
  const { token } = useSelector((state) => state.auth);
  const [filter, setFilter] = useState({ date: "", shift: "", railSection: "" });
  const [rep, setRep] = useState({ joints: [] });

  const repRef = useRef();
  const handlePrint = useReactToPrint({
    contentRef: repRef,
    documentTitle: "weld_panel_inspection",
    pageStyle: "@page { size: A4 landscape; margin: 0; }",
  });

  const onFinish = async (f) => {
    try {
      const { data } = await apiCall("POST", "/iso/getWeldPanelInspIso", token, f);
      const res = data?.responseData || { joints: [] };
      if (!res.joints?.length) message.warning("No welded joints found for the selected date / shift.");
      setFilter({ date: f.date || "", shift: f.shift || "", railSection: f.railSection || "" });
      setRep(res);
    } catch (error) {
      message.error(`Failed to fetch weld panel data: ${error.response?.data?.message || error.message}`);
    }
  };

  const joints = rep.joints || [];
  const gauge = "Go/No-Go Gauges";

  return (
    <>
      <SearchFilter showOrganisation showDate showShift showRailSection onFinish={onFinish} />
      <div className="vi-iso-scroll">
        <div className="vi-iso" ref={repRef}>
          <div className="vi-da-title">
            <div className="b">राइट्स लिमिटेड - मध्य क्षेत्र, भिलाई</div>
            <div className="b">RITES LTD.- CENTRAL REGION, BHILAI</div>
            <div className="b u">Weld Panel- Inspection Report</div>
          </div>

          <table className="vi-iso-grid" style={{ marginTop: 6 }}>
            <colgroup>
              <col style={{ width: "4%" }} /><col style={{ width: "13%" }} />
              <col style={{ width: "8%" }} /><col style={{ width: "9%" }} /><col style={{ width: "9%" }} />
              <col style={{ width: "8%" }} /><col style={{ width: "9%" }} /><col style={{ width: "9%" }} />
              <col style={{ width: "8%" }} /><col style={{ width: "8%" }} /><col style={{ width: "15%" }} />
            </colgroup>
            <thead>
              <tr>
                <th colSpan={2} className="left">Date: <span className="val">{filter.date}</span></th>
                <th colSpan={4} className="left">Shift: <span className="val">{filter.shift}</span></th>
                <th colSpan={5} className="left">Section: <span className="val">{filter.railSection}</span></th>
              </tr>
              <tr>
                <th colSpan={2} rowSpan={3} className="left">Status of Welding electrode</th>
                <th colSpan={9}>Status of TLT / HARDNESS /MACRO (RSM/BSP1/BSP2)</th>
              </tr>
              <tr>
                <th colSpan={3} className="left">TLT/HARDNESS</th>
                <th colSpan={3} className="left">&nbsp;</th>
                <th colSpan={3} className="left">MACRO</th>
              </tr>
              <tr>
                <th colSpan={3} className="left" style={{ fontWeight: 400 }}>
                  TLT JOINT No. : <span className="val">{v(rep.tltJointNo)}</span><br />
                  HARDNESS JOINT No. : <span className="val">{v(rep.hardnessJointNo)}</span>
                </th>
                <th colSpan={3} className="left" style={{ fontWeight: 400 }}>
                  DATE: <span className="val">{v(rep.tltDate)}</span><br />
                  DATE: <span className="val">{v(rep.hardnessDate)}</span>
                </th>
                <th colSpan={3} className="left" style={{ fontWeight: 400 }}>
                  MACRO JOINT NO. : <span className="val">{v(rep.macroJointNo)}</span><br />
                  DATE: <span className="val">{v(rep.macroDate)}</span>
                </th>
              </tr>
              <tr>
                <th colSpan={2} className="left">Satisfactory / Not Satisfactory</th>
                <th colSpan={6} className="left" style={{ fontWeight: 400 }}>No of joint since last TLT: <span className="val">{v(rep.jointsSinceTlt)}</span></th>
                <th colSpan={3} className="left" style={{ fontWeight: 400 }}>No of joint since last Macro: <span className="val">{v(rep.jointsSinceMacro)}</span></th>
              </tr>
              <tr>
                <th rowSpan={3}>Sl. No.</th>
                <th rowSpan={3}>Joint No.of the panel</th>
                <th colSpan={3}>Front end</th>
                <th colSpan={3}>Back end</th>
                <th colSpan={2} rowSpan={2}>Uniform &amp; Smooth Chamfering on both side of Hole</th>
                <th rowSpan={3}>Remarks &amp; Signature</th>
              </tr>
              <tr>
                <th>Hole Dia.</th>
                <th>Hole centre distance from Rail end</th>
                <th>Hole (centre height) from Base of the rail</th>
                <th>Hole Dia.</th>
                <th>Hole centre distance from Rail end</th>
                <th>Hole (centre height) from Base of the rail</th>
              </tr>
              <tr>
                <th className="small">{gauge}</th><th className="small">{gauge}</th><th className="small">{gauge}</th>
                <th className="small">{gauge}</th><th className="small">{gauge}</th><th className="small">{gauge}</th>
                <th>Front end</th><th>Back end</th>
              </tr>
              <tr>
                <th colSpan={2} className="left">Gauge for 60E1 (R260 grade)</th>
                <th colSpan={9}></th>
              </tr>
            </thead>
            <tbody>
              {joints.map((j, i) => (
                <tr key={`${j.panelId}-${j.jointNumber}-${i}`}>
                  <td>{i + 1}</td>
                  <td>{v(j.jointNumber)}</td>
                  {Array.from({ length: 9 }).map((_, c) => <td key={c} />)}
                </tr>
              ))}
              {Array.from({ length: Math.max(0, MIN_ROWS - joints.length) }).map((_, i) => (
                <tr key={`blank-${i}`} className="blank">
                  {Array.from({ length: 11 }).map((__, c) => <td key={c} />)}
                </tr>
              ))}
            </tbody>
          </table>

          <div className="vi-iso-foot">
            <div className="b">SIGN :BSP</div>
            <div className="b">SIGN:RITES IE</div>
            <div>Name: {rep?.ieName || ""}</div>
          </div>
        </div>
      </div>
      <Button onClick={handlePrint} className="my-8 w-full mx-auto bg-darkBlueHover text-white">Print</Button>
    </>
  );
};

export default WeldPanelInspIso;
