import React, { useState } from 'react';
import Notification from '../Notification';
import PlantSummaryView from './PlantSummaryView';
import PlantDetailView from './PlantDetailView';
import { EMPTY_FILTERS, PRODUCT_CODE, defaultRange } from './productionStatusFormat';
import './ProductionStatus.css';

/**
 * Production Status (SRS 05/12/2026): plant-wise production, Final IC acceptance, pending and eligible for IC
 * for the dashboard's selected product; click a plant for its date-wise detail. All quantities in Nos.
 */
export default function ProductionStatusReport({ selectedProduct }) {
  const product = PRODUCT_CODE[selectedProduct] || 'ERC';
  const [range, setRange] = useState(defaultRange);
  const [plant, setPlant] = useState(null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [toast, setToast] = useState(null);
  // a summary row is one plant x type x railway: open the detail with those filters, restore the summary's on Back
  const openPlant = (row) => {
    setPlant({ ...row, prevFilters: filters });
    setFilters({ ...filters, productType: row.productType && row.productType !== '-' ? [row.productType] : [],
      zone: row.railway ? [row.railway] : [], drawingNo: row.drawingNo ? [row.drawingNo] : [] });
  };
  const closePlant = () => {
    setFilters(plant.prevFilters);
    setPlant(null);
  };
  const notify = (message, type = 'success') => setToast({ message, type, id: Date.now() });

  return (
    <section className="ps-page">
      <header className="ps-header">
        <h2>{selectedProduct} Production Status</h2>
        <p>Production (IE-verified{product === 'ERC' ? ', tempering accepted' : ''}), Final IC acceptance and quantity pending for IC. All quantities in Nos.</p>
      </header>

      {plant ? (
        <PlantDetailView product={product} plant={plant} range={range} onRange={setRange}
          filters={filters} onFilters={setFilters}
          onBack={closePlant} notify={notify} />
      ) : (
        <PlantSummaryView product={product} productLabel={selectedProduct} range={range} onRange={setRange}
          filters={filters} onFilters={setFilters}
          onOpenPlant={openPlant} notify={notify} />
      )}

      {toast && <Notification key={toast.id} message={toast.message} type={toast.type} autoClose onClose={() => setToast(null)} />}
    </section>
  );
}
