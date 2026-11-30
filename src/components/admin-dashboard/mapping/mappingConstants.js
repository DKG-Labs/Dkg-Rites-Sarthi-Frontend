// Mapping Management: categories, products and statuses (codes match /api/mapping-mgmt).
export const CATEGORIES = [
  { code: 'emprio', label: 'IE / CM – RIO', a: 'RIO', b: 'Employee', product: false },
  { code: 'plantrio', label: 'Plant – RIO', a: 'RIO', b: 'Plant', product: true },
  { code: 'cmie', label: 'Controlling Manager – IE', a: 'CM', b: 'IE', product: false },
  { code: 'main', label: 'Plant – Main IE', a: 'Plant', b: 'Main IE', product: true },
  { code: 'proc', label: 'Plant – Process IE', a: 'Plant', b: 'Process IE', product: true },
];

export const PRODUCTS = [
  { value: 'ERC', label: 'ERC' },
  { value: 'SLEEPER', label: 'Sleeper' },
  { value: 'RAILPAD', label: 'Rail Pad' },
];

export const STATUSES = ['completed', 'pending', 'partial', 'conflict'];

export const STATUS_LABEL = {
  completed: 'Completed',
  pending: 'Pending',
  partial: 'Partial',
  conflict: 'Conflict',
};

export const RIOS = ['NRIO', 'SRIO', 'ERIO', 'WRIO', 'CRIO'];

export const TABS = [
  { key: 'dash', label: 'Dashboard' },
  { key: 'ws', label: 'Mapping workspace' },
  { key: 'conf', label: 'Conflicts' },
  { key: 'reg', label: 'Registers' },
  { key: 'v360', label: '360° view' },
  { key: 'aud', label: 'Audit trail' },
  { key: 'classic', label: 'Classic list' },
];

export const PAGE_SIZE = 20;

export const categoryOf = (code) => CATEGORIES.find((c) => c.code === code) || CATEGORIES[0];
export const productLabel = (value) => PRODUCTS.find((p) => p.value === value)?.label || value || '';
