import './config/firebase'; // Initialize Firebase for push notifications

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import adminRoutes from './modules/admin/routes/adminRoutes';
import publicSettingsRoutes from './modules/admin/routes/publicSettingsRoutes';
import authRoutes from './modules/auth/routes/authRoutes';
import supportRouter, { adminSupportRouter } from './modules/support/routes/supportRoutes';
import { adminAdvertisementRouter } from './modules/advertisements/routes/advertisementRoutes';
import jobReportRoutes from './modules/jobs/routes/jobReportRoutes';
import { corsOptions } from './middlewares/corsOptions';
import { getTrustedProxyCount } from './utils/clientIp';
import { errorHandler } from './middlewares/errorHandler';

const app = express();

// Only the proxies we run may say who the visitor is
app.set('trust proxy', getTrustedProxyCount());

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Health Check (supports root, ELB target groups, and admin paths)
app.get(['/health', '/api/health', '/api/v1/health', '/api/v1/admin/health'], (req, res) => {
  res.status(200).json({
    status: 'UP',
    service: 'superadmin-backend',
    timestamp: new Date().toISOString()
  });
});

// Auth Routes (login, logout, token refresh, /me)
app.use('/api/v1/auth', authRoutes);
app.use('/api/auth', authRoutes);

// Public Settings Endpoint (used by frontend for platform config)
app.use('/api/v1', publicSettingsRoutes);

// Admin Routes (auth + RBAC enforced inside adminRoutes)
app.use('/api/v1/admin', adminRoutes);

// Job Reporting Routes (Mobile candidate scam/fraud reporting)
app.use('/api/v1/jobs', jobReportRoutes);
app.use('/api/jobs', jobReportRoutes);

// Support Management Routes
app.use('/api/support', supportRouter);
app.use('/api/v1/support', supportRouter);
app.use('/api/admin/support', adminSupportRouter);
app.use('/api/v1/admin/support', adminSupportRouter);

// Admin Advertisement Management Routes
app.use('/api/v1/admin', adminAdvertisementRouter);

// Error Handler
app.use(errorHandler);

export default app;
