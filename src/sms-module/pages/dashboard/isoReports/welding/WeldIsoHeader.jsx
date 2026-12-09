import React from "react";
import { ReactComponent as Logo } from "../../../../assets/images/logo.svg";
import "../vi/ViOnlineInspection.css";

/**
 * Header of the RITES welding ISO formats (F/CR-BSP/7.5/20/xx, Issue No. 01):
 * logo | शीर्षक / TITLE / Clause | ISO 9001:2015, issue, APPROVED  DIVISIONAL HEAD
 * FORMAT NO. | PAGE NO. 1 OF 1 | REV NO. NIL | EFFECTIVE DATE
 */
const WeldIsoHeader = ({ hinTitle, engTitle, formatNo, issueNo = "01", revNo = "NIL" }) => (
  <table className="vi-iso-head">
    <tbody>
      <tr>
        <td className="vi-iso-logo">
          <Logo height={34} width={110} />
          <div>गुणवत्ता आश्वासन प्रभाग</div>
          <div className="b">QUALITY ASSURANCE DIVISION</div>
        </td>
        <td className="vi-iso-title">
          <div className="b">शीर्षक : {hinTitle}</div>
          <div className="b">TITLE : {engTitle}</div>
          <div>Clause No. 8.5 of ISO:9001:2015</div>
        </td>
        <td className="vi-iso-iso">
          <div className="b">ISO 9001:2015</div>
          <div className="b">ISSUE NO. {issueNo}</div>
          <div className="vi-iso-approved"><span className="b">APPROVED</span><span className="b">DIVISIONAL HEAD</span></div>
        </td>
      </tr>
      <tr className="vi-iso-meta">
        <td><span className="b">FORMAT NO. {formatNo}</span></td>
        <td><span className="b">PAGE NO. 1 OF 1</span><span className="b">REV NO. {revNo}</span></td>
        <td><span className="b">EFFECTIVE DATE</span></td>
      </tr>
    </tbody>
  </table>
);

export default WeldIsoHeader;
