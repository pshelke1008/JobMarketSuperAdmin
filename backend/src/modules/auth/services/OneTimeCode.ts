import crypto from 'crypto';
import { OtpStore } from '../../../utils/redisCache';

const CODE_LIFETIME_SECONDS = 600;

export type CodeCheck<T> =
  | { status: 'valid'; payload: T }
  | { status: 'expired' | 'locked' | 'invalid' };

const attemptsKey = (key: string) => `${key}:attempts`;

const sameCode = (expected: unknown, given: unknown): boolean => {
  const a = crypto.createHash('sha256').update(String(expected ?? '')).digest();
  const b = crypto.createHash('sha256').update(String(given ?? '').trim()).digest();
  return Boolean(expected) && crypto.timingSafeEqual(a, b);
};

/** Six-digit codes sent by email, for signup, login, password reset and account changes. */
export class OneTimeCode {
  /** Creates a code, saves it with any extra details, and returns it so it can be emailed. */
  static async create(key: string, details: Record<string, unknown> = {}): Promise<string> {
    const otp = crypto.randomInt(100000, 1000000).toString();
    await OtpStore.del(attemptsKey(key));
    await OtpStore.setEx(key, CODE_LIFETIME_SECONDS, JSON.stringify({ ...details, otp }));
    return otp;
  }

  /**
   * Checks a code. The attempt is counted before the comparison, so sending many guesses at the same
   * moment does not give anyone more than maxAttempts tries.
   */
  static async check<T = any>(key: string, code: unknown, maxAttempts = 5): Promise<CodeCheck<T>> {
    const stored = await OtpStore.get(key);
    if (!stored) return { status: 'expired' };

    const attempt = await OtpStore.increment(attemptsKey(key), CODE_LIFETIME_SECONDS + 60);
    if (attempt > maxAttempts) {
      await OtpStore.del(key);
      return { status: 'locked' };
    }

    const payload = JSON.parse(stored);
    return sameCode(payload.otp, code) ? { status: 'valid', payload } : { status: 'invalid' };
  }

  /** Uses the code up. Returns false if another request already did. */
  static async use(key: string): Promise<boolean> {
    const taken = await OtpStore.take(key);
    await OtpStore.del(attemptsKey(key));
    return taken;
  }

  static async discard(key: string): Promise<void> {
    await OtpStore.del(key);
    await OtpStore.del(attemptsKey(key));
  }
}
