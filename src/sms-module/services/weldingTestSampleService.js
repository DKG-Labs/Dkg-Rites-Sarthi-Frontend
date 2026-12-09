import { apiCall } from '../utils/CommonFunctions';

/** Weld Joint Periodic Test rows: { startDate, endDate } as dd/MM/yyyy */
export const fetchWeldingTestSampleReport = async (token, filter) => {
  const { data } = await apiCall('POST', '/welding/getTestSampleReport', token, filter);
  return data?.responseData || [];
};
