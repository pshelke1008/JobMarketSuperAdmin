import { pool } from '../../../config/database/pool';

export interface Session {
  id: string;
  user_id: string;
  refresh_token_hash: string;
  ip_address?: string;
  user_agent?: string;
  device_name?: string;
  expires_at: Date;
  revoked: boolean;
  revoked_at?: Date;
  created_at: Date;
  updated_at: Date;
  last_used_at: Date;
}

export class SessionRepository {
  static async createSession(
    userId: string,
    refreshTokenHash: string,
    expiresAt: Date,
    ipAddress?: string,
    userAgent?: string,
    deviceName?: string,
    client: any = pool
  ): Promise<Session> {
    const query = `
      INSERT INTO sessions (
        user_id, refresh_token_hash, expires_at, ip_address, user_agent, device_name, last_used_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
      RETURNING *;
    `;
    const result = await client.query(query, [
      userId, refreshTokenHash, expiresAt, ipAddress, userAgent, deviceName
    ]);
    return result.rows[0];
  }

  static async isSessionRevoked(sessionId: string, userId?: string): Promise<boolean> {
    if (!sessionId) return true;

    const result = await pool.query(
      'SELECT user_id, revoked, expires_at > CURRENT_TIMESTAMP AS active FROM sessions WHERE id = $1 LIMIT 1',
      [sessionId]
    );
    const session = result.rows[0];
    const isRevoked = !session ||
      (userId !== undefined && session.user_id !== userId) ||
      session.revoked === true ||
      session.active !== true;
    return isRevoked;
  }

  static async findActiveSession(
    sessionId: string,
    userId?: string,
    client: any = pool,
    lockForUpdate = false
  ): Promise<Session | null> {
    const ownerFilter = userId ? ' AND user_id = $2' : '';
    const lockClause = lockForUpdate ? ' FOR UPDATE' : '';
    const query = `
      SELECT id, user_id, refresh_token_hash, ip_address, user_agent, device_name, expires_at, revoked, created_at, last_used_at
      FROM sessions
      WHERE id = $1${ownerFilter} AND revoked = FALSE AND expires_at > CURRENT_TIMESTAMP${lockClause};
    `;
    const result = await client.query(query, userId ? [sessionId, userId] : [sessionId]);
    return result.rows[0] || null;
  }

  static async findActiveUserSessions(userId: string): Promise<Session[]> {
    const query = `
      SELECT id, user_id, ip_address, user_agent, device_name, expires_at, revoked, created_at, last_used_at
      FROM sessions
      WHERE user_id = $1 AND revoked = FALSE AND expires_at > CURRENT_TIMESTAMP
      ORDER BY last_used_at DESC;
    `;
    const result = await pool.query(query, [userId]);
    return result.rows;
  }

  static async updateLastUsed(sessionId: string, client: any = pool): Promise<void> {
    const query = 'UPDATE sessions SET last_used_at = CURRENT_TIMESTAMP WHERE id = $1';
    await client.query(query, [sessionId]);
  }

  static async revokeSession(sessionId: string, userId?: string, client: any = pool): Promise<boolean> {
    const query = userId
      ? 'UPDATE sessions SET revoked = TRUE, revoked_at = CURRENT_TIMESTAMP WHERE id = $1 AND user_id = $2 RETURNING *'
      : 'UPDATE sessions SET revoked = TRUE, revoked_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *';
    const params = userId ? [sessionId, userId] : [sessionId];
    const res = await client.query(query, params);

    if (res.rows.length === 0) {
      return false;
    }

    return true;
  }

  static async revokeAllUserSessions(userId: string, currentSessionId?: string, client: any = pool): Promise<void> {
    let query = 'UPDATE sessions SET revoked = TRUE, revoked_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND revoked = FALSE';
    const params: any[] = [userId];

    if (currentSessionId) {
      query += ' AND id != $2';
      params.push(currentSessionId);
    }

    await client.query(query, params);
  }

  static async findActiveByUserId(userId: string): Promise<Session[]> {
    return this.findActiveUserSessions(userId);
  }

  static async revoke(sessionId: string, client: any = pool): Promise<void> {
    await this.revokeSession(sessionId, undefined, client);
  }
}
