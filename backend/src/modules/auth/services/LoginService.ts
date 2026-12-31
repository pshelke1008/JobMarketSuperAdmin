import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { pool } from '../../../config/database/pool';
import { User, UserRepository } from '../repositories/UserRepository';
import { SessionRepository } from '../repositories/SessionRepository';
import { AuditRepository } from '../repositories/AuditRepository';
import { generateTokens } from '../../../utils/jwt';
import { UnauthorizedError, ForbiddenError, ServiceUnavailableError } from '../../../errors/AppError';
import { logger } from '../../../utils/logger';
import { sanitizeUserForResponse } from '../controllers/AuthController';
import { isAdminRole } from '../../../utils/roles';
import { OneTimeCode } from './OneTimeCode';
import { EmailService } from './EmailService';

export class LoginService {
  static async execute(
    email: string,
    passwordPlain: string,
    role?: string,
    ipAddress?: string,
    userAgent?: string,
    customDeviceName?: string,
    reqHeaders?: any
  ) {
    const normalizedEmail = email.toLowerCase().trim();
    
    const user = await UserRepository.findByEmail(normalizedEmail);
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    await this.assertAccountCanLogIn(user, ipAddress, userAgent);

    const isPasswordValid = await bcrypt.compare(passwordPlain, user.password_hash);
    if (!isPasswordValid) {
      await AuditRepository.logAction('LOGIN_FAILED', user.id, 'Auth', ipAddress, userAgent);
      throw new UnauthorizedError('Invalid email or password');
    }

    if (!isAdminRole(user.role)) {
      await AuditRepository.logAction('ADMIN_LOGIN_REFUSED', user.id, 'Auth', ipAddress, userAgent);
      throw new ForbiddenError('This account does not have access to the admin panel.', 'ADMIN_REQUIRED');
    }

    return this.completeLogin(user, ipAddress, userAgent, customDeviceName, reqHeaders);
  }

  /** Refuses blocked and inactive accounts. */
  static async assertAccountCanLogIn(user: User, ipAddress?: string, userAgent?: string): Promise<void> {
    if (user.status === 'BLOCKED') {
      await AuditRepository.logAction('LOGIN_BLOCKED', user.id, 'Auth', ipAddress, userAgent);
      throw new ForbiddenError(
        'Your account has been suspended by the platform administrator. If you believe this is an error, please contact our support team at support@greatkaam.com',
        'ACCOUNT_BLOCKED'
      );
    }

    if (user.status === 'INACTIVE') {
      throw new ForbiddenError(
        'Your account is currently inactive. Please verify your email address to activate your account, or contact support if you need assistance.',
        'ACCOUNT_INACTIVE'
      );
    }
  }

  /**
   * Finishes a login once the person's identity is proven.
   * Sends a 2FA code instead of a session when the account has 2FA turned on.
   */
  static async completeLogin(
    user: User,
    ipAddress?: string,
    userAgent?: string,
    customDeviceName?: string,
    reqHeaders?: any
  ) {
    // 2FA Verification Check
    if (user.is_two_factor_enabled) {
      const mfaToken = crypto.randomBytes(32).toString('hex');
      const redisKey = `2fa:OTP:${mfaToken}`;

      const otpCode = await OneTimeCode.create(redisKey, { userId: user.id, email: user.email });

      if (!await EmailService.send2FAOTP(user.email, otpCode, user.name)) {
        await OneTimeCode.discard(redisKey);
        throw new ServiceUnavailableError('Two-factor code delivery is unavailable. Please try again later.', 'EMAIL_DELIVERY_FAILED');
      }

      return {
        require2FA: true,
        requires2FA: true,
        mfaToken,
        email: user.email,
        message: 'Two-Factor Authentication (2FA) is enabled for your account. Please enter the 6-digit code sent to your email.'
      };
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); 
      const { detectDeviceFromHeaders } = await import('../../../utils/deviceDetector');
      const detected = detectDeviceFromHeaders(userAgent, ipAddress, customDeviceName, reqHeaders);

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
        'LOGIN_SUCCESS',
        user.id,
        'Auth',
        ipAddress,
        userAgent,
        { sessionId: session.id },
        client
      );

      await client.query('COMMIT');

      const fullUser = await UserRepository.findById(user.id);

      return {
        accessToken,
        refreshToken,
        sessionId: session.id,
        user: sanitizeUserForResponse(fullUser || user)
      };
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('Login failed', error);
      throw error;
    } finally {
      client.release();
    }
  }
}
