import { useNavigate } from 'react-router-dom';
import RawMaterialDashboard from '../RawMaterialDashboard';
import CalibrationDocumentsPage from '../CalibrationDocumentsPage';
import VisualInspectionPage from '../VisualInspectionPage';
import RawMaterialDimensionalPage from '../RawMaterialDimensionalPage';
import MaterialTestingPage from '../MaterialTestingPage';
import PackingStoragePage from '../PackingStoragePage';
import SummaryReportsPage from '../SummaryReportsPage';
import { useInspection } from '../../context/InspectionContext';
import { ROUTES, RAW_MATERIAL_SUBMODULE_ROUTES } from '../../routes';

/**
 * Wrapper for RawMaterialDashboard
 */
export const RawMaterialDashboardWrapper = () => {
  const navigate = useNavigate();
  const { selectedCall, setRmHeats, setRmProductModel, setRmLadleValues, setLandingActiveTab } = useInspection();

  const handleBack = () => {
    setLandingActiveTab('pending');
    navigate(ROUTES.LANDING);
  };

  const handleNavigateToSubModule = (subModule) => {
    const route = RAW_MATERIAL_SUBMODULE_ROUTES[subModule];
    if (route) {
      navigate(route);
    }
  };

  return (
    <RawMaterialDashboard
      // New instance per call: its saved values are read once on mount, so a call that arrives after a refresh
      // (or a switch to another call) must not reuse the old/empty state and auto-save it over the call's data
      key={selectedCall?.call_no || 'no-call'}
      call={selectedCall}
      onBack={handleBack}
      onNavigateToSubModule={handleNavigateToSubModule}
      onHeatsChange={setRmHeats}
      onProductModelChange={setRmProductModel}
      onLadleValuesChange={setRmLadleValues}
    />
  );
};

/**
 * Wrapper for CalibrationDocumentsPage
 */
export const CalibrationDocumentsWrapper = () => {
  const navigate = useNavigate();
  const { selectedCall } = useInspection();

  const handleBack = () => navigate(ROUTES.RAW_MATERIAL);
  const handleNavigateSubmodule = (subModule) => {
    const route = RAW_MATERIAL_SUBMODULE_ROUTES[subModule];
    if (route) navigate(route);
  };

  return (
    <CalibrationDocumentsPage
      onBack={handleBack}
      inspectionCallNo={selectedCall?.call_no || ''}
      vendorCode={selectedCall?.createdBy || ''}
      vendorName={selectedCall?.vendor_name || selectedCall?.company_name || ''}
      poNo={selectedCall?.po_no || ''}
      onNavigateSubmodule={handleNavigateSubmodule}
    />
  );
};

/**
 * Wrapper for VisualInspectionPage
 */
export const VisualInspectionWrapper = () => {
  const navigate = useNavigate();
  const { rmHeats, rmProductModel, selectedCall } = useInspection();

  const handleBack = () => navigate(ROUTES.RAW_MATERIAL);
  const handleNavigateSubmodule = (subModule) => {
    const route = RAW_MATERIAL_SUBMODULE_ROUTES[subModule];
    if (route) navigate(route);
  };

  return (
    <VisualInspectionPage
      onBack={handleBack}
      heats={rmHeats}
      productModel={rmProductModel}
      inspectionCallNo={selectedCall?.call_no || ''}
      onNavigateSubmodule={handleNavigateSubmodule}
    />
  );
};

/**
 * Wrapper for RawMaterialDimensionalPage
 */
export const DimensionalCheckWrapper = () => {
  const navigate = useNavigate();
  const { rmHeats, rmProductModel, selectedCall } = useInspection();

  const handleBack = () => navigate(ROUTES.RAW_MATERIAL);
  const handleNavigateSubmodule = (subModule) => {
    const route = RAW_MATERIAL_SUBMODULE_ROUTES[subModule];
    if (route) navigate(route);
  };

  return (
    <RawMaterialDimensionalPage
      onBack={handleBack}
      heats={rmHeats}
      productModel={rmProductModel}
      inspectionCallNo={selectedCall?.call_no || ''}
      onNavigateSubmodule={handleNavigateSubmodule}
    />
  );
};

/**
 * Wrapper for MaterialTestingPage
 */
export const MaterialTestingWrapper = () => {
  const navigate = useNavigate();
  const { rmHeats, rmProductModel, selectedCall } = useInspection();

  const handleBack = () => navigate(ROUTES.RAW_MATERIAL);
  const handleNavigateSubmodule = (subModule) => {
    const route = RAW_MATERIAL_SUBMODULE_ROUTES[subModule];
    if (route) navigate(route);
  };

  const callNo = selectedCall?.call_no ||
                 sessionStorage.getItem('selectedInspectionCallNo') ||
                 sessionStorage.getItem('inspectionCallNo') ||
                 '';

  return (
    <MaterialTestingPage
      onBack={handleBack}
      heats={rmHeats}
      productModel={rmProductModel}
      inspectionCallNo={callNo}
      onNavigateSubmodule={handleNavigateSubmodule}
    />
  );
};

/**
 * Wrapper for PackingStoragePage
 */
export const PackingStorageWrapper = () => {
  const navigate = useNavigate();
  const { rmHeats, selectedCall } = useInspection();

  const handleBack = () => navigate(ROUTES.RAW_MATERIAL);
  const handleNavigateSubmodule = (subModule) => {
    const route = RAW_MATERIAL_SUBMODULE_ROUTES[subModule];
    if (route) navigate(route);
  };

  return (
    <PackingStoragePage
      onBack={handleBack}
      heats={rmHeats}
      inspectionCallNo={selectedCall?.call_no || ''}
      onNavigateSubmodule={handleNavigateSubmodule}
    />
  );
};

/**
 * Wrapper for SummaryReportsPage
 */
export const SummaryReportsWrapper = () => {
  const navigate = useNavigate();
  const { rmHeats, rmProductModel, selectedCall } = useInspection();

  const handleBack = () => navigate(ROUTES.RAW_MATERIAL);
  const handleNavigateSubmodule = (subModule) => {
    const route = RAW_MATERIAL_SUBMODULE_ROUTES[subModule];
    if (route) navigate(route);
  };

  return (
    <SummaryReportsPage
      onBack={handleBack}
      heats={rmHeats}
      productModel={rmProductModel}
      inspectionCallNo={selectedCall?.call_no || ''}
      onNavigateSubmodule={handleNavigateSubmodule}
    />
  );
};

