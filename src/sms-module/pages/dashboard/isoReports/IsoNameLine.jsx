/* eslint-disable */
import React from "react";

/** ISO sheet footer: signature line + the IE name(s) who filled the shift's data (dots when unknown). */
const IsoNameLine = ({ name }) => (
  <div style={{ textAlign: "right", marginTop: 24, marginRight: 24, fontSize: 12 }}>
    <div>हस्ताक्षर / Signature: ..............................</div>
    <div style={{ marginTop: 10 }}>नाम / Name: {name || ".............................."}</div>
  </div>
);

export default IsoNameLine;
