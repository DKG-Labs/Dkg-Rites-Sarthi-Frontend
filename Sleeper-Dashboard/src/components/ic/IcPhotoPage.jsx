import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

// Same lookup as calculateSignatureCoords: the IE signature box of IC page 1
const findIeBox = (page) => page?.querySelector('.ie-signature-box')
  || Array.from(page?.querySelectorAll('div, td, span') || [])
    .find(el => el.textContent && (el.textContent.includes('Inspecting Engineer') || el.textContent.includes('निरीक्षण अभियंता')));

// Innermost element whose text contains one of the labels
const findLabel = (page, labels) => {
  const all = Array.from(page.querySelectorAll('td, th, div, span, p'));
  for (const label of labels) {
    const hits = all.filter(el => el.textContent && el.textContent.includes(label));
    if (hits.length) return hits.reduce((a, b) => (a.contains(b) ? b : a));
  }
  return null;
};

/**
 * Height of page 1's top part to repeat on page 2: down to the end of the Consignee / Purchasing Authority row.
 * Cut at the top edge of the Description cell (works for nested tables and div layouts alike), so nothing of the
 * Description / Drg. No. / QAP No. box shows; else after the Consignee cell, else 40% of the page.
 */
const headerHeight = (page) => {
  const pageTop = page.getBoundingClientRect().top;
  const cellOf = (el) => el && (el.closest('td, th') || el);
  const consignee = cellOf(findLabel(page, ['Purchasing Authority', 'Consignee (Manufacturer', 'Consignee']));
  const description = cellOf(findLabel(page, ['Description']));
  const consigneeTop = consignee ? consignee.getBoundingClientRect().top : null;
  if (description && (consigneeTop == null || description.getBoundingClientRect().top > consigneeTop)) {
    // Cut at the top of the whole Description row (a label lower in its row would leave part of the row showing)
    const floor = consignee ? consignee.getBoundingClientRect().bottom - 1 : -Infinity;
    let top = description.getBoundingClientRect().top;
    for (let p = description.parentElement; p && p !== page; p = p.parentElement) {
      const t = p.getBoundingClientRect().top;
      if (t < floor) break;
      top = Math.min(top, t);
    }
    return Math.floor(top - pageTop);
  }
  if (consignee) return Math.ceil(consignee.getBoundingClientRect().bottom - pageTop) + 1;
  return Math.round(page.offsetHeight * 0.4);
};

/**
 * IC page 2: page 1's header (copied and cut after the Consignee / Purchasing Authority row), then the inspection
 * image with its remark and geo-location. It keeps page 1's size and places its "Inspecting Engineer" box exactly
 * where page 1 has it, so one e-sign request (all pages, same position) signs below the image too.
 */
const IcPhotoPage = ({ photo }) => {
  const pageRef = useRef(null);
  const headerRef = useRef(null);
  const footerRef = useRef(null);
  const [layout, setLayout] = useState({ width: null, height: null, header: 0, footer: null, sign: null });
  // Page 1 changes width without a React render (window resize, PDF export sets it to A4): re-measure then too.
  // Attached once the photo page is on screen (the photo loads after the IC, so not at first render)
  const [, setResizeTick] = useState(0);
  useEffect(() => {
    const first = pageRef.current?.parentElement?.querySelector('.certificate-page');
    if (!first || first === pageRef.current || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => setResizeTick(t => t + 1));
    observer.observe(first);
    return () => observer.disconnect();
  }, [photo]);

  // Runs after every render so the copied header follows edits on page 1; state changes only when sizes change
  // No dependency list on purpose: re-measure after every render; setLayout only fires when a size changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const page = pageRef.current;
    const first = page?.parentElement?.querySelector('.certificate-page');
    if (!first || first === page || !headerRef.current) return;

    const clone = first.cloneNode(true);
    clone.querySelectorAll('button, .no-print').forEach(el => el.remove());
    clone.querySelectorAll('input, textarea, select').forEach(el => el.setAttribute('tabindex', '-1'));
    // Not a certificate page itself (the PDF counts those), but keep page 1's exact box so the cut lines up:
    // its class-based padding / width would otherwise be lost and the copy would sit higher than page 1
    const pageStyle = window.getComputedStyle(first);
    clone.removeAttribute('class');
    clone.style.margin = '0';
    clone.style.boxSizing = 'border-box';
    clone.style.width = `${first.offsetWidth}px`;
    clone.style.padding = pageStyle.padding;
    clone.style.border = pageStyle.border;
    // This page's own numbers on the copied header: continuation sheet no. = its position (page 1 → 0),
    // "Page X of N" with N = all IC pages including this one
    const allPages = Array.from(page.parentElement.querySelectorAll('.certificate-page'));
    const sheetNo = allPages.indexOf(page);
    Array.from(clone.querySelectorAll('div, span, td')).filter(el => /^\s*Contains \d+ Continuation Sheets?\s*$/.test(el.textContent))
      .forEach(el => { el.textContent = `Contains ${sheetNo} Continuation ${sheetNo === 1 ? 'Sheet' : 'Sheets'}`; });
    Array.from(clone.querySelectorAll('div, span, td')).filter(el => /^\s*Page \d+ of \d+\s*$/.test(el.textContent))
      .forEach(el => { el.textContent = `Page ${sheetNo + 1} of ${allPages.length}`; });
    headerRef.current.replaceChildren(clone);
    // Second copy for the bottom rows from the seal row on (Seal pattern / Facsimile / Inspecting Engineer)
    footerRef.current?.replaceChildren(clone.cloneNode(true));

    const pageRect = first.getBoundingClientRect();
    // Cut lines measured on the copy itself: buttons / .no-print removed from it move its rows up vs page 1
    const cloneTop = clone.getBoundingClientRect().top;
    const sealLabel = findLabel(clone, ['Pattern of sealing', 'Seal/Stamping Pattern']);
    // Table layout: its <tr>; div layout: label → cell → row
    const sealRow = sealLabel && (sealLabel.closest('tr') || sealLabel.parentElement?.parentElement);
    const footerTop = sealRow ? Math.floor(sealRow.getBoundingClientRect().top - cloneTop) - 1 : null;
    const box = findIeBox(first)?.getBoundingClientRect();
    // Closing line under the copied header: spans the IC table (the cut removes the next row's top border)
    const consigneeCell = findLabel(first, ['Purchasing Authority', 'Consignee']);
    const table = consigneeCell?.closest('table')?.getBoundingClientRect();
    const next = {
      width: first.offsetWidth,
      height: first.offsetHeight,
      header: headerHeight(clone),
      footer: footerTop,
      rule: table ? { left: table.left - pageRect.left, width: table.width } : null,
      sign: box ? { left: box.left - pageRect.left, top: box.top - pageRect.top, width: box.width, height: box.height } : null
    };
    setLayout(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  });

  if (!photo) return null;
  const { width, height, header, footer, sign, rule } = layout;
  // Image area: from below the header to just above the copied bottom rows / signature box (fixed before measuring)
  const imageTop = header + 12;
  const imageBottom = footer ?? sign?.top;
  // Image + remark block ends 12px above the bottom rows; the image takes whatever height is left
  const blockHeight = imageBottom ? Math.max(260, imageBottom - imageTop - 12) : 560;

  return (
    <div ref={pageRef} className="certificate-page ic-photo-page" style={{
      position: 'relative', boxSizing: 'border-box', background: '#fff', color: '#000', fontFamily: 'Arial, sans-serif',
      width: width ? `${width}px` : '210mm', height: height ? `${height}px` : '297mm', marginTop: '16px', overflow: 'hidden'
    }}>
      {/* Page 1 header, cut after the Consignee / Purchasing Authority row */}
      <div aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: `${header}px`, overflow: 'hidden', pointerEvents: 'none' }}>
        <div ref={headerRef} />
      </div>
      {rule && header > 0 && (
        <div aria-hidden="true" style={{ position: 'absolute', top: `${header - 1}px`, left: `${rule.left}px`, width: `${rule.width}px`, borderTop: '1px solid #000' }} />
      )}

      {/* Inspection image with remark and geo-location, below the header */}
      <div style={{ position: 'absolute', top: `${imageTop}px`, left: '24px', right: '24px', height: `${blockHeight}px`, display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontWeight: 700, fontSize: '12.5px', marginBottom: '6px' }}>Lot photo with Inspecting Engineer</div>
        <div style={{ border: '1px solid #000', flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <img src={photo.imageSrc || photo.src} alt="Inspection" crossOrigin="anonymous"
            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
        </div>
        <table style={{ width: '100%', marginTop: '8px', borderCollapse: 'collapse', fontSize: '11.5px' }}>
          <tbody>
            <tr>
              <td style={{ border: '1px solid #000', padding: '5px 8px', width: '22%', fontWeight: 700 }}>Remark</td>
              <td style={{ border: '1px solid #000', padding: '5px 8px' }} colSpan={3}>{photo.remarks}</td>
            </tr>
            <tr>
              <td style={{ border: '1px solid #000', padding: '5px 8px', fontWeight: 700 }}>Latitude / Longitude</td>
              <td style={{ border: '1px solid #000', padding: '5px 8px' }}>
                {photo.latitude != null ? `${photo.latitude}, ${photo.longitude}` : 'Not available'}
              </td>
              <td style={{ border: '1px solid #000', padding: '5px 8px', width: '16%', fontWeight: 700 }}>Captured on</td>
              <td style={{ border: '1px solid #000', padding: '5px 8px' }}>{photo.capturedAt || '-'}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Page 1's bottom rows, copied at the same position (its IE box keeps the same e-sign coordinates) */}
      <div aria-hidden="true" style={{ position: 'absolute', top: `${footer ?? 0}px`, left: 0, right: 0, bottom: 0, overflow: 'hidden', pointerEvents: 'none', display: footer != null ? 'block' : 'none' }}>
        <div ref={footerRef} style={{ marginTop: `-${footer ?? 0}px` }} />
      </div>

      {/* Fallback signature box at page 1's IE position when the bottom rows are not found */}
      {footer == null && <div className="ic-photo-sign" style={sign
        ? { position: 'absolute', left: `${sign.left}px`, top: `${sign.top}px`, width: `${sign.width}px`, height: `${sign.height}px`,
            display: 'flex', alignItems: 'flex-end', justifyContent: 'center', fontSize: '11.5px', fontWeight: 700 }
        : { position: 'absolute', right: '40px', bottom: '60px', fontSize: '11.5px', fontWeight: 700 }}>
        निरीक्षण अभियंता / Inspecting Engineer
      </div>}
    </div>
  );
};

export default IcPhotoPage;
