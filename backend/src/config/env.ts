import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export const envSchema = z.object({
  PORT: z.coerce.number().default(5000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  DATABASE_URL: z.string().default('postgresql://postgres:postgres@localhost:5432/jobmarket'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters.'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters.'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('1d'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  BREVO_API_KEY: z.string().default(''),
  ALLOWED_ORIGINS: z.string().default('http://localhost:5173,http://localhost:3000,http://localhost:4173,https://job-market-wine.vercel.app'),
  FRONTEND_URL: z.string().default('https://job-market-wine.vercel.app'),
  AWS_ACCESS_KEY_ID: z.string().default(''),
  AWS_SECRET_ACCESS_KEY: z.string().default(''),
  AWS_REGION: z.string().default('ap-south-1'),
  AWS_S3_BUCKET_NAME: z.string().default(''),
  MEDIA_CDN_URL: z.string().default(''),
}).superRefine((data, ctx) => {
  if (data.JWT_ACCESS_SECRET === data.JWT_REFRESH_SECRET) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['JWT_REFRESH_SECRET'],
      message: 'JWT access and refresh secrets must be different.',
    });
  }

  if (data.NODE_ENV === 'production') {
    if (!data.DATABASE_URL || data.DATABASE_URL.includes('localhost:5432')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATABASE_URL'],
        message: 'Production deployment requires a secure, non-local DATABASE_URL.',
      });
    }
  }
});

const _env = envSchema.safeParse(process.env);

if (!_env.success) {
  // Redact actual values from errors to prevent secret leakage in logs
  const redactedErrors = _env.error.issues.map(iss => ({ path: iss.path.join('.'), message: iss.message }));
  console.error('❌ FATAL: Invalid production environment configuration:', JSON.stringify(redactedErrors, null, 2));
  throw new Error('Invalid environment variables configuration');
}

export const env = _env.data!;
