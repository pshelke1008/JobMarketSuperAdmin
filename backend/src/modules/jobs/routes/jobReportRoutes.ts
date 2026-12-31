import { Router, Response } from 'express';
import { pool } from '../../../config/database/pool';
import { supportTicketLimiter } from '../../../middlewares/rateLimiter';
import { optionalAuth, AuthenticatedRequest } from '../../../middlewares/authMiddleware';

const router = Router();

// GET /api/v1/jobs - Fetch jobs list (proxies from job-service or queries DB)
router.get('/', async (req, res) => {
  try {
    try {
      const msRes = await fetch(`http://localhost:5003/api/v1/jobs${req.url === '/' ? '' : req.url}`);
      if (msRes.ok) {
        const msData = await msRes.json();
        return res.status(msRes.status).json(msData);
      }
    } catch (_) {}

    const { rows } = await pool.query(`
      SELECT 
        id, 
        employer_id as "employerId",
        company, 
        company_logo as "companyLogo", 
        company_color as "companyColor", 
        title, 
        industry, 
        location, 
        job_type as "jobType", 
        salary_min as "salaryMin", 
        salary_max as "salaryMax", 
        salary_period as "salaryPeriod", 
        openings, 
        status, 
        created_at as "createdAt"
      FROM jobs 
      WHERE status = 'ACTIVE' OR status = 'PUBLISHED'
      ORDER BY created_at DESC 
      LIMIT 100;
    `);
    return res.status(200).json({ success: true, data: rows });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Could not load jobs. Please try again.' });
  }
});

// GET /api/v1/jobs/:id - Fetch single job details
router.get('/:id', async (req, res, next) => {
  const rawJobId = req.params.id;
  if (rawJobId === 'report' || rawJobId.endsWith('/report')) {
    return next();
  }
  try {
    try {
      const msRes = await fetch(`http://localhost:5003/api/v1/jobs/${encodeURIComponent(rawJobId)}`);
      if (msRes.ok) {
        const msData = await msRes.json();
        return res.status(msRes.status).json(msData);
      }
    } catch (_) {}

    const isUUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(rawJobId);
    // Anyone can open this address, so only jobs that are live on the website are shown
    const jobQuery = `SELECT * FROM jobs WHERE ${isUUID ? 'id' : 'id::text'} = $1 AND UPPER(BTRIM(status)) IN ('ACTIVE', 'APPROVED') LIMIT 1`;
    const { rows } = await pool.query(jobQuery, [rawJobId]);
    if (rows.length > 0) {
      return res.status(200).json({ success: true, data: rows[0] });
    }
    return res.status(404).json({ success: false, message: 'Job not found' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Could not load jobs. Please try again.' });
  }
});

// POST /api/v1/jobs/:id/report (or /api/jobs/:id/report)
router.post('/:id/report', optionalAuth, supportTicketLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const rawJobId = req.params.id;
    const { reasonCategory, description } = req.body;

    if (!rawJobId) {
      return res.status(400).json({ success: false, message: 'Job ID is required' });
    }

    const reporterId = req.user?.userId || req.user?.id || null;

    const isUUID = (val: any): boolean =>
      typeof val === 'string' &&
      /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(val.trim());

    // Verify job existence and employer
    let job: any = null;
    if (isUUID(rawJobId)) {
      const jobRes = await pool.query('SELECT id, employer_id, title FROM jobs WHERE id = $1', [rawJobId]);
      if (jobRes.rows.length > 0) {
        job = jobRes.rows[0];
      }
    }

    if (!job) {
      const jobRes = await pool.query('SELECT id, employer_id, title FROM jobs WHERE id::text = $1 LIMIT 1', [rawJobId]);
      if (jobRes.rows.length > 0) {
        job = jobRes.rows[0];
      }
    }

    const targetJobId = job ? String(job.id) : String(rawJobId);
    const safeReporterId = isUUID(reporterId) ? String(reporterId).trim() : null;
    const safeEmployerId = isUUID(job?.employer_id) ? String(job.employer_id).trim() : null;

    // Check duplicate pending report from same reporter
    if (safeReporterId) {
      const existing = await pool.query(
        "SELECT id FROM reports WHERE reporter_id = $1 AND reported_content_id = $2 AND status = 'PENDING' LIMIT 1",
        [safeReporterId, targetJobId]
      );
      if (existing.rows.length > 0) {
        return res.status(200).json({
          success: true,
          alreadyReported: true,
          message: 'You have already reported this job listing. Our Trust & Safety team is reviewing it.'
        });
      }
    }

    const category = reasonCategory || 'OTHER';
    const detailText = typeof description === 'string' && description.trim().length > 0 ? description.trim() : '';
    const cleanReason = detailText ? `[${category}] ${detailText}` : `[${category}] Flagged by user as ${category}`;

    const insertQuery = `
      INSERT INTO reports (
        id,
        reporter_id,
        reported_user_id,
        reported_content_id,
        reported_content_type,
        reason,
        status,
        created_at
      ) VALUES (
        gen_random_uuid(),
        $1,
        $2,
        $3,
        'JOB',
        $4,
        'PENDING',
        CURRENT_TIMESTAMP
      )
      RETURNING *;
    `;

    const result = await pool.query(insertQuery, [
      safeReporterId,
      safeEmployerId,
      targetJobId,
      cleanReason
    ]);

    return res.status(201).json({
      success: true,
      message: 'Report submitted successfully for admin review',
      data: result.rows[0]
    });
  } catch (error: any) {
    console.error('Error reporting job:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to submit report. Please try again.'
    });
  }
});

export default router;
