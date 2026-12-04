/* eslint-disable */
import { FileSearchOutlined, EyeOutlined, FileTextOutlined } from '@ant-design/icons';

const SrInspectionHomeTabs = [
    {
        title: 'Add New Short Rail Inspection',
        icon: <EyeOutlined />,
        link: "/sms/srInspection/addNewInspection"
      },
      {
        title: 'Other Work Station Remarks',
        icon: <FileSearchOutlined />,
        link: "/sms/srInspection/wsRemarks"
      },
    {
      title: 'ISO Report',
      icon: <FileTextOutlined />,
      link: "/sms/iso/sri"
    },
]

export default SrInspectionHomeTabs;