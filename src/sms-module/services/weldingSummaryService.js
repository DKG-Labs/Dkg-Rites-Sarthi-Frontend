import { apiCall } from '../utils/CommonFunctions';

/** Welding Summary rows (per date + shift + section + grade + workspot + machine + rail length): { startDate, endDate } dd/MM/yyyy */
export const fetchWeldingSummary = async (token, filter) => {
  const { data } = await apiCall('POST', '/welding/getWeldingSummaryReport', token, filter);
  return data?.responseData || [];
};
