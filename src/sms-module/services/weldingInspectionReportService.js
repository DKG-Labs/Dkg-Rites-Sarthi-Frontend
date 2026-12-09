import { apiCall } from '../utils/CommonFunctions';

/** Welding Inspection report rows (one per joint): { startDate, endDate } as dd/MM/yyyy */
export const fetchWeldingInspectionReport = async (token, filter) => {
  const { data } = await apiCall('POST', '/welding/getNewWeldingReport', token, filter);
  return data?.responseData || [];
};
