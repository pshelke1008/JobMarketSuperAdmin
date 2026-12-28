import React, { useEffect, useState, useCallback } from 'react';
import { AdminApiService } from '../services/adminApi';
import { useToast } from '../../../hooks/useToast';
import { AdminConfirmationModal } from '../components/AdminConfirmationModal';
import { formatSalaryRange } from '../../../utils/helpers';
import {
  Building2,
  Briefcase,
  MapPin,
  Mail,
  Phone,
  Globe,
  Calendar,
  Users,
  CheckCircle2,
  XCircle,
  X,
  Copy,
  Check,
  ShieldCheck,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';

type FilterStatus = 'ALL' | 'PENDING' | 'RESOLVED' | 'IGNORED';
type ActionType = 'resolve' | 'ignore' | 'delete_content' | 'suspend_user' | 'unpublish_content';

export const ReportsPage: React.FC = () => {
  const [reports, setReports] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('ALL');
  const [loading, setLoading] = useState(true);

  const { showToast } = useToast();

  // Selected details modal states
  const [selectedJobReport, setSelectedJobReport] = useState<any>(null);
  const [selectedEmployerReport, setSelectedEmployerReport] = useState<any>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedId(text);
    showToast('Copied to clipboard', 'success');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleOpenJobDetails = async (rep: any) => {
    setSelectedJobReport(rep);
    if (rep.reported_content_id) {
      try {
        const liveJob = await AdminApiService.getJob(rep.reported_content_id);
        if (liveJob) {
          setSelectedJobReport((prev: any) => ({ ...prev, ...liveJob }));
        }
      } catch (err: any) {
        showToast(err.message || 'Could not load live job details', 'error');
      }
    }
  };

  const handleOpenEmployerDetails = async (rep: any) => {
    setSelectedEmployerReport(rep);
    if (rep.reported_user_id) {
      try {
        const liveUser = await AdminApiService.getUser(rep.reported_user_id);
        if (liveUser) {
          setSelectedEmployerReport((prev: any) => ({ ...prev, ...liveUser }));
        }
      } catch (err: any) {
        showToast(err.message || 'Could not load live employer details', 'error');
      }
    }
  };

  // Confirmation modal state
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    reportId: string;
    action: ActionType | null;
  }>({ isOpen: false, reportId: '', action: null });
  const [isResolvingReport, setIsResolvingReport] = useState(false);

  const fetchReports = useCallback(async () => {
    try {
      setLoading(true);
      const res = await AdminApiService.getReports({
        page,
        limit,
        status: statusFilter !== 'ALL' ? statusFilter : undefined
      });
      setReports(res.data || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      setReports([]);
      setTotal(0);
      showToast(err.message || 'Failed to fetch platform content reports', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, limit, statusFilter, showToast]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const handleResolveAction = (reportId: string, action: ActionType) => {
    setConfirmModal({ isOpen: true, reportId, action });
  };

  const handleConfirmResolve = async () => {
    if (!confirmModal.action || !confirmModal.reportId) return;
    setIsResolvingReport(true);
    try {
      await AdminApiService.resolveReport(confirmModal.reportId, confirmModal.action);
      showToast(
        confirmModal.action === 'resolve'
          ? 'Report marked as resolved'
          : confirmModal.action === 'unpublish_content'
          ? 'Job listing unpublished and report marked as resolved'
          : confirmModal.action === 'delete_content'
          ? 'Job listing permanently deleted'
          : confirmModal.action === 'suspend_user'
          ? 'Reported user account blocked and report resolved'
          : 'Report marked as ignored',
        'success'
      );
      setConfirmModal({ isOpen: false, reportId: '', action: null });
      window.dispatchEvent(new Event('reports-count-updated'));
      fetchReports();
    } catch (err: any) {
      showToast(err.message || 'Failed to resolve report', 'error');
    } finally {
      setIsResolvingReport(false);
    }
  };

  return (
    <>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: '800', color: 'var(--text-primary)' }}>Content Moderation & Scam Reports</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '4px' }}>
          Audit flagged job listings, investigate scam or fee demands, and unpublish or delete violating postings.
        </p>
      </div>

      {/* Filter Tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
        {[
          {
            key: 'ALL' as FilterStatus,
            label: 'All Reports',
            icon: (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
              </svg>
            ),
          },
          {
            key: 'PENDING' as FilterStatus,
            label: 'Pending Review',
            icon: (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/>
                <polyline points="12 6 12 12 16 14"/>
              </svg>
            ),
          },
          {
            key: 'RESOLVED' as FilterStatus,
            label: 'Resolved',
            icon: (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                <polyline points="22 4 12 14.01 9 11.01"/>
              </svg>
            ),
          },
          {
            key: 'IGNORED' as FilterStatus,
            label: 'Ignored',
            icon: (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/>
                <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>
              </svg>
            ),
          },
        ].map((tab) => {
          const isActive = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setStatusFilter(tab.key);
                setPage(1);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '8px 14px',
                borderRadius: '6px',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer',
                border: '1px solid',
                borderColor: isActive ? '#1B4FDF' : '#CBD5E1',
                backgroundColor: isActive ? '#1B4FDF' : '#FFFFFF',
                color: isActive ? '#FFFFFF' : '#475569',
                boxShadow: isActive ? '0 1px 3px rgba(27, 79, 223, 0.25)' : 'none',
                transition: 'all 0.15s ease',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center' }}>{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Reports Board */}
      <div className="admin-card">
        {loading ? (
          <div style={{ padding: '40px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} style={{ height: '35px', background: '#e2e8f0', borderRadius: '4px', animation: 'pulse 1.5s infinite' }}></div>
            ))}
          </div>
        ) : reports.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-secondary)' }}>
            No content reports found for the selected filter. Platform trust is healthy!
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Report Date</th>
                  <th>Reporter</th>
                  <th>Reported Employer</th>
                  <th>Flagged Job / Content</th>
                  <th>Report Reason & Details</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Moderation Actions</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((rep) => (
                  <tr key={rep.id}>
                    <td>{new Date(rep.created_at).toLocaleString()}</td>
                    <td>
                      <strong>{rep.reporter_name || 'Anonymous Job Seeker'}</strong> <br />
                      <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{rep.reporter_email || 'No email specified'}</span>
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => handleOpenEmployerDetails(rep)}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          textAlign: 'left',
                          cursor: 'pointer',
                          display: 'block',
                        }}
                        title="Click to view full company and employer details"
                      >
                        <strong style={{ color: '#1B4FDF', textDecoration: 'underline', textUnderlineOffset: '2px', fontSize: '13px' }}>
                          {rep.company_name || rep.job_company || rep.reported_user_name || 'System / Unassigned'}
                        </strong>
                      </button>
                      <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                        {rep.reported_user_email || rep.company_email || 'No email specified'}
                      </span>
                    </td>
                    <td>
                      {rep.job_title ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenJobDetails(rep)}
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: 0,
                              textAlign: 'left',
                              cursor: 'pointer',
                              display: 'block',
                            }}
                            title="Click to view full job specifications"
                          >
                            <strong style={{ color: '#1B4FDF', textDecoration: 'underline', textUnderlineOffset: '2px', fontSize: '13px' }}>
                              {rep.job_title}
                            </strong>
                          </button>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', color: '#475569', marginTop: '2px' }}>
                            <Building2 size={12} color="#64748B" />
                            <button
                              type="button"
                              onClick={() => handleOpenEmployerDetails(rep)}
                              style={{
                                background: 'none',
                                border: 'none',
                                padding: 0,
                                color: '#475569',
                                cursor: 'pointer',
                                textDecoration: 'underline',
                                fontSize: '11.5px',
                              }}
                              title="Click to view employer details"
                            >
                              {rep.company_name || rep.job_company || 'Employer'}
                            </button>
                          </span>
                          <br />
                          <span
                            style={{
                              display: 'inline-block',
                              marginTop: '3px',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              fontSize: '10px',
                              fontWeight: '700',
                              backgroundColor: rep.job_status === 'UNPUBLISHED' ? '#FEF2F2' : '#EFF6FF',
                              color: rep.job_status === 'UNPUBLISHED' ? '#DC2626' : '#1B4FDF',
                            }}
                          >
                            Listing: {rep.job_status || 'ACTIVE'}
                          </span>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenJobDetails(rep)}
                            style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left' }}
                            title="Click to view details"
                          >
                            <span className="status-badge" style={{ background: '#e0e4ff', color: '#1a2eb8', textDecoration: 'underline' }}>
                              {rep.reported_content_type}
                            </span>
                          </button>
                          <br />
                          <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>ID: {rep.reported_content_id}</span>
                        </>
                      )}
                    </td>
                    <td style={{ maxWidth: '300px', wordBreak: 'break-word', fontSize: '12.5px' }}>
                      <span style={{ fontWeight: '600', color: '#B91C1C' }}>
                        {rep.reason}
                      </span>
                    </td>
                    <td>
                      <span className={`status-badge ${rep.status === 'RESOLVED' ? 'status-active' : rep.status === 'IGNORED' ? 'status-inactive' : 'status-pending'}`}>
                        {rep.status}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {rep.status === 'PENDING' ? (
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                          <button
                            className="btn btn-outline"
                            style={{ padding: '5px 9px', fontSize: '11px' }}
                            onClick={() => handleResolveAction(rep.id, 'resolve')}
                          >
                            Resolve
                          </button>
                          <button
                            className="btn btn-outline"
                            style={{ padding: '5px 9px', fontSize: '11px', background: 'var(--success-light)', color: 'var(--success)' }}
                            onClick={() => handleResolveAction(rep.id, 'ignore')}
                          >
                            Ignore
                          </button>
                          {rep.reported_content_type === 'JOB' && (
                            <>
                              <button
                                className="btn"
                                style={{ padding: '5px 9px', fontSize: '11px', background: '#D97706', color: 'white' }}
                                onClick={() => handleResolveAction(rep.id, 'unpublish_content')}
                              >
                                Unpublish Job
                              </button>
                              <button
                                className="btn"
                                style={{ padding: '5px 9px', fontSize: '11px', background: 'var(--danger)', color: 'white' }}
                                onClick={() => handleResolveAction(rep.id, 'delete_content')}
                              >
                                Delete Job
                              </button>
                            </>
                          )}
                          {rep.reported_user_id && (
                            <button
                              className="btn"
                              style={{ padding: '5px 9px', fontSize: '11px', background: '#3b82f6', color: 'white' }}
                              onClick={() => handleResolveAction(rep.id, 'suspend_user')}
                            >
                              Block User
                            </button>
                          )}
                        </div>
                      ) : (
                        <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                          {rep.status === 'RESOLVED' ? 'Resolved' : 'Ignored'} on: {new Date(rep.resolved_at || rep.created_at).toLocaleDateString()}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Pagination Controls */}
            <div className="table-pagination">
              <span>Showing {reports.length} of {total} reports</span>
              <div className="pagination-btn-group">
                <button className="pagination-btn" onClick={() => setPage(p => Math.max(p - 1, 1))} disabled={page === 1}>
                  Previous
                </button>
                <span style={{ display: 'flex', alignItems: 'center', padding: '0 8px' }}>Page {page} of {Math.ceil(total / limit) || 1}</span>
                <button className="pagination-btn" onClick={() => setPage(p => p + 1)} disabled={page >= Math.ceil(total / limit)}>
                  Next
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Flagged Job Full Specifications Modal */}
      {selectedJobReport && (
        <div
          className="drawer-backdrop"
          onClick={() => setSelectedJobReport(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1050,
            padding: '16px',
          }}
        >
          <div
            style={{
              width: '740px',
              maxWidth: '96vw',
              maxHeight: '90vh',
              background: '#FFFFFF',
              borderRadius: '16px',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
              animation: 'fadeIn 0.15s ease-out',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: '18px 24px',
                borderBottom: '1px solid #E2E8F0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: '#F8FAFC',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: '18px', fontWeight: '800', color: '#0F172A', margin: 0 }}>
                    Flagged Job Listing Dossier
                  </h2>
                  <span
                    style={{
                      padding: '3px 8px',
                      borderRadius: '4px',
                      fontSize: '11px',
                      fontWeight: '700',
                      backgroundColor:
                        selectedJobReport.job_status === 'UNPUBLISHED'
                          ? '#FEF2F2'
                          : selectedJobReport.job_status === 'APPROVED'
                          ? '#DCFCE7'
                          : '#EFF6FF',
                      color:
                        selectedJobReport.job_status === 'UNPUBLISHED'
                          ? '#DC2626'
                          : selectedJobReport.job_status === 'APPROVED'
                          ? '#15803D'
                          : '#1B4FDF',
                      border: '1px solid currentColor',
                    }}
                  >
                    Listing: {selectedJobReport.job_status || selectedJobReport.status || 'ACTIVE'}
                  </span>
                </div>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748B' }}>
                  Review full listing specifications, compensation, requirements, and user report details
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedJobReport(null)}
                style={{
                  background: '#EDF2F7',
                  border: 'none',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#64748B',
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Scroll Body */}
            <div style={{ padding: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Primary Header Card */}
              <div
                style={{
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  borderRadius: '12px',
                  padding: '16px',
                  display: 'flex',
                  gap: '16px',
                  alignItems: 'flex-start',
                }}
              >
                <div
                  style={{
                    width: '52px',
                    height: '52px',
                    borderRadius: '10px',
                    background: '#EFF6FF',
                    color: '#1B4FDF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: '800',
                    fontSize: '20px',
                    flexShrink: 0,
                    border: '1px solid #DBEAFE',
                  }}
                >
                  <Briefcase size={26} />
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <h3 style={{ fontSize: '18px', fontWeight: '800', color: '#0F172A', margin: '0 0 4px 0' }}>
                    {selectedJobReport.job_title || 'Job Listing'}
                  </h3>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', fontSize: '13px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedJobReport(null);
                        handleOpenEmployerDetails(selectedJobReport);
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        color: '#1B4FDF',
                        fontWeight: '700',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        textDecoration: 'underline',
                      }}
                      title="Click to view company details"
                    >
                      <Building2 size={14} />
                      {selectedJobReport.job_company || selectedJobReport.company_name || 'Employer'}
                      <ExternalLink size={12} />
                    </button>

                    {selectedJobReport.job_location && (
                      <span style={{ color: '#64748B', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <MapPin size={14} /> {selectedJobReport.job_location}
                      </span>
                    )}

                    {selectedJobReport.job_midc_zone && (
                      <span style={{ color: '#475569', background: '#F1F5F9', padding: '2px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: '600' }}>
                        MIDC: {selectedJobReport.job_midc_zone}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* ID Bar */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: '#F1F5F9',
                  padding: '8px 14px',
                  borderRadius: '8px',
                  fontSize: '12.5px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ color: '#64748B', fontWeight: '600' }}>Job Reference ID:</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: '700', color: '#0F172A' }}>
                    {selectedJobReport.job_id || selectedJobReport.reported_content_id}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(selectedJobReport.job_id || selectedJobReport.reported_content_id)}
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    borderRadius: '4px',
                    padding: '2px 8px',
                    fontSize: '11px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  {copiedId === (selectedJobReport.job_id || selectedJobReport.reported_content_id) ? (
                    <>
                      <Check size={12} color="#16A34A" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy size={12} /> Copy ID
                    </>
                  )}
                </button>
              </div>

              {/* Key Specs Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '10px',
                }}
              >
                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', padding: '10px 14px', borderRadius: '8px' }}>
                  <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600', display: 'block' }}>Salary Range</span>
                  <strong style={{ fontSize: '13.5px', color: '#0F172A' }}>
                    {formatSalaryRange(selectedJobReport.job_salary_min, selectedJobReport.job_salary_max)}
                    {((Number(selectedJobReport.job_salary_min) || 0) > 0 || (Number(selectedJobReport.job_salary_max) || 0) > 0) ? ' / month' : ''}
                  </strong>
                </div>

                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', padding: '10px 14px', borderRadius: '8px' }}>
                  <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600', display: 'block' }}>Job Type & Work Mode</span>
                  <strong style={{ fontSize: '13.5px', color: '#0F172A' }}>
                    {selectedJobReport.job_job_type || 'Full Time'} • {selectedJobReport.job_work_mode || 'On-site'}
                  </strong>
                </div>

                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', padding: '10px 14px', borderRadius: '8px' }}>
                  <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600', display: 'block' }}>Experience Required</span>
                  <strong style={{ fontSize: '13.5px', color: '#0F172A' }}>
                    {selectedJobReport.job_min_experience !== undefined || selectedJobReport.job_max_experience !== undefined
                      ? `${selectedJobReport.job_min_experience || 0} - ${selectedJobReport.job_max_experience || 0} Years`
                      : 'Freshers & Experienced'}
                  </strong>
                </div>

                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', padding: '10px 14px', borderRadius: '8px' }}>
                  <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600', display: 'block' }}>Openings / Vacancies</span>
                  <strong style={{ fontSize: '13.5px', color: '#0F172A' }}>
                    {selectedJobReport.job_openings || 1} Positions
                  </strong>
                </div>

                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', padding: '10px 14px', borderRadius: '8px' }}>
                  <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600', display: 'block' }}>Shift Schedule</span>
                  <strong style={{ fontSize: '13.5px', color: '#0F172A' }}>
                    {selectedJobReport.job_shift_details || 'General Factory Shift'}
                  </strong>
                </div>

                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', padding: '10px 14px', borderRadius: '8px' }}>
                  <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600', display: 'block' }}>Education Qualification</span>
                  <strong style={{ fontSize: '13.5px', color: '#0F172A' }}>
                    {selectedJobReport.job_education_requirement || '10th / 12th / ITI / Diploma'}
                  </strong>
                </div>
              </div>

              {/* Description */}
              <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '16px' }}>
                <h4 style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A', margin: '0 0 8px 0', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                  Job Description
                </h4>
                <p style={{ fontSize: '13px', color: '#334155', lineHeight: '1.6', margin: 0, whiteSpace: 'pre-line' }}>
                  {selectedJobReport.job_description || 'No detailed job description provided by the recruiter.'}
                </p>
              </div>

              {/* Requirements & Responsibilities */}
              {(selectedJobReport.job_requirements || selectedJobReport.job_responsibilities) && (
                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '16px' }}>
                  <h4 style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A', margin: '0 0 8px 0', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                    Requirements & Responsibilities
                  </h4>
                  <p style={{ fontSize: '13px', color: '#334155', lineHeight: '1.6', margin: 0, whiteSpace: 'pre-line' }}>
                    {selectedJobReport.job_requirements || selectedJobReport.job_responsibilities}
                  </p>
                </div>
              )}

              {/* Factory Perks */}
              {selectedJobReport.job_perks && Array.isArray(selectedJobReport.job_perks) && selectedJobReport.job_perks.length > 0 && (
                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '16px' }}>
                  <h4 style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A', margin: '0 0 10px 0', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                    Factory Benefits & Perks
                  </h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {selectedJobReport.job_perks.map((p: string, i: number) => (
                      <span key={i} style={{ background: '#EFF6FF', color: '#1B4FDF', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: '600' }}>
                        ✓ {p}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Report Alert Banner */}
              <div
                style={{
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  borderRadius: '10px',
                  padding: '14px 16px',
                  display: 'flex',
                  gap: '12px',
                  alignItems: 'flex-start',
                }}
              >
                <AlertTriangle size={20} color="#DC2626" style={{ marginTop: '2px', flexShrink: 0 }} />
                <div>
                  <strong style={{ fontSize: '13px', color: '#991B1B', display: 'block' }}>
                    Flagged for Moderation Investigation
                  </strong>
                  <span style={{ fontSize: '12.5px', color: '#B91C1C', display: 'block', marginTop: '2px' }}>
                    Reason: <strong>{selectedJobReport.reason}</strong>
                  </span>
                  <span style={{ fontSize: '11.5px', color: '#7F1D1D', display: 'block', marginTop: '4px' }}>
                    Reported by: {selectedJobReport.reporter_name || 'Anonymous Job Seeker'} ({selectedJobReport.reporter_email || 'No email'}) on {new Date(selectedJobReport.created_at).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Modal Actions Footer */}
            <div
              style={{
                padding: '16px 24px',
                borderTop: '1px solid #E2E8F0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: '#F8FAFC',
              }}
            >
              <div style={{ display: 'flex', gap: '8px' }}>
                {selectedJobReport.status === 'PENDING' && (
                  <>
                    <button
                      className="btn"
                      style={{ padding: '6px 12px', fontSize: '12px', background: '#D97706', color: 'white' }}
                      onClick={() => {
                        const rId = selectedJobReport.id;
                        setSelectedJobReport(null);
                        handleResolveAction(rId, 'unpublish_content');
                      }}
                    >
                      Unpublish Job
                    </button>
                    <button
                      className="btn"
                      style={{ padding: '6px 12px', fontSize: '12px', background: 'var(--danger)', color: 'white' }}
                      onClick={() => {
                        const rId = selectedJobReport.id;
                        setSelectedJobReport(null);
                        handleResolveAction(rId, 'delete_content');
                      }}
                    >
                      Delete Job
                    </button>
                  </>
                )}
              </div>

              <button
                type="button"
                className="btn btn-outline"
                style={{ padding: '6px 16px', fontSize: '13px' }}
                onClick={() => setSelectedJobReport(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reported Employer / Company Dossier Modal */}
      {selectedEmployerReport && (
        <div
          className="drawer-backdrop"
          onClick={() => setSelectedEmployerReport(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1050,
            padding: '16px',
          }}
        >
          <div
            style={{
              width: '720px',
              maxWidth: '96vw',
              maxHeight: '90vh',
              background: '#FFFFFF',
              borderRadius: '16px',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
              animation: 'fadeIn 0.15s ease-out',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: '18px 24px',
                borderBottom: '1px solid #E2E8F0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: '#F8FAFC',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: '18px', fontWeight: '800', color: '#0F172A', margin: 0 }}>
                    Reported Employer & Company Dossier
                  </h2>
                  <span
                    style={{
                      padding: '3px 8px',
                      borderRadius: '4px',
                      fontSize: '11px',
                      fontWeight: '700',
                      backgroundColor:
                        selectedEmployerReport.reported_user_status === 'BLOCKED' ? '#FEF2F2' : '#DCFCE7',
                      color:
                        selectedEmployerReport.reported_user_status === 'BLOCKED' ? '#DC2626' : '#15803D',
                      border: '1px solid currentColor',
                    }}
                  >
                    Account: {selectedEmployerReport.reported_user_status || 'ACTIVE'}
                  </span>
                </div>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748B' }}>
                  Audit corporate credentials, recruiter identity, verification status, and contact records
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedEmployerReport(null)}
                style={{
                  background: '#EDF2F7',
                  border: 'none',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#64748B',
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Scroll Body */}
            <div style={{ padding: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Primary Header Card */}
              <div
                style={{
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  borderRadius: '12px',
                  padding: '16px',
                  display: 'flex',
                  gap: '16px',
                  alignItems: 'flex-start',
                }}
              >
                <div
                  style={{
                    width: '56px',
                    height: '56px',
                    borderRadius: '12px',
                    background: '#1B4FDF',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: '800',
                    fontSize: '22px',
                    flexShrink: 0,
                  }}
                >
                  <Building2 size={28} />
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: '19px', fontWeight: '800', color: '#0F172A', margin: 0 }}>
                      {selectedEmployerReport.company_name || selectedEmployerReport.job_company || selectedEmployerReport.reported_user_name || 'Employer'}
                    </h3>
                    {selectedEmployerReport.company_verified ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: '#16A34A', fontSize: '12px', fontWeight: '700' }}>
                        <ShieldCheck size={14} /> Verified Company
                      </span>
                    ) : (
                      <span style={{ color: '#64748B', fontSize: '11.5px', background: '#F1F5F9', padding: '2px 6px', borderRadius: '4px' }}>
                        Standard Account
                      </span>
                    )}
                  </div>

                  <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#475569' }}>
                    Recruiter / User: <strong>{selectedEmployerReport.reported_user_name || 'System / Unassigned'}</strong>
                  </p>
                </div>
              </div>

              {/* Contact Information Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '10px',
                }}
              >
                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', padding: '10px 14px', borderRadius: '8px' }}>
                  <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Mail size={12} /> Contact Email
                  </span>
                  <strong style={{ fontSize: '13px', color: '#0F172A', wordBreak: 'break-all' }}>
                    {selectedEmployerReport.company_email || selectedEmployerReport.reported_user_email || 'Not specified'}
                  </strong>
                </div>

                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', padding: '10px 14px', borderRadius: '8px' }}>
                  <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Phone size={12} /> Contact Phone
                  </span>
                  <strong style={{ fontSize: '13.5px', color: '#0F172A' }}>
                    {selectedEmployerReport.company_phone || selectedEmployerReport.reported_user_phone || 'Not specified'}
                  </strong>
                </div>

                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', padding: '10px 14px', borderRadius: '8px' }}>
                  <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Globe size={12} /> Official Website
                  </span>
                  {selectedEmployerReport.company_website ? (
                    <a
                      href={selectedEmployerReport.company_website.startsWith('http') ? selectedEmployerReport.company_website : `https://${selectedEmployerReport.company_website}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ fontSize: '13px', color: '#1B4FDF', fontWeight: '700', textDecoration: 'underline' }}
                    >
                      {selectedEmployerReport.company_website}
                    </a>
                  ) : (
                    <span style={{ fontSize: '13px', color: '#94A3B8' }}>No website listed</span>
                  )}
                </div>

                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', padding: '10px 14px', borderRadius: '8px' }}>
                  <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <MapPin size={12} /> MIDC / Industrial Zone
                  </span>
                  <strong style={{ fontSize: '13.5px', color: '#0F172A' }}>
                    {selectedEmployerReport.company_midc_zone || selectedEmployerReport.job_midc_zone || 'MIDC Industrial Area'}
                  </strong>
                </div>

                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', padding: '10px 14px', borderRadius: '8px' }}>
                  <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Users size={12} /> Company Workforce Size
                  </span>
                  <strong style={{ fontSize: '13.5px', color: '#0F172A' }}>
                    {selectedEmployerReport.company_size || '50 - 250 Employees'}
                  </strong>
                </div>

                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', padding: '10px 14px', borderRadius: '8px' }}>
                  <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={12} /> Account Created
                  </span>
                  <strong style={{ fontSize: '13.5px', color: '#0F172A' }}>
                    {selectedEmployerReport.reported_user_created_at
                      ? new Date(selectedEmployerReport.reported_user_created_at).toLocaleDateString()
                      : 'Registered Recruiter'}
                  </strong>
                </div>
              </div>

              {/* Physical Address */}
              <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '16px' }}>
                <h4 style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A', margin: '0 0 6px 0', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                  Registered Factory / Office Address
                </h4>
                <p style={{ fontSize: '13px', color: '#334155', lineHeight: '1.5', margin: 0 }}>
                  {selectedEmployerReport.company_address ||
                    `${selectedEmployerReport.company_city || 'MIDC Phase II'}, ${selectedEmployerReport.company_state || 'Maharashtra'}, India`}
                </p>
              </div>

              {/* Company Description */}
              {selectedEmployerReport.company_description && (
                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '16px' }}>
                  <h4 style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A', margin: '0 0 6px 0', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                    Corporate Overview
                  </h4>
                  <p style={{ fontSize: '13px', color: '#334155', lineHeight: '1.6', margin: 0 }}>
                    {selectedEmployerReport.company_description}
                  </p>
                </div>
              )}

              {/* Incident / Report Detail */}
              <div
                style={{
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  borderRadius: '10px',
                  padding: '14px 16px',
                  display: 'flex',
                  gap: '12px',
                  alignItems: 'flex-start',
                }}
              >
                <AlertTriangle size={20} color="#DC2626" style={{ marginTop: '2px', flexShrink: 0 }} />
                <div>
                  <strong style={{ fontSize: '13px', color: '#991B1B', display: 'block' }}>
                    Incident Flagged by Candidate
                  </strong>
                  <span style={{ fontSize: '12.5px', color: '#B91C1C', display: 'block', marginTop: '2px' }}>
                    Report Reason: <strong>{selectedEmployerReport.reason}</strong>
                  </span>
                  <span style={{ fontSize: '11.5px', color: '#7F1D1D', display: 'block', marginTop: '4px' }}>
                    Reported on: {new Date(selectedEmployerReport.created_at).toLocaleString()} by {selectedEmployerReport.reporter_name || 'Anonymous Job Seeker'}
                  </span>
                </div>
              </div>
            </div>

            {/* Modal Actions Footer */}
            <div
              style={{
                padding: '16px 24px',
                borderTop: '1px solid #E2E8F0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: '#F8FAFC',
              }}
            >
              <div style={{ display: 'flex', gap: '8px' }}>
                {selectedEmployerReport.status === 'PENDING' && selectedEmployerReport.reported_user_id && (
                  <button
                    className="btn"
                    style={{ padding: '6px 14px', fontSize: '12px', background: '#3B82F6', color: 'white' }}
                    onClick={() => {
                      const rId = selectedEmployerReport.id;
                      setSelectedEmployerReport(null);
                      handleResolveAction(rId, 'suspend_user');
                    }}
                  >
                    Block Employer
                  </button>
                )}
              </div>

              <button
                type="button"
                className="btn btn-outline"
                style={{ padding: '6px 16px', fontSize: '13px' }}
                onClick={() => setSelectedEmployerReport(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REPORT ACTION CONFIRMATION MODAL */}
      <AdminConfirmationModal
        isOpen={confirmModal.isOpen}
        title={
          confirmModal.action === 'resolve'
            ? 'Resolve Report'
            : confirmModal.action === 'unpublish_content'
            ? 'Unpublish Flagged Job Listing'
            : confirmModal.action === 'delete_content'
            ? 'Delete Reported Job'
            : confirmModal.action === 'suspend_user'
            ? 'Suspend Employer Account'
            : 'Ignore Report'
        }
        message={
          confirmModal.action === 'resolve'
            ? 'Mark this report as reviewed and resolved without applying an enforcement action?'
            : confirmModal.action === 'unpublish_content'
            ? 'This will immediately unpublish this job listing from the mobile application and search indexes while keeping records for audit.'
            : confirmModal.action === 'delete_content'
            ? 'This will permanently delete the flagged job listing from the platform database. This action cannot be undone.'
            : confirmModal.action === 'suspend_user'
            ? "This will block the reported user's account, revoke their active sessions, and prevent further access to the platform."
            : 'This report will be marked as ignored and removed from the active queue. No disciplinary action will be taken.'
        }
        confirmText={
          confirmModal.action === 'resolve'
            ? 'Resolve Report'
            : confirmModal.action === 'unpublish_content'
            ? 'Unpublish Listing'
            : confirmModal.action === 'delete_content'
            ? 'Delete Job'
            : confirmModal.action === 'suspend_user'
            ? 'Block Account'
            : 'Ignore Report'
        }
        cancelText="Cancel"
        variant={confirmModal.action === 'resolve' ? 'success' : confirmModal.action === 'ignore' ? 'warning' : confirmModal.action === 'unpublish_content' ? 'warning' : 'danger'}
        loading={isResolvingReport}
        onConfirm={handleConfirmResolve}
        onCancel={() => {
          if (!isResolvingReport) setConfirmModal({ isOpen: false, reportId: '', action: null });
        }}
      />
    </>
  );
};
export default ReportsPage;
