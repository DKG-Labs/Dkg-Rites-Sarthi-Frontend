import React, { useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useReactToPrint } from "react-to-print";
import { Button, message } from "antd";
import { apiCall } from "../../../../utils/CommonFunctions";
import SearchFilter from "../sms/SearchFilter";
import WeldIsoHeader from "./WeldIsoHeader";
import IsoNameLine from "../IsoNameLine";

/** ISO F/CR-BSP/7.5/20/04 – Hardness testing of welded joints (as the printed RITES format). */
const WeldingHardnessIso = () => {
  const [formData, setFormData] = useState({});
  const { token } = useSelector((state) => state.auth);

  const repRef = useRef();
  const handlePrint = useReactToPrint({ contentRef: repRef, documentTitle: "weld_hardness_test" });

  const onFinish = async (filter) => {
    try {
      const { data } = await apiCall("POST", "/iso/getWeldHardnessDtls", token, filter);
      if (data?.responseData) {
        setFormData({ ...data.responseData, jointNumber: filter.jointNo });
      } else {
        message.warning("No hardness data found for the specified joint number.");
        setFormData({ jointNumber: filter.jointNo });
      }
    } catch (error) {
      message.error(`Failed to fetch hardness data: ${error.response?.data?.message || error.message}`);
    }
  };

  const v = (x) => (x === null || x === undefined ? "" : x);

  return (
    <>
      <SearchFilter showOrganisation showJn onFinish={onFinish} />
      <div className="vi-iso-scroll">
        <div className="vi-iso iso-portrait" ref={repRef}>
          <WeldIsoHeader
            hinTitle="वेल्ड किए गए जोड़ों के हार्डनेस (कठोरता) परीक्षण के लिए प्रारूप"
            engTitle="FORMAT FOR HARDNESS TESTING OF WELDED JOINTS"
            formatNo="F/CR-BSP/7.5/20/04"
          />
          <div className="vi-iso-fmt">FORMAT NO. F/CR-BSP/7.5/20/04</div>

          <table className="vi-iso-grid">
            <colgroup>
              <col style={{ width: "8%" }} /><col style={{ width: "50%" }} /><col style={{ width: "21%" }} /><col style={{ width: "21%" }} />
            </colgroup>
            <thead>
              <tr><th colSpan={4}>वेल्डेड जोड़ों (जॉइंट) का कठोरता (हार्डनेस) परीक्षण /HARDNESS TEST OF WELDED JOINTS</th></tr>
              <tr>
                <th>S.No./<br />क्र.सं.</th>
                <th>विवरण /Description</th>
                <th colSpan={2}>पर्यवेक्षण /Observation</th>
              </tr>
            </thead>
            <tbody>
              <tr><td className="b">01</td><td className="left">तिथि, माह और वर्ष <span className="b">/Date, Month and Year</span></td><td colSpan={2} className="left">{v(formData.date)}</td></tr>
              <tr><td className="b">02</td><td className="left">जोड़ (जॉइंट)संख्या <span className="b">/Joint No.</span></td><td colSpan={2} className="left">{v(formData.jointNumber)}</td></tr>
              <tr><td className="b">03</td><td className="left">रेल सेक्शनऔर यू.टी.एस.<span className="b">/Rail Section &amp; UTS</span></td><td colSpan={2} className="left">{v(formData.railSection)}</td></tr>
              <tr><td rowSpan={4} className="b">04</td><td className="left">हार्डनेस(बी.एच.एन.) <span className="b">/Hardness (BHN)</span></td><td>बाईं तरफ /Left Side</td><td>दाईं तरफ /Right Side</td></tr>
              <tr><td className="left">पैरेंट रेल<span className="b">/ Parent Rail</span></td><td>{v(formData.parentHardnessL)}</td><td>{v(formData.parentHardnessR)}</td></tr>
              <tr><td className="left">हीटअफेक्टेड ज़ोन <span className="b">/Heat Affected Zone</span></td><td>{v(formData.hazHardnessL)}</td><td>{v(formData.hazHardnessR)}</td></tr>
              <tr><td className="left">डिफ्लेक्शन (विचलन) ( 20एच.बी. अधिकतम)<span className="b">/ Deviation (20 HB Max.)</span></td><td>{v(formData.deviationL)}</td><td>{v(formData.deviationR)}</td></tr>
              <tr><td className="b">05</td><td className="left">टिप्पणियां <span className="b">/Remarks</span></td><td colSpan={2} className="left">{v(formData.remark)}</td></tr>
              <tr><td className="b">06</td><td className="left">ऑपरेटर हस्ताक्षर <span className="b">/Operator Signature</span></td><td colSpan={2}></td></tr>
              <tr><td className="b">07</td><td className="left">हस्ताक्षर <span className="b">/Signature</span></td><td colSpan={2}></td></tr>
              <tr><td colSpan={2} className="left">सारांश (महीने के अंत में )/ <span className="b">SUMMARY (at the end of the Month)</span></td><td></td><td></td></tr>
              <tr><td colSpan={2} className="left">माह के दौरान वेल्ड किए गए जोड़ों की संख्या (रेल सेक्शन वार )<br /><span className="b">No. of Joints Welded during the month (Rail Section Wise)</span></td><td></td><td></td></tr>
              <tr><td colSpan={2} className="left">परीक्षण किए गए जोड़ों की संख्या (रेल सेक्शनऔर यू.टी.एस.-वार)<br /><span className="b">No. of Joints tested ( Rail Section &amp; UTS –wise)</span></td><td></td><td></td></tr>
              <tr><td colSpan={2} className="left">विफल जोड़ों की संख्या (रेल सेक्शनऔर यू.टी.एस.-वार )<br /><span className="b">No. of joints failed (Rail Section &amp; UTS- wise)</span></td><td></td><td></td></tr>
            </tbody>
          </table>
          <IsoNameLine name={formData?.ieName} />
        </div>
      </div>
      <Button onClick={handlePrint} className="my-8 w-full mx-auto bg-darkBlueHover text-white">Print</Button>
    </>
  );
};

export default WeldingHardnessIso;
