/* eslint-disable */
import { FileSearchOutlined, EyeOutlined, FileTextOutlined } from '@ant-design/icons';

const visualHomeTabs = [
    {
      title: 'Visual Inspection',
      icon: <EyeOutlined />,
      link: "/sms/visual/inspection"
    },
    {
      title: 'Shift Inspection Summary',
      icon: <FileSearchOutlined />,
      link: "/sms/visual/summary"
    },
    {
      title: 'Visual Inspection Summary',
      icon: <FileSearchOutlined />,
      link: "/sms/visual/viSummary"
    },
    // {
    //   title: 'Test Sample Marking',
    //   icon: <PieChartOutlined />,
    //   link: "/sms/stage/testSampleMarkingList"
    // },
    {
      title: 'ISO Report',
      icon: <FileTextOutlined />,
      link: "/sms/iso/vi"
    },
]

export default visualHomeTabs;