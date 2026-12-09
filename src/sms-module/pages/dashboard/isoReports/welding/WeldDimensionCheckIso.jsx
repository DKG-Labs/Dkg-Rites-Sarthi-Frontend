/* eslint-disable */
import { Button, Table, message } from 'antd';
import React, { useRef, useState } from 'react'
import WeldIsoHeader from './WeldIsoHeader';
import SearchFilter from '../sms/SearchFilter';
import { apiCall } from '../../../../utils/CommonFunctions';
import IsoNameLine from '../IsoNameLine';
import { ieNamesOf } from '../isoNames';
import { useSelector } from 'react-redux';
import { useReactToPrint } from 'react-to-print';

const WeldDimensionCheckIso = () => {
    const columns = [
        {
          title: "क्र.सं.\nS.No.",
          dataIndex: "sNo",
          key: "sNo",
          render: (_, __, index) => index+1
        },
        {
          title: "जॉइंट सं.\nJoint No.",
          dataIndex: "jointNumber",
          key: "jointNumber",
        },
        {
          title: "1 मीटर स्ट्रेट एज / 1m Straight Edge",
          children: [
            {
              title: "Lateral",
              children: [
                {
                  title: "LH",
                  dataIndex: "LH",
                  key: "LH",
                  render: (_, r) => r.LH ?? r.lh ?? "", // backend sends "lh"
                },
                {
                  title: "RH",
                  dataIndex: "oneMeterRH",
                  key: "oneMeterRH",
                },
              ],
            },
            {
              title: "Vertical (Top)",
              dataIndex: "oneMeterVertical",
              key: "oneMeterVertical",
            },
          ],
        },
        {
          title: "10 सेमी स्ट्रेट एज / 10 cm Straight Edge",
          children: [
            {
              title: "Lateral",
              children: [
                {
                  title: "LH",
                  dataIndex: "tenCmLH",
                  key: "tenCmLH",
                },
                {
                  title: "RH",
                  dataIndex: "tenCmRH",
                  key: "tenCmRH",
                },
              ],
            },
            {
              title: "Vertical (Top)",
              dataIndex: "tenCmVertical",
              key: "tenCmVertical",
            },
          ],
        },
        {
          title: "विजुअल\nVisual",
          dataIndex: "visual",
          key: "visual",
        },
        {
          title: "अंकन\nMarking",
          dataIndex: "marking",
          key: "marking",
        },
        {
          title: "टिप्पणियां\nRemarks",
          dataIndex: "remark",
          key: "remark",
        },
        {
          title: "हस्ताक्षर\nSignature",
          dataIndex: "signature",
          key: "signature",
        },
      ];

      const [formData, setFormData] = useState({
        date: "",
        shift: "",
        railGrade: "",
        railSection: "",
        dtlList: []
      })

      const {token} = useSelector(state => state.auth)

      const onFinish = async (formData) => {
        try{
            const {data} = await apiCall("POST", "/iso/getWeldDimCheckDtls", token, formData)
            console.log("WeldDimensionCheckIso API Response:", data);
            if (data?.responseData && data.responseData.length > 0) {
                setFormData({
                    date: formData.date,
                    shift: formData.shift,
                    railGrade: formData.railGrade,
                    railSection: formData.railSection,
                    dtlList: data.responseData
                })
            } else {
                message.warning("No dimension check data found for the specified criteria.");
                setFormData({
                    date: formData.date,
                    shift: formData.shift,
                    railGrade: formData.railGrade,
                    railSection: formData.railSection,
                    dtlList: []
                })
            }
        }
        catch(error){
            console.error("WeldDimensionCheckIso API Error:", error);
            message.error(`Failed to fetch dimension check data: ${error.response?.data?.message || error.message}`);
        }

    }
const repRef = useRef();
    const handlePrint = useReactToPrint({
        contentRef: repRef,   // react-to-print v3
        documentTitle: "weld_dimensional_check", // Set custom filename
    });
  return (
    <>
    <SearchFilter showOrganisation showDate showShift showRailGrade showRailSection onFinish={onFinish} />
    <div className='vi-iso-scroll'>
    <div className='vi-iso' ref={repRef}>
        <WeldIsoHeader
            hinTitle="वेल्ड किए गए जोड़ों की आयामी जांच के लिए प्रारूप (समापन के बाद)"
            engTitle="FORMAT FOR DIMENSIONAL CHECK OF WELDED JOINTS (AFTER FINISHING)"
            formatNo="F/CR-BSP/7.5/20/01"
        />
        <table className="vi-iso-grid" style={{ marginTop: 10 }}>
          <tbody>
            <tr>
              <td colSpan={2} style={{ textAlign: 'center' }}>
                <span className="b">वेल्ड किए गए जोड़ों की आयामी जांच (फ़िनिशिंग के बाद) (मशीन द्वारा वेल्ड किया गया: स्टेशनरी/मोबाइल)</span><br />
                <span className="b">DIMENSIONAL CHECK OF WELDED JOINTS (AFTER FINISHING)</span>(M/c Welded : Stationary/Mobile)
              </td>
            </tr>
            <tr>
              <td className="left">दिनांक और पारी/ <span className="b">Date &amp; Shift:</span> {[formData.date, formData.shift].filter(Boolean).join(' / ')}</td>
              <td className="left">रेल सेक्शन और ग्रेड / <span className="b">Rail Section &amp; Grade:</span> {[formData.railSection, formData.railGrade].filter(Boolean).join(' / ')}</td>
            </tr>
          </tbody>
        </table>
        {/* plain ruled table: data rows, then blank rows up to 18 like the printed form */}
        <table className="vi-iso-grid">
          <colgroup>
            <col style={{ width: "5%" }} /><col style={{ width: "13%" }} />
            <col style={{ width: "7%" }} /><col style={{ width: "6%" }} /><col style={{ width: "7%" }} />
            <col style={{ width: "7%" }} /><col style={{ width: "6%" }} /><col style={{ width: "7%" }} />
            <col style={{ width: "6%" }} /><col style={{ width: "7%" }} /><col style={{ width: "10%" }} /><col style={{ width: "19%" }} />
          </colgroup>
          <thead>
            <tr>
              <th rowSpan={3}>क्र.सं.<br />S.No.</th>
              <th rowSpan={3}>जॉइंट सं.<br />Joint No.</th>
              <th colSpan={3}>1 मीटर स्ट्रेट एज /1m Straight Edge</th>
              <th colSpan={3}>10 सेमी स्ट्रेट एज /10 cm Straight Edge</th>
              <th rowSpan={3}>विजुअल<br />Visual</th>
              <th rowSpan={3}>अंकन<br />Marking</th>
              <th rowSpan={3}>टिप्पणियां<br />Remarks</th>
              <th rowSpan={3}>हस्ताक्षर<br />Signature</th>
            </tr>
            <tr>
              <th colSpan={2}>Lateral</th><th rowSpan={2}>Vertical<br />(Top)</th>
              <th colSpan={2}>Lateral</th><th rowSpan={2}>Vertical<br />(Top)</th>
            </tr>
            <tr><th>LH</th><th>RH</th><th>LH</th><th>RH</th></tr>
          </thead>
          <tbody>
            {(formData.dtlList || []).map((r, i) => (
              <tr key={r.jointNumber || i}>
                <td>{i + 1}</td>
                <td>{r.jointNumber ?? ""}</td>
                <td>{r.LH ?? r.lh ?? ""}</td>
                <td>{r.oneMeterRH ?? ""}</td>
                <td>{r.oneMeterVertical ?? ""}</td>
                <td>{r.tenCmLH ?? ""}</td>
                <td>{r.tenCmRH ?? ""}</td>
                <td>{r.tenCmVertical ?? ""}</td>
                <td>{r.visual ?? ""}</td>
                <td>{r.marking ?? ""}</td>
                <td>{r.remark ?? ""}</td>
                <td>{r.signature ?? ""}</td>
              </tr>
            ))}
            {Array.from({ length: Math.max(0, 18 - (formData.dtlList || []).length) }).map((_, i) => (
              <tr key={`blank-${i}`} className="blank">
                {Array.from({ length: 12 }).map((__, c) => <td key={c} />)}
              </tr>
            ))}
          </tbody>
        </table>
        <IsoNameLine name={ieNamesOf(formData?.dtlList)} />
    </div>
    </div>
     <Button
            onClick={handlePrint}
            className="my-8 w-full mx-auto bg-darkBlueHover text-white"
          >Print</Button>
    </>
  )
}

export default WeldDimensionCheckIso
