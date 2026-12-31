/**
 * Attacks the admin backend over HTTP and checks the Phase 1 security fixes.
 *
 * Needs a throwaway local PostgreSQL with the main backend's migrations applied; local Redis is optional:
 *   DATABASE_URL=postgresql://...@127.0.0.1:5432/some_test_db npx tsx tests/adminSecurity.test.ts
 * S3 and email are replaced with fakes, so nothing leaves this machine.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';

if (!/^postgres(ql)?:\/\/[^/]*@?(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL || '')) {
  throw new Error('Refusing to run: DATABASE_URL must point to a throwaway local database.');
}
Object.assign(process.env, {
  NODE_ENV: 'test', AWS_S3_BUCKET_NAME: 'test-bucket', AWS_REGION: 'ap-south-1',
  AWS_ACCESS_KEY_ID: 'test', AWS_SECRET_ACCESS_KEY: 'test', CLIENT_IP_HEADER: 'x-gk-viewer-ip',
});
process.env.JWT_ACCESS_SECRET ||= crypto.randomBytes(32).toString('hex');
process.env.JWT_REFRESH_SECRET ||= crypto.randomBytes(32).toString('hex');

let passed = 0;
let failed = 0;
const test = async (name: string, run: () => Promise<void>) => {
  try {
    await run();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (error: any) {
    failed++;
    console.error(`  ✗ ${name}\n    ${error.message}`);
  }
};

const main = async () => {
  const bcrypt = (await import('bcrypt')).default;
  const { EmailService } = await import('../src/modules/auth/services/EmailService');
  let code = '';
  for (const method of Object.getOwnPropertyNames(EmailService)) {
    if (method.startsWith('send')) (EmailService as any)[method] = async (_to: string, otp: string) => { code = otp; return true; };
  }
  const { connectRedis } = await import('../src/config/redis');
  await connectRedis();
  const { pool } = await import('../src/config/database/pool');
  const app = (await import('../src/app')).default;
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const run = crypto.randomBytes(4).toString('hex');
  const PASSWORD = 'Old#Passw0rd';
  const hash = await bcrypt.hash(PASSWORD, 4);
  const createUser = async (name: string, role: string, twoFactor = false) => (await pool.query(
    `INSERT INTO users (email, password_hash, name, role, phone, status, is_two_factor_enabled)
     VALUES ($1, $2, $3, $4, '9876543210', 'ACTIVE', $5) RETURNING *`,
    [`${name}.${run}@example.test`, hash, name, role, twoFactor]
  )).rows[0];

  let requests = 0;
  const call = async (method: string, path: string, { token, body, ip, headers }: any = {}) => {
    const response = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-gk-viewer-ip': ip || `10.1.0.${1 + (requests++ % 250)}`,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: response.status, json, text, headers: response.headers };
  };
  const login = (user: any, password = PASSWORD, ip?: string) =>
    call('POST', '/api/v1/auth/login', { body: { email: user.email, password }, ip });
  const signIn = async (user: any) => (await login(user)).json.data;

  const candidate = await createUser('candidate', 'candidate');
  const admin = await createUser('admin', 'admin');
  const otherAdmin = await createUser('other', 'admin');
  const superAdmin = await createUser('super', 'superadmin');
  const adminSession = await signIn(admin);
  const superSession = await signIn(superAdmin);

  await test('admins and super admins can sign in; other accounts cannot, even with the right password', async () => {
    assert.ok(adminSession.accessToken && superSession.accessToken);
    const r = await login(candidate);
    assert.equal(r.status, 403);
    assert.ok(!r.text.includes('accessToken'));
  });
  await test('nobody can read a profile without signing in, and unused account routes are gone', async () => {
    for (const prefix of ['/api/v1/auth', '/api/auth']) {
      const r = await call('GET', `${prefix}/public-profile/${candidate.id}`);
      assert.equal(r.status, 404);
      assert.ok(!r.text.includes(candidate.email) && !r.text.includes('9876543210'));
      for (const path of ['signup', 'verify-otp', 'forgot-password', 'reset-password', '2fa/toggle', 'change-password']) {
        assert.equal((await call('POST', `${prefix}/${path}`, { body: {} })).status, 404, path);
      }
    }
  });
  await test('password guessing stops after 10 tries, whatever the request claims about its address', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      const r = await call('POST', '/api/v1/auth/login', {
        body: { email: otherAdmin.email, password: 'wrong' }, ip: '203.0.113.9',
        headers: { 'x-forwarded-for': `9.9.9.${i}`, 'x-real-ip': `9.9.9.${i}`, 'cf-connecting-ip': `9.9.9.${i}` },
      });
      statuses.push(r.status);
    }
    assert.equal(statuses.filter((status) => status === 401).length, 10);
    assert.equal(statuses[10], 429);
  });
  await test('a sign-in with 2FA needs the emailed code', async () => {
    const user = await createUser('twofa', 'admin', true);
    const first = (await login(user)).json.data;
    assert.ok(first.require2FA && first.mfaToken && !first.accessToken);
    const verify = (otpCode: string) => call('POST', '/api/v1/auth/2fa/verify-login', { body: { mfaToken: first.mfaToken, otpCode } });
    assert.equal((await verify(code === '111111' ? '222222' : '111111')).status, 400);
    const done = await verify(code);
    assert.equal(done.status, 200, done.text);
    assert.equal((await call('GET', '/api/v1/auth/me', { token: done.json.data.accessToken })).status, 200);
    assert.equal((await verify(code)).status, 400);
  });
  await test('refresh works, and signing out ends the session', async () => {
    const session = await signIn(admin);
    const r = await call('POST', '/api/v1/auth/refresh', { body: { refreshToken: session.refreshToken, sessionId: session.sessionId } });
    assert.equal(r.status, 200, r.text);
    const token = r.json.data.accessToken;
    assert.equal((await call('POST', '/api/v1/auth/logout', { token })).status, 200);
    assert.equal((await call('GET', '/api/v1/admin/users', { token })).status, 401);
  });
  await test('losing the admin role or the account applies at once', async () => {
    const user = await createUser('demoted', 'admin');
    const { accessToken: token } = await signIn(user);
    assert.equal((await call('GET', '/api/v1/admin/users', { token })).status, 200);
    await pool.query("UPDATE users SET role = 'candidate' WHERE id = $1", [user.id]);
    assert.equal((await call('GET', '/api/v1/admin/users', { token })).status, 403);
    await pool.query('DELETE FROM users WHERE id = $1', [user.id]);
    assert.equal((await call('GET', '/api/v1/admin/users', { token })).status, 401);
  });
  await test('a plain admin cannot touch admin accounts, settings or broadcasts; a super admin can', async () => {
    const actions = (token: string): Record<string, () => Promise<any>> => ({
      reset: () => call('POST', `/api/v1/admin/users/${otherAdmin.id}/reset-password`, { token }),
      block: () => call('PATCH', `/api/v1/admin/users/${otherAdmin.id}/status`, { token, body: { status: 'BLOCKED' } }),
      remove: () => call('DELETE', `/api/v1/admin/users/${otherAdmin.id}`, { token }),
      settings: () => call('PUT', '/api/v1/admin/settings', { token, body: { [`test_${run}`]: '1' } }),
      broadcast: () => call('POST', '/api/v1/admin/broadcast', {
        token, body: { targetAudience: 'CATEGORY_WORKERS', category: `none-${run}`, channels: ['IN_APP'], subject: 's', message: 'm' },
      }),
    });
    for (const [name, action] of Object.entries(actions(adminSession.accessToken))) assert.equal((await action()).status, 403, name);
    for (const [name, action] of Object.entries(actions(superSession.accessToken))) {
      const r = await action();
      assert.equal(r.status, 200, `${name}: ${r.text}`);
    }
    await pool.query('DELETE FROM system_settings WHERE key = $1', [`test_${run}`]);
  });
  await test('blocking and password resets still work on ordinary accounts and end their sessions', async () => {
    const token = adminSession.accessToken;
    const session = async () => (await pool.query(
      "INSERT INTO sessions (user_id, refresh_token_hash, expires_at) VALUES ($1, 'x', NOW() + INTERVAL '1 day') RETURNING id", [candidate.id]
    )).rows[0].id;
    const revoked = async (id: string) => (await pool.query('SELECT revoked FROM sessions WHERE id = $1', [id])).rows[0].revoked;
    let id = await session();
    const reset = await call('POST', `/api/v1/admin/users/${candidate.id}/reset-password`, { token });
    assert.equal(reset.status, 200, reset.text);
    assert.equal(await revoked(id), true);
    id = await session();
    assert.equal((await call('PATCH', `/api/v1/admin/users/${candidate.id}/status`, { token, body: { status: 'BLOCKED' } })).status, 200);
    assert.equal(await revoked(id), true);
  });
  await test('suspending through a report cannot be used against an admin', async () => {
    const target = await createUser('reported', 'admin');
    const { rows } = await pool.query(
      `INSERT INTO reports (id, reported_user_id, reported_content_id, reported_content_type, reason, status)
       VALUES (gen_random_uuid(), $1, 'x', 'JOB', 'test', 'PENDING') RETURNING id`, [target.id]
    );
    const r = await call('PATCH', `/api/v1/admin/reports/${rows[0].id}/resolve`, { token: adminSession.accessToken, body: { action: 'suspend_user', resolutionAction: 'suspend_user' } });
    assert.equal(r.status, 403, r.text);
    assert.equal((await pool.query('SELECT status FROM users WHERE id = $1', [target.id])).rows[0].status, 'ACTIVE');
  });
  await test('other websites are not allowed to read responses', async () => {
    const r = await call('GET', '/health', { headers: { Origin: 'https://evil.example' } });
    assert.equal(r.headers.get('access-control-allow-origin'), null);
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
