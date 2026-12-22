// Shared helpers for the RB Sleeper Process Inspection Quality screens.

export const unwrapList = (res) => res?.responseData || res?.content || (Array.isArray(res) ? res : []);

export const fmtQty = (v) => Number(v || 0).toLocaleString('en-IN');
export const fmtPct = (v) => `${Number(v || 0).toFixed(2)}%`;

export const plantLabel = (row) => row.plantName || row.plantId;
export const rowKey = (row) => row.plantId;

// Defect columns. A sleeper rejected for several reasons counts once, in the first matching group;
// Other = the rest of the rejected Nos, so the five columns add up to the rejection %.
export const DEFECTS = [
    { key: 'surface', label: 'Surface Defect', title: 'Surface defect + end damage + honeycomb' },
    { key: 'dimensional', label: 'Dimensional Defect', title: 'Toe gap + outer gauge + rail seat slope + length' },
    { key: 'insert', label: 'Insert Tilt & Missing', title: 'Insert missing / tilt / sink' },
    { key: 'dowel', label: 'Dowel Missing', title: 'Dowel missing / tilt / sink' },
    { key: 'other', label: 'Other Defect', title: 'Crack, rail seat, FTC, height, wire slippage and all other rejections' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtMonth = (ym) => {
    const [y, m] = (ym || '').split('-');
    return m ? `${MONTHS[parseInt(m, 10) - 1]} ${y}` : ym;
};

export const defaultFromDate = () => {
    const d = new Date();
    d.setMonth(d.getMonth() - 6);
    return d.toISOString().split('T')[0];
};
export const todayDate = () => new Date().toISOString().split('T')[0];
