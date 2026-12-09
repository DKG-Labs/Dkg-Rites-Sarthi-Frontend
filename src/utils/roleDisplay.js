// Display names for roles whose DB name differs from what users should see.
// DB value stays unchanged; only the label shown in the UI changes.
export const ROLE_DISPLAY_NAMES = {
  'R Process IE': 'Rail Process IE', // SMS process IE (DB: 'R Process IE', formerly 'Rail SMS')
  'Rail SMS': 'Rail Process IE',
  'R Main IE': 'Rail Main IE',     // rail-mill main IE ('Rail Main IE' is the Rail Pad role)
  'R Analyst': 'Rail Analyst',     // rail-mill reports only
  'Rail Process IE': 'Rail Pad Process IE', // Rail Pad roles: keep them apart from the rail-mill 'Rail …' names
  'Rail Main IE': 'Rail Pad Main IE',
  'IE': 'ERC Main IE',             // ERC main IE is stored as plain 'IE'
  'Process IE': 'ERC Process IE',  // ERC process IE is stored as plain 'Process IE'
  'Rites Admin': 'Rites Management', // shown as RITES Management (DB role stays 'Rites Admin')
  'Rites ADMin': 'Rites Management',
};

export const getRoleDisplayName = (role) => {
  if (role == null) return role;
  const key = String(role).trim();
  return ROLE_DISPLAY_NAMES[key] || key;
};

// For comma-separated role strings
export const formatRoleList = (roles) =>
  roles ? String(roles).split(',').map(r => getRoleDisplayName(r)).join(', ') : roles;
