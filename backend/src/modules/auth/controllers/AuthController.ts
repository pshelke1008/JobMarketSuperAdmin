import { Request, Response, NextFunction } from 'express';
import { LoginService } from '../services/LoginService';
import { TokenService } from '../services/TokenService';
import { LogoutService } from '../services/LogoutService';
import { Verify2FALoginService } from '../services/Verify2FALoginService';
import { AuthenticatedRequest } from '../../../middlewares/authMiddleware';
import { UserRepository, userHasPassword } from '../repositories/UserRepository';
import { getClientIp } from '../../../utils/clientIp';
import { S3Util } from '../../../utils/s3';

export function sanitizeUserForResponse(user: any) {
  if (!user) return user;
  const { password_hash, ...safeUser } = user;
  
  if (safeUser.resume) {
    if (typeof safeUser.resume === 'string') {
      try { safeUser.resume = JSON.parse(safeUser.resume); } catch (_) {}
    }
    if (typeof safeUser.resume !== 'object' || !safeUser.resume || Object.keys(safeUser.resume).length === 0) {
      safeUser.resume = null;
    } else {
      const resumeObj = safeUser.resume;
      safeUser.resume = (resumeObj.url || resumeObj.name || resumeObj.size) ? resumeObj : null;
    }
  } else {
    safeUser.resume = null;
  }

  if (safeUser.experience) {
    if (typeof safeUser.experience === 'string') {
      try { safeUser.experience = JSON.parse(safeUser.experience); } catch (_) { safeUser.experience = []; }
    }
    if (!Array.isArray(safeUser.experience)) {
      safeUser.experience = [];
    }
  } else {
    safeUser.experience = [];
  }

  if (safeUser.education) {
    if (typeof safeUser.education === 'string') {
      try { safeUser.education = JSON.parse(safeUser.education); } catch (_) { safeUser.education = []; }
    }
    if (!Array.isArray(safeUser.education)) {
      safeUser.education = [];
    }
  } else {
    safeUser.education = [];
  }

  if (safeUser.skills) {
    if (typeof safeUser.skills === 'string') {
      try { safeUser.skills = JSON.parse(safeUser.skills); } catch (_) { safeUser.skills = safeUser.skills.split(',').map((s: string) => s.trim()).filter(Boolean); }
    }
    if (!Array.isArray(safeUser.skills)) {
      safeUser.skills = [];
    }
  } else {
    safeUser.skills = [];
  }

  const hasPassword = userHasPassword(user);
  safeUser.has_password = hasPassword;
  safeUser.hasPassword = hasPassword;
  safeUser.auth_provider = user.auth_provider || (user.google_id || !hasPassword ? 'google' : 'email');

  return safeUser;
}

/**
 * Sign-in for the admin panel. Sign-up, password reset, profile and security settings are handled
 * by the main website, which uses the same accounts, so there is only one copy of those to protect.
 */
export class AuthController {
  static async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password, role } = req.body;
      const ip = getClientIp(req);
      const userAgent = req.headers['user-agent'];
      const customDeviceName = req.headers['x-device-name'] as string;

      const result = await LoginService.execute(email, password, role, ip, userAgent, customDeviceName, req.headers);
      if ((result as any).require2FA || (result as any).requires2FA) {
        return res.status(200).json({
          success: true,
          message: result.message,
          require2FA: true,
          requires2FA: true,
          mfaToken: result.mfaToken,
          email: result.email,
          data: {
            require2FA: true,
            requires2FA: true,
            mfaToken: result.mfaToken,
            email: result.email,
            message: result.message
          }
        });
      }
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  static async refresh(req: Request, res: Response, next: NextFunction) {
    try {
      const { refreshToken, sessionId } = req.body;
      const ip = getClientIp(req);

      const result = await TokenService.refresh(refreshToken, sessionId, ip);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  static async logout(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const ip = getClientIp(req);
      const userAgent = req.headers['user-agent'];

      await LogoutService.execute(req.sessionId!, userId, ip, userAgent);
      res.status(200).json({ success: true, message: 'Logged out successfully' });
    } catch (error) {
      next(error);
    }
  }

  static async logoutAll(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const ip = getClientIp(req);
      const userAgent = req.headers['user-agent'];

      await LogoutService.logoutAll(userId, undefined, ip, userAgent);
      res.status(200).json({ success: true, message: 'Logged out from all devices successfully' });
    } catch (error) {
      next(error);
    }
  }

  static async me(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const user = await UserRepository.findById(userId);
      
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      res.status(200).json({ success: true, data: sanitizeUserForResponse(user) });
    } catch (error) {
      next(error);
    }
  }

  static async getResume(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      // The route is open to admins only
      const targetUserId = typeof req.query.userId === 'string' ? req.query.userId : req.user!.userId;

      const user = await UserRepository.findById(targetUserId);
      if (!user || !user.resume) {
        return res.status(404).json({ error: 'Resume not found' });
      }

      let resumeObj: any = null;
      if (typeof user.resume === 'object' && user.resume !== null) {
        resumeObj = user.resume;
      } else if (typeof user.resume === 'string' && user.resume.trim()) {
        try {
          resumeObj = JSON.parse(user.resume);
        } catch (_) {
          resumeObj = { url: user.resume, name: 'Candidate_Resume.pdf' };
        }
      }

      const resumeUrl = resumeObj?.url || (typeof user.resume === 'string' ? user.resume : null);
      if (!resumeUrl) {
        return res.status(404).json({ error: 'Resume file URL not found' });
      }

      const signedResumeUrl = await S3Util.getOwnedDownloadUrl(resumeUrl, { kind: 'resume', userId: targetUserId });
      if (!signedResumeUrl) {
        return res.status(404).json({ error: 'Resume file not found' });
      }
      res.status(200).json({
        success: true,
        url: signedResumeUrl,
        resume: { ...resumeObj, url: signedResumeUrl }
      });
    } catch (error) {
      next(error);
    }
  }

  // Second step of the login when 2FA is on
  static async verify2FALogin(req: Request, res: Response, next: NextFunction) {
    try {
      const { mfaToken, otpCode } = req.body;
      const ipAddress = getClientIp(req);
      const userAgent = req.headers['user-agent'];

      const result = await Verify2FALoginService.execute(mfaToken, otpCode, ipAddress, userAgent);

      res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }
}
