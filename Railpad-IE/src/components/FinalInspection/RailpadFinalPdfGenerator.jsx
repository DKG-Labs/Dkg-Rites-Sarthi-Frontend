import React, { useEffect, useRef, useState } from 'react';
import { RailpadSheets, railpadAnnexureList, sheetsToPdf } from './RailpadFinalAnnexures';
import { getRailpadAnnexure, mergeAnnexureResponses, callNoOf } from '../../services/railpadFinalAnnexureService';
import { getRailpadItpEdits } from '../../services/railpadItpObservationService';
import './RailpadFinalAnnexures.css';

/**
 * Off-screen builder of the RPF case-letter documents: the Rail Pad ITP (with IE-edited observations) and
 * Annexures I–VIII, from one /railpad-annexures/itp request. Calls onPdfReady({ ITP, RELEVANT_ANNEXURES }) with
 * PDF blobs, or onPdfReady(null, reason) when nothing could be built.
 */
const RailpadFinalPdfGenerator = ({ call, onPdfReady }) => {
  const [state, setState] = useState(null); // { data, edits }
  const itpRef = useRef(null);
  const annexRef = useRef(null);
  const doneRef = useRef(false);

  useEffect(() => {
    let alive = true;
    Promise.all([getRailpadAnnexure('itp', call), getRailpadItpEdits(callNoOf(call))])
      .then(([itp, edits]) => {
        if (!alive) return;
        const merged = mergeAnnexureResponses([itp]);
        if (!merged) throw new Error('No final inspection data');
        const ieName = merged.header.ieName || call?.ieName || call?.assignedIeName || call?.assignedToUserName || '';
        setState({ data: { ...merged, header: { ...merged.header, ieName } }, edits });
      })
      .catch(() => { if (alive && !doneRef.current) { doneRef.current = true; onPdfReady(null, 'ITP / Annexures could not be generated.'); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Once the sheets are on the page, capture each set into its own PDF
  useEffect(() => {
    if (!state || doneRef.current) return undefined;
    const timer = setTimeout(async () => {
      try {
        const ieName = state.data.header.ieName;
        const toBlob = async (el) => {
          const pages = el?.querySelectorAll('.rpa-page');
          return pages?.length ? (await sheetsToPdf(pages, ieName)).output('blob') : null;
        };
        const ITP = await toBlob(itpRef.current);
        const RELEVANT_ANNEXURES = await toBlob(annexRef.current);
        doneRef.current = true;
        onPdfReady({ ITP, RELEVANT_ANNEXURES });
      } catch {
        doneRef.current = true;
        onPdfReady(null, 'ITP / Annexures could not be generated.');
      }
    }, 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  if (!state) return null;
  const list = railpadAnnexureList(state.data);
  return (
    <>
      <div ref={itpRef} className="rpa-pages">
        <RailpadSheets data={state.data} annexures={list.filter(a => a.kind === 'itp')} edits={state.edits} />
      </div>
      <div ref={annexRef} className="rpa-pages">
        <RailpadSheets data={state.data} annexures={list.filter(a => a.kind !== 'itp')} />
      </div>
    </>
  );
};

export default RailpadFinalPdfGenerator;
