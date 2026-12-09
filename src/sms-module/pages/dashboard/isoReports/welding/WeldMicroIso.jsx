import React, { useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useReactToPrint } from "react-to-print";
import { Button, message } from "antd";
import { apiCall } from "../../../../utils/CommonFunctions";
import IsoNameLine from "../IsoNameLine";
import SearchFilter from "../sms/SearchFilter";
import WeldIsoHeader from "./WeldIsoHeader";

/** ISO F/CR-BSP/7.5/20/06 – Micro examination of welded joints (as the printed RITES format). */
const WeldMicroIso = () => {
  const [formData, setFormData] = useState({});
  const { token } = useSelector((state) => state.auth);

  const repRef = useRef();
  const handlePrint = useReactToPrint({ contentRef: repRef, documentTitle: "welding_micro_iso" });

  const onFinish = async (filter) => {
    try {
      const { data } = await apiCall("POST", "/iso/getWeldMicroDtls", token, filter);
      if (data?.responseData) {
        setFormData({ ...data.responseData, jointNumber: filter.jointNo });
      } else {
        message.warning("No micro data found for the specified joint number.");
        setFormData({ jointNumber: filter.jointNo });
      }
    } catch (error) {
      message.error(`Failed to fetch micro data: ${error.response?.data?.message || error.message}`);
    }
  };

  const v = (x) => (x === null || x === undefined ? "" : x);
  const microRemark = formData.isMicroFree === undefined || formData.isMicroFree === null ? "" : formData.isMicroFree ? "YES" : "NO";
  const rows = [
    ["01", <>तिथि, माहऔरवर्ष <span className="b">/Date, Month and Year</span></>, formData.date],
    ["02", <>जोड़ (जॉइंट)संख्या <span className="b">/Joint No.</span></>, formData.jointNumber],
    ["03", <>रेल सेक्शन <span className="b">/Rail Section &amp; UTS</span></>, formData.railSection],
    ["04", <>परीक्षण की तिथि/ <span className="b">Date of Testing</span></>, formData.date],
    ["05", <>ग्रेन के आकार के साथ 100 एक्सआवर्धन मेग्निफिकेशन(पर माइक्रोस्ट्रक्चर पर टिप्पणी<br /><span className="b">Remarks on Microstructure at 100X magnification with grain size</span></>, microRemark],
    ["06", <>हस्ताक्षर <span className="b">/Signature</span></>, ""],
  ];

  return (
    <>
      <SearchFilter showOrganisation showJn onFinish={onFinish} />
      <div className="vi-iso-scroll">
        <div className="vi-iso iso-portrait" ref={repRef}>
          <WeldIsoHeader
            hinTitle="वेल्ड किए गए जोड़ों की माइक्रो परीक्षण के लिए प्रारूप"
            engTitle="FORMAT FOR MICRO EXAMINATION OF WELDED JOINTS"
            formatNo="F/CR-BSP/7.5/20/06"
            issueNo="01"
            revNo="0"
          />

          <table className="vi-iso-grid" style={{ marginTop: 12 }}>
            <colgroup>
              <col style={{ width: "7%" }} /><col style={{ width: "33%" }} /><col style={{ width: "21%" }} /><col style={{ width: "21%" }} /><col style={{ width: "18%" }} />
            </colgroup>
            <thead>
              <tr><th colSpan={5}>वेल्डेड जोड़ों (जॉइंट) का माइक्रो परीक्षण /MICRO EXAMINATION OF WELDED JOINTS</th></tr>
              <tr>
                <th>क्र.सं/<br />S.No.</th>
                <th>विवरण /Description</th>
                <th colSpan={2}>Observation /पर्यवेक्षण</th>
                <th>Remarks /टिप्पणियां</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([no, label, value]) => (
                <tr key={no}>
                  <td className="b">{no}</td>
                  <td className="left">{label}</td>
                  <td colSpan={2} className="left">{v(value)}</td>
                  <td className="left">{no === "05" ? v(formData.remark) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <IsoNameLine name={formData?.ieName} />
        </div>
      </div>
      <Button onClick={handlePrint} className="my-8 w-full mx-auto bg-darkBlueHover text-white">Print</Button>
    </>
  );
};

export default WeldMicroIso;
