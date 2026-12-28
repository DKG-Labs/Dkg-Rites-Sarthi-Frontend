import { useEffect } from 'react';

// Same header colours as the Rail Pad reports, picked from the header wording.
const TABLES = ['prof-table', 'rs-table', 'piq-table', 'piq-monthly-table', 'piq-modal-table', 'udm-table',
    'trend-data-table', 'sqr-table', 'rms-table', 'report-data-table', 'rbrs-table', 'pwmr-table', 'modal-table', 'data-table'];
const SELECTOR = TABLES.map((t) => `table.${t} thead th`).join(',');

const accentFor = (text) => {
    const t = text.toLowerCase();
    // Rail Pad meaning: orange = rejected / left, green = running total, blue = quantity for the period
    if (/reject|rej\b|balance|pending/.test(t)) return 'orange';
    if (/total|cumulative|acceptance|passed|cleared/.test(t) && /accept|dispatch|passed|cleared/.test(t)) return 'green';
    if (/accepted|dispatched|inspected|offered|produced/.test(t)) return 'blue';
    return null;
};

const tag = (root) => {
    root.querySelectorAll(SELECTOR).forEach((th) => {
        const a = accentFor(th.textContent);
        if (a) { if (th.getAttribute('data-rb-accent') !== a) th.setAttribute('data-rb-accent', a); }
        else if (th.hasAttribute('data-rb-accent')) th.removeAttribute('data-rb-accent');
    });
};

export default function useRbHeaderAccents() {
    useEffect(() => {
        let frame = 0;
        const run = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => tag(document.body)); };
        run();
        const obs = new MutationObserver(run);
        obs.observe(document.body, { childList: true, subtree: true });
        return () => { obs.disconnect(); cancelAnimationFrame(frame); };
    }, []);
}
