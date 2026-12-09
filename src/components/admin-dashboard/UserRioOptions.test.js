/* eslint-disable testing-library/no-unnecessary-act -- this suite renders with React's createRoot, not Testing Library; React's act() is required around root.render */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { REGIONS, USER_REGIONS } from './utils/mockData';
import { UserList } from './UserList';
import { UserForm } from './UserForm';

jest.mock('exceljs/dist/exceljs.min.js', () => ({}));
jest.mock('jspdf', () => jest.fn());
jest.mock('jspdf-autotable', () => jest.fn());
jest.mock('@mui/icons-material/Visibility', () => () => <span>show</span>);
jest.mock('@mui/icons-material/VisibilityOff', () => () => <span>hide</span>);
jest.mock('antd', () => {
    const MockSelect = ({ children, options, value, onChange, placeholder, mode }) => {
        const isMultiple = mode === 'multiple' || mode === 'tags';
        return (
            <select
                aria-label={placeholder || 'antd-select'}
                multiple={isMultiple}
                value={isMultiple ? (Array.isArray(value) ? value : []) : (value || '')}
                onChange={(e) => onChange && onChange(isMultiple ? Array.from(e.target.selectedOptions).map((o) => o.value) : e.target.value)}
            >
                {options
                    ? options.map((opt) => (
                        <option key={opt.key || opt.value} value={opt.value}>
                            {opt.label}
                        </option>
                    ))
                    : children}
            </select>
        );
    };
    MockSelect.Option = ({ children, value }) => <option value={value}>{children}</option>;
    return {
        Select: MockSelect,
        message: {
            error: jest.fn(),
            success: jest.fn(),
            warning: jest.fn(),
            info: jest.fn(),
        },
    };
});

global.IS_REACT_ACT_ENVIRONMENT = true;

function setNativeSelectValue(select, value) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
    setter.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('User RIO dropdown CO option', () => {
    let container;
    let root;

    beforeEach(() => {
        container = document.createElement('div');
        document.body.appendChild(container);
        root = createRoot(container);
        global.fetch = jest.fn(() =>
            Promise.resolve({
                ok: true,
                json: () => Promise.resolve({ responseData: null }),
            })
        );
    });

    afterEach(() => {
        act(() => {
            root.unmount();
        });
        container.remove();
        jest.restoreAllMocks();
    });

    test('adds CO to USER_REGIONS without mutating shared REGIONS', () => {
        expect(REGIONS).toEqual(['NRIO', 'WRIO', 'SRIO', 'ERIO', 'CRIO']);
        expect(USER_REGIONS).toEqual(['NRIO', 'WRIO', 'SRIO', 'ERIO', 'CRIO', 'CO']);
    });

    test('includes CO in UserList region filter dropdown and filters CO users', () => {
        const sampleUsers = [
            { userId: 1, employeeCode: 'K1001', fullName: 'NRIO User', roleName: 'CM', rio: 'NRIO', status: 'Active' },
            { userId: 2, employeeCode: 'K1002', fullName: 'CO User', roleName: 'SBU Head', rio: 'CO', status: 'Active' },
        ];

        act(() => {
            root.render(
                <UserList
                    users={sampleUsers}
                    roles={[{ roleId: 1, roleName: 'CM' }, { roleId: 2, roleName: 'SBU Head' }]}
                    loading={false}
                    onEdit={jest.fn()}
                    onDelete={jest.fn()}
                    onChangeRegion={jest.fn()}
                    onCreateNew={jest.fn()}
                />
            );
        });

        const regionSelect = Array.from(container.querySelectorAll('select')).find((el) =>
            Array.from(el.options).some((opt) => opt.textContent === 'All Regions')
        );
        expect(regionSelect).toBeTruthy();

        const optionValues = Array.from(regionSelect.options).map((opt) => opt.value);
        expect(optionValues).toEqual(['', 'NRIO', 'WRIO', 'SRIO', 'ERIO', 'CRIO', 'CO']);

        act(() => {
            setNativeSelectValue(regionSelect, 'CO');
        });

        expect(container.textContent).toContain('CO User');
        expect(container.textContent).not.toContain('NRIO User');
    });

    test('includes CO in UserForm Region (RIO) dropdown for users', () => {
        const existingUser = {
            userId: 10,
            employeeCode: 'K2001',
            fullName: 'Corporate Officer',
            shortName: 'CO1',
            mobileNumber: '9876543210',
            email: 'co@rites.com',
            roleName: 'SBU Head',
            rio: 'CO',
            status: 'Active',
        };

        act(() => {
            root.render(
                <UserForm
                    user={existingUser}
                    roles={[{ roleId: 1, roleName: 'SBU Head' }, { roleId: 2, roleName: 'ERC Vendor' }]}
                    existingUsers={[existingUser]}
                    onSubmit={jest.fn()}
                    onCancel={jest.fn()}
                />
            );
        });

        const rioSelect = container.querySelector('select[name="rio"]');
        expect(rioSelect).toBeTruthy();
        expect(Array.from(rioSelect.options).map((o) => o.value)).toEqual([
            '',
            'NRIO',
            'WRIO',
            'SRIO',
            'ERIO',
            'CRIO',
            'CO',
        ]);
        expect(rioSelect.value).toBe('CO');
    });
});
