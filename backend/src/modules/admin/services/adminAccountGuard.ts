import { pool } from '../../../config/database/pool';
import { BadRequestError, ForbiddenError } from '../../../errors/AppError';
import { isAdminRole, isSuperAdminRole } from '../../../utils/roles';

type Queryable = { query: (sql: string, values?: unknown[]) => Promise<{ rows: any[] }> };

/**
 * Admins manage candidates and employers. Only a super admin may act on another admin account,
 * and nobody may act on their own account here, so the last super admin cannot be removed.
 */
export const assertCanManageAccount = async (
  adminId: string,
  target: { id: string; role?: string | null },
  db: Queryable = pool
): Promise<void> => {
  if (String(target.id) === String(adminId)) {
    throw new BadRequestError('You cannot do this to your own account.');
  }
  if (!isAdminRole(target.role)) return;

  const { rows } = await db.query('SELECT role FROM users WHERE id = $1', [adminId]);
  if (!isSuperAdminRole(rows[0]?.role)) {
    throw new ForbiddenError('Only a super admin can change an admin account.', 'SUPERADMIN_REQUIRED');
  }
};
