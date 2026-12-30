import React, { useEffect, useState } from 'react';
import { annexureService } from '../../services/annexureService';
import './AnnexureHeader.css';

// Product line in the header: ELASTIC RAIL CLIP MK-III / MK-V / ERC-J from the call when known, else the combined default
const GENERIC_ERC_PRODUCT = 'ELASTIC RAIL CLIP MK-III/MK-V';
const ercTypeOfCall = (call) => {
  if (!call) return '';
  // Type looked up from the call's IC (AnnexurePage) wins over free-text fields that may name several types
  if (/^(MK-III|MK-V|ERC-J)$/.test(call.resolvedErcType || '')) return call.resolvedErcType;
  const text = [call.erc_type, call.ercType, call.type_of_erc, call.typeOfErc, call.product_type, call.productType, call.item_description, call.itemDescription]
    .filter(Boolean).join(' ').toUpperCase();
  // Same names as the ITP's ERC_DRAWING keys: MK-III, MK-V, ERC-J (J type)
  const found = [
    /MK\s*-?\s*(III|3)(?![A-Z0-9])/.test(text) && 'MK-III',
    /MK\s*-?\s*(V|5)(?![A-Z0-9])/.test(text) && 'MK-V',
    /(ERC\s*-?\s*J|(^|[^A-Z])J\s*-?\s*TYPE)(?![A-Z0-9])/.test(text) && 'ERC-J',
  ].filter(Boolean);
  return found.length === 1 ? found[0] : '';
};
const headerProductName = (productName, call) => {
  // Type looked up for this call no (AnnexurePage) is the source of truth for ERC annexures
  if (/^(MK-III|MK-V|ERC-J)$/.test(call?.resolvedErcType || '')) return `ELASTIC RAIL CLIP ${call.resolvedErcType}`;
  const bare = ercTypeOfCall({ product_type: productName });
  if (bare && /^\s*(ERC\s*-?\s*)?(MK\s*-?\s*(III|V|3|5)|J\s*-?\s*TYPE|J)\s*$/i.test(productName || '')) return `ELASTIC RAIL CLIP ${bare}`;
  // A stage label (ERC-Raw Material / Process / Final) names no clip, so it gets the type from the call like the default
  const isStageLabel = /^\s*ERC\s*-?\s*(RAW\s*MATERIAL|PROCESS|FINAL)/i.test(productName || '');
  if (productName && productName !== GENERIC_ERC_PRODUCT && !isStageLabel) return productName;
  const type = ercTypeOfCall(call);
  return type ? `ELASTIC RAIL CLIP ${type}` : GENERIC_ERC_PRODUCT;
};

/**
 * AnnexureHeader - Compact header component matching reference image
 * Displays RITES logo, company info, and document details in a table format
 * Plus title and subtitle sections below header
 *
 * Props:
 * - docNo: Document number (default: "QA/WR/MECH")
 * - issueNo: Issue number
 * - pageNo: Page number (e.g., "14 of 18")
 * - effectiveDate: Effective date
 * - preparedBy: Prepared by (default: "KEM")
 * - checkedBy: Checked by (default: "CSR")
 * - approvedBy: Approved by (default: "GM(I)/WR")
 * - title: Main title (e.g., "Stage Inspection for Raw material")
 * - subtitle: Left subtitle (e.g., "Test Result- Chemical Analysis")
 * - annexureNumber: Annexure number (e.g., "Annexure-I")
 * - annexureCode: Annexure code (e.g., "IRST-31-2025")
 * - additionalInfo: Additional info line (optional, e.g., "Dimensions (in mm)")
 * - note: Note text (optional, e.g., "Note: Tolerance as per specified...")
 */
const AnnexureHeader = ({
  docNo = 'QA/WR/MECH',
  issueNo = '',
  pageNo = '1 of 18',
  effectiveDate = '',
  preparedBy = 'KEM',
  checkedBy = 'CSR',
  approvedBy = 'GM(I)/WR',
  title = '',
  subtitle = '',
  annexureNumber = '',
  annexureCode = '',
  additionalInfo = '',
  note = '',
  selectedCall = null,
  productName = '',
  ercType = '', // from the annexure's own API data (inspection_calls.erc_type): wins over everything
  callNo = '',
  extraInfo = null,
  showPrepared = false, // ITP only: print PREPARED BY / CHECKED BY lines
  productSub = '' // ITP only: stage line under the product name
}) => {
  // ERC type for this call no (cached per call in the service), so the product line names the actual clip
  const [lookedUpType, setLookedUpType] = useState('');
  const suppliedType = /^(MK-III|MK-V|ERC-J)$/.test(ercType || selectedCall?.resolvedErcType || '');
  useEffect(() => {
    if (!selectedCall || suppliedType) return undefined; // type already given by the annexure's own API data
    let alive = true;
    annexureService.getCallErcType(selectedCall).then((t) => { if (alive) setLookedUpType(t || ''); });
    return () => { alive = false; };
  }, [selectedCall?.call_no, suppliedType]); // eslint-disable-line react-hooks/exhaustive-deps
  const callWithType = /^(MK-III|MK-V|ERC-J)$/.test(ercType || '') ? { ...(selectedCall || {}), resolvedErcType: ercType }
    : (lookedUpType && !suppliedType ? { ...selectedCall, resolvedErcType: lookedUpType } : selectedCall);

   return (
     <>
       {/* HEADER TABLE */}
       <table className="annexure-header-table">
         <tbody>
           <tr>
             {/* LEFT: Logo Cell */}
              <td className="header-logo-cell">
                <div className="header-logo-box">
                  <img src="/login-assets/riteslogo.png" alt="RITES" className="header-logo-img" />
                  <div className="header-company-info">
                    <div className="header-hindi-name">राइट्स लिमिटेड</div>
                    <div className="header-hindi-division">(गुणवत्ता आश्वासन प्रभाग)</div>
                    <div className="header-english-info">RITES LTD (QA DIVISION)</div>
                  </div>
                </div>
              </td>
 
             <td className="header-center-cell">
               <div className="header-title">निरीक्षण एवं जाँच योजना INSPECTION & TEST PLAN</div>
               <div className="header-product">{headerProductName(productName, callWithType)}</div>
               {productSub && <div className="header-product header-product-sub">{productSub}</div>}
               
               {/* New Highlighted Info Box (Yellow part from requirement) */}
               {extraInfo && (
                 <div className="header-extra-highlight">
                   {Object.entries(extraInfo).map(([key, value]) => (
                     <div key={key} className="extra-item">
                        <span className="extra-key">{key}:</span>
                        <span className="extra-value">{value}</span>
                     </div>
                   ))}
                 </div>
               )}
             </td>
 
             {/* RIGHT: Document Details Cell */}
             <td className="header-info-cell">
               <div className="header-info-line">DOC. NO: {docNo}</div>
               <div className="header-info-line">ISSUE NO: {issueNo}</div>
               <div className="header-info-line">PAGE NO: {pageNo}</div>
               <div className="header-info-line">EFFECTIVE DATE: {effectiveDate}</div>
               {showPrepared && <div className="header-info-line">PREPARED BY: {preparedBy}</div>}
               {showPrepared && <div className="header-info-line">CHECKED BY: {checkedBy}</div>}
               <div className="header-info-line">APPROVED BY: {approvedBy}</div>
             </td>
           </tr>
         </tbody>
       </table>

      {/* TITLE SECTION (if provided) */}
      {title && (
        <div className="annexure-main-title-section">
          <h2 className="annexure-main-title">{title}</h2>
        </div>
      )}

      {/* SUBTITLE AND ANNEXURE INFO SECTION */}
      {(subtitle || annexureNumber || additionalInfo) && (
        <div className="annexure-subtitle-row">
          <div className="annexure-subtitle-left">
            {subtitle}
            {additionalInfo && <div className="annexure-additional-info">{additionalInfo}</div>}
          </div>
          <div className="annexure-subtitle-right">
            {annexureNumber && <div className="annexure-number">{annexureNumber}</div>}
            {annexureCode && <div className="annexure-code">{annexureCode}</div>}
          </div>
        </div>
      )}


      {/* NOTE SECTION (if provided) */}
      {note && (
        <div className="annexure-note-section">
          {note}
        </div>
      )}
    </>
  );
};

export default AnnexureHeader;

