import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { UserList } from './UserList';
import { UserForm } from './UserForm';
import { MasterList } from './MasterList';
import { MasterForm } from './MasterForm';
import { CalibrationList } from './CalibrationList';
import { CalibrationForm } from './CalibrationForm';
import { IEMapping } from './IEMapping';
import MappingSkeleton from './mapping/MappingSkeleton';
import { IEFieldsForm } from './IEFieldsForm';
import { CertificateStorageManager } from './CertificateStorageManager';
import { IbsInspectionDataView } from './IbsInspectionDataView';
import { Modal } from './Modal';
import { API_BASE_URL, getAuthHeaders } from '../../services/apiConfig';
import { getStoredUser } from '../../services/authService';
import { Snackbar, Alert } from '@mui/material';
import './admin.css';
import ProcessDefectSummaryCard from '../ProcessDefectSummaryCard';
import ManageIcDatesForm from './ManageIcDatesForm';
import CancelTransaction from './CancelTransaction';
import ChangeOfferedQty from './ChangeOfferedQty';
import MonthlyReportByProduct from '../ercMonthlyReport/MonthlyReportByProduct';

import TemporaryDpChange from './TemporaryDpChange';
import EditVendorInventory from './EditVendorInventory';
import UpdateCaseLetter from './UpdateCaseLetter';
import AdminCallMonitor from './AdminCallMonitor';
import { USER_REGIONS } from './utils/mockData';

/** Admin → Monthly Report: ERC / Sleeper / Rail Pad switch, view / download only. */
const AdminMonthlyReport = () => <MonthlyReportByProduct readOnly />;

// Loaded only when the Mapping section is opened
const MappingManagement = React.lazy(() => import('./mapping/MappingManagement'));
const ProductionStatusPanel = React.lazy(() => import('../productionStatus/ProductionStatusPanel'));
const ProcessCallAutoWithdraw = React.lazy(() => import('./ProcessCallAutoWithdraw'));
const RailpadDrawingMasters = React.lazy(() => import('./RailpadDrawingMasters'));
const PoCaseNumberManager = React.lazy(() => import('./PoCaseNumberManager'));

// Sections of the admin screen (value of ?section=). User Management is the default.
const ADMIN_SECTIONS = ['users', 'masters', 'calibration', 'mapping', 'certificates', 'ibs-data', 'process-defect-summary',
    'all-calls', 'monthly-report', 'production-status', 'process-auto-withdraw', 'railpad-drawings', 'po-case-number',
    'ic-dates', 'cancel-transaction', 'offered-qty', 'dp-change', 'vendor-inventory', 'case-letter'];
const SUPER_ADMIN_SECTIONS = ['ic-dates', 'cancel-transaction', 'offered-qty', 'dp-change', 'vendor-inventory', 'case-letter', 'po-case-number'];

export const parseUserFriendlyErrorMessage = (rawErrorMsg) => {
    if (!rawErrorMsg) return 'Failed to save user. Please try again.';
    const msg = String(rawErrorMsg);
    const upper = msg.toUpperCase();

    if (upper.includes('SHORT_NAME') || upper.includes('SHORT NAME')) {
        return 'Short Name already registered. Please enter a unique Short Name.';
    }
    if (upper.includes('EMPLOYEE_CODE') || upper.includes('RITES_EMPLOYEE_CODE') || upper.includes('EMPLOYEE CODE')) {
        return 'Employee Code already registered. Please enter a unique Employee Code.';
    }
    if (upper.includes('EMAIL')) {
        return 'Email address already registered. Please enter a unique Email.';
    }
    if (upper.includes('MOBILE')) {
        return 'Mobile number already registered.';
    }

    const dupMatch = msg.match(/Duplicate entry '([^']+)'/i);
    if (dupMatch && dupMatch[1]) {
        return `'${dupMatch[1]}' is already registered in the system.`;
    }

    let cleaned = msg
        .replace(/could not execute statement/gi, '')
        .replace(/\[insert into [^\]]+\]/gi, '')
        .replace(/\[update [^\]]+\]/gi, '')
        .replace(/for key '[^']+'/gi, '')
        .replace(/\[.*?\]/g, '')
        .replace(/JDBC exception executing SQL/gi, '')
        .trim();

    if (!cleaned || cleaned.length < 3) {
        return 'User already exists or duplicate details provided.';
    }

    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
};

export const AdminDashboard = () => {
    const currentUser = getStoredUser();
    const rawRoles = Array.isArray(currentUser?.roleName)
        ? currentUser.roleName
        : (typeof currentUser?.roleName === 'string'
            ? currentUser.roleName.split(',').map(r => r.trim())
            : (currentUser?.roleName ? [currentUser.roleName] : []));
    const isSuperAdmin = rawRoles.some(r => {
        const lower = String(r || '').trim().toLowerCase();
        return lower === 'super admin' || lower === 'superadmin' || lower === 'super_admin' || lower.includes('super');
    });

    const isAdmin = rawRoles.some(r => {
        const lower = String(r || '').trim().toLowerCase();
        return lower === 'admin' || lower === 'super admin' || lower.includes('super');
    });

    // Open section lives in the URL (/admin?section=dp-change):
    //  - a refresh stays on the same section, Back / Forward move between sections
    //  - a fresh login opens /admin without a section -> User Management
    // Unknown sections, or Super Admin sections for a plain Admin, fall back to User Management.
    const [searchParams, setSearchParams] = useSearchParams();
    const requested = searchParams.get('section') || 'users';
    const activeModule = ADMIN_SECTIONS.includes(requested)
        && (isSuperAdmin || !SUPER_ADMIN_SECTIONS.includes(requested)) ? requested : 'users';
    const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

    const handleModuleSelect = (moduleName) => {
        if (moduleName !== activeModule) {
            setSearchParams(moduleName === 'users' ? {} : { section: moduleName });
        }
        setIsMobileNavOpen(false);
    };
    const [modalOpen, setModalOpen] = useState(false);
    const [modalTitle, setModalTitle] = useState('');
    const [modalContent, setModalContent] = useState(null);
    const [selectedItem, setSelectedItem] = useState(null);
    const [roles, setRoles] = useState([]);
    const [users, setUsers] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshTrigger, setRefreshTrigger] = useState(0);
    const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
    const [successOpen, setSuccessOpen] = useState(false);
    const [successDetails, setSuccessDetails] = useState({ title: '', message: '', employeeCode: '' });
    const [formError, setFormError] = useState(null);
    const [isSubmittingUser, setIsSubmittingUser] = useState(false);
    const refreshData = () => setRefreshTrigger(prev => prev + 1);

    const handleCloseSnackbar = (event, reason) => {
        if (reason === 'clickaway') return;
        setSnackbar(prev => ({ ...prev, open: false }));
    };
// Fetch roles for dropdown
    React.useEffect(() => {
        const fetchInitialData = async () => {
            setIsLoading(true);
            try {
                const [roleList, userList] = await Promise.all([
                    getRolesApi().catch(err => { console.error(err); return []; }),
                    getUsersApi().catch(err => { console.error(err); return []; })
                ]);
                setRoles(roleList || []);
                setUsers(userList || []);
            } catch (error) {
                console.error('Error fetching initial admin data:', error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchInitialData();
    }, [refreshTrigger]);

    const [vendorRoleSelectModal, setVendorRoleSelectModal] = useState(null);

    // User Module Handlers
    const handleCreateUser = () => {
        setSelectedItem(null);
        setFormError(null);
        setIsSubmittingUser(false);
        setModalTitle('Create New User');
        setModalContent('user-form');
        setModalOpen(true);
    };

    const handleEditUser = (user) => {
        // Parse roles
        const parsedRoles = Array.isArray(user.roleNames)
            ? user.roleNames
            : (user.roleName ? user.roleName.split(',').map(r => r.trim()).filter(Boolean) : []);

        const vendorRoles = parsedRoles.filter(r => {
            const lower = r.toLowerCase();
            return lower.includes('vendor') || lower === 'vendor';
        });

        // If vendor has multiple vendor roles (e.g. ['ERC Vendor', 'Sleeper Vendor'] or ['Vendor', 'Sleeper Vendor'])
        if (vendorRoles.length > 1) {
            setVendorRoleSelectModal({
                user,
                vendorRoles
            });
            return;
        }

        // If single vendor role or non-vendor, open directly
        const activeVendorRole = vendorRoles.length === 1 ? vendorRoles[0] : null;
        openUserFormWithRole(user, activeVendorRole);
    };

    const openUserFormWithRole = (user, activeVendorRole) => {
        setVendorRoleSelectModal(null);
        setSelectedItem({
            ...user,
            activeVendorRole
        });
        setFormError(null);
        setIsSubmittingUser(false);
        setModalTitle(activeVendorRole ? `Edit ${activeVendorRole === 'Vendor' ? 'ERC Vendor' : (activeVendorRole === 'Rail Vendor' ? 'Railpad Vendor' : activeVendorRole)}` : 'Edit User');
        setModalContent('user-form');
        setModalOpen(true);
    };

    const handleChangeRegion = (user) => {
        setSelectedItem(user);
        setModalTitle('Change User Region');
        setModalContent('change-region');
        setModalOpen(true);
    };

    const handleDeleteUser = async (userId) => {
        if (window.confirm('Are you sure you want to delete this user?')) {
            try {
                await deleteUserApi(userId);
                setSnackbar({ open: true, message: 'User deleted successfully', severity: 'success' });
                refreshData();
            } catch (error) {
                setSnackbar({ open: true, message: 'Failed to delete user: ' + parseUserFriendlyErrorMessage(error.message), severity: 'error' });
            }
        }
    };

    const handleSaveUser = async (formData) => {
        if (isSubmittingUser) return; // ignore repeat clicks while a save is running
        setIsSubmittingUser(true);
        setFormError(null);
        const started = Date.now();
        try {
            const currentUser = getStoredUser();
            const dataToSubmit = {
                ...formData,
                createdBy: currentUser?.userId || 'Admin'
            };

            let responseData;
            const activeRole = dataToSubmit.activeVendorRole
                || (Array.isArray(dataToSubmit.roleNames) && dataToSubmit.roleNames.length === 1
                    ? dataToSubmit.roleNames[0]
                    : selectedItem?.activeVendorRole);
            const isRailpadVendor = activeRole 
                ? (activeRole === 'Rail Vendor' || activeRole === 'Railpad Vendor')
                : (dataToSubmit.roleNames?.some(r => r === 'Rail Vendor' || r === 'Railpad Vendor'));
            const isSleeperVendor = activeRole 
                ? (activeRole === 'Sleeper Vendor')
                : (dataToSubmit.roleNames?.some(r => r === 'Sleeper Vendor') || (dataToSubmit.plants && dataToSubmit.plants.length > 0 && !isRailpadVendor));
            const isErcVendor = activeRole 
                ? (activeRole === 'Vendor' || activeRole === 'ERC Vendor')
                : (dataToSubmit.roleNames?.some(r => r === 'Vendor' || r === 'ERC Vendor') || (dataToSubmit.units && dataToSubmit.units.length > 0));

            if (isRailpadVendor && (dataToSubmit.plants || dataToSubmit.companyName || activeRole === 'Rail Vendor' || activeRole === 'Railpad Vendor')) {
                responseData = await createRailpadVendorApi(dataToSubmit);
            } else if (isSleeperVendor && (dataToSubmit.plants || dataToSubmit.companyName || activeRole === 'Sleeper Vendor')) {
                responseData = await createSleeperVendorApi(dataToSubmit);
            } else if (isErcVendor && (dataToSubmit.units || dataToSubmit.companyName || activeRole === 'Vendor' || activeRole === 'ERC Vendor')) {
                responseData = await createErcVendorApi(dataToSubmit);
            } else if (selectedItem || dataToSubmit.userId || dataToSubmit.id) {
                responseData = await updateUserApi(dataToSubmit);
            } else {
                responseData = await createUserApi(dataToSubmit);
            }
            
            refreshData();
            setModalOpen(false);
            setSelectedItem(null);

            const isZonalRailway = formData.roleNames?.includes('ZONAL RAILWAY');
            setSuccessDetails({
                title: 'Success!',
                message: (isRailpadVendor || isSleeperVendor || isErcVendor)
                    ? (selectedItem ? 'Vendor has been updated successfully.' : 'Vendor has been created successfully.')
                    : (selectedItem ? 'User has been updated successfully.' : 'User has been created successfully.'),
                employeeCode: (!selectedItem && isZonalRailway) ? responseData?.employeeCode : null
            });
            setSuccessOpen(true);
            setSnackbar({ open: true, message: (isRailpadVendor || isSleeperVendor || isErcVendor) ? 'Vendor saved successfully!' : 'User saved successfully!', severity: 'success' });
        } catch (error) {
            console.error('Error submitting user:', error);
            const userFriendlyMsg = parseUserFriendlyErrorMessage(error.message);
            // UserForm shows this as a toast (formError is reset at the start of each submit, so repeats still show).
            // No snackbar here as well — it showed the same message twice.
            setFormError(userFriendlyMsg);
        } finally {
            // Keep "Saving..." visible briefly even when the server answers at once, so the click is noticed
            const wait = 600 - (Date.now() - started);
            if (wait > 0) await new Promise(r => setTimeout(r, wait));
            setIsSubmittingUser(false);
        }
    };

    // Master Module Handlers
    const handleCreateMaster = () => {
        setSelectedItem(null);
        setModalTitle('Create New Master');
        setModalContent('master-form');
        setModalOpen(true);
    };

    const handleEditMaster = (master) => {
        setSelectedItem(master);
        setModalTitle('Edit Master');
        setModalContent('master-form');
        setModalOpen(true);
    };

    const handleDeleteMaster = (masterId) => {
        if (window.confirm('Are you sure you want to delete this master?')) {
            alert('Master deleted successfully');
        }
    };

    const handleApproveMaster = (masterId) => {
        alert('Master approved successfully');
    };

    const handleSubmitMaster = (formData) => {
        alert(selectedItem ? 'Master updated successfully' : 'Master created successfully');
        setModalOpen(false);
    };

    const handleSubmitCalibration = (formData) => {
        alert(selectedItem ? 'Calibration updated successfully' : 'Calibration created successfully');
        setModalOpen(false);
    };

    const handleSubmitMapping = async (formData) => {
        try {
            const { userId, role, productType, ...mappingData } = formData;

            if (productType === 'SLEEPER') {
                // Sleeper specific mapping submission
                const { sleeperMapping, mappingType } = formData;
                let existingId = null;
                if (selectedItem && selectedItem.id) {
                    const idStr = String(selectedItem.id);
                    if (idStr.startsWith('sleeper_')) {
                        existingId = parseInt(idStr.substring(8), 10);
                    } else if (!isNaN(Number(idStr))) {
                        existingId = parseInt(idStr, 10);
                    }
                }
                
                if (mappingType === 'employee wise') {
                    const payload = {
                        id: existingId,
                        poiCode: sleeperMapping.poiCode,
                        plantId: sleeperMapping.plantId,
                        employeeCode: sleeperMapping.employeeCode,
                        ieType: role
                    };
                    await saveSleeperMappingApi(payload);
                } else {
                    // Company wise mapping (multiple employees)
                    const payload = {
                        poiCode: sleeperMapping.poiCode,
                        plantId: sleeperMapping.plantId,
                        ieType: role,
                        employeeCodes: sleeperMapping.selectedEmployees
                    };
                    await saveCompanyWiseSleeperMappingApi(payload);
                }
            } else if (productType === 'RAILPAD') {
                // Railpad specific mapping submission
                const { railpadMapping } = formData;
                let existingId = null;
                if (selectedItem && selectedItem.id) {
                    const idStr = String(selectedItem.id);
                    if (idStr.startsWith('rail_')) {
                        existingId = parseInt(idStr.substring(5), 10);
                    } else if (!isNaN(Number(idStr))) {
                        existingId = parseInt(idStr, 10);
                    }
                }
                const ieType = (role && role.includes('Main')) || formData.roleId === 'Rail Main IE' ? 'MAIN_IE' : 'PROCESS_IE';
                const entries = railpadMapping.entries && railpadMapping.entries.length > 0
                    ? railpadMapping.entries
                    : [{ poiCode: railpadMapping.poiCode, plantId: railpadMapping.plantId }];

                for (let i = 0; i < entries.length; i++) {
                    const entry = entries[i];
                    if (!entry.plantId) continue;
                    const payload = {
                        id: (i === 0 && existingId) ? existingId : null,
                        poiCode: entry.poiCode,
                        plantId: entry.plantId,
                        ieUserId: railpadMapping.employeeId,
                        ieType: ieType
                    };
                    await saveRailpadMappingApi(payload);
                }
            } else {
                // Original IE/ERC mapping logic
                if (!userId) {
                    setSnackbar({ open: true, message: 'Please select a user', severity: 'warning' });
                    return;
                }

                if (role === 'Process IE') {
                    // When editing, send the id of the mapping row ("proc_<id>") so the backend updates it
                    // instead of inserting a new row next to the old one.
                    let existingProcId = null;
                    if (selectedItem && selectedItem.id) {
                        const idStr = String(selectedItem.id);
                        if (idStr.startsWith('proc_')) {
                            existingProcId = parseInt(idStr.substring(5), 10) || null;
                        }
                    }
                    const processData = {
                        id: existingProcId,
                        iePoiMappings: mappingData.iePoiMappings.map(item => ({
                            ieUserId: item.ieUserId,
                            poiCodes: [item.poiCode]
                        }))
                    };
                    const currentUser = getStoredUser();
                    let createdBy = currentUser?.userId || "1";
                    if (!createdBy || isNaN(Number(createdBy))) {
                        createdBy = "1";
                    }
                    await saveProcessIeMappingApi(userId, processData, createdBy);
                } else {
                    await saveIeMappingApi(userId, mappingData);
                }
            }

            setSnackbar({ open: true, message: selectedItem ? 'Mapping updated successfully!' : 'Mapping created successfully!', severity: 'success' });
            setModalOpen(false);
            refreshData();
            setTimeout(() => {
                window.location.reload();
            }, 300);
        } catch (error) {
            console.error('Error saving mapping:', error);
            setSnackbar({ open: true, message: error.message || 'Failed to save mapping. Please verify your inputs and try again.', severity: 'error' });
        }
    };

    // Calibration Handlers
    const handleCreateCalibration = () => {
        setSelectedItem(null);
        setModalTitle('Add Calibration Record');
        setModalContent('calibration-form');
        setModalOpen(true);
    };

    const handleEditCalibration = (cal) => {
        setSelectedItem(cal);
        setModalTitle('Edit Calibration Record');
        setModalContent('calibration-form');
        setModalOpen(true);
    };

    const handleDeleteCalibration = (calId) => {
        if (window.confirm('Are you sure you want to delete this calibration record?')) {
            alert('Calibration record deleted successfully');
        }
    };

    const handleUploadCertificate = (cal) => {
        alert('Certificate upload feature - to be implemented');
    };

    // IE Mapping Handlers
    const handleCreateMapping = () => {
        setSelectedItem(null);
        setModalTitle('Create IE Mapping');
        setModalContent('mapping-form');
        setModalOpen(true);
    };

    const handleEditMapping = (mapping) => {
        setSelectedItem(mapping);
        setModalTitle('Edit IE Mapping');
        setModalContent('mapping-form');
        setModalOpen(true);
    };

    const handleDeleteMapping = async (mappingId) => {
        if (window.confirm('Are you sure you want to delete this mapping?')) {
            try {
                await deleteMappingApi(mappingId);
                setSnackbar({ open: true, message: 'Mapping deleted successfully!', severity: 'success' });
                refreshData();
            } catch (error) {
                setSnackbar({ open: true, message: error.message || 'Failed to delete mapping', severity: 'error' });
            }
        }
    };



    if (!currentUser || !isAdmin) {
        return (
            <div style={{ padding: '3rem', textAlign: 'center', minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ fontSize: '48px', marginBottom: '16px' }}>🔒</div>
                <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#1e293b', marginBottom: '8px' }}>Access Denied</h2>
                <p style={{ color: '#64748b', fontSize: '1rem', maxWidth: '440px', margin: '0 auto 24px', lineHeight: 1.5 }}>
                    You do not have administrative privileges to access the Admin Module. Only users with the <strong>Admin</strong> role can view this dashboard.
                </p>
                <button
                    onClick={() => window.location.href = '/'}
                    style={{
                        padding: '10px 22px',
                        background: '#2563eb',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '8px',
                        fontWeight: 600,
                        cursor: 'pointer'
                    }}
                >
                    Back to Home
                </button>
            </div>
        );
    }

    return (
        <div className="admin-container">
            {/* Mobile Sidebar Backdrop */}
            {isMobileNavOpen && (
                <div
                    className="admin-sidebar-overlay"
                    onClick={() => setIsMobileNavOpen(false)}
                    aria-hidden="true"
                />
            )}

            {/* Sidebar Navigation */}
            <aside className={`admin-sidebar ${isMobileNavOpen ? 'mobile-open' : ''}`}>
                <div className="admin-sidebar-header">
                    <div>
                        <h3 style={{ fontSize: '15px', fontWeight: '700', color: '#17a2b8', letterSpacing: '1px', margin: 0 }}>
                            SARTHI
                        </h3>
                        <p style={{ fontSize: '11px', color: '#999', marginTop: '4px', margin: 0 }}>Admin Module</p>
                    </div>
                    <button
                        type="button"
                        className="admin-sidebar-close-btn"
                        onClick={() => setIsMobileNavOpen(false)}
                        aria-label="Close sidebar"
                    >
                        ✕
                    </button>
                </div>
                <ul className="nav-menu">
                    <li className="nav-item">
                        <button
                            className={`nav-link ${activeModule === 'users' ? 'active' : ''}`}
                            onClick={() => handleModuleSelect('users')}
                        >
                            <i className="fa-solid fa-users nav-ico" aria-hidden="true"></i>
                            <span>User Management</span>
                        </button>
                    </li>
                    {/* Hidden Master Data and Calibration menus
                    <li className="nav-item">
                        <button
                            className={`nav-link ${activeModule === 'masters' ? 'active' : ''}`}
                            onClick={() => handleModuleSelect('masters')}
                        >
                            <span>📋</span>
                            <span>Master Data</span>
                        </button>
                    </li>
                    <li className="nav-item">
                        <button
                            className={`nav-link ${activeModule === 'calibration' ? 'active' : ''}`}
                            onClick={() => handleModuleSelect('calibration')}
                        >
                            <span>🔧</span>
                            <span>Calibration</span>
                        </button>
                    </li>
                    */}
                    <li className="nav-item">
                        <button
                            className={`nav-link ${activeModule === 'mapping' ? 'active' : ''}`}
                            onClick={() => handleModuleSelect('mapping')}
                        >
                            <i className="fa-solid fa-diagram-project nav-ico" aria-hidden="true"></i>
                            <span>IE Mapping</span>
                        </button>
                    </li>
                    <li className="nav-item">
                        <button
                            className={`nav-link ${activeModule === 'certificates' ? 'active' : ''}`}
                            onClick={() => handleModuleSelect('certificates')}
                        >
                            <i className="fa-solid fa-file-shield nav-ico" aria-hidden="true"></i>
                            <span>Inspection Certificates</span>
                        </button>
                    </li>
                    <li className="nav-item">
                        <button
                            className={`nav-link ${activeModule === 'ibs-data' ? 'active' : ''}`}
                            onClick={() => handleModuleSelect('ibs-data')}
                        >
                            <i className="fa-solid fa-building-columns nav-ico" aria-hidden="true"></i>
                            <span>IBS Call Inspection Data</span>
                        </button>
                    </li>
                    <li className="nav-item">
                        <button
                            className={`nav-link ${activeModule === 'process-defect-summary' ? 'active' : ''}`}
                            onClick={() => handleModuleSelect('process-defect-summary')}
                        >
                            <i className="fa-solid fa-list-check nav-ico" aria-hidden="true"></i>
                            <span>Process Defect Summary</span>
                        </button>
                    </li>
                    <li className="nav-item">
                        <button
                            className={`nav-link nav-link-wrap ${activeModule === 'all-calls' ? 'active' : ''}`}
                            onClick={() => handleModuleSelect('all-calls')}
                        >
                            <i className="fa-solid fa-gauge-high nav-ico" aria-hidden="true"></i>
                            <span>Inspection Call &amp; Financial Monitoring</span>
                        </button>
                    </li>
                    <li className="nav-item">
                        <button
                            className={`nav-link ${activeModule === 'monthly-report' ? 'active' : ''}`}
                            onClick={() => handleModuleSelect('monthly-report')}
                        >
                            <i className="fa-solid fa-calendar-days nav-ico" aria-hidden="true"></i>
                            <span>Monthly Report</span>
                        </button>
                    </li>
                    <li className="nav-item">
                        <button
                            className={`nav-link ${activeModule === 'production-status' ? 'active' : ''}`}
                            onClick={() => handleModuleSelect('production-status')}
                        >
                            <i className="fa-solid fa-industry nav-ico" aria-hidden="true"></i>
                            <span>Production Status</span>
                        </button>
                    </li>
                    <li className="nav-item">
                        <button
                            className={`nav-link ${activeModule === 'process-auto-withdraw' ? 'active' : ''}`}
                            onClick={() => handleModuleSelect('process-auto-withdraw')}
                        >
                            <i className="fa-solid fa-clock-rotate-left nav-ico" aria-hidden="true"></i>
                            <span>Process Call Auto-Withdraw</span>
                        </button>
                    </li>
                    <li className="nav-item">
                        <button
                            className={`nav-link ${activeModule === 'railpad-drawings' ? 'active' : ''}`}
                            onClick={() => handleModuleSelect('railpad-drawings')}
                        >
                            <i className="fa-solid fa-drafting-compass nav-ico" aria-hidden="true"></i>
                            <span>Rail Pad Drawings</span>
                        </button>
                    </li>
                    {isSuperAdmin && (
                        <>
                            <li className="nav-group-label" aria-hidden="true">Super Admin</li>
                            <li className="nav-item">
                                <button
                                    className={`nav-link ${activeModule === 'ic-dates' ? 'active' : ''}`}
                                    onClick={() => handleModuleSelect('ic-dates')}
                                >
                                    <i className="fa-solid fa-calendar-days nav-ico" aria-hidden="true"></i>
                                    <span>IC Date Change</span>
                                </button>
                            </li>
                            <li className="nav-item">
                                <button
                                    className={`nav-link danger ${activeModule === 'cancel-transaction' ? 'active' : ''}`}
                                    onClick={() => handleModuleSelect('cancel-transaction')}
                                >
                                    <i className="fa-solid fa-rotate-left nav-ico" aria-hidden="true"></i>
                                    <span>Cancel Last Transaction</span>
                                </button>
                            </li>
                            <li className="nav-item">
                                <button
                                    className={`nav-link ${activeModule === 'offered-qty' ? 'active' : ''}`}
                                    onClick={() => handleModuleSelect('offered-qty')}
                                >
                                    <i className="fa-solid fa-scale-balanced nav-ico" aria-hidden="true"></i>
                                    <span>Change Offered Qty</span>
                                </button>
                            </li>
                            <li className="nav-item">
                                <button
                                    className={`nav-link ${activeModule === 'dp-change' ? 'active' : ''}`}
                                    onClick={() => handleModuleSelect('dp-change')}
                                >
                                    <i className="fa-solid fa-calendar-plus nav-ico" aria-hidden="true"></i>
                                    <span>Temporary DP Change</span>
                                </button>
                            </li>
                            <li className="nav-item">
                                <button
                                    className={`nav-link ${activeModule === 'vendor-inventory' ? 'active' : ''}`}
                                    onClick={() => handleModuleSelect('vendor-inventory')}
                                >
                                    <i className="fa-solid fa-boxes-stacked nav-ico" aria-hidden="true"></i>
                                    <span>Edit Vendor Inventory</span>
                                </button>
                            </li>
                            <li className="nav-item">
                                <button
                                    className={`nav-link ${activeModule === 'case-letter' ? 'active' : ''}`}
                                    onClick={() => handleModuleSelect('case-letter')}
                                >
                                    <i className="fa-solid fa-file-pdf nav-ico" aria-hidden="true"></i>
                                    <span>Update Case Letter</span>
                                </button>
                            </li>
                            <li className="nav-item">
                                <button
                                    className={`nav-link ${activeModule === 'po-case-number' ? 'active' : ''}`}
                                    onClick={() => handleModuleSelect('po-case-number')}
                                >
                                    <i className="fa-solid fa-hashtag nav-ico" aria-hidden="true"></i>
                                    <span>PO Case Numbers</span>
                                </button>
                            </li>
                        </>
                    )}

                </ul>
            </aside>

            {/* Main Content */}
            <div className="admin-main">
                {/* Mobile Topbar */}
                <div className="admin-mobile-topbar">
                    <button
                        type="button"
                        className="admin-mobile-toggle-btn"
                        onClick={() => setIsMobileNavOpen(prev => !prev)}
                        aria-label="Toggle navigation menu"
                    >
                        <span>☰</span>
                        <span>Menu</span>
                    </button>
                    <div className="admin-mobile-active-title">
                        {activeModule === 'users' && 'User Management'}
                        {activeModule === 'mapping' && 'IE Mapping'}
                        {activeModule === 'certificates' && 'Inspection Certificates'}
                        {activeModule === 'ibs-data' && 'IBS Inspection Data'}
                        {activeModule === 'process-defect-summary' && 'Process Defect Summary'}
                        {activeModule === 'all-calls' && 'Inspection Call & Financial Monitoring'}
                        {activeModule === 'monthly-report' && 'Monthly Report'}
                        {activeModule === 'production-status' && 'Production Status'}
                        {activeModule === 'process-auto-withdraw' && 'Process Call Auto-Withdraw'}
                        {activeModule === 'railpad-drawings' && 'Rail Pad Drawings'}
                        {activeModule === 'po-case-number' && 'PO Case Numbers'}
                        {activeModule === 'ic-dates' && 'IC Date Change'}
                        {activeModule === 'cancel-transaction' && 'Cancel Last Transaction'}
                        {activeModule === 'offered-qty' && 'Change Offered Qty'}
                        {activeModule === 'dp-change' && 'Temporary DP Change'}
                        {activeModule === 'vendor-inventory' && 'Edit Vendor Inventory'}
                        {activeModule === 'case-letter' && 'Update Case Letter'}
                    </div>
                </div>

                <div className="admin-content">
                    {activeModule === 'users' && (
                        <UserList
                            users={users}
                            roles={roles}
                            onEdit={handleEditUser}
                            onDelete={handleDeleteUser}
                            onChangeRegion={handleChangeRegion}
                            onCreateNew={handleCreateUser}
                            refreshTrigger={refreshTrigger}
                            loading={isLoading}
                        />
                    )}

                    {activeModule === 'masters' && (
                        <MasterList
                            onEdit={handleEditMaster}
                            onDelete={handleDeleteMaster}
                            onCreateNew={handleCreateMaster}
                            onApprove={handleApproveMaster}
                        />
                    )}

                    {activeModule === 'calibration' && (
                        <CalibrationList
                            onEdit={handleEditCalibration}
                            onDelete={handleDeleteCalibration}
                            onCreateNew={handleCreateCalibration}
                            onUploadCertificate={handleUploadCertificate}
                        />
                    )}

                    {activeModule === 'mapping' && (
                        <React.Suspense fallback={<MappingSkeleton rows={6} />}>
                        <MappingManagement
                            notify={(message, severity = 'success') => setSnackbar({ open: true, message, severity })}
                            classicView={(
                                <IEMapping
                                    onEdit={handleEditMapping}
                                    onDelete={handleDeleteMapping}
                                    onCreateNew={handleCreateMapping}
                                    refreshTrigger={refreshTrigger}
                                    loading={isLoading}
                                />
                            )}
                        />
                        </React.Suspense>
                    )}

                    {activeModule === 'certificates' && (
                        <CertificateStorageManager
                            currentUser={currentUser}
                            isSuperAdmin={isSuperAdmin}
                            onNotify={(msg, severity) => setSnackbar({ open: true, message: msg, severity: severity || 'info' })}
                        />
                    )}

                    {activeModule === 'ibs-data' && (
                        <IbsInspectionDataView
                            onNotify={(msg, severity) => setSnackbar({ open: true, message: msg, severity: severity || 'info' })}
                        />
                    )}
                    {/* Process Defect Summary: all EP calls, edit/delete without the Process IE limits */}
                    {activeModule === 'process-defect-summary' && <ProcessDefectSummaryCard adminMode />}
                    {/* ERC Monthly Report: view only here (upload / delete is RITES Admin, checked in backend) */}
                    {activeModule === 'monthly-report' && <AdminMonthlyReport />}
                    {activeModule === 'production-status' && (
                        <React.Suspense fallback={<div className="ps-state">Loading…</div>}>
                            <ProductionStatusPanel />
                        </React.Suspense>
                    )}
                    {activeModule === 'process-auto-withdraw' && (
                        <React.Suspense fallback={<div className="ps-state">Loading…</div>}>
                            <ProcessCallAutoWithdraw />
                        </React.Suspense>
                    )}
                    {activeModule === 'railpad-drawings' && (
                        <React.Suspense fallback={<div className="ps-state">Loading…</div>}>
                            <RailpadDrawingMasters />
                        </React.Suspense>
                    )}

                    {/* Inspection Call & Financial Monitoring – lifecycle status, workflow transaction history, billing / payment */}
                    {activeModule === 'all-calls' && (
                        <AdminCallMonitor
                            onNotify={(msg, severity) => setSnackbar({ open: true, message: msg, severity: severity || 'info' })}
                        />
                    )}

                    {/* Super Admin only */}
                    {isSuperAdmin && activeModule === 'ic-dates' && <ManageIcDatesForm />}
                    {isSuperAdmin && activeModule === 'cancel-transaction' && (
                        <CancelTransaction
                            onNotify={(msg, severity) => setSnackbar({ open: true, message: msg, severity: severity || 'info' })}
                        />
                    )}
                    {isSuperAdmin && activeModule === 'offered-qty' && (
                        <ChangeOfferedQty
                            onNotify={(msg, severity) => setSnackbar({ open: true, message: msg, severity: severity || 'info' })}
                        />
                    )}
                    {isSuperAdmin && activeModule === 'dp-change' && (
                        <TemporaryDpChange
                            onNotify={(msg, severity) => setSnackbar({ open: true, message: msg, severity: severity || 'info' })}
                        />
                    )}
                    {isSuperAdmin && activeModule === 'vendor-inventory' && (
                        <EditVendorInventory
                            onNotify={(msg, severity) => setSnackbar({ open: true, message: msg, severity: severity || 'info' })}
                        />
                    )}
                    {isSuperAdmin && activeModule === 'case-letter' && (
                        <UpdateCaseLetter
                            onNotify={(msg, severity) => setSnackbar({ open: true, message: msg, severity: severity || 'info' })}
                        />
                    )}
                    {isSuperAdmin && activeModule === 'po-case-number' && (
                        <React.Suspense fallback={<div className="ps-state">Loading…</div>}>
                            <PoCaseNumberManager
                                onNotify={(msg, severity) => setSnackbar({ open: true, message: msg, severity: severity || 'info' })}
                            />
                        </React.Suspense>
                    )}

                </div>
            </div>

            {/* Vendor Role Selection Modal for Multi-role Vendors */}
            {vendorRoleSelectModal && (
                <div className="modal-overlay" style={{ zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)' }}>
                    <div className="modal-content" style={{ maxWidth: '480px', width: '90%', borderRadius: '16px', padding: '24px', background: '#fff', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2), 0 10px 10px -5px rgba(0, 0, 0, 0.08)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
                            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f4c81', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span>🏭</span> Select Vendor Module to Edit
                            </h3>
                            <button
                                type="button"
                                onClick={() => setVendorRoleSelectModal(null)}
                                style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#64748b' }}
                            >
                                ✕
                            </button>
                        </div>
                        
                        <p style={{ color: '#475569', fontSize: '13.5px', marginBottom: '18px', lineHeight: 1.5 }}>
                            Vendor <strong>{vendorRoleSelectModal.user.fullName || vendorRoleSelectModal.user.employeeCode}</strong> ({vendorRoleSelectModal.user.employeeCode}) has multiple vendor roles registered. Please select which module details you want to edit:
                        </p>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
                            {vendorRoleSelectModal.vendorRoles.map(role => {
                                const isSleeper = role.toLowerCase().includes('sleeper');
                                const isErc = role.toLowerCase().includes('erc') || role.toLowerCase() === 'vendor';
                                const isRailpad = role.toLowerCase().includes('railpad') || role.toLowerCase().includes('rail pad');
                                
                                const label = isSleeper ? 'Sleeper Vendor' : isErc ? 'ERC Vendor' : isRailpad ? 'Railpad Vendor' : role;
                                const desc = isSleeper 
                                    ? 'Edit Registered Unit & Manufacturing Plants' 
                                    : isErc 
                                    ? 'Edit ERC Manufacturing Units & POI Mapping' 
                                    : 'Edit Vendor Details';
                                const icon = isSleeper ? '🏗️' : isErc ? '🏢' : '🚂';
                                const borderCol = isSleeper ? '#3b82f6' : isErc ? '#22c55e' : '#eab308';
                                const bgHover = isSleeper ? '#eff6ff' : isErc ? '#f0fdf4' : '#fefce8';

                                return (
                                    <div
                                        key={role}
                                        onClick={() => openUserFormWithRole(vendorRoleSelectModal.user, isSleeper ? 'Sleeper Vendor' : isErc ? 'Vendor' : role)}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '14px',
                                            padding: '14px 16px',
                                            border: `1.5px solid #cbd5e1`,
                                            borderRadius: '12px',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s',
                                            background: '#fff'
                                        }}
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.borderColor = borderCol;
                                            e.currentTarget.style.background = bgHover;
                                            e.currentTarget.style.transform = 'translateY(-2px)';
                                            e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.06)';
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.borderColor = '#cbd5e1';
                                            e.currentTarget.style.background = '#fff';
                                            e.currentTarget.style.transform = 'none';
                                            e.currentTarget.style.boxShadow = 'none';
                                        }}
                                    >
                                        <span style={{ fontSize: '26px' }}>{icon}</span>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ fontWeight: 700, fontSize: '15px', color: '#0f172a' }}>
                                                {label}
                                            </div>
                                            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                                                {desc}
                                            </div>
                                        </div>
                                        <span style={{ fontSize: '18px', color: '#94a3b8' }}>➔</span>
                                    </div>
                                );
                            })}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => setVendorRoleSelectModal(null)}
                                style={{ padding: '8px 18px', borderRadius: '8px' }}
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal for Forms */}
            <Modal
                isOpen={modalOpen}
                title={modalTitle}
                onClose={() => { if (!isSubmittingUser) setModalOpen(false); }}
            >
                {modalContent === 'user-form' && (
                    <UserForm
                        user={selectedItem}
                        roles={roles}
                        rolesLoading={isLoading}
                        existingUsers={users}
                        onSubmit={handleSaveUser}
                        onCancel={() => { if (!isSubmittingUser) { setModalOpen(false); setFormError(null); } }}
                        formError={formError}
                        isSubmitting={isSubmittingUser}
                    />
                )}
                {modalContent === 'master-form' && (
                    <MasterForm
                        master={selectedItem}
                        onSubmit={handleSubmitMaster}
                        onCancel={() => setModalOpen(false)}
                    />
                )}
                {modalContent === 'change-region' && (
                    <div>
                        <p>Change region for: <strong>{selectedItem?.name}</strong></p>
                        <div className="form-group">
                            <label className="form-label">New Region</label>
                            <select className="form-control" id="new-region-select">
                                <option value="">Select New Region</option>
                                {USER_REGIONS.map(region => (
                                    <option key={region} value={region}>{region}</option>
                                ))}
                            </select>
                        </div>
                        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '20px' }}>
                            <button className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                                Cancel
                            </button>
                            <button className="btn btn-primary" onClick={async () => {
                                const newRegion = document.getElementById('new-region-select').value;
                                if (!newRegion) return window.alert('Please select a region');
                                try {
                                    await changeUserRegionApi(selectedItem.userId || selectedItem.id, newRegion);
                                    window.alert('Region changed successfully');
                                    setModalOpen(false);
                                    refreshData();
                                } catch (error) {
                                    window.alert('Failed to change region: ' + error.message);
                                }
                            }}>
                                Update Region
                            </button>
                        </div>
                    </div>
                )}
                {modalContent === 'calibration-form' && (
                    <CalibrationForm
                        calibration={selectedItem}
                        onSubmit={handleSubmitCalibration}
                        onCancel={() => setModalOpen(false)}
                    />
                )}
                {modalContent === 'mapping-form' && (
                    <IEFieldsForm
                        initialData={selectedItem}
                        onSubmit={handleSubmitMapping}
                        onCancel={() => setModalOpen(false)}
                        getUsersByRole={getUsersByRoleApi}
                        getCompanies={getCompaniesApi}
                        getUnitsByCompany={getUnitsByCompanyApi}
                        getMappingDetails={getMappingDetailsApi}
                        getSleeperEmployeesByRole={getSleeperEmployeesByRoleApi}
                        getSleeperCompanies={getSleeperCompaniesApi}
                        getSleeperPlants={getSleeperPlantsApi}
                        getSleeperMappedEmployees={getSleeperMappedEmployeesApi}
                        getRailpadCompanies={getRailpadCompaniesApi}
                        getRailpadPlants={getRailpadPlantsApi}
                        checkDuplicateErcMain={checkDuplicateErcMainApi}
                        checkDuplicateErcProcess={checkDuplicateErcProcessApi}
                        checkDuplicateSleeper={checkDuplicateSleeperApi}
                        checkDuplicateRailpad={checkDuplicateRailpadApi}
                    />
                )}
            </Modal>

            {/* Custom Success Dialog Modal */}
            <Modal
                isOpen={successOpen}
                title={successDetails.title}
                onClose={() => setSuccessOpen(false)}
            >
                <div style={{ padding: '10px 0', textAlign: 'center', fontFamily: '"Outfit", "Inter", sans-serif' }}>
                    <div style={{ 
                        width: '70px', 
                        height: '70px', 
                        borderRadius: '50%', 
                        background: '#e8f5e9', 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center', 
                        margin: '0 auto 20px auto',
                        boxShadow: '0 4px 10px rgba(76, 175, 80, 0.15)'
                    }}>
                        <span style={{ fontSize: '36px', color: '#4caf50', fontWeight: 'bold' }}>✓</span>
                    </div>
                    
                    <h3 style={{ fontSize: '18px', color: '#2d3748', margin: '0 0 10px 0', fontWeight: '600' }}>
                        {successDetails.message}
                    </h3>
                    
                    {successDetails.employeeCode && (
                        <div style={{ 
                            background: 'linear-gradient(135deg, #f5f7fa 0%, #e4e8f0 100%)', 
                            padding: '16px 20px', 
                            borderRadius: '12px', 
                            border: '1px solid #d1d5db',
                            margin: '20px auto',
                            display: 'inline-block',
                            minWidth: '250px',
                            boxShadow: 'inset 0 2px 4px rgba(0, 0, 0, 0.02)'
                        }}>
                            <span style={{ 
                                fontSize: '11px', 
                                color: '#4a5568', 
                                textTransform: 'uppercase', 
                                letterSpacing: '1.5px', 
                                display: 'block', 
                                marginBottom: '6px',
                                fontWeight: '700'
                            }}>
                                Generated RITES Employee Code
                            </span>
                            <strong style={{ 
                                fontSize: '24px', 
                                color: '#1a365d', 
                                fontFamily: '"Courier New", Courier, monospace',
                                letterSpacing: '0.5px'
                            }}>
                                {successDetails.employeeCode}
                            </strong>
                        </div>
                    )}
                    
                    <div style={{ marginTop: '25px' }}>
                        <button 
                            className="btn btn-primary" 
                            style={{ 
                                minWidth: '130px', 
                                padding: '12px 24px', 
                                fontSize: '14px', 
                                fontWeight: '600',
                                borderRadius: '8px', 
                                border: 'none',
                                background: '#1e3a8a',
                                color: '#ffffff',
                                cursor: 'pointer',
                                transition: 'all 0.2s ease',
                                boxShadow: '0 4px 6px rgba(30, 58, 138, 0.15)'
                            }}
                            onClick={() => setSuccessOpen(false)}
                        >
                            OK
                        </button>
                    </div>
                </div>
            </Modal>

            <Snackbar 
                open={snackbar.open} 
                autoHideDuration={6000} 
                onClose={handleCloseSnackbar}
                anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
            >
                <Alert onClose={handleCloseSnackbar} severity={snackbar.severity} sx={{ width: '100%' }}>
                    {snackbar.message}
                </Alert>
            </Snackbar>
        </div>
    );
};
/**
 * API to fetch all roles
 * Added at the end of file as per instructions
 */
const getRolesApi = async () => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/roles`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.responseStatus?.message || 'Error fetching roles');
        }

        if (data.responseStatus?.statusCode !== 0) {
            throw new Error(data.responseStatus?.message || 'API Error');
        }

        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to fetch users by role
 */
const getUsersByRoleApi = async (roleName) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/users/by-role?roleName=${roleName}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to fetch distinct company names
 */
const getCompaniesApi = async () => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/pincode-poi/companies`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to fetch units by company
 */
const getUnitsByCompanyApi = async (companyName) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/pincode-poi/units?companyName=${encodeURIComponent(companyName)}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to fetch mapping details
 */
const getMappingDetailsApi = async (companyName, unitName) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/pincode-poi/details?companyName=${encodeURIComponent(companyName)}&unitName=${encodeURIComponent(unitName)}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to save IE mapping
 */
const saveIeMappingApi = async (userId, mappingData) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/IeMapping?userId=${userId}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(mappingData)
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to save Process IE mapping
 */
const saveProcessIeMappingApi = async (userId, processData, createdBy) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/mapping/processIe?userId=${userId}&createdBy=${createdBy}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(processData)
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to fetch all users
 */
export const getUsersApi = async () => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/users`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to update user
 */
export const updateUserApi = async (userData) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/users`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(userData)
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to create user
 */
export const createUserApi = async (userData) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/users`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(userData)
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to delete user
 */
export const deleteUserApi = async (userId) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/users/${userId}`, {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to change user region
 */
export const changeUserRegionApi = async (userId, region) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/users/${userId}/region`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ region })
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to create or update ERC Vendor with multi-units
 */
export const createErcVendorApi = async (vendorData) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/erc-vendor`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(vendorData)
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to fetch ERC Vendor details with units
 */
export const getErcVendorDetailsApi = async (userId) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/erc-vendor/${userId}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to create or update Sleeper Vendor with multi-plants
 */
export const createSleeperVendorApi = async (vendorData) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/sleeper-vendor`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(vendorData)
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to fetch Sleeper Vendor details with plants
 */
export const getSleeperVendorDetailsApi = async (userId) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/sleeper-vendor/${userId}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to create or update Railpad Vendor with multi-plants
 */
export const createRailpadVendorApi = async (vendorData) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/railpad-vendor`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(vendorData)
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to fetch Railpad Vendor details with plants
 */
export const getRailpadVendorDetailsApi = async (userId) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/auth/api/railpad-vendor/${userId}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to fetch Sleeper employees by role ID
 */
const getSleeperEmployeesByRoleApi = async (roleId) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/sleeper-mapping/employees-by-role?roleId=${roleId}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to fetch Sleeper companies
 */
const getSleeperCompaniesApi = async () => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/sleeper-mapping/sleeper-companies`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to fetch Sleeper plants by vendor code
 */
const getSleeperPlantsApi = async (vendorCode) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/sleeper-mapping/sleeper-plants/${vendorCode}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await response.json();
        // This endpoint returns a direct list of strings as per user's prompt
        return data; 
    } catch (error) {
        throw error;
    }
};

/**
 * API to save Sleeper mapping
 */
const saveSleeperMappingApi = async (payload) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/sleeper-mapping/sleeperMapping`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(payload)
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};
/**
 * API to fetch already mapped employees for a plant
 */
const getSleeperMappedEmployeesApi = async (companyName, plantId, ieType) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/sleeper-mapping/mapped-emp-list?companyName=${encodeURIComponent(companyName)}&plantId=${encodeURIComponent(plantId)}&ieType=${encodeURIComponent(ieType)}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to save Company-wise Sleeper mapping
 */
const saveCompanyWiseSleeperMappingApi = async (payload) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/sleeper-mapping/company-wise-sleeper-mapping`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(payload)
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to fetch Railpad Companies (Manufacturers)
 */
const getRailpadCompaniesApi = async () => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/railpad-vendor-plant/companies`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};

/**
 * API to fetch Railpad Plants
 */
const getRailpadPlantsApi = async (vendorCode) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/railpad-vendor-plant/vendor/${encodeURIComponent(vendorCode)}/plants`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await response.json();
        if (data.plants) return data.plants;
        if (data.responseData) return data.responseData.plants || data.responseData;
        return data;
    } catch (error) {
        throw error;
    }
};

/**
 * API to save Railpad mapping
 */
const saveRailpadMappingApi = async (payload) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/railpadMapping`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(payload)
        });
        const data = await response.json();
        if (data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'API Error');
        return data.responseData;
    } catch (error) {
        throw error;
    }
};


const checkDuplicateErcMainApi = async (empCode, poiCode, ieType) => {
    const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
    const res = await fetch(`${API_BASE_URL}/api/mapping/check-duplicate?empCode=${encodeURIComponent(empCode)}&poiCode=${encodeURIComponent(poiCode)}&ieType=${encodeURIComponent(ieType)}`, {
        headers: { 'Authorization': `Bearer ${token}` }
    });
    return res.json();
};

const checkDuplicateErcProcessApi = async (empCode, poiCode) => {
    const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
    const res = await fetch(`${API_BASE_URL}/api/mapping/check-duplicate-process?empCode=${encodeURIComponent(empCode)}&poiCode=${encodeURIComponent(poiCode)}`, {
        headers: { 'Authorization': `Bearer ${token}` }
    });
    return res.json();
};

const checkDuplicateSleeperApi = async (userId, plantId, poiCode, ieType) => {
    const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
    const res = await fetch(`${API_BASE_URL}/api/sleeper-mapping/check-duplicate?userId=${userId}&plantId=${encodeURIComponent(plantId)}&poiCode=${encodeURIComponent(poiCode)}&ieType=${encodeURIComponent(ieType)}`, {
        headers: { 'Authorization': `Bearer ${token}` }
    });
    return res.json();
};

const checkDuplicateRailpadApi = async (userId, plantId, poiCode, ieType) => {
    const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
    const res = await fetch(`${API_BASE_URL}/api/railpadMapping/check-duplicate?userId=${userId}&plantId=${encodeURIComponent(plantId)}&poiCode=${encodeURIComponent(poiCode)}&ieType=${encodeURIComponent(ieType)}`, {
        headers: { 'Authorization': `Bearer ${token}` }
    });
    return res.json();
};

/**
 * API to delete IE mapping
 */
export const deleteMappingApi = async (id) => {
    try {
        const token = (getAuthHeaders()['Authorization'] || '').replace(/^Bearer\s+/i, '');
        const response = await fetch(`${API_BASE_URL}/api/mapping/${id}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        const data = await response.json();
        if (!response.ok || data.responseStatus?.statusCode !== 0) throw new Error(data.responseStatus?.message || 'Error deleting mapping');
        return data;
    } catch (error) {
        throw error;
    }
};
