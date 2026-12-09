import React, { useState } from 'react';
import { formatDate } from '../../../utils/helpers';

/**
 * Multi-select dropdown pill with optional search and Select All toggle,
 * tailored for the cascading IE Monitoring filter bar.
 */
const CascadingFilterDropdown = ({
  id,
  openDropdown,
  setOpenDropdown,
  iconClass,
  iconColor,
  label,
  previewText,
  options,
  selected,
  onToggleOption,
  onSetSelection,
  searchable = false,
  searchPlaceholder = 'Search...',
  selectedClassName = '',
  accentColor = '#166534',
  pillBg = '#f0fdf4',
  pillBorder = '#bbf7d0',
  pillText = '#166534',
  emptyText = 'No options available',
  alignRight = false,
}) => {
  const [query, setQuery] = useState('');
  const isOpen = openDropdown === id;
  const allSelected = options.length > 0 && selected.length === options.length;
  const noneSelected = selected.length === 0;
  const isFiltered = !allSelected;

  const filteredOptions = searchable && query.trim()
    ? options.filter((opt) => String(opt || '').toLowerCase().includes(query.trim().toLowerCase()))
    : options;

  const areAllFilteredSelected =
    filteredOptions.length > 0 && filteredOptions.every((opt) => selected.includes(opt));

  const handleToggleSelectAll = () => {
    if (areAllFilteredSelected) {
      onSetSelection(selected.filter((opt) => !filteredOptions.includes(opt)));
    } else {
      onSetSelection(Array.from(new Set([...selected, ...filteredOptions])));
    }
  };

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => {
          setQuery('');
          setOpenDropdown(isOpen ? null : id);
        }}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '7px 12px',
          borderRadius: '6px',
          background: noneSelected ? '#fef2f2' : isFiltered ? pillBg : '#fff',
          border: `1px solid ${noneSelected ? '#fecaca' : isFiltered ? pillBorder : '#e2e8f0'}`,
          color: noneSelected ? '#b91c1c' : isFiltered ? pillText : '#4b5563',
          fontSize: '11px',
          fontWeight: '600',
          cursor: 'pointer',
          transition: 'all 0.15s',
        }}
      >
        <i className={iconClass} style={{ color: noneSelected ? '#dc2626' : iconColor, opacity: 0.85 }} />
        <span>{label}: {previewText}</span>
        <i
          className="fa-solid fa-chevron-down"
          style={{
            fontSize: '9px',
            opacity: 0.7,
            transform: isOpen ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.15s',
          }}
        />
      </button>

      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            ...(alignRight ? { right: 0 } : { left: 0 }),
            marginTop: '6px',
            background: '#fff',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.08)',
            zIndex: 999,
            minWidth: searchable ? '240px' : '195px',
            maxWidth: '300px',
            padding: '8px',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
          }}
        >
          <div
            style={{
              padding: '4px 8px',
              fontSize: '9px',
              fontWeight: '700',
              color: '#94a3b8',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Filter by {label}
          </div>

          {searchable && (
            <div style={{ padding: '2px 4px', marginBottom: '4px' }}>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <i
                  className="fa-solid fa-magnifying-glass"
                  style={{ position: 'absolute', left: '8px', color: '#94a3b8', fontSize: '10px' }}
                />
                <input
                  type="text"
                  placeholder={searchPlaceholder}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    width: '100%',
                    padding: '5px 24px 5px 24px',
                    fontSize: '11px',
                    border: '1px solid #cbd5e1',
                    borderRadius: '4px',
                    outline: 'none',
                    fontFamily: 'inherit',
                  }}
                />
                {query && (
                  <i
                    className="fa-solid fa-xmark"
                    onClick={(e) => {
                      e.stopPropagation();
                      setQuery('');
                    }}
                    style={{
                      position: 'absolute',
                      right: '8px',
                      color: '#94a3b8',
                      cursor: 'pointer',
                      fontSize: '10px',
                    }}
                  />
                )}
              </div>
            </div>
          )}

          {filteredOptions.length === 0 ? (
            <div style={{ padding: '8px', fontSize: '11px', color: '#94a3b8', textAlign: 'center' }}>
              {emptyText}
            </div>
          ) : (
            <>
              <div
                onClick={handleToggleSelectAll}
                className={`cm-filter-dropdown-item ${areAllFilteredSelected ? `selected ${selectedClassName}` : ''}`}
                style={{
                  borderBottom: '1px solid #f1f5f9',
                  paddingBottom: '6px',
                  marginBottom: '4px',
                  cursor: 'pointer',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '700' }}>
                  <div
                    style={{
                      width: '14px',
                      height: '14px',
                      borderRadius: '3px',
                      border: `1px solid ${areAllFilteredSelected ? accentColor : '#cbd5e1'}`,
                      background: areAllFilteredSelected ? accentColor : '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#fff',
                      fontSize: '9px',
                      flexShrink: 0,
                    }}
                  >
                    {areAllFilteredSelected && <i className="fa-solid fa-check" />}
                  </div>
                  Select All {query.trim() ? `(${filteredOptions.length})` : `(${options.length})`}
                </span>
              </div>

              <div style={{ maxHeight: '190px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {filteredOptions.map((opt) => {
                  const on = selected.includes(opt);
                  return (
                    <div
                      key={opt}
                      onClick={() => onToggleOption(opt)}
                      className={`cm-filter-dropdown-item ${on ? `selected ${selectedClassName}` : ''}`}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div
                          style={{
                            width: '14px',
                            height: '14px',
                            borderRadius: '3px',
                            border: `1px solid ${on ? accentColor : '#cbd5e1'}`,
                            background: on ? accentColor : '#fff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#fff',
                            fontSize: '9px',
                            flexShrink: 0,
                          }}
                        >
                          {on && <i className="fa-solid fa-check" />}
                        </div>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{opt}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * Cascading filter bar for IE Monitoring (SBU Head, CM, and RITES Management):
 * Sequence: Date -> RIO -> Product -> Stage of Inspection -> CM -> IE (+ Overdue Days datum).
 */
const IeMonitoringFilters = ({
  filtersExpanded,
  setFiltersExpanded,
  openDropdown,
  setOpenDropdown,
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  onClearDates,
  availableRios,
  selectedRios,
  onToggleRio,
  onSetRios,
  availableProducts,
  selectedProducts,
  onToggleProduct,
  onSetProducts,
  availableStages,
  selectedStages,
  onToggleStage,
  onSetStages,
  availableCMs,
  selectedCMs,
  onToggleCM,
  onSetCMs,
  availableIEs,
  selectedIEs,
  onToggleIE,
  onSetIEs,
  overdueDays,
  onOverdueDaysChange,
  showOverdueDaysFilter = true,
  onResetFilters,
  cmFirst = false,
}) => {
  const formatPreview = (selected, available, allLabel, shortItem = false) => {
    if (selected.length === 0) return 'None Selected';
    if (selected.length === 1) return selected[0];
    if (available.length > 0 && selected.length === available.length) return allLabel;
    const first = shortItem && selected[0].includes(' - ')
      ? selected[0]
      : selected[0];
    return `${first} (+${selected.length - 1})`;
  };

  const getDatesPreview = () => {
    if (!startDate && !endDate) return 'All Dates';
    if (startDate && endDate) return `${formatDate(startDate)} to ${formatDate(endDate)}`;
    if (startDate) return `From ${formatDate(startDate)}`;
    return `To ${formatDate(endDate)}`;
  };

  const parsedOverdueDays = overdueDays === '' ? 0 : Math.max(0, Number(overdueDays) || 0);
  const activeCount =
    (startDate || endDate ? 1 : 0) +
    selectedRios.length +
    selectedProducts.length +
    selectedStages.length +
    selectedCMs.length +
    selectedIEs.length +
    (showOverdueDaysFilter && parsedOverdueDays > 0 ? 1 : 0);

  // Product + Stage dropdowns (position depends on cmFirst)
  const productStageFilters = (
    <>
      {/* 3. Product */}
      <CascadingFilterDropdown
        id="ie-product"
        openDropdown={openDropdown}
        setOpenDropdown={setOpenDropdown}
        iconClass="fa-solid fa-cubes"
        iconColor="#7c3aed"
        label="Product"
        previewText={formatPreview(selectedProducts, availableProducts, 'All Products')}
        options={availableProducts}
        selected={selectedProducts}
        onToggleOption={onToggleProduct}
        onSetSelection={onSetProducts}
        selectedClassName="product"
        accentColor="#7c3aed"
        pillBg="#faf5ff"
        pillBorder="#e9d5ff"
        pillText="#7c3aed"
        emptyText="No products for selected RIOs"
      />

      {/* 4. Stage of Inspection */}
      <CascadingFilterDropdown
        id="ie-stage"
        openDropdown={openDropdown}
        setOpenDropdown={setOpenDropdown}
        iconClass="fa-solid fa-layer-group"
        iconColor="#ea580c"
        label="Stage of Inspection"
        previewText={formatPreview(selectedStages, availableStages, 'All Stages')}
        options={availableStages}
        selected={selectedStages}
        onToggleOption={onToggleStage}
        onSetSelection={onSetStages}
        selectedClassName="stage"
        accentColor="#c2410c"
        pillBg="#fff7ed"
        pillBorder="#fed7aa"
        pillText="#c2410c"
        emptyText="No stages for selected products"
      />
    </>
  );

  return (
    <section
      className="cm-global-filters"
      style={{
        background: '#fff',
        borderRadius: '12px',
        border: '1px solid #d1fae5',
        boxShadow: '0 4px 15px rgba(0,0,0,0.05)',
        overflow: 'visible',
      }}
    >
      <div
        onClick={() => {
          setFiltersExpanded(!filtersExpanded);
          setOpenDropdown(null);
        }}
        style={{
          background: '#ffffff',
          borderLeft: '4px solid #166534',
          padding: '10px 16px',
          cursor: 'pointer',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          userSelect: 'none',
          borderTopLeftRadius: '12px',
          borderTopRightRadius: '12px',
          borderBottomLeftRadius: filtersExpanded ? '0' : '12px',
          borderBottomRightRadius: filtersExpanded ? '0' : '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <i className="fa-solid fa-sliders" style={{ color: '#166534', fontSize: '13px' }} />
          <span style={{ color: '#166534', fontWeight: '700', fontSize: '12px', letterSpacing: '0.3px' }}>
            Global Controls &amp; Filters
          </span>
          <span
            style={{
              background: '#f0fdf4',
              color: '#166534',
              borderRadius: '12px',
              padding: '2px 8px',
              fontSize: '10px',
              fontWeight: '700',
              border: '1px solid #bbf7d0',
              marginLeft: '6px',
            }}
          >
            {activeCount} active
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#4b6b4b', fontSize: '11px', fontWeight: '500' }}>
          <span>{filtersExpanded ? 'Click to collapse' : 'Click to expand'}</span>
          <i className={`fa-solid ${filtersExpanded ? 'fa-chevron-up' : 'fa-chevron-down'}`} style={{ fontSize: '10px' }} />
        </div>
      </div>

      {openDropdown && (
        <div
          onClick={() => setOpenDropdown(null)}
          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 998 }}
        />
      )}

      {filtersExpanded && (
        <div
          style={{
            padding: '12px 16px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
            alignItems: 'center',
            background: '#fafafa',
            borderTop: '1px solid #f0fdf4',
            borderBottomLeftRadius: '12px',
            borderBottomRightRadius: '12px',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            {/* 1. Date */}
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setOpenDropdown(openDropdown === 'ie-date' ? null : 'ie-date')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 12px',
                  borderRadius: '6px',
                  background: (startDate || endDate) ? '#fef2f2' : '#fff',
                  border: `1px solid ${(startDate || endDate) ? '#fca5a5' : '#e2e8f0'}`,
                  color: (startDate || endDate) ? '#991b1b' : '#4b5563',
                  fontSize: '11px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                }}
              >
                <i className="fa-solid fa-calendar-days" style={{ color: '#ef4444', opacity: 0.85 }} />
                <span>Dates: {getDatesPreview()}</span>
                <i
                  className="fa-solid fa-chevron-down"
                  style={{
                    fontSize: '9px',
                    opacity: 0.7,
                    transform: openDropdown === 'ie-date' ? 'rotate(180deg)' : 'none',
                    transition: 'transform 0.15s',
                  }}
                />
              </button>

              {openDropdown === 'ie-date' && (
                <div
                  style={{
                    position: 'absolute',
                    top: '100%',
                    left: 0,
                    marginTop: '6px',
                    background: '#fff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                    zIndex: 999,
                    minWidth: '220px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ fontSize: '9px', fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Filter by Date Range
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '10px', fontWeight: '600', color: '#4b5563' }}>Start Date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => onStartDateChange(e.target.value)}
                      style={{
                        padding: '6px',
                        fontSize: '11px',
                        border: '1px solid #cbd5e1',
                        borderRadius: '4px',
                        background: '#fff',
                        color: '#1a2e1a',
                        outline: 'none',
                        width: '100%',
                        fontFamily: 'inherit',
                      }}
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '10px', fontWeight: '600', color: '#4b5563' }}>End Date</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => onEndDateChange(e.target.value)}
                      style={{
                        padding: '6px',
                        fontSize: '11px',
                        border: '1px solid #cbd5e1',
                        borderRadius: '4px',
                        background: '#fff',
                        color: '#1a2e1a',
                        outline: 'none',
                        width: '100%',
                        fontFamily: 'inherit',
                      }}
                    />
                  </div>

                  {(startDate || endDate) && (
                    <button
                      type="button"
                      onClick={onClearDates}
                      style={{
                        marginTop: '4px',
                        padding: '6px',
                        background: '#fef2f2',
                        border: '1px solid #fee2e2',
                        borderRadius: '4px',
                        color: '#ef4444',
                        fontSize: '10px',
                        fontWeight: '600',
                        cursor: 'pointer',
                      }}
                    >
                      Clear Dates
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 2. RIO */}
            <CascadingFilterDropdown
              id="ie-rio"
              openDropdown={openDropdown}
              setOpenDropdown={setOpenDropdown}
              iconClass="fa-solid fa-location-dot"
              iconColor="#166534"
              label="RIO"
              previewText={formatPreview(selectedRios, availableRios, 'All RIOs')}
              options={availableRios}
              selected={selectedRios}
              onToggleOption={onToggleRio}
              onSetSelection={onSetRios}
              selectedClassName="region"
              accentColor="#166534"
              pillBg="#f0fdf4"
              pillBorder="#bbf7d0"
              pillText="#166534"
              emptyText="No RIOs in selected dates"
            />

            {/* 3-4. Product + Stage (SBU Head: rendered after CM/IE) */}
            {!cmFirst && productStageFilters}

            {/* 5. CM */}
            <CascadingFilterDropdown
              id="ie-cm"
              openDropdown={openDropdown}
              setOpenDropdown={setOpenDropdown}
              iconClass="fa-solid fa-user-gear"
              iconColor="#166534"
              label="CM"
              previewText={formatPreview(selectedCMs, availableCMs, 'All CMs')}
              options={availableCMs}
              selected={selectedCMs}
              onToggleOption={onToggleCM}
              onSetSelection={onSetCMs}
              searchable={true}
              searchPlaceholder="Search CMs..."
              selectedClassName="cm"
              accentColor="#166534"
              pillBg="#f0fdf4"
              pillBorder="#bbf7d0"
              pillText="#166534"
              emptyText="No CMs for selected stages"
            />

            {/* 6. IE */}
            <CascadingFilterDropdown
              id="ie-engineer"
              openDropdown={openDropdown}
              setOpenDropdown={setOpenDropdown}
              iconClass="fa-solid fa-user-tie"
              iconColor="#1d4ed8"
              label="IE"
              previewText={formatPreview(selectedIEs, availableIEs, 'All Engineers', true)}
              options={availableIEs}
              selected={selectedIEs}
              onToggleOption={onToggleIE}
              onSetSelection={onSetIEs}
              searchable={true}
              searchPlaceholder="Search engineers..."
              selectedClassName="ie"
              accentColor="#1d4ed8"
              pillBg="#eff6ff"
              pillBorder="#bfdbfe"
              pillText="#1d4ed8"
              emptyText="No engineers for selected CMs"
            />

            {/* SBU Head order: Date -> RIO -> CM -> IE -> Product -> Stage */}
            {cmFirst && productStageFilters}

            {/* 7. No. of Days to consider Overdue */}
            {showOverdueDaysFilter && (
              <div
                className="cm-overdue-days-pill"
                title="Datum: calls whose Desired Inspection Date has passed by more than this many day(s) are counted as Overdue"
              >
                <i className="fa-solid fa-triangle-exclamation" style={{ color: '#dc2626', fontSize: '11px' }} />
                <label htmlFor="ie-overdue-days-input" className="cm-overdue-days-label">
                  Overdue Days:
                </label>
                <input
                  id="ie-overdue-days-input"
                  type="number"
                  min="0"
                  max="999"
                  step="1"
                  value={overdueDays}
                  placeholder="0"
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === '') {
                      onOverdueDaysChange('');
                      return;
                    }
                    const num = parseInt(raw, 10);
                    if (!Number.isNaN(num)) {
                      onOverdueDaysChange(String(Math.max(0, Math.min(999, num))));
                    }
                  }}
                  className="cm-overdue-days-input"
                />
              </div>
            )}

            {/* Reset */}
            <button
              type="button"
              onClick={onResetFilters}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: '6px',
                background: '#fff',
                border: '1px solid #e2e8f0',
                color: '#ef4444',
                fontSize: '11px',
                fontWeight: '600',
                cursor: 'pointer',
                transition: 'all 0.15s',
              }}
              className="filter-reset-btn"
            >
              <i className="fa-solid fa-rotate-left" style={{ fontSize: '10px' }} />
              <span>Reset</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default IeMonitoringFilters;
