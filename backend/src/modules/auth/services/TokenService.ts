import bcrypt from 'bcrypt';
import type { PoolClient } from 'pg';
import { pool } from '../../../config/database/pool';
import { SessionRepository } from '../repositories/SessionRepository';
import { UserRepository } from '../repositories/UserRepository';
import { generateTokens, verifyRefreshToken } from '../../../utils/jwt';
import { UnauthorizedError, ForbiddenError } from '../../../errors/AppError';
import { logger } from '../../../utils/logger';

export class TokenService {
  static async refresh(refreshTokenPlain: string, sessionId?: string, ipAddress?: string) {
    let client: PoolClient | undefined;
    let transactionStarted = false;
    try {
      if (!refreshTokenPlain) {
        throw new UnauthorizedError('Refresh token is required');
      }

      const payload = verifyRefreshToken(refreshTokenPlain);
      if (!payload || !payload.userId) {
        throw new UnauthorizedError('Invalid refresh token payload');
      }

      if (!payload.sessionId || (sessionId && sessionId !== payload.sessionId)) {
        throw new UnauthorizedError('Refresh token does not match the requested session. Please log in again.');
      }

      client = await pool.connect();
      await client.query('BEGIN');
      transactionStarted = true;

      const session = await SessionRepository.findActiveSession(
        payload.sessionId,
        payload.userId,
        client,
        true
      );
      if (!session) {
        throw new UnauthorizedError('Session has expired or was revoked. Please log in again.');
      }

      const isValidHash = await bcrypt.compare(refreshTokenPlain, session.refresh_token_hash).catch(() => false);
      if (!isValidHash) {
        await SessionRepository.revokeSession(session.id, payload.userId, client);
        await client.query('COMMIT');
        transactionStarted = false;
        logger.warn(`Potential token reuse detected on session ${session.id}. Session revoked.`);
        throw new UnauthorizedError('Invalid refresh token. Session has been revoked for security.');
      }

      const user = await UserRepository.findCredentials(payload.userId);
      if (!user) {
        throw new UnauthorizedError('User not found');
      }

      if (user.status === 'BLOCKED') {
        await SessionRepository.revokeAllUserSessions(user.id, undefined, client);
        await client.query('COMMIT');
        transactionStarted = false;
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
      
      const { accessToken, refreshToken: newRefreshToken } = generateTokens({
        userId: payload.userId,
        role: user.role || payload.role,
        sessionId: session.id
      });
      const newRefreshTokenHash = await bcrypt.hash(newRefreshToken, 10);

      // Update current active session with new rotated refresh token hash and extend expiration
      const updateQuery = `
        UPDATE sessions 
        SET refresh_token_hash = $1, expires_at = NOW() + INTERVAL '7 days', last_used_at = CURRENT_TIMESTAMP
        WHERE id = $2 AND user_id = $3 AND revoked = FALSE AND expires_at > CURRENT_TIMESTAMP;
      `;
      const updateResult = await client.query(updateQuery, [newRefreshTokenHash, session.id, payload.userId]);
      if (updateResult.rowCount !== 1) {
        throw new UnauthorizedError('Session has expired or was revoked. Please log in again.');
      }

      await client.query('COMMIT');
      transactionStarted = false;

      return {
        accessToken,
        refreshToken: newRefreshToken,
        sessionId: session.id
      };
    } catch (error: any) {
      if (transactionStarted && client) {
        await client.query('ROLLBACK').catch((rollbackError) => {
          logger.error('Failed to roll back refresh transaction:', rollbackError);
        });
      }
      logger.error('Refresh token failed:', error?.message || error);
      if (error instanceof UnauthorizedError || error instanceof ForbiddenError) {
        throw error;
      }
      throw new UnauthorizedError('Invalid or expired refresh token');
    } finally {
      client?.release();
    }
  }
}
