import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { api } from '../services/api';
import SleeperItpAnnexure from '../components/annexures/SleeperItpAnnexure';
import SleeperRmAnnexures from '../components/annexures/SleeperRmAnnexures';
import SleeperFiAnnexures from '../components/annexures/SleeperFiAnnexures';

/*
 * Builds the system-generated ITP and annexure PDFs of a Sleeper call for the Case Letter dossier:
 * the same pages shown in "ITP & Annexures", rendered off-screen and captured page by page.
 */

const TURNOUT_KEYS = ['turnout', 'pnc', 'point', 'crossing', 't-45', 't45', '1 in 12', '1 in 8.5', 'rt-9790', 'rt-4218', 'rt-4865'];
const isTurnout = (c, a) => TURNOUT_KEYS.some((k) => `${c?.sleeperType || ''} ${c?.drawingNo || ''} ${a?.call?.sleeper_type || ''}`.toLowerCase().includes(k));

const annexureCache = new Map();
/** Annexure data of a call (one request per call no., reused for 60 s). */
export const fetchSleeperCallAnnexure = (callNo) => {
    const hit = annexureCache.get(callNo);
    if (hit && Date.now() - hit.at < 60000) return hit.promise;
    const promise = api.get('/sleeper-call-annexure', { params: { callNo } }).then((res) => {
        const data = res?.responseData;
        if (!data) throw new Error('No annexure data for this call');
        return data;
    });
    promise.catch(() => annexureCache.delete(callNo));
    annexureCache.set(callNo, { at: Date.now(), promise });
    return promise;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Renders `element` off-screen, waits until `isReady(host)` (max 30 s), captures each page into one A4 PDF. */
const renderToPdf = async (element, pageSelector, isReady = () => true, label = 'pdf') => {
    const t0 = performance.now();
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-20000px;top:0;width:1240px;background:#fff;z-index:-1;';
    document.body.appendChild(host);
    const root = createRoot(host);
    try {
        flushSync(() => root.render(element));
        for (let waited = 0; !isReady(host) && waited < 30000; waited += 250) await sleep(250);
        await Promise.all([...host.querySelectorAll('img')].map((img) => (img.complete ? null : new Promise((r) => { img.onload = r; img.onerror = r; }))));
        await sleep(100);
        const tReady = performance.now();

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
            // Orientation from the sheet's width (a long portrait sheet is not landscape)
            const landscape = page.offsetWidth > 1000;
            const orientation = landscape ? 'l' : 'p';
            const m = 6;
            const newPage = () => {
                if (!pdf) pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
                else pdf.addPage('a4', orientation);
            };
            newPage();
            const pw = pdf.internal.pageSize.getWidth();
            const ph = pdf.internal.pageSize.getHeight();
            const fitW = (pw - 2 * m) / canvas.width;              // mm per canvas px at full width
            const pageCanvasH = (ph - 2 * m) / fitW;                // canvas px that fit on one A4 page

            if (canvas.height <= pageCanvasH * 1.02) {
                const ratio = Math.min(fitW, (ph - 2 * m) / canvas.height);
                const w = canvas.width * ratio;
                pdf.addImage(canvas.toDataURL('image/jpeg', 0.72), 'JPEG', (pw - w) / 2, m, w, canvas.height * ratio);
                continue;
            }

            // Long sheet: full page width, continued on further A4 pages, breaking only between table rows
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
                if (!first) newPage();
                pdf.addImage(part.toDataURL('image/jpeg', 0.72), 'JPEG', m, m, pw - 2 * m, sliceH * fitW);
                first = false;
                start = end;
            }
        }
        const out = pdf.output('blob');
        // Where the time goes: data / register wait vs page capture (shown in the browser console)
        console.info(`[${label}] ${sheets.length} sheets · wait ${((tReady - t0) / 1000).toFixed(1)}s · capture ${((performance.now() - tReady) / 1000).toFixed(1)}s · ${(out.size / 1048576).toFixed(1)} MB`);
        return out;
    } finally {
        root.unmount();
        host.remove();
    }
};

/** ITP filled with the call's details and observed values. */
export const buildSleeperItpPdf = async (call, callNo) => {
    const annexure = await fetchSleeperCallAnnexure(callNo);
    return renderToPdf(<SleeperItpAnnexure call={call} annexure={annexure} />, '.sleeper-itp-sheet', undefined, `ITP ${callNo}`);
};

/** Raw-material annexures A–H followed by final-inspection annexures 1–4. */
export const buildSleeperAnnexuresPdf = async (call, callNo, ieName) => {
    const annexure = await fetchSleeperCallAnnexure(callNo);
    const spec = `Specification - ${isTurnout(call, annexure) ? 'IRS-T-45-2021' : 'IRS-T-39-2021'}`;
    // Annexure-1 loads the process register itself; wait until its loading note has gone
    const ready = (host) => !host.textContent.includes('Loading process inspection register');
    return renderToPdf(
        <div>
            <SleeperRmAnnexures annexure={annexure} ieName={ieName} />
            <SleeperFiAnnexures annexure={annexure} specification={spec} ieName={ieName} />
        </div>,
        '.sleeper-annexure-sheet, .sa-sheet-page',
        ready,
        `Annexures ${callNo}`,
    );
};
