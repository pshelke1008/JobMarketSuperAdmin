import { Pool } from 'pg';
import { env } from '../env';

const isAwsRds = env.DATABASE_URL?.includes('amazonaws.com') || env.DATABASE_URL?.includes('sslmode=require');
const isProduction = env.NODE_ENV === 'production' || isAwsRds;

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
  ...(isProduction ? { ssl: { rejectUnauthorized: false } } : {}),
});

pool.on('error', (err) => {
  // Catch serverless Neon idle pool client disconnects gracefully
  if (err.message && (
    err.message.includes('timeout') ||
    err.message.includes('EHOSTUNREACH') ||
    err.message.includes('ENOTFOUND') ||
    err.message.includes('Connection terminated unexpectedly')
  )) {
    return;
  }
  console.error('Unexpected error on idle pg client:', err.message || err);
});

pool.on('connect', (client) => {
  client.on('error', (err) => {
    if (err.message && err.message.includes('Connection terminated unexpectedly')) {
      return;
    }
    console.error('Database client connection error:', err.message || err);
  });
});

export const checkDatabaseConnection = async (retries = 5, delayMs = 3000): Promise<boolean> => {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      console.log(`📡 Connecting to PostgreSQL database (attempt ${attempt}/${retries})...`);
      const client = await pool.connect();
      console.log('✅ Database connected successfully');
      await client.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS has_password BOOLEAN DEFAULT TRUE;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id VARCHAR(255);
        ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(50) DEFAULT 'email';
      `);
      client.release();
      return true;
    } catch (err: any) {
      console.error(`⚠️ Database connection attempt ${attempt} failed:`, err?.message || err);
      if (attempt < retries) {
        console.log(`⏳ Retrying database connection in ${delayMs / 1000}s...`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      } else {
        console.error('❌ Could not connect to database after maximum retries. Running in degraded state.');
      }
    }
  }
  return false;
};
