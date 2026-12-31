import bcrypt from 'bcrypt';
import { pool } from '../../../config/database/pool';
import { UserRepository } from '../repositories/UserRepository';
import { SessionRepository } from '../repositories/SessionRepository';
import { AuditRepository } from '../repositories/AuditRepository';
import { generateTokens } from '../../../utils/jwt';
import { BadRequestError, NotFoundError, ForbiddenError } from '../../../errors/AppError';
import { logger } from '../../../utils/logger';
import { sanitizeUserForResponse } from '../controllers/AuthController';
import { isAdminRole } from '../../../utils/roles';
import { OneTimeCode } from './OneTimeCode';

export class Verify2FALoginService {
  static async execute(mfaToken: string, otpCode: string, ipAddress?: string, userAgent?: string) {
    if (!mfaToken || !otpCode) {
      throw new BadRequestError('MFA token and 2FA OTP code are required');
    }

    const redisKey = `2fa:OTP:${String(mfaToken).trim()}`;
    const check = await OneTimeCode.check(redisKey, otpCode);

    if (check.status === 'expired') {
      throw new BadRequestError('2FA session has expired or is invalid. Please log in again.');
    }

    if (check.status === 'locked') {
      throw new BadRequestError('Maximum 2FA verification attempts reached. Please log in again.');
    }

    if (check.status !== 'valid') {
      throw new BadRequestError('Invalid 6-digit 2FA security code');
    }

    const { payload } = check;
    // Status and role are read fresh, so a block made since the login started applies here.
    const account = await UserRepository.findCredentials(payload.userId);
    const profile = await UserRepository.findById(payload.userId);
    if (!account || !profile) {
      throw new NotFoundError('User account not found');
    }
    const user = { ...profile, status: account.status, role: account.role };

    if (!isAdminRole(user.role)) {
      await OneTimeCode.discard(redisKey);
      throw new ForbiddenError('This account does not have access to the admin panel.', 'ADMIN_REQUIRED');
    }

    if (user.status === 'BLOCKED') {
      await OneTimeCode.discard(redisKey);
      throw new ForbiddenError(
        'Your account has been suspended by the platform administrator. If you believe this is an error, please contact our support team at support@greatkaam.com',
        'ACCOUNT_BLOCKED'
      );
    }

    if (user.status === 'INACTIVE') {
      await OneTimeCode.discard(redisKey);
      throw new ForbiddenError(
        'Your account is currently inactive. Please verify your email address to activate your account, or contact support if you need assistance.',
        'ACCOUNT_INACTIVE'
      );
    }

    if (!await OneTimeCode.use(redisKey)) {
      throw new BadRequestError('This 2FA code has already been used. Please log in again.');
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); 
      const { detectDeviceFromHeaders } = await import('../../../utils/deviceDetector');
      const detected = detectDeviceFromHeaders(userAgent, ipAddress);

      const session = await SessionRepository.createSession(
        user.id, 
        'temp_hash', 
        expiresAt, 
        detected.ipAddress, 
        userAgent, 
        detected.deviceName,
        client
      );

      const { accessToken, refreshToken } = generateTokens({ userId: user.id, role: user.role, sessionId: session.id });
      const refreshTokenHash = await bcrypt.hash(refreshToken, 10);
      await client.query('UPDATE sessions SET refresh_token_hash = $1 WHERE id = $2', [refreshTokenHash, session.id]);

      await AuditRepository.logAction(
        'LOGIN_SUCCESS_2FA',
        user.id,
        'Auth',
        ipAddress,
        userAgent,
        { sessionId: session.id },
        client
      );

      await client.query('COMMIT');

      return {
        accessToken,
        refreshToken,
        sessionId: session.id,
        user: sanitizeUserForResponse(user)
      };
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('2FA Login verification failed', error);
      throw error;
    } finally {
      client.release();
    }
  }
}
