import { Router } from 'express';
import { SupportController } from '../controllers/SupportController';
import { supportReplyLimiter, supportTicketLimiter } from '../../../middlewares/rateLimiter';
import { optionalAuth, requireAuth } from '../../../middlewares/authMiddleware';
import { requireRole } from '../../../middlewares/rbacMiddleware';

const router = Router();

// --- USER TICKETS ---
router.post('/tickets', optionalAuth, supportTicketLimiter, SupportController.createTicket);
router.get('/tickets', requireAuth, SupportController.getMyTickets);
router.get('/tickets/:id', requireAuth, SupportController.getTicketDetails);
router.post('/tickets/:id/messages', requireAuth, supportReplyLimiter, SupportController.postMessage);
router.patch('/tickets/:id/close', requireAuth, SupportController.closeMyTicket);
router.patch('/tickets/:id/reopen', requireAuth, SupportController.reopenMyTicket);

// --- IN-APP NOTIFICATIONS ---
router.get('/notifications', requireAuth, SupportController.getNotifications);
router.patch('/notifications/:id/read', requireAuth, SupportController.markNotificationRead);

// --- ADMIN SUPPORT TICKETS ---
export const adminSupportRouter = Router();
adminSupportRouter.use(requireAuth, requireRole(['admin', 'superadmin']));

adminSupportRouter.get('/', SupportController.adminListTickets);
adminSupportRouter.get('/analytics', SupportController.adminGetAnalytics);
adminSupportRouter.patch('/:id', SupportController.adminUpdateTicket);
adminSupportRouter.post('/reply', SupportController.postMessage);
adminSupportRouter.post('/assign', SupportController.adminAssignTicket);
adminSupportRouter.delete('/:id', SupportController.adminDeleteTicket);

export default router;
