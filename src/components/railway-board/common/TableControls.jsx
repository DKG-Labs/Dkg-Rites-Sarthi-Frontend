import React, { useMemo, useRef, useState } from 'react';

/**
 * Shared Zone / RIO filter, search and column sort for Railway Board tables (ERC, Sleeper, Rail Pad).
 * Frontend only: the dropdown options come from the rows the table already has, so a table whose rows carry no
 * zone or RIO simply shows no such dropdown.
 *
 *   const t = useTableControls(rows, { zoneKey: 'zonalRailway', rioKey: 'rio' });
 *   <TableFilterBar controls={t} placeholder="Search plant, PO..." />
 *   <SortTh controls={t} sortKey="plantName">Plant</SortTh>
 *   {t.rows.map(...)}
 */

const ALL = 'All';

const text = (v) => (v === null || v === undefined ? '' : String(v)).trim();

const pick = (row, key) => (typeof key === 'function' ? key(row) : row?.[key]);

/** Numbers (also "1,234", "12.5%") compare as numbers, dd/mm/yyyy or yyyy-mm-dd as dates, the rest as text. */
const sortValue = (v) => {
    const s = text(v);
    if (s === '' || s === '-' || s.toUpperCase() === 'N/A') return { empty: true };
    const n = Number(s.replace(/[,%\s]/g, ''));
    if (!Number.isNaN(n) && /\d/.test(s)) return { n };
    const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
    if (dmy) return { n: Date.UTC(+dmy[3], +dmy[2] - 1, +dmy[1]) };
    const ymd = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (ymd) return { n: Date.UTC(+ymd[1], +ymd[2] - 1, +ymd[3]) };
    return { s: s.toLowerCase() };
};

const compare = (a, b) => {
    const x = sortValue(a);
    const y = sortValue(b);
    if (x.empty || y.empty) return x.empty && y.empty ? 0 : x.empty ? 1 : -1; // blanks always last
    if (x.n !== undefined && y.n !== undefined) return x.n - y.n;
    return String(x.s ?? x.n).localeCompare(String(y.s ?? y.n), undefined, { numeric: true });
};

const uniqueSorted = (rows, key) => {
    if (!key) return [];
    const set = new Set();
    rows.forEach((r) => {
        const v = text(pick(r, key));
        if (v && v.toUpperCase() !== 'N/A' && v !== '-') set.add(v);
    });
    return [...set].sort((a, b) => a.localeCompare(b));
};

/**
 * @param rows        table rows (array of objects)
 * @param options.zoneKey    field (or function) giving the row's Zonal Railway
 * @param options.rioKey     field (or function) giving the row's RITES RIO
 * @param options.searchKeys fields searched; default = every primitive field of the row
 * @param options.defaultSort { key, direction }
 */
export const useTableControls = (rows, options = {}) => {
    const { zoneKey, rioKey, searchKeys, defaultSort } = options;
    const list = useMemo(() => (Array.isArray(rows) ? rows : []), [rows]);

    const [search, setSearch] = useState('');
    const [zone, setZone] = useState(ALL);
    const [rio, setRio] = useState(ALL);
    const [sort, setSort] = useState(defaultSort || { key: null, direction: 'asc' });

    const zones = useMemo(() => uniqueSorted(list, zoneKey), [list, zoneKey]);
    const rios = useMemo(() => uniqueSorted(list, rioKey), [list, rioKey]);

    const view = useMemo(() => {
        let out = list;
        if (zoneKey && zone !== ALL) out = out.filter((r) => text(pick(r, zoneKey)) === zone);
        if (rioKey && rio !== ALL) out = out.filter((r) => text(pick(r, rioKey)) === rio);
        const q = search.trim().toLowerCase();
        if (q) {
            out = out.filter((r) => {
                const values = searchKeys
                    ? searchKeys.map((k) => pick(r, k))
                    : Object.values(r || {}).filter((v) => v === null || typeof v !== 'object');
                return values.some((v) => text(v).toLowerCase().includes(q));
            });
        }
        if (sort.key) {
            const dir = sort.direction === 'desc' ? -1 : 1;
            out = [...out].sort((a, b) => {
                const c = compare(pick(a, sort.key), pick(b, sort.key));
                const x = sortValue(pick(a, sort.key));
                const y = sortValue(pick(b, sort.key));
                return x.empty || y.empty ? c : c * dir; // blanks stay last in both directions
            });
        }
        return out;
    }, [list, zone, rio, search, sort, zoneKey, rioKey, searchKeys]);

    const toggleSort = (key) =>
        setSort((s) => (s.key === key
            ? (s.direction === 'asc' ? { key, direction: 'desc' } : { key: null, direction: 'asc' })
            : { key, direction: 'asc' }));

    const reset = () => {
        setSearch('');
        setZone(ALL);
        setRio(ALL);
        setSort(defaultSort || { key: null, direction: 'asc' });
    };

    const active = search.trim() !== '' || zone !== ALL || rio !== ALL || !!sort.key;

    return {
        rows: view, total: list.length, search, setSearch, zone, setZone, rio, setRio,
        zones, rios, hasZone: !!zoneKey, hasRio: !!rioKey, sort, toggleSort, reset, active,
    };
};

const selectStyle = {
    padding: '6px 10px', border: '1px solid #bbf7d0', borderRadius: '6px', background: '#ecfdf5',
    color: '#166534', outline: 'none', cursor: 'pointer', fontSize: '13px', minWidth: '150px',
};
const labelStyle = { fontSize: '12px', fontWeight: 600, color: '#166534', whiteSpace: 'nowrap' };

/** Standard Railway Board filter bar: Zone, RIO, extra filters, search, result count and Reset. */
/** Exports the table shown under the filter bar (current filter + sort, merged headers kept). */
const exportVisibleTable = async (barEl, name) => {
    let node = barEl?.parentElement;
    let table = null;
    while (node && !table) {
        table = node.querySelector('table');
        node = node.parentElement;
    }
    if (!table) return;
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.table_to_book(table, { sheet: 'Report', raw: false });
    const date = new Date().toISOString().split('T')[0];
    XLSX.writeFile(wb, `${String(name).replace(/[^\w-]+/g, '_')}_${date}.xlsx`);
};

export const TableFilterBar = ({ controls, placeholder = 'Search...', children, style, exportName }) => {
    const t = controls;
    const barRef = useRef(null);
    const showZone = t.hasZone && t.zones.length > 0;
    const showRio = t.hasRio && t.rios.length > 0;
    return (
        <div
            ref={barRef}
            className="rb-table-filter-bar"
            style={{
                display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap', margin: '0 0 14px',
                background: '#f8fafc', padding: '10px 16px', borderRadius: '8px', border: '1px solid #e2e8f0', ...style,
            }}
        >
            {showZone && (
                <div className="rb-table-zone" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <label style={labelStyle}>ZONE:</label>
                    <select value={t.zone} onChange={(e) => t.setZone(e.target.value)} style={selectStyle}>
                        <option value={ALL}>All Zones</option>
                        {t.zones.map((z) => <option key={z} value={z}>{z}</option>)}
                    </select>
                </div>
            )}
            {showRio && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <label style={labelStyle}>RIO:</label>
                    <select value={t.rio} onChange={(e) => t.setRio(e.target.value)} style={selectStyle}>
                        <option value={ALL}>All RIOs</option>
                        {t.rios.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                </div>
            )}
            {children}
            <input
                type="text"
                className="prof-search"
                placeholder={placeholder}
                value={t.search}
                onChange={(e) => t.setSearch(e.target.value)}
                style={{ height: '34px', fontSize: '13px', minWidth: '220px', flex: '0 1 280px' }}
            />
            <span style={{ fontSize: '12px', color: '#64748b', marginLeft: 'auto', whiteSpace: 'nowrap' }}>
                {t.rows.length === t.total ? `${t.total} rows` : `${t.rows.length} of ${t.total} rows`}
            </span>
            <button
                type="button"
                onClick={t.reset}
                disabled={!t.active}
                style={{
                    padding: '6px 14px', background: '#dcfce3', color: '#166534', border: '1px solid #bbf7d0',
                    borderRadius: '6px', cursor: t.active ? 'pointer' : 'default', fontWeight: 600, fontSize: '12px',
                    opacity: t.active ? 1 : 0.6,
                }}
            >
                Reset
            </button>
            {exportName && (
                <button
                    type="button"
                    onClick={() => exportVisibleTable(barRef.current, exportName)}
                    disabled={t.rows.length === 0}
                    style={{
                        padding: '6px 14px', background: '#1e293b', color: '#fff', border: 'none', borderRadius: '6px',
                        cursor: t.rows.length ? 'pointer' : 'default', fontWeight: 600, fontSize: '12px',
                        opacity: t.rows.length ? 1 : 0.6, whiteSpace: 'nowrap',
                    }}
                >
                    <i className="fa-solid fa-file-excel" style={{ marginRight: 6 }} />Export Excel
                </button>
            )}
        </div>
    );
};

/** Sortable header cell: click toggles ▲ (asc) → ▼ (desc) → off. Extra props go to the <th>. */
export const SortTh = ({ controls, sortKey, children, style, ...rest }) => {
    const on = controls.sort.key === sortKey;
    const arrow = on ? (controls.sort.direction === 'asc' ? ' ▲' : ' ▼') : ' ⇅';
    return (
        <th
            {...rest}
            onClick={() => controls.toggleSort(sortKey)}
            title={rest.title || 'Click to sort'}
            style={{ cursor: 'pointer', userSelect: 'none', ...style }}
        >
            {children}
            <span style={{ opacity: on ? 1 : 0.35, fontSize: '0.85em' }}>{arrow}</span>
        </th>
    );
};

/**
 * Sorting for tables rendered inside loops (nested / expandable rows), where a hook cannot be called inline:
 *   <WithSort rows={items}>{(t) => (<table>... <SortTh controls={t} sortKey="x">X</SortTh> ... {t.rows.map(...)}</table>)}</WithSort>
 */
export const WithSort = ({ rows, children }) => {
    const t = useTableControls(rows);
    return children(t);
};
