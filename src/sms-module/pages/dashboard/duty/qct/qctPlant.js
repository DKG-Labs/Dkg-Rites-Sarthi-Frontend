/*
 * QCT asks for the manufacturing plant (BSP / JSPL) every time the Sample List is opened.
 * The chosen plant is used by the list, the sample declaration page and every sample saved there.
 * Coming back to the list from the declaration page keeps the chosen plant.
 */
const PLANT_KEY = 'qctPlant';
const KEEP_KEY = 'qctKeepPlant';

export const getQctPlant = () => sessionStorage.getItem(PLANT_KEY) || null;

export const setQctPlant = (plant) => sessionStorage.setItem(PLANT_KEY, plant);

export const keepQctPlant = () => sessionStorage.setItem(KEEP_KEY, '1');

/** true once after the declaration page sent the user back to the list */
export const consumeKeepQctPlant = () => {
  const keep = sessionStorage.getItem(KEEP_KEY) === '1';
  sessionStorage.removeItem(KEEP_KEY);
  return keep;
};
