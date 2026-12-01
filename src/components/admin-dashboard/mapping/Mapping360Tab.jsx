import React, { useState } from 'react';
import SearchSelect from '../../railpad-rejection-basket/SearchSelect';
import { getMappingEntity, getMappingEntityOptions } from '../../../services/mappingMgmtService';
import { PRODUCTS, formatRoles } from './mappingConstants';
import useMappingRequest, { useDebounced } from './useMappingRequest';
import MappingSkeleton from './MappingSkeleton';
import MappingError from './MappingError';

const TYPES = [
  { value: 'EMP', label: 'Employee (IE / CM)' },
  { value: 'PLANT', label: 'Plant' },
  { value: 'RIO', label: 'RIO' },
];

/** Everything linked to one employee, plant or RIO (incl. the CM history of an IE). */
export default function Mapping360Tab() {
  const [type, setType] = useState('EMP');
  const [product, setProduct] = useState('ERC');
  const [id, setId] = useState('');
  const [q, setQ] = useState('');
  const query = useDebounced(q);
  const productParam = type === 'PLANT' ? product : '';

  const options = useMappingRequest(
    (signal) => getMappingEntityOptions({ type, product: productParam, q: query }, signal), [type, productParam, query],
  );
  const view = useMappingRequest(
    (signal) => getMappingEntity({ type, id, product: productParam }, signal), [type, id, productParam], { enabled: !!id },
  );

  const choose = (patch) => { setId(''); setQ(''); if (patch.type) setType(patch.type); if (patch.product) setProduct(patch.product); };

  return (
    <div className="mm-card">
      <h2>360° mapping view</h2>
      <p className="mm-sub">Everything connected to one entity.</p>
      <div className="mm-row">
        <SearchSelect label="Type" value={type} options={TYPES} onChange={(v) => choose({ type: v || 'EMP' })} />
        {type === 'PLANT' && <SearchSelect label="Product" value={product} options={PRODUCTS} onChange={(v) => choose({ product: v || 'ERC' })} />}
        {type !== 'RIO' && (
          <div className="mm-field">
            <label htmlFor="mm-360-q">Search</label>
            <input id="mm-360-q" className="mm-input" value={q} placeholder="ID or name" onChange={(e) => setQ(e.target.value)} />
          </div>
        )}
        <SearchSelect label={TYPES.find((t) => t.value === type).label} value={id}
          options={(options.data || []).map((o) => ({ value: o.id, label: o.detail ? `${o.label} · ${formatRoles(o.detail)}` : o.label }))} onChange={setId}
          placeholder={options.loading ? 'Loading…' : 'Select…'} />
      </div>
      {options.error && <MappingError message={options.error} onRetry={options.reload} />}
      {!id && <div className="mm-empty">Choose an entry to see its mappings.</div>}
      {id && view.error && <MappingError message={view.error} onRetry={view.reload} />}
      {id && view.loading && <MappingSkeleton rows={4} />}
      {id && !view.loading && view.data && (
        <>
          <h3>{view.data.title}</h3>
          <dl className="mm-kv">
            {view.data.fields.map((f) => (
              <React.Fragment key={f.label}>
                <dt>{f.label}</dt>
                <dd>
                  {!f.values.length && <span className="mm-mut">None</span>}
                  {f.values.length === 1 && formatRoles(f.values[0])}
                  {f.values.length > 1 && <ul>{f.values.map((v, i) => <li key={`${i}-${v}`}>{formatRoles(v)}</li>)}</ul>}
                </dd>
              </React.Fragment>
            ))}
          </dl>
        </>
      )}
    </div>
  );
}
