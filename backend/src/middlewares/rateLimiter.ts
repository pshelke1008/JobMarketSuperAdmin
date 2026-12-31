import { Request, Response, NextFunction, RequestHandler } from 'express';
import crypto from 'crypto';
import { redisClient } from '../config/redis';
import { logger } from '../utils/logger';
import { getClientNetwork } from '../utils/clientIp';

interface Limit {
  /** Part of the stored key, so two limits never share a counter. */
  name: string;
  max: number;
  /** What is being counted. Returning nothing skips this limit for the request. */
  key: (req: Request) => string | null | undefined;
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;

const memoryCounters = new Map<string, { count: number; resetAt: number }>();

setInterval(() => {
  const now = Date.now();
  for (const [key, counter] of memoryCounters) {
    if (counter.resetAt <= now) memoryCounters.delete(key);
  }
}, 2 * MINUTE * 1000).unref();

const countInMemory = (key: string, windowSeconds: number): { count: number; retryAfter: number } => {
  const now = Date.now();
  let counter = memoryCounters.get(key);
  if (!counter || counter.resetAt <= now) {
    counter = { count: 0, resetAt: now + windowSeconds * 1000 };
    memoryCounters.set(key, counter);
  }
  counter.count += 1;
  return { count: counter.count, retryAfter: Math.max(1, Math.ceil((counter.resetAt - now) / 1000)) };
};

/** Counts one request. Redis shares the counter between servers; memory takes over if Redis is down. */
const countRequest = async (key: string, windowSeconds: number) => {
  if (redisClient.isOpen && redisClient.isReady) {
    try {
      const [, count, ttl] = await redisClient.multi()
        .set(key, '0', { EX: windowSeconds, NX: true })
        .incr(key)
        .ttl(key)
        .exec();
      return { count: Number(count), retryAfter: Math.max(1, Number(ttl)) };
    } catch (error) {
      logger.error('Rate limit store failed; counting in memory instead:', error);
    }
  }
  return countInMemory(key, windowSeconds);
};

export const rateLimit = (group: string, windowSeconds: number, limits: Limit[]): RequestHandler =>
  async (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'OPTIONS') return next();
    try {
      for (const limit of limits) {
        const subject = limit.key(req);
        if (!subject) continue;
        // Hashed so that email addresses are not left readable in Redis key names.
        const digest = crypto.createHash('sha256').update(subject).digest('hex').slice(0, 32);
        const { count, retryAfter } = await countRequest(`ratelimit:${group}:${limit.name}:${digest}`, windowSeconds);
        if (count > limit.max) {
          if (count === limit.max + 1) logger.warn(`Rate limit reached: ${group} by ${limit.name}`);
          const wait = retryAfter > 90 ? `${Math.ceil(retryAfter / 60)} minutes` : `${retryAfter} seconds`;
          const message = `Too many attempts. Please try again in ${wait}.`;
          res.setHeader('Retry-After', String(retryAfter));
          return res.status(429).json({
            success: false,
            errorCode: 'RATE_LIMIT_EXCEEDED',
            error: message,
            message,
            retryAfter,
            data: null,
            errors: ['RATE_LIMIT_EXCEEDED'],
          });
        }
      }
    } catch (error) {
      return next(error);
    }
    return next();
  };

const ip = (max: number): Limit => ({ name: 'ip', max, key: getClientNetwork });

const emailOf = (req: Request): string | null => {
  const email = req.body?.email;
  return typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : null;
};
const userIdOf = (req: any): string | null =>
  req.user?.userId || req.user?.id || (req.headers['x-user-id'] as string) || null;

const account = (max: number): Limit => ({ name: 'account', max, key: emailOf });
const user = (max: number): Limit => ({ name: 'user', max, key: userIdOf });

/**
 * The IP limits are much higher than the account ones on purpose: Indian mobile networks put many
 * people behind one address.
 */
export const loginLimiter = rateLimit('login', 15 * MINUTE, [
  ip(100),
  {
    name: 'account-ip',
    max: 10,
    key: (req) => {
      const email = emailOf(req);
      return email && `${email}|${getClientNetwork(req)}`;
    },
  },
  account(50),
]);
export const checkCodeLimiter = rateLimit('check-code', 15 * MINUTE, [
  ip(150),
  account(20),
  {
    name: 'mfa-token',
    max: 10,
    key: (req) => (typeof req.body?.mfaToken === 'string' ? req.body.mfaToken : null),
  },
]);
export const refreshLimiter = rateLimit('refresh', 15 * MINUTE, [ip(600)]);
export const supportTicketLimiter = rateLimit('support-ticket', HOUR, [ip(40), account(8), user(8)]);
export const supportReplyLimiter = rateLimit('support-reply', HOUR, [user(60), ip(200)]);
export const adminActionLimiter = rateLimit('admin-action', MINUTE, [user(30)]);
