import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, TokenPayload } from '../utils/jwt';
import { checkAccess } from '../modules/auth/services/AccountAccess';

export interface AuthenticatedRequest<P = any, ResBody = any, ReqBody = any, ReqQuery = any> extends Request<P, ResBody, ReqBody, ReqQuery> {
  user?: TokenPayload;
  sessionId?: string;
}

const readToken = (req: Request): string | null => {
  const authHeader = req.headers.authorization;
  return authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
};

const decodeToken = (token: string): TokenPayload | null => {
  try {
    return verifyAccessToken(token);
  } catch {
    return null;
  }
};

export const requireAuth = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const token = readToken(req);
  if (!token) {
    return res.status(401).json({
      success: false,
      errorCode: 'AUTH_REQUIRED',
      error: 'Authentication required. Please provide a valid authorization token.',
      message: 'Authentication required'
    });
  }

  const decoded = decodeToken(token);
  if (!decoded) {
    return res.status(401).json({
      success: false,
      errorCode: 'TOKEN_EXPIRED',
      error: 'Invalid or expired access token. Please sign in again.',
      message: 'Token expired or invalid'
    });
  }

  const access = await checkAccess(decoded);
  if (access.allowed === false) {
    const { httpStatus, errorCode, error, message } = access;
    return res.status(httpStatus).json({ success: false, errorCode, error, message });
  }

  req.sessionId = access.sessionId;
  req.user = { ...decoded, id: access.userId, userId: access.userId, role: access.role };
  return next();
};

/** Lets guests through. A login that is no longer valid counts as a guest, not as that user. */
export const optionalAuth = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const token = readToken(req);
  const decoded = token ? decodeToken(token) : null;
  if (!decoded) return next();

  const access = await checkAccess(decoded);
  if (access.allowed) {
    req.sessionId = access.sessionId;
    req.user = { ...decoded, id: access.userId, userId: access.userId, role: access.role };
  }
  return next();
};
