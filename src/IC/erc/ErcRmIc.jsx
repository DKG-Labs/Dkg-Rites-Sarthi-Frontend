import React from "react";

const EditableField = ({ isEditing, value, onChange, className = "", type = "text", disabled = false, maxLength }) => {

  if (!isEditing) {
    return type === "inline" ? <span className={className}>{value}</span> : <div className={className}>{value}</div>;
  }
  if (type === "textarea") {
    return (
      <textarea
        className={`${className} w-full p-1 border border-blue-400 bg-blue-50 text-sm`}
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        maxLength={maxLength}
      />
    );
  }
  return (
    <input
      type="text"
      className={`${className} w-full p-1 border border-blue-400 bg-blue-50 text-sm ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
      value={value || ""}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      maxLength={maxLength}
      style={type === "inline" ? { display: "inline-block", width: "80px" } : {}}
    />

  );
};

const ErcRmIC = ({ data = {}, isEditing = false, isBusy = false, onChange = () => { }, onArrayChange = () => { }, onVerifyBookSet, bookSetValidation }) => {
  const {
    clearedQtyDisplay = null,   // this page's heats when the IC is split into pages
    pageLabel = "",             // "Page X of N" on a split IC
    continuationSheets = 0,     // pages after the first (N - 1) on a split IC
    certificateNo = "",
    certificateDate = "",
    offeredInstNo = "",
    passedInstNo = "",
    contractor = "",
    manufacturer = "",
    placeOfInspection = "",
    contractRef = "",
    contractorPo = "",
    billPayingOfficer = "",
    consigneeRailway = "",
    consigneeManufacturer = "",
    purchasingAuthority = "",
    description = "",
    drgNo = "",
    specNo = "",
    qapNo = "",
    inspectionType = "",
    chpClause = "",
    contractChpReq = "",
    inspectionDetails = "",
    result = "",
    clearedQty = "",
    qtyRejected = "",
    remarks = "",
    callDate = "",
    visitsNo = "",
    inspectionDate = "",
    sealingPattern = "",
    sealFacsimile = "",
    inspectingEngineer = "",
    bookNo = "",
    setNo = "",
  } = data;

  const displayCertificateNo = (certificateNo || '')
    .replace(/[\uFEFF\u200B]/g, '')
    .replace(/[\r\n]+/g, ' ')
    .trim();

  // Diverted IC tag should ONLY be shown on ICs made after an approved Diversion Request (Workflow 4),
  // and MUST BE REMOVED from ICs made for Diversion calls raised by Vendor (e.g. EF/EP/ER inspection calls).
  const isPostDiversionIc = Boolean(
    data?.isPostDiversion ||
    data?.isPostDiversionIc ||
    data?.isAfterDiversionRequest ||
    data?.workflowId === 4 ||
    data?.workflow_id === 4 ||
    String(data?.workflowId) === '4' ||
    String(data?.workflow_id) === '4' ||
    (typeof data?.diversionNo === 'string' && data.diversionNo.trim() !== '') ||
    (typeof (data?.callNo || data?.requestId) === 'string' && /^(DEF|DEP|DER|DR|DIV)[-_]/i.test(data?.callNo || data?.requestId)) ||
    (data?.diversionRequestNo && (
      data?.diversionRequestNo === (data?.callNo || data?.requestId) ||
      (typeof data?.certificateNo === 'string' && data.certificateNo.includes(data.diversionRequestNo))
    ) && data?.workflowId !== 1 && data?.workflowId !== 2 && data?.workflow_id !== 1 && data?.workflow_id !== 2)
  );

  const isDiverted = isPostDiversionIc;

  // Default value for Consignee (Manufacturer): place of inspection always takes priority
  const defaultConsigneeManufacturer = placeOfInspection || consigneeManufacturer;

  const extractPoSrNo = (refStr) => {
    if (!refStr) return "001";
    const refPart = refStr.split(/dated/i)[0].trim();
    const parts = refPart.split('/');
    if (parts.length > 1) {
      return parts[parts.length - 1];
    }
    return "001";
  };
  const poSrNoStr = extractPoSrNo(contractRef);

  const isOldIcValid = Boolean(data?.bookNo && String(data?.bookNo).trim().length > 0 && /^\d{3}$/.test(data?.setNo));
  const isFormLocked = isEditing && (
    (data?.icType === 'new' && !bookSetValidation?.isValid) ||
    (data?.icType !== 'new' && !isOldIcValid)
  );

  const isQtyClearedNill = !clearedQty || clearedQty.toLowerCase().includes("total qty - nill") || clearedQty.toLowerCase().trim() === "nil" || clearedQty.toLowerCase().includes("total qty - 0.00");
  const isQtyRejectedNill = !qtyRejected || qtyRejected.toLowerCase().includes("total qty - nill") || qtyRejected.toLowerCase().trim() === "nil" || qtyRejected.toLowerCase().includes("total qty - 0.00");

  // A result the user typed in (or one that is not the standard specification wording) is kept as it is
  const isCustomResult = data?.resultEdited === true
    || (String(result || "").trim() !== "" && !/CONFIRMING TO THE SPECIFICATION IRS/i.test(result));

  let computedResult = result;
  if (isCustomResult) {
    computedResult = result;
  } else if (!isQtyClearedNill && isQtyRejectedNill) {
    computedResult = "CONFIRMING TO THE SPECIFICATION IRS T–31-2025, GRADE 55SI7";
  } else if (isQtyClearedNill && !isQtyRejectedNill) {
    computedResult = "Non -CONFIRMING TO THE SPECIFICATION IRS T–31-2025, GRADE 55SI7";
  } else if (!isQtyClearedNill && !isQtyRejectedNill) {
    computedResult = "Accepted Material CONFIRMING TO THE SPECIFICATION IRS T–31-2025, GRADE 55SI7";
  }

  return (
    <div className="a4-page erc-rm-ic">
      {/* ERC RM IC only: extra bottom padding so cell text doesn't touch the bottom border (screen + PDF) */}
      <style>{`
        .erc-rm-ic .certificate-container .p-1 { padding-bottom: 6px; }
        .erc-rm-ic .certificate-container .py-1 { padding-bottom: 7px; }
        .erc-rm-ic .certificate-container .p-2 { padding-bottom: 12px; }
      `}</style>
      <div className="certificate-container flex flex-col flex-grow">
        {/* Row 1 & 2: RE-CENTERED HEADER UNIT (Red-Marked Design) */}
        <div className="flex flex-col items-center pt-2 w-full">
          {pageLabel && (
            <div className="w-full text-right pr-2 text-[11px] font-semibold">{pageLabel}</div>
          )}
          {/* Centered Box */}
          <div className="flex flex-col items-center pt-7">

            {/* Old / New IC Toggle */}
            {isEditing && (
              <div className="flex gap-4 mb-2 no-print text-[12px] font-bold">
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="radio"
                    name="icTypeRm"
                    value="old"
                    checked={data?.icType !== 'new'}
                    onChange={() => onChange("icType", "old")}
                  /> Old IC
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="radio"
                    name="icTypeRm"
                    value="new"
                    checked={data?.icType === 'new'}
                    onChange={() => onChange("icType", "new")}
                  /> New IC
                </label>
              </div>
            )}

            <div className="grid grid-cols-2 border-2 border-black w-[180px] bg-white">
              <div className="border-r-2 border-black flex flex-col">
                <div className="border-b-2 border-black p-1 font-bold text-center text-[9px] leading-tight">
                  <div className="h-[2px]" />
                  बुक सं. Book No.
                  <div className="h-[2px]" />
                </div>
                <div className="p-1 flex items-center justify-center min-h-[22px]">
                  <EditableField isEditing={isEditing} disabled={isBusy} value={bookNo} onChange={(val) => onChange("bookNo", val)} className="text-center font-bold text-[12px]" maxLength={10} />
                </div>
              </div>
              <div className="flex flex-col">
                <div className="border-b-2 border-black p-1 font-bold text-center text-[9px] leading-tight">
                  <div className="h-[2px]" />
                  सेट सं. Set No.
                  <div className="h-[2px]" />
                </div>
                <div className="p-1 flex items-center justify-center min-h-[22px]">
                  <EditableField isEditing={isEditing} disabled={isBusy} value={setNo} onChange={(val) => onChange("setNo", val)} className="text-center font-bold text-[12px]" maxLength={3} />
                </div>
              </div>
            </div>

            {/* Verify Book & Set No Button (Hidden in PDF) */}
            {isEditing && data?.icType === 'new' && (
              <div className="no-print mt-1 flex flex-col items-center gap-1">
                <div className="flex items-center gap-2">
                  <button
                    onClick={onVerifyBookSet}
                    disabled={isBusy || bookSetValidation?.isValidating}
                    className="bg-blue-600 text-white px-2 py-0.5 rounded text-[10px] font-bold shadow hover:bg-blue-700 disabled:opacity-50"
                  >
                    {bookSetValidation?.isValidating ? "Validating..." : "Verify Book & Set No."}
                  </button>
                  {bookSetValidation && !bookSetValidation.isValidating && bookSetValidation.isValid !== null && (
                    <span className="text-[10px] font-bold">
                      {bookSetValidation.isValid ? (
                        <span className="text-green-600" title="Valid Book & Set No">✅ Valid</span>
                      ) : (
                        <span className="text-red-600" title={bookSetValidation.message || "Invalid"}>❌ Invalid</span>
                      )}
                    </span>
                  )}
                </div>

                {bookNo && String(bookNo).trim().length > 0 && String(bookNo).trim().length < 4 && (
                  <div className="text-[9px] font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded px-2 py-1 text-center max-w-[220px] leading-tight">
                    ⚠️ Book Number is generally of 4 characters. Please ensure that the correct Book Number has been entered.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Height-Aware Branding Row (3-column grid for perfect centering) */}
          <div className="w-full grid grid-cols-[1fr_auto_1fr] items-end mt-3 px-4">
            <div className="empty-col"></div>
            <div className="text-center font-bold text-[13px] uppercase">
              <span>{data?.region || "RITES LIMITED, NORTHERN REGION, DELHI"}</span>
              {isDiverted && (
                <span className="ml-2 font-bold text-[13px] normal-case text-black">
                  {data?.diversionType === 'PARTIAL' ? '(Partial Diversion IC)' : '(Diverted IC)'}
                </span>
              )}
            </div>
            <div className="text-right leading-tight">
              <div className="text-[9.5px] font-bold">निरंतरता पत्रक शामिल</div>
              <div className="text-[8.5px] font-bold">{data?.continuationLabel || `Contains ${continuationSheets} Continuation ${continuationSheets === 1 ? 'Sheet' : 'Sheets'}`}</div>
            </div>
          </div>
        </div>

        {/* Physical Spacer to prevent Row 3 overlap in PDF */}
        <div className="h-4" />

        {/* Row 3: Certificate No, Date, Instances - STABILIZED */}
        <fieldset disabled={isFormLocked} className={`border-0 p-0 m-0 min-w-0 w-full transition-opacity duration-300 ${isFormLocked ? 'opacity-50 pointer-events-none grayscale' : ''}`}>
          <div className="flex justify-end">
            <div className="grid grid-cols-[1.8fr_1fr_2.7fr] border border-black text-[10px] items-stretch w-[75%]">
              {/* Col 1: Certificate No */}
              <div className="border-r border-black p-1 flex flex-col items-center justify-center text-center">
                <div className="font-bold text-[9px] uppercase">प्रमाणपत्र पत्र सं. Certificate No.</div>
                <div className="font-bold break-all text-[11px] leading-tight mt-1">{displayCertificateNo}</div>
              </div>

              {/* Col 2: Date */}
              <div className="border-r border-black p-1 flex flex-col items-center justify-center text-center">
                <div className="font-bold text-[9px] uppercase">दिनांक Date</div>
                <div className="font-bold text-[11px] mt-1">{certificateDate}</div>
              </div>

              {/* Col 3: Instances */}
              <div className="p-1 px-3 flex flex-col justify-center text-left leading-[1.1] text-[9px] font-bold">
                <div className="flex justify-between items-center">
                  <div>
                    <div>प्रस्तावित किस्त सं.</div>
                    <div>Offered Instt. No.</div>
                  </div>
                  <div className="text-[11px] pr-8"><EditableField isEditing={isEditing} value={offeredInstNo} onChange={(val) => onChange("offeredInstNo", val)} type="inline" /></div>
                </div>
                <div className="mt-1 pt-1 border-t border-dotted border-gray-400 flex justify-between items-center">
                  <div className="pb-1">
                    <div>किस्त स. पारित Passed Instt. No.</div>
                  </div>
                  <div className="text-[11px] pr-8 pb-1"><EditableField isEditing={isEditing} value={passedInstNo} onChange={(val) => onChange("passedInstNo", val)} type="inline" /></div>
                </div>
              </div>
            </div>
          </div>

          {/* Contractor / Manufacturer + Place of inspection - START FULL-WIDTH BOX */}
          <div className="grid grid-cols-2 border border-black min-h-[40px]">
            <div className="border-r border-black p-2">
              <div className="h-1.5" />
              <div className="font-semibold text-[10px]">ठेकेदार / Contractor</div>
              <EditableField isEditing={false} type="textarea" value={contractor} onChange={(val) => onChange("contractor", val)} className="break-words dynamic-text leading-tight" />
            </div>
            <div className="p-2">
              <div className="h-1.5" />
              <div className="font-semibold text-[10px]">उत्पादक / Manufacturer</div>
              <EditableField isEditing={isEditing} type="textarea" value={manufacturer} onChange={(val) => onChange("manufacturer", val)} className="break-words dynamic-text leading-tight" />
              <div className="mt-1 font-semibold text-[10px] pt-1">
                निरीक्षण का स्थान / Place of Inspection
              </div>
              <EditableField isEditing={false} type="textarea" value={placeOfInspection} onChange={(val) => onChange("placeOfInspection", val)} className="break-words dynamic-text leading-tight" />
            </div>
          </div>

          {/* Contract ref / Bill officer */}
          <div className="grid grid-cols-2 border-x border-b border-black min-h-[40px]">
            <div className="border-r border-black p-2">
              <div className="h-1.5" />
              <div className="font-semibold text-[10px]">
                संविदा संदर्भ एवं दिनांक (रेलवे) / Contract Ref. & Date (Rly.)
              </div>
              <EditableField isEditing={false} type="textarea" value={contractRef} onChange={(val) => onChange("contractRef", val)} className="dynamic-text leading-tight" />
              <div className="mt-1 font-semibold text-[10px] pt-1">
                खरीद आदेश सं. एवं दिनांक (ठेकेदार) / PO No. & Date (Contractor)
              </div>
              <EditableField isEditing={isEditing} type="textarea" value={contractorPo} onChange={(val) => onChange("contractorPo", val)} className="dynamic-text leading-tight" />
            </div>
            <div className="p-2 text-[10px]">
              <div className="h-1" />
              <div className="font-semibold">
                बिल अदायगी अधिकारी / Bill Paying officer
              </div>
              <EditableField isEditing={isEditing} type="textarea" value={billPayingOfficer} onChange={(val) => onChange("billPayingOfficer", val)} className="break-words dynamic-text leading-tight" />
            </div>
          </div>


          {/* Consignee / Purchasing authority */}
          <div className="grid grid-cols-2 border-x border-b border-black min-h-[40px]">
            <div className="border-r border-black p-2">
              <div className="font-semibold text-[10px] pt-1.5">
                प्रेषिती (रेलवे) / Consignee (Railway) Non Railway
              </div>
              <EditableField isEditing={isEditing} type="textarea" value={consigneeRailway} onChange={(val) => onChange("consigneeRailway", val)} className="break-words dynamic-text leading-tight" />
              <div className="mt-1 font-semibold text-[10px] pt-1">
                प्रेषिती (निर्मित उत्पाद निर्माता) / Consignee (Manufacturer of Finished Product)
              </div>
              <EditableField isEditing={isEditing} type="textarea" value={defaultConsigneeManufacturer} onChange={(val) => onChange("consigneeManufacturer", val)} className="break-words dynamic-text leading-tight" />
            </div>
            <div className="p-2 text-[10px]">
              <div className="font-semibold pt-1.5">
                क्रय प्राधिकारी (रेलवे) / Purchasing Authority (Railway) Non Railway
              </div>
              <EditableField isEditing={isEditing} type="textarea" value={purchasingAuthority} onChange={(val) => onChange("purchasingAuthority", val)} className="break-words dynamic-text leading-tight" />
            </div>
          </div>

          {/* Description / Drg / Spec / QAP */}
          <div className="grid grid-cols-3 border-x border-b border-black min-h-[40px]">
            <div className="border-r border-black p-2">
              <div className="font-semibold text-[10px] pt-1.5">विवरण / Description (PO Sr. No. {poSrNoStr})</div>
              <EditableField isEditing={isEditing} type="textarea" value={description} onChange={(val) => onChange("description", val)} className="break-words dynamic-text leading-tight" />
            </div>
            <div className="border-r border-black p-2">
              <div className="font-semibold text-[10px] pt-1.5">ड्रॉइंग सं. / Drg. No.</div>
              <EditableField isEditing={isEditing} value={drgNo} onChange={(val) => onChange("drgNo", val)} className="leading-tight" />
              <div className="mt-1 font-semibold text-[10px] pt-1">विनिर्देश सं. / Specn. No.</div>
              <EditableField isEditing={isEditing} value={specNo} onChange={(val) => onChange("specNo", val)} className="leading-tight" />
            </div>
            <div className="p-2">
              <div className="font-semibold text-[10px] pt-1.5">
                गुणवत्ता आश्वासन योजना सं / QAP No.
              </div>
              <EditableField isEditing={isEditing} type="textarea" value={qapNo} onChange={(val) => onChange("qapNo", val)} className="dynamic-text leading-tight text-[10px]" />
            </div>
          </div>

          {/* Type of inspection/tests conducted */}
          <div className="border-x border-b border-black p-2 min-h-[30px]">
            <div className="font-semibold text-[10px] pt-1">
              किए गए निरीक्षण/परीक्षण विवरण / Type of inspection/tests conducted:
            </div>
            <EditableField isEditing={false} type="textarea" value={inspectionType} onChange={(val) => onChange("inspectionType", val)} className="break-words dynamic-text leading-tight" />
          </div>

          {/* CHP table */}
          <div className="border-x border-b border-black">
            <div className="grid grid-cols-[minmax(0,1.0fr)_minmax(0,0.9fr)_minmax(0,1.0fr)_minmax(0,1.0fr)_minmax(0,1.3fr)_minmax(0,0.8fr)] border-b border-black bg-gray-100 font-semibold text-center text-[9px] leading-tight">
              <div className="border-r border-black p-1">
                सी.एच.पी. क्लॉज सं.<br />CHP CL. NO. OF QAP
              </div>
              <div className="border-r border-black p-1">
                परीक्षण के लिए अनुबंध सीएचपी आवश्यकताएँ<br />
                Contract CHP requirement for test
              </div>
              <div className="border-r border-black p-1">
                आयोजित निरीक्षण परीक्षण का विवरण<br />
                Details of Inspection / tests conducted
              </div>
              <div className="border-r border-black p-1">
                परिणाम<br />Result
              </div>
              <div className="border-r border-black p-1">
                स्वीकृत चरण की मात्रा<br />
                Qty. for which stage is cleared
              </div>
              <div className="p-1">
                अस्वीकृत मात्रा<br />
                Qty. rejected
              </div>
            </div>

            <div className="grid grid-cols-[minmax(0,1.0fr)_minmax(0,0.9fr)_minmax(0,1.0fr)_minmax(0,1.0fr)_minmax(0,1.3fr)_minmax(0,0.8fr)] text-left border-b border-black">
              <EditableField isEditing={isEditing} type="textarea" value={chpClause} onChange={(val) => onChange("chpClause", val)} className="border-r border-black py-1 px-2 break-words dynamic-text" />
              <EditableField isEditing={false} type="textarea" value={contractChpReq} onChange={(val) => onChange("contractChpReq", val)} className="border-r border-black py-1 px-2 break-words dynamic-text" />
              <EditableField isEditing={false} type="textarea" value={inspectionDetails} onChange={(val) => onChange("inspectionDetails", val)} className="border-r border-black py-1 px-2 break-words dynamic-text" />
              <EditableField isEditing={isEditing} type="textarea" value={computedResult} onChange={(val) => { onChange("result", val); onChange("resultEdited", true); }} className="border-r border-black py-1 px-2 break-words whitespace-pre-wrap" />
              <EditableField isEditing={false} type="textarea" value={clearedQtyDisplay != null ? clearedQtyDisplay : clearedQty} onChange={(val) => onChange("clearedQty", val)} className="border-r border-black py-1 px-2 break-words whitespace-pre-wrap text-[10px] leading-tight" />
              <EditableField isEditing={false} type="textarea" value={qtyRejected} onChange={(val) => onChange("qtyRejected", val)} className="py-1 px-2 break-words whitespace-pre-wrap" />
            </div>
          </div>

          {/* Remarks */}
          <div className="border-x border-b border-black p-2">
            <span className="font-semibold">टिप्पणी / Remarks: </span>
            <span className="break-words dynamic-text">{remarks}</span>
          </div>

          {/* Call date / visits / inspection date */}
          <div className="grid grid-cols-3 border-x border-b border-black">
            <div className="border-r border-black p-2">
              <span className="font-semibold">कॉल दिनांक / Date of call: </span>
              <EditableField isEditing={false} value={callDate} onChange={() => {}} className="" />
            </div>
            <div className="border-r border-black p-2">
              <span className="font-semibold">दौरों की संख्या / No. of visits: </span>
              <EditableField isEditing={isEditing} value={visitsNo} onChange={(val) => onChange("visitsNo", val)} className="" />
            </div>
            <div className="p-2">
              <span className="font-semibold">
                निरीक्षण की तिथि / Date of inspection:{" "}
              </span>
              <EditableField isEditing={isEditing} value={inspectionDate} onChange={(val) => onChange("inspectionDate", val)} className="" />
            </div>
          </div>

          {/* Sealing / facsimile / engineer */}
          <div className="grid grid-cols-3 border-x border-b border-black min-h-[40px]">
            <div className="border-r border-black p-1">
              <div className="font-semibold text-[10px]">
                सील/स्टैंपिंग तथा पहचान की विधि / Pattern of sealing/stamping or
                identification
              </div>
              <EditableField isEditing={false} type="textarea" value={sealingPattern} onChange={(val) => onChange("sealingPattern", val)} className="break-words dynamic-text leading-tight text-[10px]" />
            </div>
            <div className="border-r border-black p-1">
              <div className="font-semibold text-[10px]">
                सील/स्टैम्प की प्रतिकृति / Facsimile of seal/stamp
              </div>
              <EditableField isEditing={false} type="textarea" value={sealFacsimile} onChange={(val) => onChange("sealFacsimile", val)} className="break-words leading-tight text-[10px]" />
            </div>
            <div className="p-1 flex flex-col justify-between min-h-[90px] relative ie-signature-box">
              <div className="font-semibold text-[10px]">निरीक्षण अभियंता / Inspecting Engineer</div>
              <div className="flex flex-col items-end w-full mt-1">
                <EditableField isEditing={false} value={inspectingEngineer} onChange={(val) => onChange("inspectingEngineer", val)} className="mt-1 text-right font-semibold uppercase text-[10px]" />
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="border-x border-b border-black p-3 text-center">
            <div className="font-semibold text-[11px] italic uppercase">
              {data?.certificationText || "IT IS CERTIFIED THAT THE MATERIAL IS CLEARED FOR THE NEXT STAGE."}
            </div>
            <div className="text-[10px] italic text-gray-600">
              यह प्रमाणित किया जाता है कि सामग्री को अगले चरण के लिए मंजूरी दे दी गई है
            </div>
            <div className="mt-1 text-[10px] leading-snug text-gray-700">
              <span className="font-bold">Distribution: </span>(i) Manufacture&nbsp;&nbsp;(ii) Purchasing Authority&nbsp;&nbsp;(iii) Office copy with case
            </div>
            <div className="text-[10px] leading-snug text-gray-700">
              <span className="font-bold">वितरण: </span>(i) निर्माता&nbsp;&nbsp;(ii) क्रय अधिकारी&nbsp;&nbsp;(iii) कार्यालय प्रति केस के साथ
            </div>
          </div>

        </fieldset>
        {/* Bottom spacer — reserves space for physical printer footer */}
        <div style={{ minHeight: '30mm' }} />
      </div>
    </div>
  );
};

export default ErcRmIC;
