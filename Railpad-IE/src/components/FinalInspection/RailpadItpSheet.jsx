import React from 'react';
import { getRailpadItp, itpObservation, itpLotSizes, ITP_DOCS, ITP_NOTES, ITP_IMPORTANT } from '../../utils/railpadItp';

/**
 * Rail Pad Inspection & Test Plan sheet (portrait) for an RPF call.
 * `logoHeader` is the shared RITES header; data is the merged /railpad-annexures/itp response.
 */
const Item = ({ no, label, children }) => (
  <div className="rpi-item">
    <span className="rpi-no">{no}</span>
    <span className="rpi-label">{label}</span>
    <span className="rpi-value">{children}</span>
  </div>
);

// `edits` (ITP S.No. → text) are the IE-edited observations; they replace the system text
const RailpadItpSheet = ({ data, ncr, drawingNo, logoHeader, edits = {} }) => {
  const itp = getRailpadItp(ncr);
  const { header = {} } = data;

  return (
    <>
      {logoHeader}
      <div className="rpi-case">
        <span>Call No.: <b>{data.callNo || '-'}</b></span>
        <span>Case No.: <b>{data.ibsCaseNo || '-'}</b></span>
        <span>Book No: <b>{header.bookNo}</b></span>
        <span>Set No: <b>{header.setNo}</b></span>
      </div>

      <Item no="1." label="Specification / Drawing :">{itp.drawing(String(data.drawingNo || '').trim(), drawingNo)}</Item>
      <Item no="2." label="Date of Inspection :"><b>{header.inspectionDate}</b></Item>
      <Item no="3." label="Place of Inspection :"><b>{header.placeOfInspection}</b></Item>
      <Item no="4." label="Size of lot :"><b>{itpLotSizes(data)}</b> <span className="rpi-muted">{itp.lotRule}</span></Item>
      <Item no="5." label="Size of Sample :"><b>As per Table Below</b></Item>

      <div className="rpi-block">
        <div className="rpi-sub">{itp.sampleA.title}</div>
        <table className="rpa-table rpi-small">
          <thead><tr><th>Quantity of Pads</th><th>Number of Samples</th></tr></thead>
          <tbody>{itp.sampleA.rows.map(r => <tr key={r[0]}><td className="rpa-c">{r[0]}</td><td className="rpa-c">{r[1]}</td></tr>)}</tbody>
        </table>
        <div className="rpi-muted">{itp.sampleA.note}</div>

        <div className="rpi-sub">B. Scheme of Testing as per Clause 11.3.1 &amp; Appendix &apos;O&apos; of IRS T-55-2025</div>
        <table className="rpa-table">
          <thead><tr><th>S.No.</th><th>Tests/Checks</th><th>No. of Samples to be drawn per lot</th><th>No. of Samples to be tested</th></tr></thead>
          <tbody>
            {itp.scheme.map((r, i) => (
              <tr key={i} className={r[2] || r[3] ? '' : 'rpi-group'}>
                <td className="rpa-c">{r[0]}</td><td>{r[1]}</td><td className="rpa-c">{r[2]}</td><td className="rpa-c">{r[3]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {itp.schemeNotes.map(n => <p key={n} className="rpi-note">{n}</p>)}
      </div>

      <Item no="6." label="Document Verification :" />
      <div className="rpi-block">
        {[...ITP_DOCS, ...itp.extraDocs].map(d => <div key={d} className="rpi-doc">{d}</div>)}
      </div>

      <Item no="7." label="Tests/Checks (to be witnessed/conducted by inspector):-" />
      <table className="rpa-table rpi-tests">
        <thead>
          <tr><th>S.No.</th><th>Parameter</th><th>Value Specified</th><th>Observations</th><th>Remarks</th></tr>
        </thead>
        <tbody>
          {itp.tests.map((t, i) => (t.section
            ? <tr key={i} className="rpi-group"><td colSpan={5}>{t.section}</td></tr>
            : (
              <tr key={i}>
                <td className="rpa-c">{t.sno}</td>
                <td>{t.param}</td>
                <td className="rpi-spec">{t.spec}</td>
                <td className="rpi-obs">{edits[t.sno] ?? itpObservation(t, data, ncr)}</td>
                <td className="rpi-ref">{t.ref}</td>
              </tr>
            )))}
        </tbody>
      </table>

      <div className="rpi-block">
        <div className="rpi-sub">Note:</div>
        {ITP_NOTES.map(n => <p key={n} className="rpi-note">{n}</p>)}
        <div className="rpi-sub">Important:</div>
        {ITP_IMPORTANT.map(n => <p key={n} className="rpi-note">{n}</p>)}
      </div>
    </>
  );
};

export default RailpadItpSheet;
