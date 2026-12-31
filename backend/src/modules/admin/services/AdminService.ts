import { randomInt } from 'crypto';
import bcrypt from 'bcrypt';
import { AdminRepository } from '../repositories/AdminRepository';
import { UserRepository } from '../../auth/repositories/UserRepository';
import { AuditRepository } from '../../auth/repositories/AuditRepository';
import { BadRequestError, ConflictError, NotFoundError } from '../../../errors/AppError';
import { pool } from '../../../config/database/pool';
import { SupportRepository } from '../../support/repositories/SupportRepository';
import { EmailService } from '../../auth/services/EmailService';
import { NotificationService } from '../../notifications/services/NotificationService';
import { PushNotificationService } from '../../notifications/services/PushNotificationService';
import { logger } from '../../../utils/logger';
import { S3Util } from '../../../utils/s3';
import { CacheService } from '../../../utils/redisCache';
import { SessionRepository } from '../../auth/repositories/SessionRepository';
import { assertCanManageAccount } from './adminAccountGuard';

/** A one-time password an admin can read out. No look-alike characters. */
const createTemporaryPassword = (): string => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  return `Gk#7${Array.from({ length: 12 }, () => alphabet[randomInt(alphabet.length)]).join('')}`;
};

export class AdminService {
  private static async invalidateJobVisibilityCaches(): Promise<void> {
    await Promise.all([
      CacheService.invalidatePattern('cache:jobs:*'),
      CacheService.invalidatePattern('cache:job:*'),
      CacheService.invalidatePattern('search:jobs:*'),
      CacheService.invalidate('cache:companies:all'),
      CacheService.invalidate('homepage:advertisements'),
      CacheService.invalidatePattern('cache:ads:*'),
    ]);
  }

  // Stats & Charts
  static async getDashboardData() {
    const stats = await AdminRepository.getStats();
    const charts = await AdminRepository.getChartsData();
    return { stats, charts };
  }

  // User CRUD & RBAC Control
  static async listUsers(filters: any) {
    return AdminRepository.getUsers(filters);
  }

  static async getUserDetails(userId: string) {
    const details = await AdminRepository.getUserDetails(userId);
    if (!details) {
      throw new NotFoundError('User not found');
    }
    return details;
  }

  static async updateUserStatus(userId: string, status: string, adminId: string, ip?: string, ua?: string) {
    if (!['ACTIVE', 'INACTIVE', 'BLOCKED'].includes(status)) {
      throw new BadRequestError('Invalid user status. Allowed: ACTIVE, INACTIVE, BLOCKED');
    }

    const client = await pool.connect();
    let isEmployer = false;
    try {
      await client.query('BEGIN');
      const userResult = await client.query(
        'SELECT id, role FROM users WHERE id = $1 FOR UPDATE',
        [userId]
      );
      if (userResult.rows.length === 0) {
        throw new NotFoundError('User not found');
      }
      await assertCanManageAccount(adminId, userResult.rows[0], client);

      const role = String(userResult.rows[0].role || '').trim().toLowerCase();
      isEmployer = ['employer', 'recruiter'].includes(role);
      await client.query(
        'UPDATE users SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        [status, userId]
      );
      if (isEmployer && status !== 'ACTIVE') {
        await client.query(
          `UPDATE jobs
           SET status = 'UNPUBLISHED', updated_at = CURRENT_TIMESTAMP
           WHERE employer_id = $1
             AND (status IS NULL OR UPPER(BTRIM(status)) IN ('ACTIVE', 'APPROVED'))`,
          [userId]
        );
      }
      if (status === 'BLOCKED' || status === 'INACTIVE') {
        await client.query(
          'UPDATE sessions SET revoked = TRUE, revoked_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND revoked = FALSE',
          [userId]
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    await CacheService.invalidate(`user:profile:${userId}`);
    if (isEmployer) {
      await this.invalidateJobVisibilityCaches();
    }
    if (status === 'BLOCKED') {
      try {
        await pool.query(
          `INSERT INTO notifications (user_id, title, message, type, read, created_at, updated_at)
           VALUES ($1, $2, $3, $4, FALSE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
          [
            userId,
            'Account Suspended',
            'Your account has been suspended by the platform administrator. Please contact support@greatkaam.com if you believe this is an error.',
            'SYSTEM'
          ]
        );
      } catch (error) {
        logger.warn(`Failed to notify suspended user ${userId}:`, error);
      }
    }
    await AuditRepository.logAction('USER_STATUS_UPDATED', adminId, 'Admin', ip, ua, { targetUserId: userId, status });

    return { success: true, message: `User status successfully updated to ${status}` };
  }

  static async deleteUser(userId: string, adminId: string, ip?: string, ua?: string) {
    const user = await UserRepository.findById(userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    const client = await pool.connect();
    let isEmployer = false;
    try {
      await client.query('BEGIN');
      const userResult = await client.query(
        'SELECT id, role FROM users WHERE id = $1 FOR UPDATE',
        [userId]
      );
      if (userResult.rows.length === 0) {
        throw new NotFoundError('User not found');
      }
      await assertCanManageAccount(adminId, userResult.rows[0], client);
      isEmployer = ['employer', 'recruiter'].includes(
        String(userResult.rows[0].role || '').trim().toLowerCase()
      );
      if (isEmployer) {
        await client.query(
          `UPDATE jobs
           SET status = 'DELETED', updated_at = CURRENT_TIMESTAMP
           WHERE employer_id = $1 AND UPPER(COALESCE(status, '')) <> 'DELETED'`,
          [userId]
        );
      }
      await client.query('DELETE FROM users WHERE id = $1', [userId]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    await CacheService.invalidate(`user:profile:${userId}`);
    if (isEmployer) {
      await this.invalidateJobVisibilityCaches();
    }
    await AuditRepository.logAction('USER_DELETED', adminId, 'Admin', ip, ua, { targetUserId: userId, email: user.email });

    return { success: true, message: 'User successfully deleted' };
  }

  static async resetUserPassword(userId: string, adminId: string, ip?: string, ua?: string) {
    const user = await UserRepository.findById(userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    await assertCanManageAccount(adminId, user);

    const tempPassword = createTemporaryPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 12);
    await clientTransaction(async (client) => {
      await client.query(
        'UPDATE users SET password_hash = $1, has_password = TRUE, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        [passwordHash, userId]
      );
      await SessionRepository.revokeAllUserSessions(userId, undefined, client);
    });
    await CacheService.invalidate(`user:profile:${userId}`);
    await AuditRepository.logAction('USER_PASSWORD_RESET', adminId, 'Admin', ip, ua, { targetUserId: userId });

    return { success: true, tempPassword, message: 'Password successfully reset' };
  }

  // Job Approvals
  static async getJobStats() {
    return AdminRepository.getJobStats();
  }

  static async listJobs(filters: any) {
    return AdminRepository.getJobs(filters);
  }

  static async getJobDetails(jobId: string) {
    const details = await AdminRepository.getJobDetails(jobId);
    if (!details) {
      throw new NotFoundError('Job listing not found');
    }
    return details;
  }

  static async approveJob(jobId: string, adminId: string, ip?: string, ua?: string) {
    const job = await AdminRepository.getJobDetails(jobId);
    if (!job) {
      throw new NotFoundError('Job listing not found');
    }

    const updatedJob = await AdminRepository.updateJobStatus(jobId, 'APPROVED');
    if (!updatedJob) {
      throw new BadRequestError('This job cannot be approved because it was unpublished, deleted, or its employer is inactive');
    }
    await AuditRepository.logAction('JOB_APPROVED', adminId, 'Admin', ip, ua, { jobId, title: job.title });

    if (job.employer_id || job.employerId) {
      await NotificationService.sendNotification(
        job.employer_id || job.employerId,
        'Job Posting Approved 🎉',
        `Your job opening "${job.title}" has been reviewed and approved. It is now live for candidates!`,
        'JOB_APPROVAL',
        '/dashboard?tab=manage'
      ).catch(err => logger.error('Failed to notify employer on job approval:', err));
    }

    const fullJobData = { ...job, ...updatedJob, id: jobId };
    import('../../../config/kafka').then(({ publishKafkaEvent, TOPICS }) => {
      publishKafkaEvent(TOPICS.JOB_EVENTS, { eventType: 'JOB_PUBLISHED', job: fullJobData }).catch((error) => {
        logger.error('Failed to publish admin job approval event:', error);
      });
    }).catch((error) => {
      logger.error('Failed to load Kafka publisher for admin job approval:', error);
    });

    return { success: true, job: updatedJob };
  }

  static async rejectJob(jobId: string, rejectReason: string, adminId: string, ip?: string, ua?: string) {
    if (!rejectReason || rejectReason.trim() === '') {
      throw new BadRequestError('A rejection reason must be provided');
    }

    const job = await AdminRepository.getJobDetails(jobId);
    if (!job) {
      throw new NotFoundError('Job listing not found');
    }

    const updatedJob = await AdminRepository.updateJobStatus(jobId, 'REJECTED', rejectReason);
    if (!updatedJob) {
      throw new BadRequestError('Unpublished or deleted jobs cannot be changed');
    }
    await AuditRepository.logAction('JOB_REJECTED', adminId, 'Admin', ip, ua, { jobId, title: job.title, reason: rejectReason });

    if (job.employer_id || job.employerId) {
      await NotificationService.sendNotification(
        job.employer_id || job.employerId,
        'Job Listing Changes Requested',
        `Your job opening "${job.title}" requires changes: "${rejectReason}". Please edit and resubmit.`,
        'JOB_APPROVAL',
        '/dashboard?tab=manage'
      ).catch(err => logger.error('Failed to notify employer on job rejection:', err));
    }

    return { success: true, job: updatedJob };
  }

  static async unpublishJob(jobId: string, reason?: string, adminId?: string, ip?: string, ua?: string) {
    const job = await AdminRepository.getJobDetails(jobId);
    if (!job) {
      throw new NotFoundError('Job listing not found');
    }

    const updatedJob = await AdminRepository.updateJobStatus(jobId, 'UNPUBLISHED');
    if (adminId) {
      await AuditRepository.logAction('JOB_UNPUBLISHED', adminId, 'Admin', ip, ua, { jobId, title: job.title, reason });
    }

    if (job.employer_id || job.employerId) {
      NotificationService.sendNotification(
        job.employer_id || job.employerId,
        'Job Listing Unpublished',
        `Your job opening "${job.title}" was unpublished by the administrator${reason ? `: "${reason}"` : '.'}`,
        'JOB_STATUS',
        '/dashboard?tab=manage',
        'JOB',
        String(jobId),
        { reason: reason || null, status: 'UNPUBLISHED' }
      ).catch(err => logger.error('Failed to notify employer on job unpublish:', err));
    }

    return { success: true, job: updatedJob };
  }

  static async deleteJob(jobId: string, reason?: string, adminId?: string, ip?: string, ua?: string) {
    const job = await AdminRepository.getJobDetails(jobId);
    if (!job) {
      throw new NotFoundError('Job listing not found');
    }

    const deletedJob = await AdminRepository.updateJobStatus(jobId, 'DELETED');
    if (!deletedJob) {
      throw new BadRequestError('This job is already unpublished or deleted');
    }
    if (adminId) {
      await AuditRepository.logAction('JOB_DELETED', adminId, 'Admin', ip, ua, { jobId, title: job.title, reason });
    }

    if (job.employer_id || job.employerId) {
      NotificationService.sendNotification(
        job.employer_id || job.employerId,
        'Job Listing Removed',
        `Your job opening "${job.title}" was removed by the administrator${reason ? `: "${reason}"` : '.'}`,
        'JOB_STATUS',
        '/dashboard?tab=manage'
      ).catch(err => logger.error('Failed to notify employer on job deletion:', err));
    }

    return { success: true, message: 'Job listing deleted successfully' };
  }

  // Categories CRUD
  static async listCategories() {
    return AdminRepository.getCategories();
  }

  static async createCategory(name: string, icon: string, status: string = 'ACTIVE', adminId?: string, ip?: string, ua?: string) {
    if (!name || !icon) {
      throw new BadRequestError('Category name and icon are required');
    }
    const cat = await AdminRepository.createCategory(name, icon, status);
    if (adminId) {
      await AuditRepository.logAction('CATEGORY_CREATED', adminId, 'Admin', ip, ua, { categoryId: cat.id, name, status });
    }
    return cat;
  }

  static async updateCategory(id: string, name: string, icon: string, status: string, adminId: string, ip?: string, ua?: string) {
    if (!name || !icon || !status) {
      throw new BadRequestError('Category name, icon, and status are required');
    }
    const cat = await AdminRepository.updateCategory(id, name, icon, status);
    await AuditRepository.logAction('CATEGORY_UPDATED', adminId, 'Admin', ip, ua, { categoryId: id, name, status });
    return cat;
  }

  static async deleteCategory(id: string, adminId: string, ip?: string, ua?: string) {
    await AdminRepository.deleteCategory(id);
    await AuditRepository.logAction('CATEGORY_DELETED', adminId, 'Admin', ip, ua, { categoryId: id });
    return { success: true };
  }

  // Skills CRUD
  static async listSkills() {
    return AdminRepository.getSkills();
  }

  static async createSkill(name: string, adminId: string, ip?: string, ua?: string) {
    if (!name) {
      throw new BadRequestError('Skill name is required');
    }
    const skill = await AdminRepository.createSkill(name);
    await AuditRepository.logAction('SKILL_CREATED', adminId, 'Admin', ip, ua, { skillId: skill.id, name });
    return skill;
  }

  static async updateSkill(id: string, name: string, status: string, adminId: string, ip?: string, ua?: string) {
    if (!name || !status) {
      throw new BadRequestError('Skill name and status are required');
    }
    const skill = await AdminRepository.updateSkill(id, name, status);
    await AuditRepository.logAction('SKILL_UPDATED', adminId, 'Admin', ip, ua, { skillId: id, name, status });
    return skill;
  }

  static async deleteSkill(id: string, adminId: string, ip?: string, ua?: string) {
    await AdminRepository.deleteSkill(id);
    await AuditRepository.logAction('SKILL_DELETED', adminId, 'Admin', ip, ua, { skillId: id });
    return { success: true };
  }

  static async broadcastNotifications(data: {
    targetAudience: 'ALL' | 'WORKERS' | 'EMPLOYERS' | 'CATEGORY_WORKERS';
    category?: string;
    channels: ('IN_APP' | 'EMAIL' | 'PUSH')[];
    subject: string;
    message: string;
    actionLink?: string;
  }, adminId: string, ip?: string, ua?: string) {
    const { targetAudience, category, channels, subject, message, actionLink } = data;

    if (!channels || channels.length === 0) {
      throw new BadRequestError('At least one notification channel (IN_APP, EMAIL, or PUSH) must be selected');
    }
    if (!subject || !subject.trim() || !message || !message.trim()) {
      throw new BadRequestError('Subject and message body are required');
    }

    let query = 'SELECT id, email, name, role, trade_specialization FROM users WHERE status != \'BLOCKED\'';
    const values: any[] = [];

    if (targetAudience === 'WORKERS') {
      query += ' AND role = \'candidate\'';
    } else if (targetAudience === 'EMPLOYERS') {
      query += ' AND role = \'employer\'';
    } else if (targetAudience === 'CATEGORY_WORKERS' && category) {
      query += ' AND role = \'candidate\' AND (LOWER(trade_specialization) = LOWER($1) OR headline ILIKE $2)';
      values.push(category, `%${category}%`);
    }

    const { rows: targetUsers } = await pool.query(query, values);

    let inAppDelivered = 0;
    let emailsSent = 0;
    let pushSent = 0;

    const userIds = targetUsers.map(u => u.id);

    // 1. Deliver In-App Notifications in Batch
    if (channels.includes('IN_APP')) {
      inAppDelivered = await NotificationService.broadcast(userIds, subject, message, 'BROADCAST', actionLink);
    }

    // 2. Dispatch Email Broadcasts asynchronously via EmailService
    if (channels.includes('EMAIL')) {
      for (const u of targetUsers) {
        EmailService.sendBroadcastNotification(u.email, u.name || 'User', subject, message, actionLink)
          .then(success => { if (success) emailsSent++; })
          .catch(err => logger.error(`Broadcast email failed for ${u.email}:`, err));
      }
    }

    // 3. Dispatch FCM Push Notifications to all target users' devices
    if (channels.includes('PUSH')) {
      PushNotificationService.sendToUsers(userIds, {
        title: subject,
        body: message,
        data: {
          type: 'BROADCAST',
          screen: 'Notifications',
          ...(actionLink ? { link: actionLink } : {})
        }
      })
        .then(() => { pushSent = userIds.length; })
        .catch(err => logger.error('Broadcast push notification failed:', err));
    }

    try {
      await AuditRepository.logAction('BROADCAST_SENT', adminId, 'Admin', ip, ua, {
        targetAudience,
        category,
        channels,
        totalRecipients: targetUsers.length,
        subject,
        message,
        actionLink
      });
    } catch (auditErr) {
      logger.error('Audit logging failed for broadcast:', auditErr);
    }

    return {
      success: true,
      totalRecipients: targetUsers.length,
      inAppDelivered,
      pushSent,
      message: `Broadcast successfully dispatched to ${targetUsers.length} users across selected channels.`
    };
  }

  // Broadcast History
  static async getBroadcastHistory(filters: { page?: number; limit?: number } = {}) {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 30));
    const offset = (page - 1) * limit;

    const auditRes = await pool.query(
      `SELECT al.*, u.name as admin_name, u.email as admin_email 
       FROM audit_logs al 
       LEFT JOIN users u ON al.user_id = u.id 
       WHERE al.action = 'BROADCAST_SENT' 
       ORDER BY al.created_at DESC 
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    const auditItems = auditRes.rows.map(r => {
      const meta = typeof r.metadata === 'string' ? JSON.parse(r.metadata || '{}') : (r.metadata || {});
      return {
        id: r.id,
        subject: meta.subject || 'System Broadcast',
        message: meta.message || '',
        targetAudience: meta.targetAudience || 'ALL',
        channels: meta.channels || ['IN_APP'],
        totalRecipients: meta.totalRecipients || 0,
        actionLink: meta.actionLink || null,
        adminName: r.admin_name,
        adminEmail: r.admin_email,
        created_at: r.created_at
      };
    });

    // Also get grouped notifications to include historical broadcasts
    const notifQuery = `
      SELECT 
        MIN(id::text) as id,
        title as subject,
        message,
        link as action_link,
        COUNT(*)::int as total_recipients,
        MAX(created_at) as created_at
      FROM notifications
      WHERE type = 'BROADCAST'
      GROUP BY title, message, link
      ORDER BY MAX(created_at) DESC
      LIMIT $1 OFFSET $2;
    `;
    const notifRes = await pool.query(notifQuery, [limit, offset]);

    const combined = [...auditItems];
    for (const notif of notifRes.rows) {
      const alreadyInAudit = auditItems.some(a => 
        a.subject === notif.subject || 
        (Math.abs(new Date(a.created_at).getTime() - new Date(notif.created_at).getTime()) < 60000)
      );
      if (!alreadyInAudit) {
        combined.push({
          id: notif.id,
          subject: notif.subject,
          message: notif.message,
          targetAudience: 'ALL',
          channels: ['IN_APP'],
          totalRecipients: notif.total_recipients,
          actionLink: notif.action_link,
          adminName: null,
          adminEmail: null,
          created_at: notif.created_at
        });
      }
    }

    combined.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return {
      data: combined.slice(0, limit),
      total: combined.length,
      page,
      limit
    };
  }

  // Settings
  static async getSettings() {
    return AdminRepository.getSettings();
  }

  static async updateSettings(settings: Record<string, string>, adminId: string, ip?: string, ua?: string) {
    const previousSettings = await AdminRepository.getSettings();

    // If logo_url is a base64 encoded image, upload directly to S3 bucket in existing static/ folder
    if (settings.logo_url && settings.logo_url.startsWith('data:image/')) {
      try {
        const customKey = `platform_logo_${Date.now()}`;
        const s3Url = await S3Util.uploadImage(settings.logo_url, 'static', customKey);
        
        // Clean up previous S3 logo object if it existed
        if (previousSettings.logo_url) {
          await S3Util.deleteOwnedFile(previousSettings.logo_url, { kind: 'platformLogo' });
        }

        settings.logo_url = s3Url;
      } catch (uploadErr) {
        if (uploadErr instanceof BadRequestError) throw uploadErr; // Not a safe image
        logger.error('Failed to upload platform logo to S3:', uploadErr);
        // Fallback: continue with existing URL if S3 upload failed
      }
    } else if (settings.logo_url === '' && previousSettings.logo_url) {
      // If logo is reset to default, delete old S3 image
      await S3Util.deleteOwnedFile(previousSettings.logo_url, { kind: 'platformLogo' });
    }

    for (const [key, value] of Object.entries(settings)) {
      await AdminRepository.updateSetting(key, value);
      await AuditRepository.logAction('SETTINGS_UPDATED', adminId, 'Admin', ip, ua, {
        key,
        oldValue: previousSettings[key],
        newValue: value
      });
    }

    return { success: true, data: settings };
  }

  // Reports
  static async listReports(filters: any) {
    const allowedStatuses = ['PENDING', 'RESOLVED', 'IGNORED'];
    if (filters.status && !allowedStatuses.includes(filters.status)) {
      throw new BadRequestError('Invalid report status filter');
    }
    return AdminRepository.getReports(filters);
  }

  static async resolveReport(reportId: string, resolutionAction: string, adminId: string, ip?: string, ua?: string) {
    const validActions = ['resolve', 'ignore', 'delete_content', 'delete_job', 'suspend_user', 'unpublish_content', 'unpublish_job'];
    if (!validActions.includes(resolutionAction)) {
      throw new BadRequestError('Invalid resolution action');
    }

    let invalidateJobs = false;
    const report = await clientTransaction(async (client) => {
      const reportRes = await client.query('SELECT * FROM reports WHERE id = $1 FOR UPDATE', [reportId]);
      const currentReport = reportRes.rows[0];
      if (!currentReport) {
        throw new NotFoundError('Report not found');
      }
      if (String(currentReport.status).toUpperCase() !== 'PENDING') {
        throw new ConflictError('This report has already been reviewed');
      }
      if (resolutionAction === 'suspend_user' && !currentReport.reported_user_id) {
        throw new BadRequestError('This report does not include a reported user to suspend');
      }
      if (['delete_content', 'delete_job', 'unpublish_content', 'unpublish_job'].includes(resolutionAction) &&
          currentReport.reported_content_type !== 'JOB') {
        throw new BadRequestError('This action is only supported for job reports');
      }

      if (resolutionAction === 'suspend_user') {
        const target = await client.query('SELECT id, role FROM users WHERE id = $1 FOR UPDATE', [currentReport.reported_user_id]);
        if (!target.rows[0]) throw new NotFoundError('Reported user not found');
        await assertCanManageAccount(adminId, target.rows[0], client);
        const userRes = await client.query(
          "UPDATE users SET status = 'BLOCKED', updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id, role",
          [currentReport.reported_user_id]
        );
        const reportedUser = userRes.rows[0];
        if (!reportedUser) {
          throw new NotFoundError('Reported user not found');
        }
        await client.query(
          'UPDATE sessions SET revoked = TRUE, revoked_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND revoked = FALSE',
          [currentReport.reported_user_id]
        );
        if (['employer', 'recruiter'].includes(String(reportedUser.role || '').trim().toLowerCase())) {
          await client.query(
            `UPDATE jobs
             SET status = 'UNPUBLISHED', updated_at = CURRENT_TIMESTAMP
             WHERE employer_id = $1
               AND (status IS NULL OR UPPER(BTRIM(status)) IN ('ACTIVE', 'APPROVED'))`,
            [currentReport.reported_user_id]
          );
          invalidateJobs = true;
        }
      } else if (resolutionAction === 'delete_content' || resolutionAction === 'delete_job') {
        await client.query(
          `UPDATE jobs
           SET status = 'DELETED', updated_at = CURRENT_TIMESTAMP
           WHERE id::text = $1 AND UPPER(COALESCE(status, '')) <> 'DELETED'`,
          [currentReport.reported_content_id]
        );
        invalidateJobs = true;
      } else if (resolutionAction === 'unpublish_content' || resolutionAction === 'unpublish_job') {
        await client.query(
          `UPDATE jobs SET status = 'UNPUBLISHED', updated_at = CURRENT_TIMESTAMP
           WHERE id::text = $1 AND UPPER(COALESCE(status, '')) <> 'DELETED'`,
          [currentReport.reported_content_id]
        );
        invalidateJobs = true;
      }

      const status = resolutionAction === 'ignore' ? 'IGNORED' : 'RESOLVED';
      await client.query(
        'UPDATE reports SET status = $1, resolved_at = CURRENT_TIMESTAMP, resolved_by = $2 WHERE id = $3',
        [status, adminId, reportId]
      );
      return currentReport;
    });

    if (resolutionAction === 'suspend_user') {
      const userId = report.reported_user_id;
      await CacheService.invalidate(`user:profile:${userId}`);
      try {
        await pool.query(
          `INSERT INTO notifications (user_id, title, message, type, read, created_at, updated_at)
           VALUES ($1, $2, $3, $4, FALSE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
          [
            userId,
            'Account Suspended',
            'Your account has been suspended following a report review. Please contact support@greatkaam.com if you believe this is an error.',
            'SYSTEM'
          ]
        );
      } catch (error) {
        logger.warn(`Failed to notify suspended user ${userId}:`, error);
      }
    }
    if (invalidateJobs) {
      await this.invalidateJobVisibilityCaches();
    }

    await AuditRepository.logAction('REPORT_RESOLVED', adminId, 'Admin', ip, ua, { reportId, action: resolutionAction });
    return { success: true };
  }

  // Audit Logs
  static async listAuditLogs(filters: any) {
    return AdminRepository.getAuditLogs(filters);
  }
}

// Transaction Helper
async function clientTransaction<T>(callback: (client: any) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
