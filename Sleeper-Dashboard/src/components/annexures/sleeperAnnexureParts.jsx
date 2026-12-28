import React from 'react';

/* Shared building blocks for the Sleeper call annexures, laid out as in the approved
   RITES Word document "PRESTRESSED CONCRETE SLEEPER TO IRS T-39/2021" (DOC. NO: QA/ER/GEN-51). */

import { cell, thCell, show } from './sleeperAnnexureUtils';

export const SERIF = '"Times New Roman", Times, serif';
export const SANS = 'Arial, Helvetica, sans-serif';
const B = '1px solid #000';

/** RITES 3-column page header used on every annexure page. */
export const PageHeader = ({ page, total = 17 }) => (
    <table style={{ width: '82%', margin: '0 auto 18px', borderCollapse: 'collapse' }}>
        <tbody>
            <tr>
                <td style={{ border: B, width: '27%', padding: '3px 6px', verticalAlign: 'top' }}>
                    <img src="/riteslogo.png" alt="RITES" style={{ height: 28, display: 'block' }} />
                    <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 14 }}>राइट्स लिमिटेड</div>
                    <div style={{ fontFamily: SANS, fontSize: 12.5 }}>(गुणवत्ता आश्वासन प्रभाग)</div>
                    <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 12.5 }}>RITES LTD</div>
                    <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 12.5 }}>(QA DIVISION)</div>
                </td>
                <td style={{ border: B, width: '38%', textAlign: 'center', verticalAlign: 'middle', padding: '3px 6px' }}>
                    <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 13 }}>निरीक्षण एवं जाँच योजना</div>
                    <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 16, textDecoration: 'underline' }}>INSPECTION &amp; TEST PLAN</div>
                    <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 13 }}>PRESTRESSED CONCRETE SLEEPER</div>
                    <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 13 }}>TO IRS T-39/2021</div>
                </td>
                <td style={{ border: B, padding: '3px 6px', verticalAlign: 'top', fontFamily: SANS, fontSize: 11, fontWeight: 700, lineHeight: 1.4 }}>
                    <div>दस्तावेज संख्या DOC. NO: QA/ER/GEN-51</div>
                    <div>निर्गत संख्या ISSUE NO: 01</div>
                    <div>पृष्ठ संख्या PAGE NO: <span style={{ fontWeight: 400, fontFamily: SERIF }}>{page}</span> of <span style={{ fontWeight: 400, fontFamily: SERIF }}>{total}</span></div>
                    <div>प्रभावी तारीख EFFECTIVE DATE: 17.11.2025</div>
                    <div>द्वारा अनुमोदित APPROVED BY: समूह महाप्रबंधक– GGMI/ER</div>
                </td>
            </tr>
        </tbody>
    </table>
);

/** IE signature block at the foot of a page. */
export const IeSign = ({ ieName }) => (
    <div style={{ textAlign: 'right', fontFamily: SERIF, fontSize: 13, marginTop: 22 }}>
        <div style={{ fontFamily: SANS }}>निरीक्षण अभियंता का नाम और हस्ताक्षर</div>
        <div>Name &amp; signature of IE{ieName ? `: ${ieName}` : ''}</div>
    </div>
);

/**
 * One annexure page. `code` is printed right-aligned (e.g. "ANNEXURE-B"), `title` is the
 * centred heading block, `landscape` widens the page for the register-style annexures.
 */
export const AnnexureSheet = ({ page, code, children, landscape, ieName, sign = false }) => (
    <article
        className="sleeper-annexure-sheet"
        style={{
            background: '#fff', padding: '18px 22px', margin: '0 auto 32px', maxWidth: landscape ? 1180 : 860,
            fontFamily: SERIF, color: '#000', lineHeight: 1.35, border: '1px solid #e2e8f0', borderRadius: 4, breakAfter: 'page',
        }}
    >
        <PageHeader page={page} />
        {code && <div style={{ textAlign: 'right', fontSize: 14, marginBottom: 8 }}>{code}</div>}
        {children}
        {sign && <IeSign ieName={ieName} />}
    </article>
);

/** "Label  =  ____value____ unit" line as printed above the Word tables. */
export const Line = ({ label, value, unit, sep = '=', labelWidth = 230 }) => (
    <div style={{ display: 'flex', alignItems: 'baseline', fontSize: 14, margin: '3px 0' }}>
        <span style={{ width: labelWidth, flex: 'none' }}>{label}</span>
        <span style={{ width: 18, flex: 'none' }}>{sep}</span>
        <span style={{ minWidth: 240, borderBottom: '1px solid #000', padding: '0 6px', fontWeight: 700 }}>{show(value) === '-' ? '\u00a0' : value}</span>
        {unit && <span style={{ marginLeft: 6 }}>{unit}</span>}
    </div>
);

/** Inline underlined blank: fills with the value, or stays a blank rule. */
export const U = ({ v, w = 90 }) => (
    <span style={{ display: 'inline-block', minWidth: w, borderBottom: '1px solid #000', textAlign: 'center', fontWeight: 700 }}>{show(v) === '-' ? '\u00a0' : v}</span>
);

/** Small "record n of m" caption separating repeated test records on the same annexure. */
export const RecordTag = ({ children }) => (
    <div style={{ fontFamily: SANS, fontSize: 11, color: '#475569', margin: '2px 0 6px' }}>{children}</div>
);

export const T = ({ children, style }) => (
    <table style={{ width: '100%', borderCollapse: 'collapse', margin: '6px 0 12px', ...style }}><tbody>{children}</tbody></table>
);
// Header cell: bold, vertically centred on a light grey band (same on every annexure table)
export const Th = ({ children, ...p }) => <td {...p} style={{ ...thCell, verticalAlign: 'middle', ...(p.style || {}), fontWeight: 700, background: '#f1f5f9' }}>{children}</td>;
export const Td = ({ children, ...p }) => <td {...p} style={{ ...cell, ...(p.style || {}) }}>{show(children)}</td>;

export const NoData = ({ text }) => (
    <div style={{ padding: '6px', fontFamily: SANS, fontSize: 11, color: '#64748b', textAlign: 'center' }}>{text}</div>
);
