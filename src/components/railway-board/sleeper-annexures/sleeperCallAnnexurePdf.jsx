import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { API_BASE_URL, getAuthHeaders } from '../../../services/apiConfig';
import SleeperItpAnnexure from './SleeperItpAnnexure';
import SleeperRmAnnexures from './SleeperRmAnnexures';
import SleeperFiAnnexures from './SleeperFiAnnexures';

/**
 * Railway Board "Annexures" for a Sleeper call: one PDF with the ITP followed by annexures A–H and 1–4,
 * built from the call's current records in the current format (same layout as the IE's generated documents).
 */

export const TURNOUT_KEYS = ['turnout', 'pnc', 'point', 'crossing', 't-45', 't45', 'irs-t-45', '1 in 12', '1 in 8.5', 'rt-9790', 'rt-4218', 'rt-4865'];

/** ITP header values + turnout flag from the annexure response and the IC list row. */
export const sleeperCallContext = (callNo, data, record) => {
    const c = data?.call || {};
    const sleeperType = c.sleeper_type || record?.productType || record?.sleeperType || '';
    const turnout = TURNOUT_KEYS.some((k) => String(sleeperType).toLowerCase().includes(k));
    const itpCall = {
        callNo,
        sleeperType,
        drawingNo: (String(sleeperType).match(/RT-\d+/i) || [sleeperType])[0],
        bookNo: record?.bookNo,
        setNo: record?.setNo,
        caseNo: record?.caseNo,
        inspectionDate: c.desired_inspection_date,
        placeOfInspection: record?.vendorName || record?.vendor || c.plant_id,
        qtyOffered: c.total_offered,
    };
    return { sleeperType, turnout, itpCall };
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const fetchAnnexure = async (callNo) => {
    const res = await fetch(`${API_BASE_URL}/api/sleeper-call-annexure?callNo=${encodeURIComponent(callNo)}`, { headers: getAuthHeaders() });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.responseStatus?.message || `Request failed (${res.status})`);
    return body?.responseData || null;
};

/** Renders off-screen, one PDF page per sheet; a sheet longer than A4 continues on further pages (breaks between rows). */
const renderToPdf = async (element, pageSelector, isReady) => {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-20000px;top:0;width:1240px;background:#fff;z-index:-1;';
    document.body.appendChild(host);
    const root = createRoot(host);
    try {
        flushSync(() => root.render(element));
        for (let waited = 0; !isReady(host) && waited < 30000; waited += 250) await sleep(250);
        await Promise.all([...host.querySelectorAll('img')].map((img) => (img.complete ? null : new Promise((r) => { img.onload = r; img.onerror = r; }))));
        await sleep(150);

        const sheets = [...host.querySelectorAll(pageSelector)];
        if (sheets.length === 0) throw new Error('Nothing to print');
        const sheetSet = new Set(sheets);
        let pdf = null;
        for (const page of sheets) {
            // Same layout as on screen (the sheet stays in place); html2canvas skips the other sheets and the
            // rest of the app while it copies the document, so each capture stays small and fast
            const canvas = await html2canvas(page, {
                scale: 1.15, useCORS: true, backgroundColor: '#ffffff', logging: false,
                ignoreElements: (el) => (el.parentNode === document.body && el !== host && el.tagName !== 'HEAD')
                    || (sheetSet.has(el) && el !== page),
            });
            const orientation = page.offsetWidth > 1000 ? 'l' : 'p';
            const m = 6;
            if (!pdf) pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
            else pdf.addPage('a4', orientation);
            const doc = pdf;
            const pw = doc.internal.pageSize.getWidth();
            const ph = doc.internal.pageSize.getHeight();
            const fitW = (pw - 2 * m) / canvas.width;
            const pageCanvasH = (ph - 2 * m) / fitW;

            if (canvas.height <= pageCanvasH * 1.02) {
                const ratio = Math.min(fitW, (ph - 2 * m) / canvas.height);
                const w = canvas.width * ratio;
                doc.addImage(canvas.toDataURL('image/jpeg', 0.72), 'JPEG', (pw - w) / 2, m, w, canvas.height * ratio);
                continue;
            }

            const pxPerCss = canvas.width / Math.max(1, page.offsetWidth);
            const top = page.getBoundingClientRect().top;
            const breaks = [...page.querySelectorAll('tr')]
                .map((r) => (r.getBoundingClientRect().bottom - top) * pxPerCss)
                .filter((b) => b > 0)
                .sort((x, y) => x - y);
            let start = 0;
            let first = true;
            while (start < canvas.height - 1) {
                let end = Math.min(canvas.height, start + pageCanvasH);
                if (end < canvas.height) {
                    let best = -1;
                    for (const b of breaks) { if (b > start + 60 && b <= end) best = b; }
                    if (best > 0) end = best;
                }
                const sliceH = Math.max(1, Math.round(end - start));
                const part = document.createElement('canvas');
                part.width = canvas.width;
                part.height = sliceH;
                const ctx = part.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, part.width, part.height);
                ctx.drawImage(canvas, 0, Math.round(start), canvas.width, sliceH, 0, 0, canvas.width, sliceH);
                if (!first) doc.addPage('a4', orientation);
                doc.addImage(part.toDataURL('image/jpeg', 0.72), 'JPEG', m, m, pw - 2 * m, sliceH * fitW);
                first = false;
                start = end;
            }
        }
        return pdf.output('blob');
    } finally {
        root.unmount();
        host.remove();
    }
};

/** ITP + RM annexures A–H + final-inspection annexures 1–4 of one Sleeper call, as a PDF blob. */
export const buildSleeperCallAnnexuresPdf = async (callNo, record) => {
    const data = await fetchAnnexure(callNo);
    const { turnout, itpCall } = sleeperCallContext(callNo, data, record);
    const spec = `Specification - ${turnout ? 'IRS-T-45-2021' : 'IRS-T-39-2021'}`;
    // Annexure-1 loads the process register itself; wait until its loading note has gone
    const ready = (host) => !host.textContent.includes('Loading process inspection register');
    return renderToPdf(
        <div>
            <SleeperItpAnnexure call={itpCall} annexure={data} />
            <SleeperRmAnnexures annexure={data} />
            <SleeperFiAnnexures annexure={data} turnout={turnout} specification={spec} />
        </div>,
        '.sleeper-itp-sheet, .sleeper-annexure-sheet, .sa-sheet-page',
        ready,
    );
};
