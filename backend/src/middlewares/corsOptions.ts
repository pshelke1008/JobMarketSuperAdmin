import { CorsOptions } from 'cors';
import { env } from '../config/env';

const allowedOrigins = new Set(
  env.ALLOWED_ORIGINS.split(',').map((origin) => origin.trim()).filter((origin) => {
    if (!origin) return false;
    if (env.NODE_ENV !== 'production') return true;
    try {
      const { hostname } = new URL(origin);
      return hostname !== 'localhost' &&
        !hostname.endsWith('.localhost') &&
        !hostname.endsWith('.local') &&
        !/^127\./.test(hostname) &&
        !/^10\./.test(hostname) &&
        !/^192\.168\./.test(hostname) &&
        !/^172\.(1[6-9]|2\d|3[01])\./.test(hostname);
    } catch {
      return false;
    }
  })
);

const isLocalDevelopmentOrigin = (origin: string): boolean => {
  if (env.NODE_ENV === 'production') return false;

  try {
    const { hostname, protocol } = new URL(origin);
    return protocol === 'http:' && (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      /^10\./.test(hostname) ||
      /^192\.168\./.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
    );
  } catch {
    return false;
  }
};

export const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.has(origin) || isLocalDevelopmentOrigin(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: false,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'x-session-id',
    'x-session-token',
    'x-refresh-token',
    'x-user-id',
    'x-device-id',
    'x-device-type',
    'x-device-name',
    'x-client-platform',
    'x-client-version',
    'Cache-Control',
    'Pragma',
    'X-Requested-With',
    'Accept',
    'Origin',
  ],
};
