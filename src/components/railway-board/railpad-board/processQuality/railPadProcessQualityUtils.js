// Shared helpers for the RB Rail Pad Process Inspection Quality screens.

export const unwrapList = (res) => res?.responseData || res?.content || (Array.isArray(res) ? res : []);

export const fmtQty = (v) => Number(v || 0).toLocaleString('en-IN');
export const fmtPct = (v) => `${Number(v || 0).toFixed(2)}%`;

export const plantLabel = (row) =>
    `${row.companyName ? `${row.companyName} – ` : ''}${row.plantName || row.plantId}`;
export const rowKey = (row) => row.plantId;

// Defect columns 7–11; size & shape = uneven edges + unclean cut sides
export const DEFECTS = [
    { key: 'shortMoulding', label: 'Short Moulding' },
    { key: 'bubblesBlisters', label: 'Bubbles / Blister' },
    { key: 'surfaceRoughness', label: 'Surface Roughness' },
    { key: 'sizeShape', label: 'Size & Shape', title: 'Uneven edges + unclean cut sides' },
    { key: 'other', label: 'Other', title: 'Nylon cord exposure, blow holes, porosity, improper grooves, others' },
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
