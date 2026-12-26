/* Shared styles and formatters for the Sleeper call annexures. */

const B = '1px solid #000';
export const cell = { border: B, padding: '3px 5px', fontSize: '12px', fontFamily: '"Times New Roman", Times, serif', color: '#000', verticalAlign: 'middle', textAlign: 'center' };
export const thCell = { ...cell, fontWeight: 400, verticalAlign: 'middle' };
export const leftCell = { ...cell, textAlign: 'left' };

export const blank = (v) => v === undefined || v === null || String(v).trim() === '';
export const show = (v) => (blank(v) ? '-' : v);

/** dd/mm/yyyy from 'yyyy-mm-dd…', epoch millis or a Date. */
export const fmtDate = (v) => {
    if (blank(v)) return '-';
    const d = typeof v === 'number' ? new Date(v) : null;
    if (d) return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(v);
};

export const num = (v, dp = 2) => {
    if (blank(v)) return '-';
    const n = Number(v);
    return Number.isFinite(n) ? (Number.isInteger(n) ? String(n) : n.toFixed(dp)) : String(v);
};

