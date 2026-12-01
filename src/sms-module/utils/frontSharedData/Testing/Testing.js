/* eslint-disable */
import { EyeOutlined, PieChartOutlined } from '@ant-design/icons';

const testingHomeTabs = [
    {
      title: 'Pending Test Samples',
      icon: <EyeOutlined />,
      link: "/sms/testing/pendingTestSamples"
    },
    // 'Shift Testing Report' hidden: the page shows sample rows and has no backend API yet
    {
        title: 'Heat Pending for Decision',
        icon: <PieChartOutlined />,
        link: "/sms/testing/heatPending"
    },
]

export default testingHomeTabs;