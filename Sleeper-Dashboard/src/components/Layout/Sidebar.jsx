import React from 'react';
import './Sidebar.css';

const Svg = ({ children }) => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
    </svg>
);

const ICONS = {
    home: <Svg><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></Svg>,
    general: <Svg><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></Svg>,
    duty: <Svg><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></Svg>,
    scada: <Svg><circle cx="12" cy="12" r="2" /><path d="M16.24 7.76a6 6 0 0 1 0 8.49" /><path d="M7.76 16.24a6 6 0 0 1 0-8.49" /><path d="M19.07 4.93a10 10 0 0 1 0 14.14" /><path d="M4.93 19.07a10 10 0 0 1 0-14.14" /></Svg>,
    lock: <Svg><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></Svg>,
};

/**
 * Sidebar – Collapsible navigation rail.
 * Expands on hover, or stays open when pinned from the header menu button.
 */
const menuSections = [
    {
        label: 'Navigation',
        items: [
            { id: 'Main Dashboard', label: 'Portal Home', icon: 'home' },
        ],
    },
    {
        label: 'Inspection Dashboard',
        items: [
            { id: 'Sleeper process IE-General', label: 'IE General', icon: 'general', needsDuty: true },
            { id: 'Sleeper process Duty', label: 'IE Active Duty', icon: 'duty', needsDuty: true },
        ],
    },
    {
        label: 'Monitoring',
        items: [
            { id: 'SCADA Monitor', label: 'SCADA Monitor', icon: 'scada' },
        ],
    },
];

const Sidebar = ({ activeItem, onItemClick, dutyStarted, isOpen, expanded, onMouseEnter, onMouseLeave, onClick }) => (
    <aside
        className={`sidebar-root${isOpen ? ' open' : ''}${expanded ? ' expanded' : ''}`}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        onClick={onClick}
    >
        {/* Brand header: monogram when collapsed, full name when expanded */}
        <div className="sidebar-header sidebar-brand-row">
            <span className="sidebar-mark" aria-hidden="true">S</span>
            <div className="sidebar-brand-text">
                <h2 className="sidebar-logo">SARTHI</h2>
                <span className="sidebar-brand-sub">Rites Ltd.</span>
            </div>
        </div>

        {/* Navigation */}
        <nav className="sidebar-nav" aria-label="Main navigation">
            {menuSections.map((section) => (
                <div key={section.label} className="menu-section">
                    <div className="menu-section-label">{section.label}</div>
                    {section.items.map((item) => {
                        const isActive = activeItem === item.id;
                        const isRestricted = item.needsDuty && !dutyStarted;

                        return (
                            <button
                                type="button"
                                key={item.id}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    if (!isRestricted) onItemClick(item.id);
                                }}
                                className={`menu-item${isActive ? ' active' : ''}${isRestricted ? ' menu-item--disabled' : ''}`}
                                title={isRestricted ? 'Start duty from Portal Home first' : item.label}
                                aria-current={isActive ? 'page' : undefined}
                                aria-disabled={isRestricted || undefined}
                            >
                                <span className={`menu-icon${isActive ? ' menu-icon--active' : ''}`}>
                                    {ICONS[item.icon]}
                                </span>
                                <span className="menu-label">{item.label}</span>
                                {isRestricted && <span className="menu-lock">{ICONS.lock}</span>}
                            </button>
                        );
                    })}
                </div>
            ))}
        </nav>

        {/* Version footer */}
        <div className="sidebar-version">
            <span className="menu-label">v1.2.0</span>
            <span className="sidebar-version-short">v1.2</span>
        </div>
    </aside>
);

export default Sidebar;
