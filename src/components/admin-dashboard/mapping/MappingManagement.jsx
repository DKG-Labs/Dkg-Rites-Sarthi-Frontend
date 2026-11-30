import React, { Suspense, lazy, useState } from 'react';
import './MappingManagement.css';
import { TABS } from './mappingConstants';
import MappingSkeleton from './MappingSkeleton';

// Each tab's code (and its data) loads only when the tab is opened
const MappingDashboardTab = lazy(() => import('./MappingDashboardTab'));
const MappingWorkspaceTab = lazy(() => import('./MappingWorkspaceTab'));
const MappingConflictsTab = lazy(() => import('./MappingConflictsTab'));
const MappingRegistersTab = lazy(() => import('./MappingRegistersTab'));
const Mapping360Tab = lazy(() => import('./Mapping360Tab'));
const MappingAuditTab = lazy(() => import('./MappingAuditTab'));

// Register rows are about the plant for Main / Process IE (side A) and about the person / plant for the rest (side B).
const anchorSideOf = (category) => (category === 'main' || category === 'proc' ? 'A' : 'B');

/**
 * Admin -> Mapping. Tabs load their own data when opened.
 * notify(message, severity) shows the dashboard toast; classicView is the old IE Mapping list, kept until sign-off.
 */
export default function MappingManagement({ notify, classicView }) {
  const [tab, setTab] = useState('dash');
  const [regFilters, setRegFilters] = useState({ category: 'main', product: '', status: '' });
  const [wsStart, setWsStart] = useState({ category: 'main', product: 'ERC', side: 'A', anchorId: '' });
  const [version, setVersion] = useState(0);
  const onChanged = () => setVersion((v) => v + 1);

  const openRegister = (category, status) => {
    setRegFilters({ category, product: '', status });
    setTab('reg');
  };
  const openWorkspace = (row) => {
    setWsStart({ category: row.category, product: row.product || 'ERC', side: anchorSideOf(row.category), anchorId: row.id });
    setTab('ws');
  };

  return (
    <div className="mm">
      <nav className="mm-tabs" role="tablist" aria-label="Mapping sections">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'on' : ''}
            onClick={() => setTab(t.key)}>{t.label}</button>
        ))}
      </nav>
      <Suspense fallback={<MappingSkeleton rows={6} />}>
      <div role="tabpanel" key={`${tab}-${tab === 'ws' ? 0 : version}`}>
        {tab === 'dash' && <MappingDashboardTab onOpenRegister={openRegister} onOpenConflicts={() => setTab('conf')} />}
        {tab === 'ws' && <MappingWorkspaceTab start={wsStart} notify={notify} onChanged={onChanged} />}
        {tab === 'conf' && <MappingConflictsTab onEdit={openWorkspace} onChanged={onChanged} notify={notify} />}
        {tab === 'reg' && <MappingRegistersTab filters={regFilters} onFilters={setRegFilters} onEdit={openWorkspace} notify={notify} />}
        {tab === 'v360' && <Mapping360Tab />}
        {tab === 'aud' && <MappingAuditTab notify={notify} />}
        {tab === 'classic' && classicView}
      </div>
      </Suspense>
    </div>
  );
}
