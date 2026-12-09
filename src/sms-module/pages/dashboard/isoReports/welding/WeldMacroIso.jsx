import React, { useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useReactToPrint } from "react-to-print";
import { Button, message } from "antd";
import { apiCall } from "../../../../utils/CommonFunctions";
import IsoNameLine from "../IsoNameLine";
import SearchFilter from "../sms/SearchFilter";
import WeldIsoHeader from "./WeldIsoHeader";

/** ISO F/CR-BSP/7.5/20/05 – Macro examination of welded joints (as the printed RITES format). */
const WeldMacroIso = () => {
  const [formData, setFormData] = useState({});
  const { token } = useSelector((state) => state.auth);

  const repRef = useRef();
  const handlePrint = useReactToPrint({ contentRef: repRef, documentTitle: "welding_macro_iso" });

  const onFinish = async (filter) => {
    try {
      const { data } = await apiCall("POST", "/iso/getWeldMacroDtls", token, filter);
      if (data?.responseData) {
        setFormData({ ...data.responseData, jointNumber: filter.jointNo });
      } else {
        message.warning("No macro data found for the specified joint number.");
        setFormData({ jointNumber: filter.jointNo });
      }
    } catch (error) {
      message.error(`Failed to fetch macro data: ${error.response?.data?.message || error.message}`);
    }
  };

  const v = (x) => (x === null || x === undefined ? "" : x);
  const one = (no, label, value) => (
    <tr>
      <td className="b">{no}</td>
      <td colSpan={2} className="left">{label}</td>
      <td colSpan={2} className="left">{v(value)}</td>
      <td></td>
    </tr>
  );

  return (
    <>
      <SearchFilter showOrganisation showJn onFinish={onFinish} />
      <div className="vi-iso-scroll">
        <div className="vi-iso iso-portrait" ref={repRef}>
          <WeldIsoHeader
            hinTitle="वेल्ड किए गए जोड़ों की मैक्रो परीक्षण के लिए प्रारूप"
            engTitle="FORMAT FOR MACRO EXAMINATION OF WELDED JOINTS"
            formatNo="F/CR-BSP/7.5/20/05"
            issueNo="02"
            revNo="00"
          />

          <table className="vi-iso-grid" style={{ marginTop: 12 }}>
            <colgroup>
              <col style={{ width: "7%" }} /><col style={{ width: "24%" }} /><col style={{ width: "17%" }} />
              <col style={{ width: "17%" }} /><col style={{ width: "17%" }} /><col style={{ width: "18%" }} />
            </colgroup>
            <thead>
              <tr><th colSpan={6}>वेल्डेड जोड़ों (जॉइंट) का मैक्रो परीक्षण / MACRO EXAMINATION OF WELDED JOINTS</th></tr>
              <tr>
                <th>S.No./<br />क्र.सं.</th>
                <th colSpan={2}>Description/विवरण</th>
                <th colSpan={2}>Observation /पर्यवेक्षण</th>
                <th>Remarks /टिप्पणियां</th>
              </tr>
            </thead>
            <tbody>
              {one("01", <>तिथि, माह और वर्ष <span className="b">/Date, Month and Year</span></>, formData.date)}
              {one("02", <>जोड़ (जॉइंट)संख्या <span className="b">/Joint No.</span></>, formData.jointNumber)}
              {one("03", <>रेल सेक्शन और यू.टी.एस./ <span className="b">Rail Section &amp; UTS</span></>, formData.railSection)}
              {one("04", <>मशीन जिस पर वेल्ड किया गया /Machine on which Welded</>, formData.machineNumber)}
              <tr>
                <td rowSpan={5} className="b">05</td>
                <td rowSpan={3} className="left">हीट अफेक्टेड ज़ोन की सीमा (मि.मी.)<br /><span className="b">Extent of Heat Affected Zone (mm)/</span></td>
                <td className="left">हेड <span className="b">/Head</span></td>
                <td>{v(formData.headL)}</td><td>{v(formData.headR)}</td><td></td>
              </tr>
              <tr><td className="left">वेब <span className="b">/Web</span></td><td>{v(formData.webL)}</td><td>{v(formData.webR)}</td><td></td></tr>
              <tr><td className="left">फुट <span className="b">/Foot</span></td><td>{v(formData.footL)}</td><td>{v(formData.footR)}</td><td></td></tr>
              <tr>
                <td rowSpan={2} className="left">फुट के दोनों तरफ हीट अफेक्टेड ज़ोन की सीमा (मि.मी.)<br /><span className="b">Extent of Heat Affected Zone along both sides of foot (mm)/</span></td>
                <td className="left">साइड-1<span className="b">/ Side 1</span></td><td></td><td></td><td></td>
              </tr>
              <tr><td className="left">साइड-2<span className="b">/ Side 2</span></td><td></td><td></td><td></td></tr>
              {one("06", <>विसुअल परीक्षण का परिणाम (इससे मुक्त :क्रैक, फ्यूजनकीकमीयाकोईइन्क्लुशन)<br />Result of Visual Examination ( Free from : Crack, lack of Fusion or any Inclusion)/</>, "")}
              {one("07", <>टिप्पणियां <span className="b">/ Remarks</span></>, formData.remark)}
              {one("08", <>हस्ताक्षर <span className="b">/Signature</span></>, "")}
            </tbody>
          </table>
          <IsoNameLine name={formData?.ieName} />
        </div>
      </div>
      <Button onClick={handlePrint} className="my-8 w-full mx-auto bg-darkBlueHover text-white">Print</Button>
    </>
  );
};

export default WeldMacroIso;
