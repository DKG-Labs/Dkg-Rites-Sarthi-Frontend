import { lazy, Suspense, useState } from 'react';

// Each product's report is loaded only when that product is opened (smaller first load)
const ErcMonthlyReport = lazy(() => import('./ErcMonthlyReport'));
const SleeperMonthlyReport = lazy(() => import('../railway-board/sleeper-board/SleeperMonthlyReport'));
const RailPadMonthlyReport = lazy(() => import('../railway-board/railpad-board/RailPadMonthlyReport'));

const PRODUCTS = ['ERC', 'Sleeper', 'Rail Pad'];

/**
 * Monthly Report with an ERC / Sleeper / Rail Pad switch, for screens without a product selector
 * (Admin, CM, SBU Head). readOnly: view / download only (upload / delete stays with RITES Management).
 */
const MonthlyReportByProduct = ({ readOnly = true }) => {
    const [product, setProduct] = useState('ERC');
    return (
        <div>
            <div className="emr-switch" role="tablist" aria-label="Product" style={{ marginBottom: '12px' }}>
                {PRODUCTS.map(p => (
                    <button key={p} type="button" role="tab" aria-selected={product === p} className={product === p ? 'on' : ''} onClick={() => setProduct(p)}>{p}</button>
                ))}
            </div>
            <Suspense fallback={<div className="emr-skeleton emr-switch-skel" />}>
                {product === 'ERC' && <ErcMonthlyReport readOnly={readOnly} />}
                {product === 'Sleeper' && <SleeperMonthlyReport readOnly={readOnly} />}
                {product === 'Rail Pad' && <RailPadMonthlyReport readOnly={readOnly} />}
            </Suspense>
        </div>
    );
};

export default MonthlyReportByProduct;
