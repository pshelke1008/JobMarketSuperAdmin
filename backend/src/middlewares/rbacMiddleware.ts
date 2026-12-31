import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './authMiddleware';
import { ForbiddenError } from '../errors/AppError';
import { isSuperAdminRole, normalizeRole } from '../utils/roles';

/** Who may browse the candidate directory. */
export const CANDIDATE_DIRECTORY_ROLES = ['employer', 'recruiter', 'company', 'admin', 'superadmin', 'super_admin'];

export const requireRole = (roles: string[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new ForbiddenError('User not authenticated'));
    }

    if (!roles.map(normalizeRole).includes(normalizeRole(req.user.role))) {
      return next(new ForbiddenError('You do not have permission to perform this action'));
    }

    next();
  };
};

export const requireSuperAdmin = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  if (!isSuperAdminRole(req.user?.role)) {
    return next(new ForbiddenError('Only a super admin can do this.', 'SUPERADMIN_REQUIRED'));
  }
  next();
};
