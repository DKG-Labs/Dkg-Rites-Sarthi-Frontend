/* eslint-disable */
import React, { useState } from "react";
import SmsIsoMain from "./sms/SmsIsoMain";
import RollingIsoMain from "./rolling/RollingIsoMain";
import ViIsoMain from "./vi/ViIsoMain";
import WeldingIsoMain from "./welding/WeldingIsoMain";
import SriIsoMain from "./sri/SriIsoMain";
import {
  MessageOutlined,
  AuditOutlined,
  EyeOutlined,
  DeploymentUnitOutlined,
  CompassOutlined,
} from "@ant-design/icons";
import Tab from "../../../components/DKG_Tab";

/** Only stages that have ISO reports (NDT / Testing / QCT / Calibration have none, so they are not listed). */
const ISO_MODULES = [
  { id: "sms", title: "SMS", icon: <MessageOutlined />, page: SmsIsoMain },
  { id: "rolling", title: "Rolling Stage", icon: <AuditOutlined />, page: RollingIsoMain },
  { id: "vi", title: "Visual Inspection", icon: <EyeOutlined />, page: ViIsoMain },
  { id: "welding", title: "Welding", icon: <DeploymentUnitOutlined />, page: WeldingIsoMain },
  { id: "sri", title: "Short Rail", icon: <CompassOutlined />, page: SriIsoMain },
];

const IsoReports = () => {
  const [selectedModule, setSelectedModule] = useState("sms");
  const Page = ISO_MODULES.find((m) => m.id === selectedModule)?.page;

  return (
    <div className="w-full">
      <div className="mb-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Select ISO Report Module</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {ISO_MODULES.map((item) => (
            <Tab
              key={item.id}
              title={item.title}
              icon={item.icon}
              onClick={() => setSelectedModule(item.id)}
              isActive={selectedModule === item.id}
            />
          ))}
        </div>
      </div>

      {Page && <div className="mt-4"><Page /></div>}
    </div>
  );
};

export default IsoReports;
