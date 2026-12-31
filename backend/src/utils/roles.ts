/** Old accounts may hold 'super_admin'. Both spellings mean the same role. */
export const normalizeRole = (role: unknown): string => {
  const value = String(role || '').trim().toLowerCase();
  return value === 'super_admin' ? 'superadmin' : value;
};

export const isSuperAdminRole = (role: unknown): boolean => normalizeRole(role) === 'superadmin';

export const isAdminRole = (role: unknown): boolean => ['admin', 'superadmin'].includes(normalizeRole(role));
