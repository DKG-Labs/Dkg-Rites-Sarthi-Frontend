import React, { useState } from 'react';
import ProductionStatusReport from './ProductionStatusReport';
import { PRODUCT_CODE } from './productionStatusFormat';
import './ProductionStatus.css';

const PRODUCTS = Object.keys(PRODUCT_CODE);

/** Production Status for dashboards without a product selector (Admin, CM): own ERC / Sleeper / Rail Pad switch. */
export default function ProductionStatusPanel() {
  const [product, setProduct] = useState(PRODUCTS[0]);
  return (
    <>
      <div className="ps-seg ps-product-switch" role="group" aria-label="Product">
        {PRODUCTS.map((p) => (
          <button key={p} type="button" aria-pressed={p === product}
            className={p === product ? 'is-active' : ''} onClick={() => setProduct(p)}>{p}</button>
        ))}
      </div>
      <ProductionStatusReport key={product} selectedProduct={product} />
    </>
  );
}
