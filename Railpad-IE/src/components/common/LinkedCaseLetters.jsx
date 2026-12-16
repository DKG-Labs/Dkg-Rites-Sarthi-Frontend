import React, { useEffect, useState } from 'react';
import { fetchLinkedCaseLetters, downloadOrNotifyCaseLetter } from '../../services/caseLetterService';
import './LinkedCaseLetters.css';

const STAGE_LABEL = { RAW_MATERIAL: 'Raw Material', PROCESS: 'Process' };

/**
 * "Call Documents": case letters of the RM / Process calls the vendor raised this call against, each downloadable.
 * The list holds only metadata (call no, file name); the PDF is read from Azure only when Download is clicked.
 * Shared copy: keep identical in src/components/common and Railpad-IE/src/components/common.
 */
const LinkedCaseLetters = ({ callNo, onNotify }) => {
  const [letters, setLetters] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busyCall, setBusyCall] = useState(null);
  const [inlineMsg, setInlineMsg] = useState('');
  // Screens without a toast helper show the message inside the card
  const notify = (msg, type) => (onNotify ? onNotify(msg, type) : setInlineMsg(msg));

  useEffect(() => {
    if (!callNo) return undefined;
    let alive = true;
    setLoading(true);
    fetchLinkedCaseLetters(callNo)
      .then((rows) => { if (alive) setLetters(rows); })
      .catch(() => { if (alive) setLetters([]); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [callNo]);

  const download = (linkedCallNo) => {
    setBusyCall(linkedCallNo);
    setInlineMsg('');
    downloadOrNotifyCaseLetter(linkedCallNo, {
      onNotFound: () => notify('Call document not found for this call no', 'warning'),
      onError: () => notify('Could not download the call document. Please try again.', 'error'),
    }).finally(() => setBusyCall(null));
  };

  if (!callNo) return null;

  return (
    <section className="lcl-card" aria-label="Call documents">
      <h3 className="lcl-title">Call Documents</h3>
      {loading ? (
        <div className="lcl-skeleton" />
      ) : letters.length === 0 ? (
        <p className="lcl-empty">No linked raw material or process calls</p>
      ) : (
        <ul className="lcl-list">
          {letters.map((l) => (
            <li key={l.callNo} className="lcl-item">
              <span className="lcl-stage">{STAGE_LABEL[l.stage] || l.stage}</span>
              <span className="lcl-call">{l.callNo}</span>
              {l.hasCaseLetter && l.fileName && <span className="lcl-file" title={l.fileName}>{l.fileName}</span>}
              {l.hasCaseLetter ? (
                <button
                  type="button"
                  className="lcl-btn"
                  disabled={busyCall === l.callNo}
                  onClick={() => download(l.callNo)}
                >
                  {busyCall === l.callNo ? 'Downloading…' : 'Case letter'}
                </button>
              ) : (
                <span className="lcl-none">Case letter not uploaded</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {inlineMsg && <p className="lcl-msg" role="status">{inlineMsg}</p>}
    </section>
  );
};

export default LinkedCaseLetters;
