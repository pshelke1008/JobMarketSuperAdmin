import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from './hooks/useToast';
import { AuthProvider } from './hooks/useAuth';
import { ErrorBoundary } from './components/common/ErrorBoundary';

// Admin Layout & Pages
import { AdminLayout } from './modules/admin/layouts/AdminLayout';
import { AdminLoginPage } from './modules/admin/pages/AdminLoginPage';
import { AdminDashboardPage } from './modules/admin/pages/AdminDashboardPage';
import { JobApprovalPage } from './modules/admin/pages/JobApprovalPage';
import { AdminAdvertisementPage } from './modules/admin/pages/AdminAdvertisementPage';
import { JobsPage } from './modules/admin/pages/JobsPage';
import { UserManagementPage } from './modules/admin/pages/UserManagementPage';
import { EmployerManagementPage } from './modules/admin/pages/EmployerManagementPage';
import { CompanyChecksPage } from './modules/admin/pages/CompanyChecksPage';
import { WorkerManagementPage } from './modules/admin/pages/WorkerManagementPage';
import { CategorySkillManagementPage } from './modules/admin/pages/CategorySkillManagementPage';
import { ReportsPage } from './modules/admin/pages/ReportsPage';
import { SettingsPage } from './modules/admin/pages/SettingsPage';
import { SupportManagementPage } from './modules/admin/pages/SupportManagementPage';
import { BroadcastPage } from './modules/admin/pages/BroadcastPage';
import { AuditLogsPage } from './modules/admin/pages/AuditLogsPage';

export const App: React.FC = () => {
  return (
    <ToastProvider>
      <AuthProvider>
        <ErrorBoundary fallbackTitle="GreatKaam Admin Error">
          <Routes>
            {/* Auth */}
            <Route path="/login" element={<AdminLoginPage />} />
            <Route path="/admin/login" element={<AdminLoginPage />} />

            {/* Root Redirect */}
            <Route path="/" element={<Navigate to="/admin/dashboard" replace />} />

            {/* Admin Nested Routes */}
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboardPage />} />
              <Route path="job-approvals" element={<JobApprovalPage />} />
              <Route path="companies" element={<CompanyChecksPage />} />
              <Route path="advertisements" element={<AdminAdvertisementPage />} />
              <Route path="jobs" element={<JobsPage />} />
              <Route path="users" element={<UserManagementPage />} />
              <Route path="employers" element={<EmployerManagementPage />} />
              <Route path="workers" element={<WorkerManagementPage />} />
              <Route path="categories" element={<CategorySkillManagementPage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="support" element={<SupportManagementPage />} />
              <Route path="broadcast" element={<BroadcastPage />} />
              <Route path="audit" element={<AuditLogsPage />} />
              <Route path="audit-logs" element={<AuditLogsPage />} />
            </Route>

            {/* Catch-all redirect */}
            <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
          </Routes>
        </ErrorBoundary>
      </AuthProvider>
    </ToastProvider>
  );
};

export default App;

