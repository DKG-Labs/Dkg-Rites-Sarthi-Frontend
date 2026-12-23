import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Light hover card for column formulas: any element with data-tip="…" shows the text in a readable card
 * (instead of the small dark browser tooltip). Mount <FormulaTip /> inside any table that uses data-tip;
 * several mounted at once share one card (only the first renders it).
 */
let owner = null;

const FormulaTip = () => {
    const id = useRef({});
    const [isOwner, setIsOwner] = useState(false);
    const [tip, setTip] = useState(null);

    useEffect(() => {
        if (owner) return undefined;
        const me = id.current;
        owner = me;
        setIsOwner(true);
        const over = (e) => {
            const el = e.target.closest?.('[data-tip]');
            if (!el) { setTip(null); return; }
            const r = el.getBoundingClientRect();
            const width = Math.min(320, window.innerWidth - 16);
            const left = Math.max(8, Math.min(r.left + r.width / 2 - width / 2, window.innerWidth - width - 8));
            const below = r.bottom + 8;
            setTip({ text: el.getAttribute('data-tip'), title: el.getAttribute('data-tip-title'), left, width, top: below, anchorTop: r.top });
        };
        const hide = () => setTip(null);
        document.addEventListener('mouseover', over);
        window.addEventListener('scroll', hide, true);
        return () => {
            document.removeEventListener('mouseover', over);
            window.removeEventListener('scroll', hide, true);
            if (owner === me) owner = null;
        };
    }, []);

    if (!isOwner || !tip) return null;
    // Flip above the header when there is no room below
    const flip = tip.top + 90 > window.innerHeight;
    return createPortal(
        <div
            role="tooltip"
            style={{
                position: 'fixed', zIndex: 10000, left: tip.left, width: tip.width,
                ...(flip ? { bottom: window.innerHeight - tip.anchorTop + 8 } : { top: tip.top }),
                background: '#ffffff', color: '#1e293b', border: '1px solid #cbd5e1', borderRadius: 10,
                boxShadow: '0 10px 28px -12px rgba(15,23,42,0.35)', padding: '10px 12px',
                fontSize: 13, fontWeight: 500, lineHeight: 1.45, textTransform: 'none', letterSpacing: 0,
                whiteSpace: 'normal', textAlign: 'left', pointerEvents: 'none',
            }}
        >
            <div style={{ fontSize: 11, fontWeight: 700, color: '#0f766e', marginBottom: 4 }}>
                {tip.title || <><i className="fa-solid fa-calculator" style={{ marginRight: 6 }} />Formula</>}
            </div>
            {tip.text}
        </div>,
        document.body,
    );
};

export default FormulaTip;
