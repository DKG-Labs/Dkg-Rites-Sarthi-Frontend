import { apiCall } from '../utils/CommonFunctions';

let cache = null; // one request shared by every dropdown on the page; cleared on failure so it can retry

/** Active rail-mill IEs: [{ userId, employeeId, firstName, lastName, userType }] */
export const fetchRailIeUsers = (token) => {
  if (!cache) {
    cache = apiCall('GET', '/sms/users/rail-ie', token)
      .then(({ data }) => data?.responseData || [])
      .catch((e) => { cache = null; throw e; });
  }
  return cache;
};
