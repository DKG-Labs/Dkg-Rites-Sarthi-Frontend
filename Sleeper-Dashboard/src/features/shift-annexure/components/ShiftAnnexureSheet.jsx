import React, { useMemo } from 'react';
import { buildSheetRows, ROW_DATA, TABLE_HEAD } from '../utils/shiftAnnexureConfig';
import {
    EMPTY_CELL,
    LETTER_REFERENCE,
    SHEET_TITLE,
    SIGNATURE_LABEL,
    SIGNATURE_ORG,
    SPECIFICATION,
} from '../utils/shiftAnnexureUtils';

const ROW_CLASS = {
    section: 'sa-row-section',
    subhead: 'sa-row-subhead',
    data: 'sa-row-data',
    note: 'sa-row-note',
};

const SheetRow = ({ row }) => (
    <tr className={ROW_CLASS[row.kind]}>
        {row.cells.map((cell, index) => {
            const Tag = row.kind === ROW_DATA ? 'td' : 'th';
            return (
                <Tag key={index} colSpan={cell.colSpan} style={cell.align ? { textAlign: cell.align } : undefined}>
                    {cell.content}
                </Tag>
            );
        })}
    </tr>
);

/** One sheet (date + shift + location) in the RITES Process Inspection Order for Sleeper format. */
const ShiftAnnexureSheet = ({ sheet, meta, specification = SPECIFICATION }) => {
    const rows = useMemo(() => buildSheetRows(sheet), [sheet]);
    const place = [meta?.companyName, meta?.value].filter(Boolean).join(' - ') || EMPTY_CELL;
    return (
        <article className="sa-sheet-page">
            <div className="sa-sheet-title">{SHEET_TITLE}</div>
            <div className="sa-meta-row">
                <div>
                    <span className="sa-meta-label">Date : </span>
                    <span className="sa-meta-value">{sheet.shiftDate}</span>
                </div>
                <div>
                    <span className="sa-meta-label">Place of Inspection: </span>
                    <span className="sa-meta-place">{place}</span>
                </div>
            </div>
            <div className="sa-meta-row">
                <div>
                    <span className="sa-meta-label">Shift: </span>
                    <span className="sa-meta-value">{sheet.shift}</span>
                </div>
                <div>
                    <span className="sa-meta-label">Location: </span>
                    <span className="sa-meta-value">{sheet.location || EMPTY_CELL}</span>
                </div>
            </div>
            <div className="sa-specs-box">
                <div className="sa-specs-left">{LETTER_REFERENCE}</div>
                <div className="sa-specs-right">{specification}</div>
            </div>
            <div className="sa-table-scroll">
                <table className="sa-annexure-table">
                    <colgroup>
                        <col className="sa-col-sr" />
                        <col className="sa-col-activity" />
                    </colgroup>
                    <thead>
                        <tr className="sa-row-head">
                            {TABLE_HEAD.map((cell) => <th key={cell.content} colSpan={cell.colSpan}>{cell.content}</th>)}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row, index) => <SheetRow key={index} row={row} />)}
                    </tbody>
                </table>
            </div>
            <div className="sa-sheet-footer">
                <div>
                    <div className="sa-sheet-footer-place">Place: {meta?.value || EMPTY_CELL}</div>
                    <div className="sa-sheet-footer-date">Date: {sheet.shiftDate}</div>
                </div>
                <div className="sa-signature">
                    <div className="sa-signature-line" />
                    <div className="sa-signature-label">{SIGNATURE_LABEL}</div>
                    <div className="sa-signature-org">{SIGNATURE_ORG}</div>
                </div>
            </div>
        </article>
    );
};

export default ShiftAnnexureSheet;
