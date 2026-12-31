import { pool } from '../../../config/database/pool';
import { normalizeRole } from '../../../utils/roles';
import { logger } from '../../../utils/logger';

export type AccessResult =
  | { allowed: true; userId: string; sessionId: string; role: string }
  | { allowed: false; httpStatus: number; errorCode: string; error: string; message: string };

const deny = (httpStatus: number, errorCode: string, error: string, message = error): AccessResult =>
  ({ allowed: false, httpStatus, errorCode, error, message });

/**
 * Decides whether a login token may still be used. The token itself only proves who signed in and when.
 * Whether the session is live, whether the account is blocked, and which role it has are read from the
 * database on every request, so a change by an admin applies at once.
 */
export const checkAccess = async (
  token: { userId?: string; id?: string; sessionId?: string } | null | undefined
): Promise<AccessResult> => {
  const userId = token?.userId || token?.id;
  if (!userId) {
    return deny(401, 'INVALID_TOKEN', 'Invalid or expired authentication token.', 'Invalid token');
  }
  if (!token?.sessionId) {
    return deny(401, 'SESSION_REQUIRED', 'This login is no longer valid. Please sign in again.', 'Session identifier missing');
  }

  let account: any;
  try {
    const { rows } = await pool.query(
      `SELECT u.status, u.role,
              (s.id IS NOT NULL AND s.revoked IS NOT TRUE AND s.expires_at > CURRENT_TIMESTAMP) AS session_active
       FROM users u
       LEFT JOIN sessions s ON s.id = $2 AND s.user_id = u.id
       WHERE u.id = $1
       LIMIT 1`,
      [String(userId), String(token.sessionId)]
    );
    account = rows[0];
  } catch (error) {
    logger.error('Could not check login session; refusing the request:', error);
    return deny(
      503,
      'SESSION_VALIDATION_UNAVAILABLE',
      'Unable to verify your login session right now. Please try again.',
      'Session validation temporarily unavailable'
    );
  }

  if (!account) {
    return deny(
      401,
      'ACCOUNT_DELETED',
      'Account does not exist or has been permanently deleted. Please sign in again.',
      'Account not found'
    );
  }

  const status = String(account.status || '').toUpperCase();
  if (status === 'BLOCKED') {
    return deny(
      403,
      'ACCOUNT_BLOCKED',
      'Your account has been suspended by the platform administrator. Please contact support@greatkaam.com for assistance.'
    );
  }
  if (status === 'INACTIVE') {
    return deny(403, 'ACCOUNT_INACTIVE', 'Your account is currently inactive. Please verify your email to continue.');
  }
  if (!account.session_active) {
    return deny(401, 'SESSION_REVOKED', 'Your session has been terminated. Please sign in again.', 'Session revoked');
  }

  return {
    allowed: true,
    userId: String(userId),
    sessionId: String(token.sessionId),
    role: normalizeRole(account.role) || 'candidate',
  };
};
