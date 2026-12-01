import React, { useEffect, useState } from 'react';
import SearchSelect from '../../railpad-rejection-basket/SearchSelect';
import { getMappingAnchors, getMappingCandidates, saveMapping } from '../../../services/mappingMgmtService';
import { CATEGORIES, PRODUCTS, categoryOf, formatRoles } from './mappingConstants';
import useMappingRequest, { useDebounced } from './useMappingRequest';
import MappingSkeleton from './MappingSkeleton';
import MappingError from './MappingError';
import MappingCandidateList from './MappingCandidateList';

/**
 * Map in either direction (e.g. Plant → IEs or IE → Plants). Both update the same records.
 * The backend checks every rule on save; nothing is saved if one fails.
 */
export default function MappingWorkspaceTab({ start, notify, onChanged }) {
  const [category, setCategory] = useState(start.category);
  const [product, setProduct] = useState(start.product || 'ERC');
  const [side, setSide] = useState(start.side || 'A');
  const [anchorId, setAnchorId] = useState(start.anchorId || '');
  const [q, setQ] = useState('');
  const query = useDebounced(q);
  const cat = categoryOf(category);
  const productParam = cat.product ? product : '';
  const sideLabel = (s) => (s === 'A' ? `${cat.a} → ${cat.b}` : `${cat.b} → ${cat.a}`);

  useEffect(() => {
    setCategory(start.category);
    setProduct(start.product || 'ERC');
    setSide(start.side || 'A');
    setAnchorId(start.anchorId || '');
  }, [start]);

  const anchors = useMappingRequest(
    (signal) => getMappingAnchors({ category, product: productParam, side, q: query, size: 100 }, signal),
    [category, productParam, side, query],
  );
  const candidates = useMappingRequest(
    (signal) => getMappingCandidates({ category, product: productParam, side, anchorId }, signal),
    [category, productParam, side, anchorId], { enabled: !!anchorId },
  );

  const reset = (patch) => {
    setAnchorId('');
    setQ('');
    if (patch.category !== undefined) setCategory(patch.category);
    if (patch.product !== undefined) setProduct(patch.product);
    if (patch.side !== undefined) setSide(patch.side);
  };

  const handleSave = async (targetIds, remarks) => {
    const res = await saveMapping({ category, product: productParam, side, anchorId, targetIds, remarks });
    notify(res?.message || 'Mapping saved.', 'success');
    anchors.reload();
    candidates.reload();
    onChanged();
  };

  const anchorRows = anchors.data?.content || [];
  return (
    <>
      <div className="mm-card">
        <h2>Mapping workspace</h2>
        <p className="mm-sub">Both directions update the same records.</p>
        <div className="mm-row">
          <SearchSelect label="Category" value={category} options={CATEGORIES.map((c) => ({ value: c.code, label: c.label }))}
            onChange={(v) => reset({ category: v || 'main', side: 'A' })} />
          {cat.product && <SearchSelect label="Product" value={product} options={PRODUCTS} onChange={(v) => reset({ product: v || 'ERC' })} />}
          <div className="mm-field">
            <label>Direction</label>
            <div className="mm-seg" role="group" aria-label="Direction">
              {['A', 'B'].map((s) => (
                <button key={s} type="button" className={side === s ? 'on' : ''} onClick={() => reset({ side: s })}>{sideLabel(s)}</button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mm-ws">
        <div>
          <input className="mm-input" style={{ marginBottom: 8 }} value={q} aria-label="Search"
            placeholder={`Search ${side === 'A' ? cat.a : cat.b} ID or name`} onChange={(e) => setQ(e.target.value)} />
          {anchors.error && <MappingError message={anchors.error} onRetry={anchors.reload} />}
          {anchors.loading && !anchors.data ? <MappingSkeleton rows={6} /> : (
            <div className="mm-list">
              {anchorRows.map((a) => (
                <button key={a.id} type="button" className={a.id === anchorId ? 'on' : ''} onClick={() => setAnchorId(a.id)}>
                  <span className="g">
                    {a.label}
                    {a.detail && <small>{formatRoles(a.detail)}</small>}
                    <small>{a.mappedCount} mapped</small>
                  </span>
                  <span className="mm-rio">{a.rio || 'No RIO'}</span>
                </button>
              ))}
              {!anchorRows.length && <div className="mm-empty">Nothing found. Try another search.</div>}
            </div>
          )}
          {anchors.data?.total > anchorRows.length && (
            <p className="mm-mut">Showing {anchorRows.length} of {anchors.data.total}. Search to narrow the list.</p>
          )}
        </div>
        <div>
          {!anchorId && <div className="mm-card mm-empty">Select a {(side === 'A' ? cat.a : cat.b).toLowerCase()} to see its current mappings.</div>}
          {anchorId && candidates.error && <MappingError message={candidates.error} onRetry={candidates.reload} />}
          {anchorId && candidates.loading && <MappingSkeleton rows={6} />}
          {anchorId && !candidates.loading && candidates.data && (
            <MappingCandidateList key={`${category}|${productParam}|${side}|${anchorId}`} data={candidates.data}
              onSave={handleSave} onError={(m) => notify(m, 'error')} />
          )}
        </div>
      </div>
    </>
  );
}
