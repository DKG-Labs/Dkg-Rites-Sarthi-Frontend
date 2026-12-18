import React from "react";

// Allowed fields from Excel specs
const allowedFields = [
  "bookNo", "setNo", "offeredInstNo", "passedInstNo", "maNumberAndDate",
  "billPayingOfficer", "consignee", "purchasingAuthority", "description", 
  "qtyOfferedPreviously", "qtyPassedPreviously", "trRecDate",
  "quantityNowPassedText", "noOfVisits", "datesOfInspection", "sealingPattern",
  "facsimileText", "reasonsForRejection", "inspectingEngineer"
];

// Editable field component moved outside to prevent re-mounting
const EditableField = ({ value, fieldName, placeholder = "", className = "", type = "text", disabled = false, isEditing, onFieldChange, isBusy, maxLength }) => {
  if (isEditing && allowedFields.includes(fieldName)) {
    if (type === "textarea") {
      return (
        <textarea
          value={value ?? ""}
          onChange={(e) => onFieldChange(fieldName, e.target.value)}
          placeholder={placeholder}
          className={`w-full p-1 border border-blue-400 bg-blue-50 text-sm`}
          rows={2}
          disabled={disabled || isBusy}
          maxLength={maxLength}
        />
      );
    }
    return (
      <input
        type="text"
        value={value ?? ""}
        onChange={(e) => onFieldChange(fieldName, e.target.value)}
        placeholder={placeholder}
        className={`w-full p-0.5 border border-blue-400 bg-blue-50 text-[10px] text-center font-bold ${className}`}
        style={type === "inline" ? { display: "inline-block", width: "80px" } : {}}
        disabled={disabled || isBusy}
        maxLength={maxLength}
      />
    );
  }

  return type === "inline" ? <span className={className}>{value}</span> : <div className={className}>{value}</div>;
};


const getErcKFactor = (callOrType) => {
  // 1. Direct explicit ercType check if object
  if (callOrType && typeof callOrType === "object" && callOrType.ercType) {
    const explicitType = String(callOrType.ercType).toLowerCase().trim();
    if (explicitType.includes("mk-iii") || explicitType.includes("mk iii") || explicitType.includes("3701")) return 0.91;
    if (explicitType.includes("j-type") || explicitType.includes("j type") || explicitType.includes("erc-j") || explicitType.includes("4158")) return 0.915;
    if (explicitType.includes("mk-v") || explicitType.includes("mk v") || explicitType.includes("5919")) return 1.088;
  }

  let searchStr = "";
  if (typeof callOrType === "string") {
    searchStr = callOrType;
  } else if (callOrType && typeof callOrType === "object") {
    searchStr = [
      callOrType.ercType,
      callOrType.productType,
      callOrType.product_type,
      callOrType.typeOfErc,
      callOrType.drgNo,
      callOrType.drawingNo,
      callOrType.drg_no,
      callOrType.description,
      callOrType.productDescription,
      callOrType.product_description,
      callOrType.remarks,
      callOrType.specNo,
      callOrType.specificationNo,
      callOrType.spec_no
    ].filter(Boolean).join(" ");
  }

  const lower = searchStr.toLowerCase();

  // MK-III: 0.91
  if (
    lower.includes("mk-iii") ||
    lower.includes("mk iii") ||
    lower.includes("mark iii") ||
    lower.includes("mark 3") ||
    lower.includes("mk 3") ||
    lower.includes("mkiii") ||
    lower.includes("3701") ||
    lower.includes("rt-3701") ||
    lower.includes("t-3701")
  ) {
    return 0.91;
  }

  // J Type / ERC-J: 0.915
  if (
    lower.includes("j-type") ||
    lower.includes("j type") ||
    lower.includes("j_type") ||
    lower.includes("erc-j") ||
    lower.includes("erc j") ||
    lower.includes("j-clip") ||
    lower.includes("j clip") ||
    lower.includes("4158") ||
    lower.includes("rt-4158") ||
    lower.includes("8258") ||
    lower.includes("t-8258")
  ) {
    return 0.915;
  }

  // MK-V: 1.088
  if (
    lower.includes("mk-v") ||
    lower.includes("mk v") ||
    lower.includes("mark v") ||
    lower.includes("mark 5") ||
    lower.includes("mk 5") ||
    lower.includes("mkv") ||
    lower.includes("5919") ||
    lower.includes("rt-5919") ||
    lower.includes("t-5919") ||
    lower.includes("t5919") ||
    lower.includes("6025")
  ) {
    return 1.088;
  }

  return 1.088;
};

const ErcFinalIc = ({ data = {}, isEditing = false, isBusy = false, onFieldChange = () => { }, onVerifyBookSet, bookSetValidation }) => {

  const {
    certificateNo = "",
    certificateDate = "",
    offeredInstNo = "",
    passedInstNo = "",
    contractor = "",
    placeOfInspection = "",
    contractRef = "",
    maNumberAndDate = "",
    billPayingOfficer = "",
    consignee = "",
    purchasingAuthority = "",
    itemNo = "1",
    description = "",
    qtyOnOrder = "",
    qtyOfferedPreviously = "",
    qtyPassedPreviously = "",
    qtyNowOffered = "",
    qtyNowPassed = "",
    qtyNowRejected = "",
    qtyStillDue = "",
    noOfItemsChecked = "",
    dateOfCall = "",
    noOfVisits = "",
    datesOfInspection = "",
    trRecDate = "",
    quantityNowPassedText = "",
    sealingPattern = "",
    facsimileText = "",
    reasonsForRejection = "Not Applicable",
    inspectingEngineer = "",
    bookNo = "",
    setNo = "",
  } = data;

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

  const effectiveQtyOfferedPreviously = (qtyOfferedPreviously !== undefined && qtyOfferedPreviously !== null && qtyOfferedPreviously !== "")
    ? qtyOfferedPreviously
    : (data?.cummQtyOfferedPrev ?? data?.cummQtyOfferedPreviously ?? data?.cumm_qty_offered_previously ?? 0);

  const effectiveQtyPassedPreviously = (qtyPassedPreviously !== undefined && qtyPassedPreviously !== null && qtyPassedPreviously !== "")
    ? qtyPassedPreviously
    : (data?.qtyPrevPassed ?? data?.cummQtyPassedPreviously ?? data?.cumm_qty_passed_previously ?? 0);

  // Qty Now Accepted = Offered - Rejected - ErcUsed (or from qtyNowPassed)
  const numQtyOnOrder = parseFloat(qtyOnOrder) || 0;
  const numQtyNowOffered = parseFloat(qtyNowOffered) || 0;
  const numQtyNowRejected = parseFloat(qtyNowRejected) || 0;

  // Calculate total erc_used_for_testing sum from data or lot details
  let ercUsedCount = 0;
  if (data?.ercUsedForTesting !== undefined && data?.ercUsedForTesting !== null) {
    ercUsedCount = parseFloat(data.ercUsedForTesting) || 0;
  } else if (data?.erc_used_for_testing !== undefined && data?.erc_used_for_testing !== null) {
    ercUsedCount = parseFloat(data.erc_used_for_testing) || 0;
  } else if (data?.lotDetails && Array.isArray(data.lotDetails) && data.lotDetails.length > 0) {
    ercUsedCount = data.lotDetails.reduce((sum, l) => sum + (parseFloat(l.ercUsedForTesting || l.erc_used_for_testing || l.ercUsed || l.erc_used || l.noOfErcUsed || l.no_of_erc_used || l.testingQty) || 0), 0);
  } else if (data?.finalLotDetails && Array.isArray(data.finalLotDetails) && data.finalLotDetails.length > 0) {
    ercUsedCount = data.finalLotDetails.reduce((sum, l) => sum + (parseFloat(l.ercUsedForTesting || l.erc_used_for_testing || l.ercUsed || l.erc_used || l.noOfErcUsed || l.no_of_erc_used || l.testingQty) || 0), 0);
  }

  const rawAccepted = (qtyNowPassed !== undefined && qtyNowPassed !== null && qtyNowPassed !== "")
    ? (parseFloat(String(qtyNowPassed).replace(/\*/g, '')) || 0)
    : (numQtyNowOffered > 0 ? Math.max(0, numQtyNowOffered - numQtyNowRejected - ercUsedCount) : 0);

  const displayQtyNowPassed = String(qtyNowPassed || rawAccepted);


  // Sanitize certificate number for display
  const displayCertificateNo = (certificateNo || '')
    .replace(/[\uFEFF\u200B]/g, '')
    .replace(/[\r\n]+/g, ' ')
    .trim();

  const rawErcType = data?.ercType || data?.productType || data?.description || data?.drgNo || "";
  const kFactor = getErcKFactor(data || rawErcType);

  const isMtUom = (() => {
    // 1. Check direct UOM properties and codes
    const directUom = String(
      data?.uom || 
      data?.unit || 
      data?.poUom || 
      data?.itemUom || 
      data?.poQtyUnit || 
      data?.uomCd ||
      data?.uom_cd ||
      data?.poItem?.uom || 
      data?.poItem?.uomCd ||
      data?.poItems?.[0]?.uom || 
      ""
    ).trim().toUpperCase();

    // Code 15 or MT / MTS / MTS. / M.T. / TON / TONNES
    if (
      directUom === "15" ||
      directUom.startsWith("MT") ||
      directUom.startsWith("M.T") ||
      directUom.includes("METRIC") ||
      directUom.includes("TON")
    ) {
      return true;
    }

    if (
      directUom.startsWith("NO") ||
      directUom.includes("NUMBER") ||
      directUom.includes("SET") ||
      directUom.includes("PIECE") ||
      directUom.includes("EACH") ||
      directUom === "01"
    ) {
      return false;
    }

    // 2. Check description / contractRef / poDetails for PO Sr. No. unit, e.g. "(PO Sr. No. 003 For 27000 Nos)" or "(PO Sr. No. 003 - 50 MT)"
    const descStr = String(data?.description || "");
    const poMatch = descStr.match(/PO\s+Sr\.?\s*No\.?\s*[^)]*?\b(?:For|Qty|:|-)\s*[\d,.]+\s*([A-Za-z.]+)/i);
    if (poMatch && poMatch[1]) {
      const u = poMatch[1].trim().toUpperCase();
      if (u === "15" || u.startsWith("MT") || u.startsWith("M.T") || u.includes("METRIC") || u.includes("TON")) {
        return true;
      }
      if (u.startsWith("NO") || u.includes("NUM") || u.includes("SET")) {
        return false;
      }
    }

    // 3. Check general text in description or reference or contractRef for MT vs Nos
    const allText = `${data?.description || ""} ${data?.contractRef || ""} ${data?.poDetails || ""} ${data?.quantityNowPassedText || ""}`;
    if (/\b(?:MTS?\.?|M\.T\.|METRIC\s+TONNES?|METRIC\s+TONS?|TONNES?|TONS?)\b/i.test(allText) && !/\b(?:NOS?\.?|NUMBERS?)\b/i.test(allText)) {
      return true;
    }

    return false;
  })();

  // Qty still due = Qty on order − Qty passed previously − Qty now passed, all in the same unit.
  // For MT orders the quantities can be stored in Nos (e.g. now passed 104986 Nos vs order 298 MT),
  // so convert each one the same way the columns are shown before subtracting (a saved "0" is not trusted).
  const toDisplayUnit = (v) => {
    const n = parseFloat(String(v ?? "").replace(/[,*]/g, ""));
    if (isNaN(n) || n <= 0) return 0;
    if (isMtUom && n > 2000) return Math.round(((n * kFactor) / 1000) * 1000 + Number.EPSILON) / 1000;
    return n;
  };
  const calculatedQtyStillDue = Math.max(0,
    toDisplayUnit(qtyOnOrder) - toDisplayUnit(effectiveQtyPassedPreviously) - toDisplayUnit(qtyNowPassed || rawAccepted));
  const displayQtyStillDue = (numQtyOnOrder > 0)
    ? String(Math.round(calculatedQtyStillDue * 1000) / 1000)
    : String(qtyStillDue ?? "");

  const formatNosToMtValue = (val, isRejection = false) => {
    if (val === undefined || val === null || val === "" || String(val).toUpperCase() === "NIL") return isRejection ? "NIL" : (isMtUom ? "0.000" : "0");
    const num = parseFloat(String(val).replace(/,/g, ''));
    if (isNaN(num)) return val;
    if (num === 0) return isRejection ? "NIL" : (isMtUom ? "0.000" : "0");
    if (isMtUom) {
      if (isRejection) {
        // If integer piece count in Nos (e.g. 15 Nos rejected), convert to MT using kFactor
        if (Number.isInteger(num) && num > 0) {
          return (Math.round(((num * kFactor) / 1000) * 1000 + Number.EPSILON) / 1000).toFixed(3);
        }
        return num.toFixed(3);
      }
      if (num > 2000) {
        return (Math.round(((num * kFactor) / 1000) * 1000 + Number.EPSILON) / 1000).toFixed(3);
      }
      return num.toFixed(3);
    }
    return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(3)));
  };

  const isOldIcValid = Boolean(data?.bookNo && String(data?.bookNo).trim().length > 0 && /^\d{3}$/.test(data?.setNo));
  const isFormLocked = isEditing && (
    (data?.icType === 'new' && !bookSetValidation?.isValid) ||
    (data?.icType !== 'new' && !isOldIcValid)
  );


  return (
    <div className="a4-page text-black">
      <div className="certificate-container flex flex-col flex-grow text-black">
        {/* Row 1 & 2: RE-CENTERED HEADER UNIT (Red-Marked Design) */}
        <div className="flex flex-col items-center pt-2 w-full">
          {/* Centered Box */}
          <div className="flex flex-col items-center pt-7">

            {/* Old / New IC Toggle */}
            {isEditing && (
              <div className="flex gap-4 mb-2 no-print text-[12px] font-bold">
                <label className="flex items-center gap-1 cursor-pointer">
                  <input type="radio" name="icTypeFinal" value="old" checked={data?.icType !== 'new'} onChange={() => onFieldChange("icType", "old")} /> Old IC
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input type="radio" name="icTypeFinal" value="new" checked={data?.icType === 'new'} onChange={() => onFieldChange("icType", "new")} /> New IC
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
                  <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={bookNo} fieldName="bookNo" disabled={isBusy} className="text-center font-bold text-[12px]" maxLength={10} />
                </div>
              </div>
              <div className="flex flex-col">
                <div className="border-b-2 border-black p-1 font-bold text-center text-[9px] leading-tight">
                  <div className="h-[2px]" />
                  सेट सं. Set No.
                  <div className="h-[2px]" />
                </div>
                <div className="p-1 flex items-center justify-center min-h-[22px]">
                  <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={setNo} fieldName="setNo" disabled={isBusy} className="text-center font-bold text-[12px]" maxLength={3} />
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
              <div className="text-[8.5px] font-bold">Contains 0 Continuation Sheets</div>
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
                <div className="text-[11px] pr-8"><EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={offeredInstNo} fieldName="offeredInstNo" type="inline" /></div>
              </div>
              <div className="mt-1 pt-1 border-t border-dotted border-gray-400 flex justify-between items-center">
                <div className="pb-1">
                  <div>किस्त स. पारित Passed Instt. No.</div>
                </div>
                <div className="text-[11px] pr-8 pb-1"><EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={passedInstNo} fieldName="passedInstNo" type="inline" /></div>
              </div>
            </div>
          </div>
        </div>

        {/* Contractor & Place of Inspection Row - START FULL-WIDTH BOX */}
        <div className="grid grid-cols-2 border border-black min-h-[35px]">
          <div className="border-r border-black p-2 flex flex-col items-start text-[10px]">
            <div className="h-1.5" />
            <div className="font-semibold text-[9px]">ठेकेदार / Contractor</div>
            <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={contractor} fieldName="contractor" type="textarea" className="break-words dynamic-text text-black uppercase font-bold leading-tight" />
          </div>
          <div className="p-2 flex flex-col items-start text-[10px]">
            <div className="h-1.5" />
            <div className="font-semibold text-[9px]">निरीक्षण का स्थान / Place of Inspection</div>
            <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={placeOfInspection} fieldName="placeOfInspection" type="textarea" className="break-words dynamic-text text-black uppercase font-bold leading-tight" />
          </div>
        </div>

        {/* Contract Ref & Bill Paying Officer Row */}
        <div className="grid grid-cols-2 border-x border-b border-black min-h-[35px]">
          <div className="border-r border-black p-2 flex flex-col items-start text-[10px]">
            <div className="h-1.5" />
            <div className="font-semibold text-[9px]">संविदा संदर्भ एवं Contract Reference</div>
            <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={contractRef} fieldName="contractRef" type="textarea" className="dynamic-text text-black font-bold leading-tight" />
            <div className="dynamic-text text-black italic font-bold leading-tight mt-1">
              <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={maNumberAndDate} fieldName="maNumberAndDate" placeholder="MA Number & Date" />
            </div>
          </div>
          <div className="p-2 flex flex-col items-start text-[10px]">
            <div className="h-1.5" />
            <div className="font-semibold text-[9px]">बिल अदायगी अधिकारी Bill Paying Officer</div>
            <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={billPayingOfficer} fieldName="billPayingOfficer" type="textarea" className="break-words dynamic-text text-black font-bold leading-tight" />
          </div>
        </div>

        {/* Consignee & Purchasing Authority Row */}
        <div className="grid grid-cols-2 border-x border-b border-black min-h-[35px]">
          <div className="border-r border-black p-2 flex flex-col items-start text-[10px]">
            <div className="font-semibold text-[9px] pt-1">प्रेषिती / Consignee</div>
            <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={consignee} fieldName="consignee" type="textarea" className="break-words dynamic-text text-black font-bold uppercase leading-tight" />
          </div>
          <div className="p-2 flex flex-col items-start text-[10px]">
            <div className="font-semibold text-[9px] pt-1">क्रय प्राधिकारी / Purchasing Authority</div>
            <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={purchasingAuthority} fieldName="purchasingAuthority" type="textarea" className="break-words dynamic-text text-black font-bold uppercase leading-tight" />
          </div>
        </div>

        {/* Store Details Table Section */}
        <div className="flex flex-col border-x border-b border-black">
          {/* Table Header Row 1 */}
          <div className="grid grid-cols-[0.4fr_3.8fr_0.75fr_0.75fr_0.75fr_0.75fr_0.75fr_0.75fr_0.75fr] border-b border-black bg-gray-50 font-bold text-center text-[8.5px] leading-[1.1] items-stretch min-h-[40px] text-black">
            <div className="border-r border-black p-1 flex flex-col justify-center"><span>मद सं</span><span>Item No.</span></div>
            <div className="border-r border-black p-1.5 flex flex-col justify-center"><span>भंडार का विवरण</span><span>Description of Stores</span></div>
            <div className="border-r border-black p-1 flex flex-col justify-center"><span>आदेशित मात्रा</span><span>Quantity on order</span></div>
            <div className="border-r border-black p-1 flex flex-col justify-center"><span>पहले प्रस्तुत संचयी मात्रा</span><span>Cumulative qty. offered previously</span></div>
            <div className="border-r border-black p-1 flex flex-col justify-center"><span>पहले स्वीकृत मात्रा</span><span>Quantity previously passed</span></div>
            <div className="border-r border-black p-1 flex flex-col justify-center"><span>अब प्रस्तुत मात्रा</span><span>Qty now offered</span></div>
            <div className="border-r border-black p-1 flex flex-col justify-center"><span>अब स्वीकृत मात्रा</span><span>Qty now passed</span></div>
            <div className="border-r border-black p-1 flex flex-col justify-center"><span>अब अस्वीकृत मात्रा</span><span>Qty now rejected</span></div>
            <div className="p-1 flex flex-col justify-center"><span>बकाया मात्रा</span><span>Qty still due</span></div>
          </div>

          {/* Table Header Row 2 (Column Numbers) */}
          <div className="grid grid-cols-[0.4fr_3.8fr_0.75fr_0.75fr_0.75fr_0.75fr_0.75fr_0.75fr_0.75fr] border-b border-black text-center text-[9px] font-bold bg-white items-stretch min-h-[22px] text-black">
            <div className="border-r border-black py-0.5 flex items-center justify-center">1</div>
            <div className="border-r border-black py-0.5 flex items-center justify-center">2</div>
            <div className="border-r border-black py-0.5 flex items-center justify-center">3</div>
            <div className="border-r border-black py-0.5 flex items-center justify-center">4</div>
            <div className="border-r border-black py-0.5 flex items-center justify-center">5</div>
            <div className="border-r border-black py-0.5 flex items-center justify-center">6</div>
            <div className="border-r border-black py-0.5 flex items-center justify-center">7</div>
            <div className="border-r border-black py-0.5 flex items-center justify-center">8</div>
            <div className="py-0.5 flex items-center justify-center">9</div>
          </div>

          {/* Table Data Row */}
          <div className="grid grid-cols-[0.4fr_3.8fr_0.75fr_0.75fr_0.75fr_0.75fr_0.75fr_0.75fr_0.75fr] text-center text-[10px] items-stretch border-b border-black min-h-[40px]">
            <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={itemNo} fieldName="itemNo" className="border-r border-black p-1 flex items-center justify-center font-bold" />
            <div className="border-r border-black p-1.5 text-left break-words flex flex-col justify-center font-bold">
              <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={description} fieldName="description" type="textarea" className="uppercase text-[8.5px] leading-[1.2] tracking-tight" />
            </div>

            {/* Units and Values for cols 3-9 */}
            {[
              { val: qtyOnOrder, field: "qtyOnOrder" },
              { val: effectiveQtyOfferedPreviously, field: "qtyOfferedPreviously" },
              { val: effectiveQtyPassedPreviously, field: "qtyPassedPreviously" },
              { val: qtyNowOffered, field: "qtyNowOffered" },
              { val: displayQtyNowPassed, field: "qtyNowPassed" },
              { val: qtyNowRejected, field: "qtyNowRejected", isRejection: true },
              { val: displayQtyStillDue, field: "qtyStillDue" }
            ].map((col, idx) => {
              const isZeroOrNil = !col.val || col.val === "0" || col.val === 0 || String(col.val).toUpperCase() === "NIL";
              const displayVal = col.isRejection && isZeroOrNil ? "NIL" : formatNosToMtValue(col.val, col.isRejection);
              const showUnit = displayVal !== "NIL";
              const isColEditing = isEditing && allowedFields.includes(col.field);

              return (
                <div key={idx} className={`${idx === 6 ? "" : "border-r"} border-black p-1 flex flex-col items-center justify-center`}>
                  <EditableField 
                    isEditing={isColEditing} 
                    onFieldChange={onFieldChange} 
                    isBusy={isBusy} 
                    value={isColEditing ? col.val : displayVal} 
                    fieldName={col.field} 
                    className="font-bold text-xs whitespace-nowrap text-center" 
                  />
                  {!isColEditing && showUnit && (
                    <span className="text-[9px] font-bold text-center mt-0.5">{isMtUom ? "MT" : "Nos."}</span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Quantity in Words Row */}
          <div className="p-2 text-[10px] bg-white border-b border-black min-h-[40px]">
            <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy}
              value={quantityNowPassedText}
              fieldName="quantityNowPassedText"
              type="textarea"
              placeholder="QUANTITY NOW PASSED: (In words and details...)"
              className="font-bold text-black block leading-normal italic"
            />
          </div>
        </div>

        {/* Inspection Details Section (5-column grid) */}
        <div className="grid grid-cols-5 border-x border-b border-black text-[9px] min-h-[40px]">
          <div className="border-r border-black p-1 flex flex-col">
            <div className="font-bold leading-tight">जाँची गई इकाइयों की संख्या / No. of checked</div>
            <div className="mt-1">
              <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={noOfItemsChecked} fieldName="noOfItemsChecked" className="text-black font-bold uppercase" />
            </div>
          </div>
          <div className="border-r border-black p-1 flex flex-col">
            <div className="font-bold leading-tight">बुलावे की तिथि / Date of call</div>
            <div className="mt-1">
              <EditableField isEditing={false} onFieldChange={onFieldChange} isBusy={isBusy} value={dateOfCall} fieldName="dateOfCall" className="text-black font-bold" />
            </div>
          </div>
          <div className="border-r border-black p-1 flex flex-col">
            <div className="font-bold leading-tight">दौरों की संख्या / No. of visits</div>
            <div className="mt-1">
              <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={noOfVisits} fieldName="noOfVisits" className="text-black font-bold uppercase" />
            </div>
          </div>
          <div className="border-r border-black p-1 flex flex-col">
            <div className="font-bold leading-tight">निरीक्षण की तिथि / Date(s) of inspection</div>
            <div className="mt-1">
              <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={datesOfInspection} fieldName="datesOfInspection" className="text-black font-bold leading-tight text-[9px]" />
            </div>
          </div>
          <div className="p-1 flex flex-col">
            <div className="font-bold leading-tight">TR Rec. Dt.</div>
            <div className="mt-1 text-black font-bold italic">
              <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={trRecDate} fieldName="trRecDate" placeholder="TR Date" />
            </div>
          </div>
        </div>

        {/* Sealing & Facsimile Section Row */}
        <div className="grid grid-cols-3 border-x border-b border-black text-[9px] min-h-[40px]">
          <div className="border-r border-black p-1 flex flex-col">
            <div className="font-bold leading-tight">Seal/Stamping Pattern</div>
            <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={sealingPattern} fieldName="sealingPattern" type="textarea" className="text-black font-bold italic text-[9px] leading-tight flex-grow" />
          </div>
          <div className="border-r border-black p-1 flex flex-col">
            <div className="font-bold leading-tight">Facsimile of seal</div>
            <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={facsimileText} fieldName="facsimileText" type="textarea" className="text-black italic leading-tight flex-grow" />
          </div>
          <div className="p-1 flex flex-col justify-between min-h-[90px] relative ie-signature-box">
            <div className="font-bold leading-tight text-[9.5px]">Inspecting Engineer</div>
            <div className="flex flex-col items-end w-full mt-1">
              <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={inspectingEngineer} fieldName="inspectingEngineer" className="text-right font-bold uppercase text-[10px]" />
            </div>
          </div>
        </div>

        {/* Reasons for Rejection row */}
        <div className="border-x border-b border-black p-1 text-[10px] min-h-[30px]">
          <div className="font-semibold">अस्वीकृति का कारण / Reasons for rejection:</div>
          <EditableField isEditing={isEditing} onFieldChange={onFieldChange} isBusy={isBusy} value={reasonsForRejection} fieldName="reasonsForRejection" type="textarea" className="italic leading-tight" />
        </div>

        {/* Static Bilingual Validity Statement for Final IC */}
        <div className="grid grid-cols-2 border-x border-b border-black text-[8.5px] leading-tight font-bold italic">
          <div className="border-r border-black p-1 text-center">
            सामग्री को शीघ्र अति शीघ्र भेजा जाना चाहिए। प्रमाण पत्र सामग्री भेजने के लिए ३० दिन तक मान्य है। सभी प्रकार के पीएससी स्लीपर के लिए यह प्रमाणपत्र ९० दिनों तक मान्य रहेगा।
          </div>
          <div className="p-1 text-center">
            The material should be dispatched as early as possible. The certificate is valid for a period of 30 days for dispatch of stores. However, in the case of all types of PSC Sleepers, the certificate is valid for 90 days.
          </div>
        </div>
        </fieldset>
        {/* Bottom spacer — reserves space for physical printer footer */}
        <div style={{ minHeight: '20mm' }} />
      </div>
    </div>
  );
};

export default ErcFinalIc;
