/* eslint-disable */
import { Layout, Menu, message } from "antd";
import Sider from "antd/es/layout/Sider";
import React, { useContext, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  BookOutlined,
  ForkOutlined,
  RadarChartOutlined,
  BarChartOutlined,
  FilePdfOutlined,
  PieChartOutlined,
  BuildOutlined,
  BranchesOutlined,
  CompassOutlined,
  DeploymentUnitOutlined,
  BarsOutlined,
  ToolOutlined,
  FundOutlined,
  DatabaseOutlined,
  AuditOutlined,
  ExperimentOutlined,
  ControlOutlined,
  CheckOutlined,
  FileDoneOutlined,
  EyeOutlined,
  FileSearchOutlined,
  FlagOutlined,
  SendOutlined,
  MessageOutlined,
  BankOutlined,
  InfoCircleOutlined,
  FireOutlined,
  HomeOutlined,
  LogoutOutlined,
  FileTextOutlined,
  RobotOutlined,
  LineChartOutlined,
  ProfileOutlined,
  UserOutlined,
  HourglassOutlined,
  AppstoreAddOutlined,
  IdcardOutlined,
  WarningOutlined
} from "@ant-design/icons";
import IconBtn from "./DKG_IconBtn";
import { useDispatch, useSelector, shallowEqual } from "react-redux";
import { logout } from "../store/slice/authSlice";
import { ActiveTabContext } from "../context/dashboardActiveTabContext";
import { isModuleEnabled, isPermissionModuleEnabled } from "../utils/enabledModules";

// Define role-based access permissions for menu items
const ROLE_PERMISSIONS = {
  INSPECTING_ENGINEER: [
    'home', 'duty-sms', 'duty-rolling', 'duty-ndt', 'duty-vi', 'duty-welding', 'iso-reports'
  ],
  MANAGER: [
    'home', 'duty', 'records', 'iso-reports', 'data-analysis'
  ],
  LOCAL_ADMIN: [
    'home', 'duty', 'records', 'iso-reports', 'admin', 'data-analysis', 'ai-system'
  ],
  // R Main IE: R Process IE stages + Testing, QCT, Calibration, Short Rail
  RAIL_MAIN_IE: [
    'home', 'duty-sms', 'duty-rolling', 'duty-ndt', 'duty-vi', 'duty-welding',
    'duty-testing', 'duty-qct', 'duty-calibration', 'duty-sr-inspection', 'duty-sri', 'iso-reports'
  ],
  // R Analyst: reports only (records + ISO reports + AI System accuracy dashboard), no duty
  RAIL_ANALYST: [
    'home', 'records', 'iso-reports', 'ai-system'
  ],
  MAIN_ADMIN: [
    'full-access'
  ]
};

const items = [
  {
    key: "1",
    icon: <HomeOutlined />,
    label: "Home",
    path: "/sms/",
    permission: "home",
  },
  {
    key: "30",
    icon: <PieChartOutlined />,
    label: "BSP Dashboard",
    path: "/sms/bsp",
    permission: "bsp",
  },
  {
    key: "2",
    icon: <IdcardOutlined />,
    label: "Duty",
    permission: "duty",
    items: [
      {
        key: "2.2",
        icon: <MessageOutlined />,
        label: "SMS",
        permission: "duty-sms",
        items: [
          {
            key: "2.2.1",
            icon: <SendOutlined />,
            label: "SMS Duty Start",
            path: "/sms/sms/dutyStart",
          },
          {
            key: "2.2.2",
            icon: <FlagOutlined />,
            label: "SMS Duty End",
            path: "/sms/sms/dutyEnd",
            items: [
              {
                key: "2.2.2.1",
                icon: <BankOutlined />,
                label: "SMS Duty End Home",
                path: "/sms/sms/dutyEnd",
              },
              {
                key: "2.2.2.2",
                icon: <FileSearchOutlined />,
                label: "SMS Summary",
                path: "/sms/sms/heatSummary",
              },
              {
                key: "2.2.2.3",
                icon: <EyeOutlined />,
                label: "Bloom Inspection",
                path: "/sms/sms/bloomInspection",
              },
              {
                key: "2.2.2.4",
                icon: <BarChartOutlined />,
                label: "Shift Reports",
                items: [
                  {
                    key: "2.2.2.4.1",
                    icon: <ExperimentOutlined />,
                    label: "Shift Reports Home",
                    path: "/sms/sms/shiftReports",
                  },
                  {
                    key: "2.2.2.4.2",
                    icon: <FireOutlined />,
                    label: "Heat List",
                    path: "/sms/sms/shiftReports/heatList",
                  },
                  {
                    key: "2.2.2.4.3",
                    icon: <CheckOutlined />,
                    label: "Check List",
                    path: "/sms/sms/shiftReports/checkList",
                  },
                  {
                    key: "2.2.2.4.4",
                    icon: <FileDoneOutlined />,
                    label: "Verification",
                    path: "/sms/sms/shiftReports/verification",
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        key: "2.3",
        icon: <AuditOutlined />,
        label: "Rolling Stage",
        permission: "duty-rolling",
        items: [
          {
            key: "2.3.1",
            icon: <SendOutlined />,
            label: "Stage Start Duty",
            path: "/sms/stage/startDuty",
          },
          {
            key: "2.3.2",
            icon: <FlagOutlined />,
            label: "Stage Duty End",
            items: [
              {
                key: "2.3.2.1",
                icon: <BankOutlined />,
                label: "Stage Duty End Home",
                path: "/sms/stage/home",
              },
              {
                key: "2.3.2.2",
                icon: <ControlOutlined />,
                label: "Rolling Stage Control",
                items: [
                  {
                    key: "2.3.2.2.1",
                    icon: <ControlOutlined />,
                    label: "Rail Control",
                    path: "/sms/stage/rollingControl"
                  },
                  {
                    key: "2.3.2.2.2",
                    icon: <HourglassOutlined />,
                    label: "Control Sample",
                    path: "/sms/stage/rollingControl/rollingControlSample"
                  },
                  // {
                  //   key: "2.3.2.2.3",
                  //   icon: <ExclamationCircleOutlined />,
                  //   label: "Control Sample for IRS52",
                  //   path: "/sms/stage/rollingControl/rollingControlSampleIRS52"
                  // },
                  // {
                  //   key: "2.3.2.2.4",
                  //   icon: <ThunderboltOutlined />,
                  //   label: "Control Sample for 60E1A1",
                  //   path: "/sms/stage/rollingControl/rollingControlSample60E1A1"
                  // },
                ]
              },
              {
                key: "2.3.2.5",
                icon: <ExperimentOutlined />,
                label: "Rolling Verification",
                path: "/sms/stage/rollingVerification"
              },
              {
                key: "2.3.2.6",
                icon: <ExperimentOutlined />,
                label: "Finishing Verification",
                path: "/sms/stage/finishingVerification"
              },
              {
                key: "2.3.2.3",
                icon: <ExperimentOutlined />,
                label: "Test Sample Marking",
                items: [
                  {
                    key: "2.3.2.3.1",
                    icon: <AppstoreAddOutlined />,
                    label: "Test Sample List",
                    path: "/sms/stage/testSampleMarkingList"
                  },
                  {
                    key: "2.3.2.3.2",
                    icon: <BookOutlined />,
                    label: "New Sample Declaration",
                    path: "/sms/stage/newTestSampleDeclaration"
                  }
                ]
              },
              {
                key: "2.3.2.4",
                icon: <ForkOutlined />,
                label: "HT Sequence",
                path: "/sms/stage/htSequence",
              }
            ]
          },
        ],
      },
      {
        key: "2.4",
        icon: <RadarChartOutlined />,
        label: "NDT",
        permission: "duty-ndt",
        items: [
          {
            key: "2.4.1",
            icon: <SendOutlined />,
            label: "NDT Start Duty",
            path: "/sms/ndt/startDuty",
          },
          {
            key: "2.4.2",
            icon: <FlagOutlined />,
            label: "NDT Duty End",
            items: [
              {
                key: '2.4.2.1',
                label: "NDT Duty End Home",
                icon: <BankOutlined />,
                path: "/sms/ndt/home",
              },
              {
                key: "2.4.2.2",
                icon: <BarChartOutlined />,
                label: "Calibration",
                path: "/sms/ndt/calibration",
              },
              // {
              //   key: "2.4.2.3",
              //   icon: <FilePdfOutlined />,
              //   label: "Report",
              //   path: "/sms/ndt/report",
              // },
              {
                key: '2.4.2.3',
                icon: <FileDoneOutlined />,
                label: 'Shift Summary',
                path: '/ndt/shiftSummary',
              },
            ]
          }
        ],
      },
      {
        key: "2.5",
        icon: <RadarChartOutlined />,
        label: "Testing",
        permission: "duty-testing",
        items: [
          {
            key: "2.5.17",
            icon: <FlagOutlined />,
            label: "Testing Start Duty",
            path: "/sms/testing/startDuty"
          },
          {
            key: "2.5.1",
            icon: <FlagOutlined />,
            label: "Testing Home",
            items: [
              {
                key: '2.5.1.1',
                label: "Testing End Duty",
                icon: <BankOutlined />,
                path: "/sms/testing/home",
              },
              {
                key: "2.5.1.2",
                icon: <BarChartOutlined />,
                label: "Pending Test Samples",
                path: "/sms/testing/pendingTestSamples",
              },
              // "Shift Testing Report" hidden: the page shows sample rows from Testing.json and has no backend API yet
              {
                key: "2.5.1.4",
                icon: <FilePdfOutlined />,
                label: "Heat Pending for Testing",
                path: "/sms/testing/heatPending"
              }
            ]
          }
        ],
      },
      {
        key: "2.6",
        icon: <EyeOutlined />,
        label: "Visual Inspection",
        permission: "duty-vi",
        items: [
          {
            key: "2.6.1",
            icon: <SendOutlined />,
            label: "VI Duty Start",
            path: "/sms/visual/startDuty",
          },
          {
            key: "2.6.2",
            icon: <FlagOutlined />,
            label: "VI Duty End",
            items: [
              {
                key: "2.6.2.1",
                icon: <BankOutlined />,
                label: "VI Duty End Home",
                path: "/sms/visual/home",
              },
              {
                key: "2.6.2.3",
                icon: <BranchesOutlined />,
                label: "Inspection",
                path: "/sms/visual/inspection",
              },
              {
                key: "2.6.2.4",
                icon: <FileSearchOutlined />,
                label: "Visual Inspection Summary",
                path: "/sms/visual/summary",
              },
            ],
          },
        ],
      },
      {
        key: "2.7",
        icon: <BuildOutlined />,
        label: "Welding Inspection",
        permission: "duty-welding",
        items: [
          {
            key: "2.7.1",
            icon: <SendOutlined />,
            label: "Welding Duty Start",
            path: "/sms/welding/startDuty",
          },
          {
            key: "2.7.2",
            icon: <FlagOutlined />,
            label: "Welding Duty End",
            items: [
              {
                key: "2.7.2.1",
                icon: <BankOutlined />,
                label: "Welding Duty End Home",
                path: "/sms/welding/home",
              },
              {
                key: "2.7.2.2",
                icon: <BranchesOutlined />,
                label: "New Welding Inspection",
                path: "/sms/welding/newWeldInspection",
              },
              {
                key: "2.7.2.3",
                icon: <WarningOutlined />,
                label: "Held or Rejected Panel Inspection",
                path: "/sms/welding/heldRejectedPanel",
              },
              {
                key: "2.7.2.4",
                icon: <WarningOutlined />,
                label: "Weld Test Sample",
                path: "/sms/welding/testSample",
              },
              {
                key: "2.7.2.5",
                icon: <FileSearchOutlined />,
                label: "Welding Inspection Summary",
                path: "/sms/welding/shiftSummary",
              },
            ],
          },
        ],
      },
      {
        key: "2.8",
        icon: <CompassOutlined />,
        label: "Short Rail Inspection",
        permission: "duty-sri",
        items: [
          {
            key: "2.8.1",
            icon: <AppstoreAddOutlined />,
            label: "SRI Start Duty",
            path: "/sms/srInspection",
          },
          {
            key: "2.8.2",
            icon: <FlagOutlined />,
            label: "Short Rail Inspection Home",
            items: [
              {
                key: "2.8.2.1",
                icon: <BankOutlined />,
                label: "SR Inspection Home",
                path: "/sms/srInspection/home",
              },
              {
                key: "2.8.2.2",
                icon: <DeploymentUnitOutlined />,
                label: "New SR Inspection",
                path: "/sms/srInspection/addNewInspection",
              },
              {
                key: "2.8.2.3",
                icon: <InfoCircleOutlined />,
                label: "Other WS Remarks",
                path: "/sms/srInspection/wsRemarks",
              },
            ],
          },
        ],
      },
      {
        key: "2.9",
        icon: <DatabaseOutlined />,
        label: "QCT",
        permission: "duty-qct",
        items: [
          // {
          //   key: "2.9.1",
          //   icon: <AppstoreAddOutlined />,
          //   label: "QCT Sample List",
          //   path: "/sms/qct/sampleList",
          // },
          {
            key: "2.9.2",
            icon: <BarsOutlined />,
            label: "New Sample Declaration",
            path: "/sms/qct/newSampleDeclaration",
          },
        ],
      },
      {
        key: "2.10",
        icon: <ToolOutlined />,
        label: "Calibration",
        permission: "duty-calibration",
        items: [
          // {
          //   key: "2.10.1",
          //   icon: <AppstoreAddOutlined />,
          //   label: "Calibration Start Duty",
          //   path: "/sms/calibration/startDuty",
          // },
          {
            key: "2.10.1",
            icon: <AppstoreAddOutlined />,
            label: "Calibration List",
            path: "/sms/calibration/list",
          },
          {
            key: "2.10.2",
            icon: <FundOutlined />,
            label: "New / Modify Calibration List",
            path: "/sms/calibration/newModifyCalibration",
          },
          {
            key: "2.10.3",
            icon: <DatabaseOutlined />,
            label: "Bulk Calibration",
            path: "/sms/calibration/bulkCalibration",
          },
        ],
      },
    ],
  },
  {
    key: "3",
    icon: <FileTextOutlined />,
    label: "Record",
    activeTab: 3,
    permission: "records",
    // SMS records are live; the other stages' records open when their stage is enabled
    items: [
      {
        key: "3.1",
        icon: <MessageOutlined />,
        label: "SMS",
        permission: "records",
        items: [
          { key: "3.1.1", icon: <LineChartOutlined />, label: "SMS Summary", path: "/sms/record/sms/summary", permission: "records" },
          { key: "3.1.2", icon: <FileTextOutlined />, label: "SMS Heats", path: "/sms/record/sms/heat", permission: "records" },
        ],
      },
      { key: "3.2", icon: <RadarChartOutlined />, label: "NDT", path: "/sms/record/ndt", module: "ndt", permission: "records" },
      {
        key: "3.3",
        icon: <EyeOutlined />,
        label: "Visual Inspection",
        module: "vi",
        permission: "records",
        items: [
          { key: "3.3.1", icon: <FileTextOutlined />, label: "Accept / Reject", path: "/sms/record/vi/acptRej", permission: "records" },
          { key: "3.3.2", icon: <FileTextOutlined />, label: "Acceptance", path: "/sms/record/vi/acpt", permission: "records" },
          { key: "3.3.3", icon: <FileTextOutlined />, label: "Defect Analysis", path: "/sms/record/vi/defect", permission: "records" },
        ],
      },
      {
        key: "3.4",
        icon: <DeploymentUnitOutlined />,
        label: "Welding",
        module: "welding",
        permission: "records",
        items: [
          { key: "3.4.1", icon: <FileTextOutlined />, label: "New Weld", path: "/sms/record/welding/newWeld", permission: "records" },
          { key: "3.4.2", icon: <FileTextOutlined />, label: "Welding Summary", path: "/sms/record/welding/summary", permission: "records" },
          { key: "3.4.3", icon: <FileTextOutlined />, label: "Test Sample", path: "/sms/record/welding/testSample", permission: "records" },
        ],
      },
      { key: "3.5", icon: <ExperimentOutlined />, label: "QCT", path: "/sms/record/qct/record1", module: "qct", permission: "records" },
    ],
  },
  {
    key: "4",
    icon: <RobotOutlined />,
    label: "AI System",
    activeTab: 4,
    path: "/sms/dashboard/aiSystem",
    permission: "ai-system",
  },
  {
    key: "5",
    icon: <LineChartOutlined />,
    label: "Data Analysis",
    activeTab: 5,
    path: "/sms/",
    permission: "data-analysis",
    underConstruction: true,
  },
  {
    key: "6",
    icon: <ProfileOutlined />,
    label: "ISO Reports",
    permission: "iso-reports",
    items: [
      {
        key: "6.1",
        icon: <MessageOutlined />,
        label: "SMS",
        items: [
          {
            key: "6.1.1",
            icon: <LineChartOutlined />,
            label: "Verification ISO",
            path: "/sms/iso/sms?tab=0",
          },
          {
            key: "6.1.2",
            icon: <ExperimentOutlined />,
            label: "Chemical Analysis - 1",
            path: "/sms/iso/sms?tab=1",
          },
          {
            key: "6.1.3",
            icon: <ToolOutlined />,
            label: "Chemical Analysis - 2",
            path: "/sms/iso/sms?tab=2",
          },
        ],
      },
      {
        key: "6.2",
        icon: <AuditOutlined />,
        label: "Rolling Stage",
        module: "rolling",
        path: "/sms/iso/rolling",
      },
      {
        key: "6.3",
        icon: <EyeOutlined />,
        label: "Visual Inspection",
        module: "vi",
        path: "/sms/iso/vi",
      },
      {
        key: "6.4",
        icon: <DeploymentUnitOutlined />,
        label: "Welding Inspection",
        module: "welding",
        path: "/sms/iso/welding",
      },
      {
        key: "6.5",
        icon: <CompassOutlined />,
        label: "Short Rail Inspection",
        module: "sri",
        path: "/sms/iso/sri",
      },
      // NDT / Testing / QCT / Calibration have no ISO reports (none in the original rail-mill code either), so they are not listed
    ],
  },
  {
    key: "7",
    icon: <UserOutlined />,
    label: "Admin",
    activeTab: 7,
    path: "/sms/",
    permission: "admin",
    underConstruction: true,
  },
];

const SideNav = ({ collapsed, toggleCollapse, isMobile }) => {
  const location = useLocation();
  const currentPath = location.pathname;
  const { setActiveTab, activeTab } = useContext(ActiveTabContext);
  const dispatch = useDispatch();
  const { userType } = useSelector(state => state.auth);
  const navigate = useNavigate();
  const currentNotification = useRef(null);

  // Get all duty states from Redux to check which duties are active
  const dutyStates = useSelector(state => ({
    smsDuty: state.smsDuty,
    rollingDuty: state.rollingDuty,
    ndtDuty: state.ndtDuty,
    testingDuty: state.testingDuty,
    viDuty: state.viDuty,
    weldingDuty: state.weldingDuty,
    sriDuty: state.sriDuty,
    qctDuty: state.qctDuty,
    calibrationDuty: state.calibrationDuty
  }), shallowEqual);

  // Define blockable duty types and their corresponding duty keys
  const blockableDuties = {
    '/sms/sms/dutyStart': { dutyKey: 'smsDuty', title: 'SMS' },
    '/sms/stage/startDuty': { dutyKey: 'rollingDuty', title: 'Rolling Stage' },
    '/sms/ndt/startDuty': { dutyKey: 'ndtDuty', title: 'NDT' },
    '/sms/testing/startDuty': { dutyKey: 'testingDuty', title: 'Testing' },
    '/sms/visual/startDuty': { dutyKey: 'viDuty', title: 'Visual Inspection' },
    '/sms/welding/startDuty': { dutyKey: 'weldingDuty', title: 'Welding Inspection' },
    '/sms/srInspection': { dutyKey: 'sriDuty', title: 'Short Rail Inspection' }
  };

  // Check if any blockable duty is currently active
  const getActiveDuty = () => {
    for (const [dutyKey, dutyState] of Object.entries(dutyStates)) {
      if (dutyState?.dutyId && dutyKey !== 'qctDuty' && dutyKey !== 'calibrationDuty') {
        const dutyInfo = Object.values(blockableDuties).find(duty => duty.dutyKey === dutyKey);
        if (dutyInfo) {
          return {
            dutyKey,
            dutyTitle: dutyInfo.title,
            dutyId: dutyState.dutyId
          };
        }
      }
    }
    return null;
  };

  const activeDuty = getActiveDuty();

  // Handle navigation with duty blocking logic
  const handleDutyNavigation = (path) => {
    // Check if this is a duty start path
    const dutyInfo = blockableDuties[path];

    if (!dutyInfo) {
      // Not a duty start path, navigate normally
      navigate(path);
      return;
    }

    // If this is the active duty, allow navigation
    if (activeDuty && dutyInfo.dutyKey === activeDuty.dutyKey) {
      navigate(path);
      return;
    }

    // If another duty is active, show warning
    if (activeDuty && dutyInfo.dutyKey !== activeDuty.dutyKey) {
      // Close existing notification if any
      if (currentNotification.current) {
        currentNotification.current();
      }

      // Show new notification and store its destroy function
      currentNotification.current = message.warning(
        `Cannot start ${dutyInfo.title} duty. Please end the current ${activeDuty.dutyTitle} duty first.`,
        5,
        () => {
          // Clear reference when notification disappears
          currentNotification.current = null;
        }
      );
      return;
    }

    // No active duty, allow navigation
    navigate(path);
  };

  // Function to check if user has permission for a menu item
  const hasPermission = (permission) => {
    if (!userType || !permission) return false;

    // Main Admin has access to everything
    if (userType === 'MAIN_ADMIN') return true;

    // Get user permissions
    const userPermissions = ROLE_PERMISSIONS[userType] || [];

    // Umbrella: if user has 'duty', allow all duty-* permissions
    if (permission.startsWith('duty-') && userPermissions.includes('duty')) return true;

    // Check if user has the required permission
    return userPermissions.includes(permission) || userPermissions.includes('full-access');
  };

  // Check if a duty module is currently active (excluding QCT and Calibration)
  const isDutyModuleActive = (permission) => {
    // QCT and Calibration should never show green
    if (permission === 'duty-qct' || permission === 'duty-calibration') {
      return false;
    }

    // Check each duty module for active state
    switch (permission) {
      case 'duty-sms':
        return dutyStates.smsDuty?.dutyId;
      case 'duty-rolling':
        return dutyStates.rollingDuty?.dutyId;
      case 'duty-ndt':
        return dutyStates.ndtDuty?.dutyId;
      case 'duty-testing':
        return dutyStates.testingDuty?.dutyId;
      case 'duty-vi':
        return dutyStates.viDuty?.dutyId;
      case 'duty-welding':
        return dutyStates.weldingDuty?.dutyId;
      case 'duty-sr-inspection':
        return dutyStates.sriDuty?.dutyId;
      default:
        return false;
    }
  };

  // Function to filter menu items based on user role
  const filterMenuItems = (menuItems) => {
    const result = [];
    for (const item of menuItems) {
      // Rail-mill stage not yet enabled: keep it in the menu as "Under Development" (no sub-menu, no navigation)
      if ((item.permission && !isPermissionModuleEnabled(item.permission)) || (item.module && !isModuleEnabled(item.module))) {
        // Report-only roles never see duty stages, not even as "Under Development"
        if (userType === 'RAIL_ANALYST' && String(item.permission || '').startsWith('duty')) continue;
        // shown for every other role (display only — it cannot be opened)
        const { items: _children, path: _path, ...rest } = item;
        result.push({ ...rest, underConstruction: true });
        continue;
      }
      // A duty stage the user has no permission for is dropped with all its pages
      // (its pages carry no permission of their own, so they would otherwise keep the stage visible)
      if (String(item.permission || '').startsWith('duty-') && !hasPermission(item.permission)) continue;

      let subItems = [];
      if (item.items) {
        subItems = filterMenuItems(item.items);
      }

      // If there are accessible subitems, show the parent regardless of its own permission
      if (subItems.length > 0) {
        result.push({ ...item, items: subItems });
        continue;
      }

      // Leaf item: check permission if specified
      if (!item.permission || hasPermission(item.permission)) {
        result.push({ ...item });
      }
    }
    return result;
  };

  // Get filtered menu items based on user role
  const filteredItems = filterMenuItems(items);

  const getSelectedKey = (item) => {
    if (item.path === currentPath) {
      return item.key;
    }

    if (item.items) {
      for (const child of item.items) {
        const key = getSelectedKey(child);
        if (key) {
          return key;
        }
      }
    }
    return null;
  };

  const selectedKey = filteredItems.reduce((acc, item) => {
    return acc || getSelectedKey(item);
  }, null);

  const handleMenuItemClick = (activeTab = null) => {
    setActiveTab(activeTab);
    if (window.innerWidth <= 768) {
      toggleCollapse();
    }
  };

  const displaySideNavItems = (item) => {
    // Under Construction handler — intercept at the submenu/item level
    if (item.underConstruction) {
      const handleUnderConstructionClick = () => {
        message.warning({
          content: `🚧 "${item.label}" is under construction and will be available in a future release.`,
          duration: 3,
          key: 'under-construction',
        });
        navigate('/sms/underConstruction');
      };

      // If it has sub-items, render as a clickable SubMenu that intercepts expand
      if (item.items) {
        return {
          key: item.key,
          icon: item.icon,
          label: (
            <span
              onClick={(e) => { e.stopPropagation(); handleUnderConstructionClick(); }}
              className="opacity-60"
            >
              {item.label} <span style={{ fontSize: 10, marginLeft: 4 }}>🚧</span>
            </span>
          ),
          className: "opacity-60",
          onTitleClick: handleUnderConstructionClick,
          children: [{ key: `${item.key}-uc`, label: "🚧 Under Construction", disabled: true }],
        };
      }

      // Leaf item under construction
      return {
        key: item.key,
        icon: item.icon,
        onClick: handleUnderConstructionClick,
        className: "opacity-60",
        label: <span>{item.label} <span style={{ fontSize: 10 }}>🚧</span></span>,
      };
    }

    if (!item.items) {
      // Check if this is an active duty module
      const isActiveDuty = isDutyModuleActive(item.permission);

      // Check if this is a duty start path that needs blocking logic
      const isDutyStartPath = blockableDuties[item.path];

      // Check if this duty start path should be blocked
      const isBlocked = isDutyStartPath && activeDuty && isDutyStartPath.dutyKey !== activeDuty.dutyKey;

      return {
        key: item.key,
        icon: item.icon,
        onClick: () => {
            handleMenuItemClick(item.activeTab);
            // Use duty navigation handler for duty start paths, otherwise use normal navigation
            if (isDutyStartPath) {
              handleDutyNavigation(item.path);
            }
            if (isMobile) {
              toggleCollapse();
            }
        },
        className: `${
            activeTab === item.activeTab ? "ant-menu-item-selected" : ""
          } ${isActiveDuty ? "!bg-green-500 !text-white" : ""} ${
            isBlocked ? "opacity-60 cursor-not-allowed" : ""
          }`,
        style: isActiveDuty ? { backgroundColor: '#10b981', color: 'white' } : {},
        title: isBlocked ? `Cannot start ${isDutyStartPath.title} duty. End current ${activeDuty.dutyTitle} duty first.` : undefined,
        // duty start paths use a span (navigation handled in onClick); others use Link
        label: isDutyStartPath
          ? <span style={isActiveDuty ? { color: 'white' } : {}}>{item.label}</span>
          : <Link to={item.path} style={isActiveDuty ? { color: 'white' } : {}}>{item.label}</Link>,
      };
    }

    // For submenus, show green for any active duty module
    const isThisSubmenuActiveDuty = isDutyModuleActive(item.permission);
    const isActiveDutySubmenu = isThisSubmenuActiveDuty;

    return {
      key: item.key,
      icon: item.icon,
      label: item.label,
      className: isActiveDutySubmenu ? "active-duty-submenu" : "",
      style: isActiveDutySubmenu ? { backgroundColor: '#10b981', color: 'white' } : {},
      children: item.items.map((child) => displaySideNavItems(child)),
    };
  };
  const menuItems = filteredItems.map(displaySideNavItems);

  return (
    <Layout
      style={{ flex: 0 }}
      className={`${
        isMobile
          ? `fixed top-[60px] bottom-0 left-0 z-50 h-[calc(100vh-60px)] w-[270px] max-w-[85vw] shadow-2xl transition-transform duration-300 ease-in-out ${
              collapsed ? "-translate-x-full" : "translate-x-0"
            }`
          : `relative h-full bg-[#fcfdfd] z-10 flex flex-col border-r border-gray-200 transition-all duration-300 ease-in-out`
      }`}
    >
      <Sider
        width={250}
        collapsedWidth={68}
        trigger={null}
        collapsible
        collapsed={isMobile ? false : collapsed}
        onCollapse={toggleCollapse}
        className="overflow-y-auto !bg-[#fcfdfd] !h-full flex flex-col custom-sider-css"
        style={{
          boxShadow: isMobile ? '4px 0 16px rgba(0,0,0,0.15)' : 'none',
          height: '100%'
        }}
      >
        {/* Top Header / Toggle Bar inside Sider */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: (collapsed && !isMobile) ? 'center' : 'flex-end',
            padding: '8px 12px',
            borderBottom: '1px solid #edf2f7',
            background: '#ffffff',
            minHeight: '40px',
            position: 'sticky',
            top: 0,
            zIndex: 10
          }}
        >
          <button
            onClick={toggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '6px',
              width: '28px',
              height: '28px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#475569',
              fontSize: '14px',
              fontWeight: 700,
              transition: 'all 0.2s ease',
              boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
            }}
            onMouseOver={(e) => { e.currentTarget.style.background = '#0F4C81'; e.currentTarget.style.color = '#ffffff'; e.currentTarget.style.borderColor = '#0F4C81'; }}
            onMouseOut={(e) => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.color = '#475569'; e.currentTarget.style.borderColor = '#e2e8f0'; }}
          >
            {isMobile ? '✕' : (collapsed ? '»' : '«')}
          </button>
        </div>

        <Menu
          mode="inline"
          defaultSelectedKeys={["1"]}
          selectedKeys={selectedKey ? [selectedKey] : []}
          className="!bg-[#fcfdfd] border-r-0 !py-2"
          inlineCollapsed={!isMobile && collapsed}
          items={menuItems}
        />
      </Sider>
    </Layout>
  );
};

export default SideNav;