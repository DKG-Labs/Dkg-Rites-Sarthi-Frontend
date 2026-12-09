import { apiCall } from '../utils/CommonFunctions';

/** QCT Record month-wise: { startDate, endDate (dd/MM/yyyy), organisation: 'BSP' | 'JSPL' | null } */
export const fetchQctMonthlyRecord = async (token, filter) => {
  const { data } = await apiCall('POST', '/qct/getQctMonthlyRecord', token, filter);
  return data?.responseData || [];
};
