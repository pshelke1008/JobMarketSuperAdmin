import { Router } from 'express';
import { AuthController } from '../controllers/AuthController';
import { validate } from '../../../middlewares/validate';
import { requireAuth } from '../../../middlewares/authMiddleware';
import { requireRole } from '../../../middlewares/rbacMiddleware';
import { checkCodeLimiter, loginLimiter, refreshLimiter } from '../../../middlewares/rateLimiter';
import { loginSchema, refreshTokenSchema } from '../validators/authValidators';

const router = Router();

router.post('/login', loginLimiter, validate(loginSchema), AuthController.login);
router.post('/2fa/verify-login', checkCodeLimiter, AuthController.verify2FALogin);
router.post('/refresh', refreshLimiter, validate(refreshTokenSchema), AuthController.refresh);

router.post('/logout', requireAuth, AuthController.logout);
router.post('/logout-all', requireAuth, AuthController.logoutAll);
router.get('/me', requireAuth, requireRole(['admin', 'superadmin']), AuthController.me);
router.get('/resume', requireAuth, requireRole(['admin', 'superadmin']), AuthController.getResume);

export default router;
