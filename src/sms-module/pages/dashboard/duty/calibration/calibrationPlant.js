/*
 * The Calibration list asks for the manufacturing plant every time it is opened.
 * New / Bulk calibration pages mark "coming back" so returning to the list keeps the chosen plant.
 */
const KEY = 'calibrationKeepPlant';

export const keepCalibrationPlant = () => sessionStorage.setItem(KEY, '1');

/** true once after a New / Bulk calibration page was visited */
export const consumeKeepCalibrationPlant = () => {
  const keep = sessionStorage.getItem(KEY) === '1';
  sessionStorage.removeItem(KEY);
  return keep;
};
