import React, { useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useReactToPrint } from "react-to-print";
import { Button, message } from "antd";
import SearchFilter from "../sms/SearchFilter";
import { apiCall } from "../../../../utils/CommonFunctions";
import IsoNameLine from "../IsoNameLine";
import { ieNamesOf } from "../isoNames";
import WeldIsoHeader from "./WeldIsoHeader";

/** ISO F/CR-BSP/7.5/20/02 – Ultrasonic testing of welded joints (landscape, as the printed RITES format). */
const MIN_ROWS = 15;
const v = (x) => (x === null || x === undefined ? "" : x);

const WeldTestingIso = () => {
  const { token } = useSelector((state) => state.auth);
  const [report, setReport] = useState({ date: "", shift: "", railGrade: "", railSection: "", dtlList: [] });

  const repRef = useRef();
  const handlePrint = useReactToPrint({
    contentRef: repRef,
    documentTitle: "welding_ultrasonic_testing",
    pageStyle: "@page { size: A4 landscape; margin: 0; }",
  });

  const onFinish = async (filter) => {
    try {
      const { data } = await apiCall("POST", "/iso/getWeldJointTestDtls", token, filter);
      const list = data?.responseData || [];
      if (!list.length) message.warning("No joint testing data found for the specified criteria.");
      setReport({ date: filter.date, shift: filter.shift, railGrade: filter.railGrade, railSection: filter.railSection, dtlList: list });
    } catch (error) {
      message.error(`Failed to fetch joint testing data: ${error.response?.data?.message || error.message}`);
    }
  };

  const rows = report.dtlList;

  return (
    <>
      <SearchFilter showOrganisation showDate showShift showRailGrade showRailSection onFinish={onFinish} />
      <div className="vi-iso-scroll">
        <div className="vi-iso" ref={repRef}>
          <WeldIsoHeader
            hinTitle="वेल्ड किए गए जोड़ों के अल्ट्रासोनिक परीक्षण के लिए प्रारूप"
            engTitle="FORMAT FOR ULTRASONIC TESTING OF WELDED JOINTS"
            formatNo="F/CR-BSP/7.5/20/02"
          />
          <div className="vi-iso-fmt">FORMAT NO. F/CR-BSP/7.5/20/02</div>

          <table className="vi-iso-grid">
            <colgroup>
              <col style={{ width: "5%" }} /><col style={{ width: "13%" }} /><col style={{ width: "13%" }} /><col style={{ width: "11%" }} />
              <col style={{ width: "8%" }} /><col style={{ width: "20%" }} /><col style={{ width: "8%" }} /><col style={{ width: "22%" }} />
            </colgroup>
            <thead>
              <tr><th colSpan={8} className="b">वेल्ड किए गए जोड़ों के अल्ट्रासोनिक परीक्षण ULTRASONIC TESTING OF WELDED JOINTS</th></tr>
              <tr>
                <th colSpan={4} className="left" style={{ fontWeight: 400 }}>दिनांक और पारी <span className="b">/Date &amp; Shift :</span> {[report.date, report.shift].filter(Boolean).join(" / ")}</th>
                <th colSpan={4} className="left" style={{ fontWeight: 400 }}>रेल सेक्शन और ग्रेड <span className="b">/Rail Section &amp; Grade</span> {[report.railSection, report.railGrade].filter(Boolean).join(" / ")}</th>
              </tr>
              <tr>
                <th colSpan={4} className="left">USFD Machine Sr.No. :</th>
                <th colSpan={2} className="left">Probe Used (Head) :<br /><br />Calibration Setting (Head) :</th>
                <th colSpan={2} className="left">Probe Used ( Web &amp; Foot):<br /><br />Calibration Setting (Web&amp; Foot) :</th>
              </tr>
              <tr>
                <th>S.No.</th>
                <th>Joint No.</th>
                <th>Name of Operator (Welding Machine)</th>
                <th>Name of Operator (USFD Machine)</th>
                <th>Result of Testing</th>
                <th className="left">If Defective, details of flaw defective zone/flaw peak pattern: Head/Web/ Foot Probe Trace.</th>
                <th>Remarks</th>
                <th>Signature</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.jointNumber || i}>
                  <td>{i + 1}</td>
                  <td>{v(r.jointNumber)}</td>
                  <td>{v(r.weldOperator)}</td>
                  <td>{v(r.usfdOperator)}</td>
                  <td>{v(r.result)}</td>
                  <td className="left">{v(r.remark)}</td>
                  <td>{v(r.panelRemark)}</td>
                  <td>{v(r.signature)}</td>
                </tr>
              ))}
              {Array.from({ length: Math.max(0, MIN_ROWS - rows.length) }).map((_, i) => (
                <tr key={`blank-${i}`} className="blank">
                  {Array.from({ length: 8 }).map((__, c) => <td key={c} />)}
                </tr>
              ))}
            </tbody>
          </table>
          <IsoNameLine name={ieNamesOf(report?.dtlList)} />
        </div>
      </div>
      <Button onClick={handlePrint} className="my-8 w-full mx-auto bg-darkBlueHover text-white">Print</Button>
    </>
  );
};

export default WeldTestingIso;
