import React from 'react';
import { getMappingSummary } from '../../../services/mappingMgmtService';
import { STATUSES, STATUS_LABEL } from './mappingConstants';
import useMappingRequest from './useMappingRequest';
import StatusBar from './StatusBar';
import MappingSkeleton from './MappingSkeleton';
import MappingError from './MappingError';

const fmt = (n) => Number(n || 0).toLocaleString('en-IN');
const pct = (done, total) => (total ? Math.round((done / total) * 100) : 0);

/** One figure per status; a zero reads as a quiet dash so real numbers stand out. */
function StatusFigures({ counts }) {
  return STATUSES.map((s) => (
    <span key={s} className={`mm-fig ${counts[s] ? '' : 'mm-zero'}`}>{counts[s] ? fmt(counts[s]) : '–'}</span>
  ));
}

/** Ledger-style rows: name, stacked bar, % complete, then one aligned column per status. */
function StatusTable({ title, note, rows, onRow }) {
  return (
    <section className="mm-card mm-ledger">
      <div className="mm-ledger-head">
        <h3>{title}</h3>
        {note && <span className="mm-mut">{note}</span>}
      </div>
      <div className="mm-ledger-row mm-ledger-cols" aria-hidden="true">
        <span />
        <span />
        <span className="mm-fig">Done</span>
        {STATUSES.map((s) => <span key={s} className="mm-fig"><i className={`mm-dot mm-bg-${s}`} />{STATUS_LABEL[s]}</span>)}
      </div>
      {rows.map((r) => {
        const done = r.counts.completed || 0;
        const content = (
          <>
            <span className="mm-ledger-name">{r.label}<small>{fmt(r.total)}</small></span>
            <StatusBar counts={r.counts} />
            <span className="mm-fig mm-strong">{pct(done, r.total)}%</span>
            <StatusFigures counts={r.counts} />
          </>
        );
        return onRow
          ? <button key={r.key} type="button" className="mm-ledger-row" onClick={() => onRow(r.key)}>{content}</button>
          : <div key={r.key} className="mm-ledger-row">{content}</div>;
      })}
    </section>
  );
}

/** Overall completion, then categories / RIOs / products as aligned rows. Clicking a row opens its register. */
export default function MappingDashboardTab({ onOpenRegister, onOpenConflicts }) {
  const { data, loading, error, reload } = useMappingRequest((signal) => getMappingSummary(signal), []);

  if (loading && !data) return <MappingSkeleton rows={6} />;
  if (error) return <MappingError message={error} onRetry={reload} />;
  if (!data) return null;

  const categories = data.categories.map((c) => ({ key: c.code, label: c.label, total: c.total, counts: c.counts }));
  const groups = (list) => list.map((g) => ({ key: g.key, label: g.label, total: g.total, counts: g.counts }));

  return (
    <>
      <section className="mm-card mm-summary">
        <div className="mm-summary-figure">
          <b>{data.percent}%</b>
          <span>of {fmt(data.total)} mappings complete</span>
        </div>
        <div className="mm-summary-stats">
          {STATUSES.map((s) => (
            <button key={s} type="button" className="mm-stat"
              onClick={() => (s === 'conflict' ? onOpenConflicts() : onOpenRegister('main', s))}>
              <span><i className={`mm-dot mm-bg-${s}`} />{STATUS_LABEL[s]}</span>
              <b className={s === 'conflict' && data.counts[s] ? 'mm-danger-text' : ''}>{fmt(data.counts[s])}</b>
            </button>
          ))}
        </div>
        <div className="mm-summary-bar"><StatusBar counts={data.counts} /></div>
      </section>

      <StatusTable title="By mapping category" note="Select a row to open its register" rows={categories} onRow={(code) => onOpenRegister(code, '')} />

      <div className="mm-split">
        <StatusTable title="By RIO" rows={groups(data.byRio)} />
        <StatusTable title="Plant mapping by product" note={`Main + Process IE · ${data.minProcessIes} Process IEs per plant`} rows={groups(data.byProduct)} />
      </div>
    </>
  );
}
