import React, { useEffect, useState } from 'react';
import { fetchCallValueInfo, formatRupees } from '../services/callValueApi';
import '../styles/CallValueInfo.css';

/**
 * Parked call (call value rule): value incl. GST, park reason and mapped IEs –
 * Regular IEs in green (can take the call), non-regular in red with their type.
 */
const CallValueInfoModal = ({ call, onClose }) => {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchCallValueInfo(call.callNumber)
      .then((data) => active && setInfo(data))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [call.callNumber]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const ies = info?.mappedIes || [];

  return (
    <div className="cvi-backdrop" onClick={onClose}>
      <div className="cvi-modal" role="dialog" aria-modal="true" aria-labelledby="cvi-title" onClick={(e) => e.stopPropagation()}>
        <div className="cvi-head">
          <h3 id="cvi-title"><i className="fa-solid fa-scale-balanced" /> Call value check – {call.callNumber}</h3>
          <button type="button" className="cvi-close" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="cvi-body">
          {call.parkReason && <p className="cvi-reason">{call.parkReason}</p>}

          {loading ? (
            <div className="cvi-skeleton" aria-busy="true"><span /><span /><span /></div>
          ) : error ? (
            <p className="cvi-error">{error}</p>
          ) : (
            <>
              <div className="cvi-kpis">
                <div><span>Call value (incl. GST)</span><strong>{formatRupees(info?.callValue)}</strong></div>
                <div><span>Regular IE needed at</span><strong>{formatRupees(info?.limit)}</strong></div>
              </div>

              <div className="cvi-label">Mapped IEs</div>
              {ies.length === 0 ? (
                <p className="cvi-empty">No IE mapped to this call.</p>
              ) : (
                <ul className="cvi-ies">
                  {ies.map((ie) => (
                    <li key={ie.userId} className={ie.regular ? 'is-regular' : 'is-other'}>
                      <i className={`fa-solid ${ie.regular ? 'fa-circle-check' : 'fa-circle-xmark'}`} />
                      <span>{ie.name}{ie.employeeCode ? ` (${ie.employeeCode})` : ''}</span>
                      <em>{ie.regular ? 'Regular' : (ie.employmentType || 'Type not set')}</em>
                    </li>
                  ))}
                </ul>
              )}
              <p className="cvi-hint">Assign from Verify &amp; Accept or Reassign IE. Choosing a non-regular IE asks for confirmation and is saved in the call history.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default CallValueInfoModal;
