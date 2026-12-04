import { apiCall } from '../utils/CommonFunctions';

/** NDT report: { startDate, endDate (dd/MM/yyyy), view: 'SHIFT'|'DAY', ndtStations, railSections, railGrades, railLengths } */
export const fetchNdtReport = async (token, filter) => {
  const { data } = await apiCall('POST', '/ndt/report', token, filter);
  return data?.responseData || { rows: [], ndtStations: [], railSections: [], railGrades: [], railLengths: [] };
};
