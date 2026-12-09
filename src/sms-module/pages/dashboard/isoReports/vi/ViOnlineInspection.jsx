import { Button } from "antd";
import React, { useRef, useState } from "react";
import { useReactToPrint } from "react-to-print";
import { useSelector } from "react-redux";
import SearchFilter from "../sms/SearchFilter";
import { apiCall } from "../../../../utils/CommonFunctions";
import { ieNamesOf } from "../isoNames";
import { ReactComponent as Logo } from "../../../../assets/images/logo.svg";
import "./ViOnlineInspection.css";

/*
 * ISO format F/CR/BSP/7.5/16/02 – Online Inspection of Long Rails (landscape, as the printed RITES format).
 * Plain table so every column fits one landscape page on screen and in print.
 */
const MIN_BLANK_ROWS = 15;
const v = (x) => (x === null || x === undefined ? "" : x);

const ViOnlineInspection = () => {
  const { token } = useSelector((state) => state.auth);
  const [report, setReport] = useState({ date: "", shift: "", railGrade: "", railSection: "", dtlList: [] });

  const repRef = useRef();
  const handlePrint = useReactToPrint({
    contentRef: repRef,
    documentTitle: "vi_online_inspection",
    pageStyle: "@page { size: A4 landscape; margin: 0; }",
  });

  const onFinish = async (filter) => {
    try {
      const { data } = await apiCall("POST", "/iso/getViOnlineInspDtls", token, filter);
      setReport({
        date: filter.date, shift: filter.shift, railGrade: filter.railGrade, railSection: filter.railSection,
        dtlList: data?.responseData || [],
      });
    } catch (error) {}
  };

  const rows = report.dtlList;
  const blanks = Math.max(0, MIN_BLANK_ROWS - rows.length);
  const dateShift = [report.date, report.shift].filter(Boolean).join(" / ");
  const sectionGrade = [report.railSection, report.railGrade].filter(Boolean).join(" / ");
  const length = rows[0]?.stdOffLength ?? "";
  // IE(s) who filled the VI duty of the shift → Name of Inspecting Engineers (1–4)
  const ies = ieNamesOf(rows).split(", ").filter(Boolean);

  return (
    <>
      <SearchFilter showOrganisation showDate showShift showRailGrade showRailSection onFinish={onFinish} />

      <div className="vi-iso-scroll">
        <div className="vi-iso" ref={repRef}>
          <table className="vi-iso-head">
            <tbody>
              <tr>
                <td className="vi-iso-logo">
                  <Logo height={34} width={110} />
                  <div>गुणवत्ता आश्वासन प्रभाग</div>
                  <div className="b">QUALITY ASSURANCE DIVISION</div>
                </td>
                <td className="vi-iso-title">
                  <div className="b">शीर्षक: लंबी रेलों के ऑनलाइन निरीक्षण के लिए प्रारूप</div>
                  <div className="b">TITLE : FORMAT FOR ONLINE INSPECTION OF LONG RAILS</div>
                  <div>Clause No. 8.5 of ISO:9001:2015</div>
                </td>
                <td className="vi-iso-iso">
                  <div className="b">ISO 9001:2015</div>
                  <div className="b">(ISSUE NO. 02)</div>
                  <div className="vi-iso-approved"><span className="b">APPROVED</span><span className="b">DIVISIONAL HEAD</span></div>
                </td>
              </tr>
              <tr className="vi-iso-meta">
                <td><span className="b">FORMAT NO. F/CR/BSP/7.5/16/02</span></td>
                <td><span className="b">PAGE NO. 1 OF 1</span><span className="b">PAGE REV NO. 00</span></td>
                <td><span className="b">EFFECTIVE DATE:</span></td>
              </tr>
            </tbody>
          </table>

          <table className="vi-iso-grid">
            <colgroup>
              <col style={{ width: "3%" }} /><col style={{ width: "6%" }} /><col style={{ width: "5%" }} /><col style={{ width: "9%" }} />
              <col style={{ width: "3%" }} /><col style={{ width: "3%" }} /><col style={{ width: "3%" }} />
              <col style={{ width: "9%" }} /><col style={{ width: "4.5%" }} />
              <col style={{ width: "3.5%" }} /><col style={{ width: "3.5%" }} /><col style={{ width: "3.5%" }} />
              <col style={{ width: "5.5%" }} /><col style={{ width: "5%" }} /><col style={{ width: "5%" }} /><col style={{ width: "5.5%" }} />
              <col style={{ width: "6.5%" }} /><col style={{ width: "7%" }} />
            </colgroup>
            <thead>
              <tr className="vi-iso-sub">
                <th colSpan={4} className="left">दिनांक और पारी<br />DATE &amp; SHIFT : <span className="val">{dateShift}</span></th>
                <th colSpan={8}>लंबी रेल का ऑनलाइन निरीक्षण<br />ONLINE INSPECTION OF LONG RAILS</th>
                <th colSpan={4} className="left">सेक्शन / ग्रेड<br />Section/Grade: <span className="val">{sectionGrade}</span></th>
                <th colSpan={2} className="left">लंबाई<br />Length: <span className="val">{length}</span></th>
              </tr>
              <tr>
                <th rowSpan={2}>क्र.सं<br />S. No.</th>
                <th rowSpan={2}>हीट नंबर<br />HEAT No.</th>
                <th rowSpan={2}>हीट की स्थिति<br />HEAT STATUS</th>
                <th rowSpan={2}>रेल आईडी नं.<br />RAIL ID NO.</th>
                <th rowSpan={2} className="vert"><span>STRAIGHTNESS<br />सीधा पन</span></th>
                <th rowSpan={2} className="vert"><span>ON LINE ECT<br />ऑनलाइन ईसीटी</span></th>
                <th rowSpan={2} className="vert"><span>ON LINE UT<br />ऑनलाइन यू.टी.</span></th>
                <th colSpan={2}>गेजिंग GAUGING</th>
                <th colSpan={3}>सतह निरीक्षण<br />Surface Inspection</th>
                <th rowSpan={2}>प्रस्तावित लंबाई (मीटर)<br />Offered Length (Meters)</th>
                <th colSpan={2}>स्वीकृत लंबाई (मीटर)<br />Accepted Length (Meters)</th>
                <th rowSpan={2}>अस्वीकृत लंबाई (मीटर)<br />Rejected Length (Meters)</th>
                <th rowSpan={2}>दोष विश्लेषण<br />Defect Analysis</th>
                <th rowSpan={2}>टिप्पणियां<br />REMARKS</th>
              </tr>
              <tr>
                <th className="small">(Ht/Head/Web/ Flange/Asym/ Crown/ Foot flatness/Fish/Toe thickness)</th>
                <th>(US/ DS/OS)</th>
                <th>Head</th>
                <th>Web</th>
                <th>Foot</th>
                <th>Class A</th>
                <th>A + 0.1</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.railId || i}>
                  <td>{i + 1}</td>
                  <td>{v(r.heatNumber)}</td>
                  <td>{v(r.heatStatus)}</td>
                  <td>{v(r.railId)}</td>
                  <td>{r.gaugingEndStraightness === undefined || r.gaugingEndStraightness === null ? "" : r.gaugingEndStraightness ? "YES" : "NO"}</td>
                  <td>{v(r.ect)}</td>
                  <td>{v(r.utFeedback)}</td>
                  <td>{v(r.combined)}</td>
                  <td>{v(r.defectPresent)}</td>
                  <td>{v(r.head)}</td>
                  <td>{v(r.web)}</td>
                  <td>{v(r.foot)}</td>
                  <td>{v(r.actualOfferedLength)}</td>
                  <td>{v(r.acceptanceClassA)}</td>
                  <td>{v(r.acceptanceClassAPlus)}</td>
                  <td>{v(r.rejectedLengthDetails)}</td>
                  <td>{v(r.defectAnalysis)}</td>
                  <td>{v(r.remarks)}</td>
                </tr>
              ))}
              {Array.from({ length: blanks }).map((_, i) => (
                <tr key={`blank-${i}`} className="blank">
                  {Array.from({ length: 18 }).map((__, c) => <td key={c} />)}
                </tr>
              ))}
            </tbody>
          </table>

          <div className="vi-iso-foot">
            <div>
              <div className="b">निरीक्षण अभियंताओं के नाम/Name of Inspecting Engineers</div>
              <div className="vi-iso-names">
                <span>1. {ies[0] || ""}</span><span>3. {ies[2] || ""}</span>
                <span>2. {ies[1] || ""}</span><span>4. {ies.slice(3).join(", ")}</span>
              </div>
            </div>
            <div className="vi-iso-sign">
              <div className="b">निरीक्षण अभियंता के हस्ताक्षर</div>
              <div className="b">Signature of Inspecting Engineer</div>
            </div>
          </div>
        </div>
      </div>

      <Button onClick={handlePrint} className="my-8 w-full mx-auto bg-darkBlueHover text-white">
        Print
      </Button>
    </>
  );
};

export default ViOnlineInspection;
