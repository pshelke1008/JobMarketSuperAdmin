import React, { useEffect, useState, useMemo } from 'react';
import { AdminApiService } from '../services/adminApi';
import { useToast } from '../../../hooks/useToast';
import { formatNumber, formatDate, formatSalaryRange } from '../../../utils/helpers';
import { CompanyDefaultLogo } from '../../../components/company/CompanyDefaultLogo';
import { AdminConfirmationModal } from '../components/AdminConfirmationModal';
import {
  Eye,
  CheckCircle2,
  XCircle,
  MapPin,
  Briefcase,
  Clock,
  Users,
  IndianRupee,
  Zap,
  Building2,
  UserCheck,
  Mail,
  Phone,
  FileText,
  Layers,
  GraduationCap,
  Home,
  Utensils,
  Bus,
  Calendar,
  ListChecks,
  X,
  Sparkles,
  Building,
  ShieldCheck,
  AlertCircle,
  Search,
  Filter,
  ArrowUpDown,
  RotateCcw,
  Copy,
  Check,
  Hash
} from 'lucide-react';

export const JobApprovalPage: React.FC = () => {
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedJob, setSelectedJob] = useState<any>(null);
  const [copiedJobId, setCopiedJobId] = useState<string | null>(null);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);

  const handleCopyJobId = (id: string) => {
    if (!id) return;
    navigator.clipboard.writeText(id);
    setCopiedJobId(id);
    showToast('Job ID copied to clipboard! 📋', 'success');
    setTimeout(() => setCopiedJobId(null), 2500);
  };
  const [rejectReason, setRejectReason] = useState('');
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [jobToApprove, setJobToApprove] = useState<any>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Approval Queue Mode Switcher State
  const [queueEnabled, setQueueEnabled] = useState(true);
  const [toggleModalOpen, setToggleModalOpen] = useState(false);
  const [pendingToggleValue, setPendingToggleValue] = useState(true);
  const [toggleUpdating, setToggleUpdating] = useState(false);

  // Queue Real-time Stats State
  const [queueStats, setQueueStats] = useState<{
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    today: number;
  }>({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    today: 0
  });
  const [statsLoading, setStatsLoading] = useState(false);

  // Search, Filters & Sorting State
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [industryFilter, setIndustryFilter] = useState('ALL');
  const [jobTypeFilter, setJobTypeFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('ALL');
  const [employerFilter, setEmployerFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('LATEST'); // 'LATEST' | 'OLDEST' | 'SALARY_HIGH_LOW' | 'SALARY_LOW_HIGH'

  const { showToast } = useToast();

  const getWaitingHours = (dateStr: string | null | undefined): string => {
    if (!dateStr) return '0 hrs';
    const dateMs = new Date(dateStr).getTime();
    if (isNaN(dateMs)) return '0 hrs';
    const diffMs = Math.max(0, Date.now() - dateMs);
    const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
    if (totalHours < 1) {
      const minutes = Math.max(1, Math.floor(diffMs / (1000 * 60)));
      return `< 1 hr (${minutes}m)`;
    }
    if (totalHours >= 24) {
      const days = Math.floor(totalHours / 24);
      const remHours = totalHours % 24;
      return `${totalHours} hrs (${days}d ${remHours}h)`;
    }
    return `${totalHours} hrs`;
  };

  const fetchQueueStats = async () => {
    try {
      setStatsLoading(true);
      const res = await AdminApiService.getJobStats();
      if (res) {
        setQueueStats({
          total: Number(res.total || 0),
          pending: Number(res.pending || 0),
          approved: Number(res.approved || 0),
          rejected: Number(res.rejected || 0),
          today: Number(res.today || 0)
        });
      }
    } catch (err) {
      console.warn('Failed to fetch queue stats', err);
    } finally {
      setStatsLoading(false);
    }
  };

  const fetchPendingJobs = async () => {
    try {
      setLoading(true);
      const res = await AdminApiService.getPendingJobs({ status: 'ALL', limit: 200 });
      const jobList = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
      setJobs(jobList);
    } catch (err: any) {
      showToast(err.message || 'Failed to fetch jobs', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await AdminApiService.getSettings();
      if (res) {
        setQueueEnabled(res.job_approval_toggle !== 'false' && res.job_approval_required !== 'false');
      }
    } catch (err) {
      console.warn('Could not fetch settings in JobApprovalPage', err);
    }
  };

  // Unique filter option extractors
  const uniqueIndustries = useMemo(() => {
    const set = new Set<string>();
    jobs.forEach(j => {
      if (j.industry) set.add(j.industry);
      if (j.trade) set.add(j.trade);
    });
    return Array.from(set).filter(Boolean).sort();
  }, [jobs]);

  const uniqueEmployers = useMemo(() => {
    const map = new Map<string, string>();
    jobs.forEach(j => {
      const name = j.employer_name || (j.company && j.company !== 'na' ? j.company : '');
      if (name) map.set(name, name);
    });
    return Array.from(map.values()).sort();
  }, [jobs]);

  const handleClearFilters = () => {
    setSearchTerm('');
    setStatusFilter('ALL');
    setIndustryFilter('ALL');
    setJobTypeFilter('ALL');
    setDateFilter('ALL');
    setEmployerFilter('ALL');
    setSortBy('LATEST');
  };

  const isFiltered = searchTerm.trim() !== '' ||
    statusFilter !== 'ALL' ||
    industryFilter !== 'ALL' ||
    jobTypeFilter !== 'ALL' ||
    dateFilter !== 'ALL' ||
    employerFilter !== 'ALL' ||
    sortBy !== 'LATEST';

  const filteredAndSortedJobs = useMemo(() => {
    return jobs.filter(job => {
      // 1. Search Query
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchesTitle = job.title?.toLowerCase().includes(q);
        const matchesCompany = job.company?.toLowerCase().includes(q);
        const matchesEmployer = job.employer_name?.toLowerCase().includes(q);
        const matchesEmail = job.employer_email?.toLowerCase().includes(q);
        const matchesLoc = job.location?.toLowerCase().includes(q) || job.midc_zone?.toLowerCase().includes(q);
        const matchesTrade = job.trade?.toLowerCase().includes(q) || job.industry?.toLowerCase().includes(q);
        if (!matchesTitle && !matchesCompany && !matchesEmployer && !matchesEmail && !matchesLoc && !matchesTrade) {
          return false;
        }
      }

      // 2. Status Filter
      if (statusFilter !== 'ALL') {
        const st = (job.status || '').toUpperCase();
        if (statusFilter === 'RESUBMITTED') {
          if (!job.reject_reason && !job.rejectReason) return false;
        } else if (statusFilter === 'PENDING_REVIEW') {
          if (!['PENDING_REVIEW', 'PENDING', 'PENDING_APPROVAL', 'IN_REVIEW', 'UNDER_APPROVAL', 'DRAFT'].includes(st)) return false;
        } else if (statusFilter === 'APPROVED') {
          if (!['APPROVED', 'ACTIVE'].includes(st)) return false;
        } else if (statusFilter === 'REJECTED') {
          if (!['REJECTED', 'CLOSED'].includes(st)) return false;
        }
      }

      // 3. Industry / Trade Filter
      if (industryFilter !== 'ALL') {
        if (job.industry !== industryFilter && job.trade !== industryFilter) return false;
      }

      // 4. Job Type Filter
      if (jobTypeFilter !== 'ALL') {
        if ((job.job_type || '').toLowerCase() !== jobTypeFilter.toLowerCase()) return false;
      }

      // 5. Date Filter
      if (dateFilter !== 'ALL') {
        const jobDateMs = new Date(job.posted_at || job.created_at || (job as any).postedAt).getTime();
        const now = Date.now();
        if (dateFilter === 'TODAY') {
          const todayStart = new Date().setHours(0, 0, 0, 0);
          if (jobDateMs < todayStart) return false;
        } else if (dateFilter === 'LAST_7_DAYS') {
          if (now - jobDateMs > 7 * 24 * 60 * 60 * 1000) return false;
        } else if (dateFilter === 'LAST_30_DAYS') {
          if (now - jobDateMs > 30 * 24 * 60 * 60 * 1000) return false;
        }
      }

      // 6. Employer Filter
      if (employerFilter !== 'ALL') {
        const empName = job.employer_name || job.company;
        if (empName !== employerFilter) return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === 'SALARY_HIGH_LOW') {
        const salA = Number(a.salary_max) || Number(a.salary_min) || 0;
        const salB = Number(b.salary_max) || Number(b.salary_min) || 0;
        return salB - salA;
      }
      if (sortBy === 'SALARY_LOW_HIGH') {
        const salA = Number(a.salary_min) || Number(a.salary_max) || 0;
        const salB = Number(b.salary_min) || Number(b.salary_max) || 0;
        return salA - salB;
      }
      if (sortBy === 'OLDEST') {
        const dateA = new Date(a.posted_at || a.created_at || (a as any).postedAt).getTime() || 0;
        const dateB = new Date(b.posted_at || b.created_at || (b as any).postedAt).getTime() || 0;
        return dateA - dateB;
      }
      // Default: 'LATEST'
      const dateA = new Date(a.posted_at || a.created_at || (a as any).postedAt).getTime() || 0;
      const dateB = new Date(b.posted_at || b.created_at || (b as any).postedAt).getTime() || 0;
      return dateB - dateA;
    });
  }, [jobs, searchTerm, statusFilter, industryFilter, jobTypeFilter, dateFilter, employerFilter, sortBy]);

  // Derived real-time queue stats
  const liveStats = useMemo(() => {
    const pendingCount = jobs.filter(j => {
      const s = (j.status || '').toUpperCase();
      return ['PENDING_REVIEW', 'PENDING', 'PENDING_APPROVAL', 'IN_REVIEW', 'UNDER_APPROVAL', 'DRAFT'].includes(s);
    }).length;
    const approvedCount = jobs.filter(j => {
      const s = (j.status || '').toUpperCase();
      return ['APPROVED', 'ACTIVE'].includes(s);
    }).length;
    const rejectedCount = jobs.filter(j => {
      const s = (j.status || '').toUpperCase();
      return ['REJECTED', 'CLOSED'].includes(s);
    }).length;
    const todayStart = new Date().setHours(0, 0, 0, 0);
    const todayCount = jobs.filter(j => {
      const ms = new Date(j.posted_at || j.created_at || (j as any).postedAt).getTime();
      return ms >= todayStart;
    }).length;

    return {
      pending: queueStats.pending !== undefined && queueStats.total > 0 ? queueStats.pending : pendingCount,
      approved: queueStats.approved !== undefined && queueStats.total > 0 ? queueStats.approved : approvedCount,
      rejected: queueStats.rejected !== undefined && queueStats.total > 0 ? queueStats.rejected : rejectedCount,
      today: queueStats.today !== undefined && queueStats.total > 0 ? queueStats.today : todayCount,
      total: queueStats.total || jobs.length
    };
  }, [jobs, queueStats]);

  useEffect(() => {
    fetchPendingJobs();
    fetchQueueStats();
    fetchSettings();
  }, []);

  const handleOpenDetails = async (jobId: string) => {
    try {
      const details = await AdminApiService.getJob(jobId);
      setSelectedJob(details);
      setDetailsModalOpen(true);
    } catch (err: any) {
      showToast('Failed to fetch job details', 'error');
    }
  };

  const handleApproveClick = (job: any) => {
    setJobToApprove(job);
    setApproveModalOpen(true);
  };

  const confirmApprove = async () => {
    if (!jobToApprove?.id) return;
    setActionLoading(true);
    try {
      await AdminApiService.approveJob(jobToApprove.id);
      showToast(`"${jobToApprove.title}" approved and published live!`, 'success');
      setApproveModalOpen(false);
      setDetailsModalOpen(false);
      setJobToApprove(null);
      fetchPendingJobs();
      fetchQueueStats();
    } catch (err: any) {
      showToast(err.message || 'Failed to approve job', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectClick = () => {
    setRejectReason('');
    setRejectModalOpen(true);
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectReason.trim()) {
      showToast('Please enter a reason for rejection', 'warning');
      return;
    }

    setActionLoading(true);
    try {
      await AdminApiService.rejectJob(selectedJob.id, rejectReason);
      showToast('Job listing rejected. Employer will be notified.', 'info');
      setRejectModalOpen(false);
      setDetailsModalOpen(false);
      fetchPendingJobs();
      fetchQueueStats();
    } catch (err: any) {
      showToast(err.message || 'Failed to reject job', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleClick = (targetVal: boolean) => {
    if (targetVal === queueEnabled) return;
    setPendingToggleValue(targetVal);
    setToggleModalOpen(true);
  };

  const confirmToggleQueue = async () => {
    setToggleUpdating(true);
    try {
      const newToggleStr = pendingToggleValue ? 'true' : 'false';
      await AdminApiService.updateSettings({
        job_approval_toggle: newToggleStr
      });
      setQueueEnabled(pendingToggleValue);
      setToggleModalOpen(false);
      window.dispatchEvent(new CustomEvent('settings-updated', { detail: { job_approval_toggle: newToggleStr } }));

      if (pendingToggleValue) {
        showToast('Job Posting Approval Queue is now ENABLED. All new postings will require admin review.', 'success');
      } else {
        showToast('Approval Queue is now DISABLED. New employer job posts will publish directly LIVE!', 'warning');
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to update approval queue setting', 'error');
    } finally {
      setToggleUpdating(false);
    }
  };

  return (
    <div>
      {/* Page Header & Approval Queue Policy Switcher (Single Unified Row) */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: '24px', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
              Job Approvals Queue
            </h1>
            <span
              style={{
                fontSize: '11px',
                fontWeight: '800',
                letterSpacing: '0.4px',
                padding: '3px 9px',
                borderRadius: '6px',
                backgroundColor: queueEnabled ? '#DCFCE7' : '#FEE2E2',
                color: queueEnabled ? '#15803D' : '#DC2626',
                border: queueEnabled ? '1px solid #86EFAC' : '1px solid #FECACA',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              <span
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  backgroundColor: queueEnabled ? '#16A34A' : '#DC2626'
                }}
              />
              {queueEnabled ? 'QUEUE: ACTIVE' : 'QUEUE: BYPASS (DIRECT LIVE)'}
            </span>
            <span style={{ fontSize: '12px', color: '#64748B', fontWeight: '600' }}>
              ({liveStats.pending} pending review)
            </span>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '12.5px', margin: '4px 0 0 0' }}>
            Review and approve new job postings from factories and employers
          </p>
        </div>

        {/* Action Toggle Switch */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              backgroundColor: '#FFFFFF',
              padding: '3px',
              borderRadius: '8px',
              border: '1.5px solid #CBD5E1',
              boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
              gap: '3px'
            }}
          >
            <button
              type="button"
              onClick={() => handleToggleClick(true)}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: queueEnabled ? '#1B4FDF' : 'transparent',
                color: queueEnabled ? '#FFFFFF' : '#64748B',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              <ShieldCheck size={13} /> Queue ON (Review)
            </button>
            <button
              type="button"
              onClick={() => handleToggleClick(false)}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: !queueEnabled ? '#D97706' : 'transparent',
                color: !queueEnabled ? '#FFFFFF' : '#64748B',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              <Zap size={13} /> Queue OFF (Direct Live)
            </button>
          </div>
          <span style={{ fontSize: '10.5px', color: '#94A3B8', fontWeight: '500' }}>
            Click button to toggle approval policy
          </span>
        </div>
      </div>

      {/* Queue Stats Cards: Pending, Approved, Rejected, Today */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '12px',
          marginBottom: '20px'
        }}
      >
        {/* 1. Pending Review */}
        <div
          onClick={() => setStatusFilter(prev => prev === 'PENDING_REVIEW' ? 'ALL' : 'PENDING_REVIEW')}
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: 0,
            border: statusFilter === 'PENDING_REVIEW' ? '2px solid #1B4FDF' : '1px solid #E2E8F0',
            borderLeft: statusFilter === 'PENDING_REVIEW' ? '4px solid #1B4FDF' : '4px solid #F59E0B',
            padding: '14px 16px',
            cursor: 'pointer',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            transition: 'all 0.15s ease',
            position: 'relative',
            userSelect: 'none'
          }}
          title="Click to filter by Pending Review"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#64748B' }}>
              Pending Review
            </span>
            <div
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '6px',
                backgroundColor: '#FEF3C7',
                color: '#D97706',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Clock size={15} />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '26px', fontWeight: '800', color: '#0F172A', lineHeight: 1 }}>
              {formatNumber(liveStats.pending)}
            </span>
            <span
              style={{
                fontSize: '11px',
                fontWeight: '700',
                color: liveStats.pending > 0 ? '#D97706' : '#15803D',
                backgroundColor: liveStats.pending > 0 ? '#FEF3C7' : '#DCFCE7',
                padding: '2px 8px',
                borderRadius: '4px'
              }}
            >
              {liveStats.pending > 0 ? 'Requires Action' : 'All Clear'}
            </span>
          </div>
          {statusFilter === 'PENDING_REVIEW' && (
            <div style={{ marginTop: '8px', fontSize: '10.5px', fontWeight: '700', color: '#1B4FDF', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#1B4FDF' }} /> Active Filter (click to clear)
            </div>
          )}
        </div>

        {/* 2. Approved / Live */}
        <div
          onClick={() => setStatusFilter(prev => prev === 'APPROVED' ? 'ALL' : 'APPROVED')}
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: 0,
            border: statusFilter === 'APPROVED' ? '2px solid #1B4FDF' : '1px solid #E2E8F0',
            borderLeft: statusFilter === 'APPROVED' ? '4px solid #1B4FDF' : '4px solid #16A34A',
            padding: '14px 16px',
            cursor: 'pointer',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            transition: 'all 0.15s ease',
            position: 'relative',
            userSelect: 'none'
          }}
          title="Click to filter by Approved Listings"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#64748B' }}>
              Approved / Live
            </span>
            <div
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '6px',
                backgroundColor: '#DCFCE7',
                color: '#16A34A',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <CheckCircle2 size={15} />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '26px', fontWeight: '800', color: '#0F172A', lineHeight: 1 }}>
              {formatNumber(liveStats.approved)}
            </span>
            <span
              style={{
                fontSize: '11px',
                fontWeight: '700',
                color: '#15803D',
                backgroundColor: '#DCFCE7',
                padding: '2px 8px',
                borderRadius: '4px'
              }}
            >
              Live Listings
            </span>
          </div>
          {statusFilter === 'APPROVED' && (
            <div style={{ marginTop: '8px', fontSize: '10.5px', fontWeight: '700', color: '#1B4FDF', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#1B4FDF' }} /> Active Filter (click to clear)
            </div>
          )}
        </div>

        {/* 3. Rejected */}
        <div
          onClick={() => setStatusFilter(prev => prev === 'REJECTED' ? 'ALL' : 'REJECTED')}
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: 0,
            border: statusFilter === 'REJECTED' ? '2px solid #1B4FDF' : '1px solid #E2E8F0',
            borderLeft: statusFilter === 'REJECTED' ? '4px solid #1B4FDF' : '4px solid #DC2626',
            padding: '14px 16px',
            cursor: 'pointer',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            transition: 'all 0.15s ease',
            position: 'relative',
            userSelect: 'none'
          }}
          title="Click to filter by Rejected Listings"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#64748B' }}>
              Rejected
            </span>
            <div
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '6px',
                backgroundColor: '#FEE2E2',
                color: '#DC2626',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <XCircle size={15} />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '26px', fontWeight: '800', color: '#0F172A', lineHeight: 1 }}>
              {formatNumber(liveStats.rejected)}
            </span>
            <span
              style={{
                fontSize: '11px',
                fontWeight: '700',
                color: '#B91C1C',
                backgroundColor: '#FEE2E2',
                padding: '2px 8px',
                borderRadius: '4px'
              }}
            >
              Needs Revision
            </span>
          </div>
          {statusFilter === 'REJECTED' && (
            <div style={{ marginTop: '8px', fontSize: '10.5px', fontWeight: '700', color: '#1B4FDF', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#1B4FDF' }} /> Active Filter (click to clear)
            </div>
          )}
        </div>

        {/* 4. Submitted Today */}
        <div
          onClick={() => setDateFilter(prev => prev === 'TODAY' ? 'ALL' : 'TODAY')}
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: 0,
            border: dateFilter === 'TODAY' ? '2px solid #1B4FDF' : '1px solid #E2E8F0',
            borderLeft: dateFilter === 'TODAY' ? '4px solid #1B4FDF' : '4px solid #0284C7',
            padding: '14px 16px',
            cursor: 'pointer',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            transition: 'all 0.15s ease',
            position: 'relative',
            userSelect: 'none'
          }}
          title="Click to filter by jobs posted Today"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#64748B' }}>
              Submitted Today
            </span>
            <div
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '6px',
                backgroundColor: '#E0F2FE',
                color: '#0284C7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Calendar size={15} />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '26px', fontWeight: '800', color: '#0F172A', lineHeight: 1 }}>
              {formatNumber(liveStats.today)}
            </span>
            <span
              style={{
                fontSize: '11px',
                fontWeight: '700',
                color: '#0369A1',
                backgroundColor: '#E0F2FE',
                padding: '2px 8px',
                borderRadius: '4px'
              }}
            >
              Past 24 Hours
            </span>
          </div>
          {dateFilter === 'TODAY' && (
            <div style={{ marginTop: '8px', fontSize: '10.5px', fontWeight: '700', color: '#1B4FDF', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#1B4FDF' }} /> Active Filter (click to clear)
            </div>
          )}
        </div>
      </div>

      {/* Search, Filters & Sorting Toolbar */}
      {!loading && jobs.length > 0 && (
        <div className="admin-card" style={{ marginBottom: '20px', padding: '16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            
            {/* Top Row: Search Input & Quick Controls */}
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
              {/* Search Input */}
              <div style={{ position: 'relative', flex: '1 1 280px', minWidth: '240px' }}>
                <Search
                  size={15}
                  style={{
                    position: 'absolute',
                    left: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-secondary)'
                  }}
                />
                <input
                  type="text"
                  placeholder="Search by job title, company, employer, location..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 36px 9px 36px',
                    borderRadius: '6px',
                    border: '1px solid var(--border)',
                    backgroundColor: 'var(--background)',
                    color: 'var(--text-primary)',
                    fontSize: '13px',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    style={{
                      position: 'absolute',
                      right: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                      padding: '2px',
                      display: 'flex',
                      alignItems: 'center'
                    }}
                    title="Clear search"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Sort Dropdown */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '0 0 auto' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <ArrowUpDown size={13} style={{ color: 'var(--primary)' }} />
                  Sort:
                </span>
                <select
                  className="filter-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  style={{ padding: '8px 12px', fontSize: '13px', fontWeight: '600', minWidth: '175px' }}
                >
                  <option value="LATEST">Latest First (Newest)</option>
                  <option value="OLDEST">Oldest First (Waiting Longest)</option>
                  <option value="SALARY_HIGH_LOW">Salary: High to Low</option>
                  <option value="SALARY_LOW_HIGH">Salary: Low to High</option>
                </select>
              </div>

              {/* Reset Filters Button */}
              {isFiltered && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={handleClearFilters}
                  style={{
                    padding: '8px 12px',
                    fontSize: '12.5px',
                    fontWeight: '600',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px'
                  }}
                  title="Reset all filters"
                >
                  <RotateCcw size={13} />
                  Reset Filters
                </button>
              )}
            </div>

            {/* Bottom Row: Filter Dropdowns */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
              gap: '10px',
              paddingTop: '10px',
              borderTop: '1px solid var(--border)'
            }}>
              {/* 1. Status Filter */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', letterSpacing: '0.4px' }}>
                  Status
                </label>
                <select
                  className="filter-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', fontSize: '12.5px' }}
                >
                  <option value="ALL">All Statuses</option>
                  <option value="PENDING_REVIEW">Pending Review</option>
                  <option value="RESUBMITTED">Resubmitted Corrections</option>
                  <option value="APPROVED">Approved / Live</option>
                  <option value="REJECTED">Rejected</option>
                </select>
              </div>

              {/* 2. Industry / Trade Filter */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', letterSpacing: '0.4px' }}>
                  Industry / Trade
                </label>
                <select
                  className="filter-select"
                  value={industryFilter}
                  onChange={(e) => setIndustryFilter(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', fontSize: '12.5px' }}
                >
                  <option value="ALL">All Industries</option>
                  {uniqueIndustries.map((ind) => (
                    <option key={ind} value={ind}>{ind}</option>
                  ))}
                </select>
              </div>

              {/* 3. Job Type Filter */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', letterSpacing: '0.4px' }}>
                  Job Type
                </label>
                <select
                  className="filter-select"
                  value={jobTypeFilter}
                  onChange={(e) => setJobTypeFilter(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', fontSize: '12.5px' }}
                >
                  <option value="ALL">All Job Types</option>
                  <option value="full-time">Full-time</option>
                  <option value="part-time">Part-time</option>
                  <option value="contract">Contract</option>
                  <option value="internship">Internship</option>
                  <option value="daily wage">Daily Wage</option>
                </select>
              </div>

              {/* 4. Date Filter */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', letterSpacing: '0.4px' }}>
                  Date Posted
                </label>
                <select
                  className="filter-select"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', fontSize: '12.5px' }}
                >
                  <option value="ALL">All Time</option>
                  <option value="TODAY">Submitted Today</option>
                  <option value="LAST_7_DAYS">Last 7 Days</option>
                  <option value="LAST_30_DAYS">Last 30 Days</option>
                </select>
              </div>

              {/* 5. Employer Filter */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', letterSpacing: '0.4px' }}>
                  Employer
                </label>
                <select
                  className="filter-select"
                  value={employerFilter}
                  onChange={(e) => setEmployerFilter(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', fontSize: '12.5px' }}
                >
                  <option value="ALL">All Employers</option>
                  {uniqueEmployers.map((emp) => (
                    <option key={emp} value={emp}>{emp}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Active Filter Indicators & Results Count */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', paddingTop: '4px', fontSize: '12px', color: 'var(--text-secondary)' }}>
              <div>
                Showing <strong style={{ color: 'var(--text-primary)' }}>{filteredAndSortedJobs.length}</strong> of <strong style={{ color: 'var(--text-primary)' }}>{jobs.length}</strong> postings
                {isFiltered && <span style={{ marginLeft: '6px', color: 'var(--primary)', fontWeight: '600' }}>(Filtered)</span>}
              </div>

              {isFiltered && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  {searchTerm && (
                    <span style={{ background: '#EFF6FF', color: '#1D4ED8', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      "{searchTerm}"
                      <X size={11} style={{ cursor: 'pointer' }} onClick={() => setSearchTerm('')} />
                    </span>
                  )}
                  {statusFilter !== 'ALL' && (
                    <span style={{ background: '#EFF6FF', color: '#1D4ED8', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      Status: {statusFilter}
                      <X size={11} style={{ cursor: 'pointer' }} onClick={() => setStatusFilter('ALL')} />
                    </span>
                  )}
                  {industryFilter !== 'ALL' && (
                    <span style={{ background: '#EFF6FF', color: '#1D4ED8', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      {industryFilter}
                      <X size={11} style={{ cursor: 'pointer' }} onClick={() => setIndustryFilter('ALL')} />
                    </span>
                  )}
                  {jobTypeFilter !== 'ALL' && (
                    <span style={{ background: '#EFF6FF', color: '#1D4ED8', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      {jobTypeFilter}
                      <X size={11} style={{ cursor: 'pointer' }} onClick={() => setJobTypeFilter('ALL')} />
                    </span>
                  )}
                  {dateFilter !== 'ALL' && (
                    <span style={{ background: '#EFF6FF', color: '#1D4ED8', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      Date: {dateFilter}
                      <X size={11} style={{ cursor: 'pointer' }} onClick={() => setDateFilter('ALL')} />
                    </span>
                  )}
                  {employerFilter !== 'ALL' && (
                    <span style={{ background: '#EFF6FF', color: '#1D4ED8', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      Employer: {employerFilter}
                      <X size={11} style={{ cursor: 'pointer' }} onClick={() => setEmployerFilter('ALL')} />
                    </span>
                  )}
                </div>
              )}
            </div>

          </div>
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} style={{ height: '180px', background: '#e2e8f0', borderRadius: '8px', animation: 'pulse 1.5s infinite' }}></div>
          ))}
        </div>
      ) : jobs.length === 0 ? (
        <div className="admin-card" style={{ padding: '60px 24px', textAlign: 'center' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>🎉</div>
          <h3 style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-primary)' }}>Queue is empty!</h3>
          <p style={{ color: 'var(--text-secondary)', marginTop: '4px' }}>All newly posted jobs have been reviewed.</p>
        </div>
      ) : filteredAndSortedJobs.length === 0 ? (
        <div className="admin-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
          <div style={{ fontSize: '36px', marginBottom: '12px' }}>🔍</div>
          <h3 style={{ fontSize: '17px', fontWeight: '700', color: 'var(--text-primary)' }}>No postings match the filters</h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginTop: '4px', marginBottom: '16px' }}>
            No job approvals match your selected search query or filters.
          </p>
          <button type="button" className="btn btn-outline" style={{ fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }} onClick={handleClearFilters}>
            <RotateCcw size={14} /> Clear All Filters
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {filteredAndSortedJobs.map((job) => (
            <div className="admin-card" key={job.id} style={{ margin: 0, padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
                <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start', flex: 1, minWidth: '280px' }}>
                  {/* Company Logo */}
                  <CompanyDefaultLogo 
                    logoUrl={job.company_logo || job.companyLogo} 
                    companyName={job.company} 
                    size={48} 
                    borderRadius="10px"
                  />

                  <div style={{ flex: 1, minWidth: 0 }}>
                    {/* Status & Waiting Duration Badges */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                      {(() => {
                        const st = (job.status || 'PENDING_REVIEW').toUpperCase();
                        const isAppr = ['APPROVED', 'ACTIVE'].includes(st);
                        const isRej = ['REJECTED', 'CLOSED'].includes(st);
                        if (isAppr) {
                          return (
                            <span className="status-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#DCFCE7', color: '#15803D', border: '1px solid #86EFAC', fontWeight: '700' }}>
                              <CheckCircle2 size={12} /> APPROVED / LIVE
                            </span>
                          );
                        }
                        if (isRej) {
                          return (
                            <span className="status-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#FEE2E2', color: '#DC2626', border: '1px solid #FECACA', fontWeight: '700' }}>
                              <XCircle size={12} /> REJECTED
                            </span>
                          );
                        }
                        return (
                          <span className="status-badge status-pending" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Clock size={12} /> PENDING REVIEW
                          </span>
                        );
                      })()}
                      
                      {/* Waiting for approval duration */}
                      {['PENDING_REVIEW', 'PENDING', 'PENDING_APPROVAL', 'IN_REVIEW', 'UNDER_APPROVAL', 'DRAFT'].includes((job.status || '').toUpperCase()) && (
                        <span style={{
                          padding: '3px 9px',
                          borderRadius: '6px',
                          background: '#FEF3C7',
                          color: '#92400E',
                          border: '1px solid #FCD34D',
                          fontSize: '11.5px',
                          fontWeight: '700',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}>
                          <Clock size={12} style={{ color: '#D97706' }} />
                          Waiting for approval: {getWaitingHours(job.posted_at || job.created_at || (job as any).postedAt)}
                        </span>
                      )}

                      {(job.reject_reason || job.rejectReason) && (
                        <span style={{ padding: '3px 8px', borderRadius: '6px', background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', fontSize: '11px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          ⚡ Resubmitted after correction
                        </span>
                      )}
                    </div>

                    <h3 style={{ fontSize: '18px', fontWeight: '800', color: 'var(--text-primary)', margin: '0 0 4px 0' }}>{job.title}</h3>

                    {/* Employer Name (Submitted by) & Company Subline */}
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginTop: '6px', fontSize: '13px' }}>
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        backgroundColor: '#EFF6FF',
                        color: '#1D4ED8',
                        border: '1px solid #BFDBFE',
                        fontWeight: '700',
                        fontSize: '12px'
                      }}>
                        <UserCheck size={13} style={{ color: '#2563eb' }} />
                        Submitted by: {job.employer_name || (job.company && job.company !== 'na' ? job.company : 'Employer')}
                      </span>

                      {job.company && job.company !== 'na' && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--text-secondary)', fontWeight: '600' }}>
                          <Building2 size={13} style={{ color: '#64748B' }} />
                          Company: <strong style={{ color: 'var(--text-primary)' }}>{job.company}</strong>
                        </span>
                      )}

                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--text-secondary)' }}>
                        <MapPin size={13} style={{ color: '#2563eb' }} />
                        {job.location} ({job.midc_zone || 'General'})
                      </span>

                      {job.employer_email && (
                        <span style={{ color: '#64748B', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Mail size={12} /> {job.employer_email}
                        </span>
                      )}
                      {job.employer_phone && (
                        <span style={{ color: '#64748B', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Phone size={12} /> {job.employer_phone}
                        </span>
                      )}
                    </div>

                    {(job.reject_reason || job.rejectReason) && (
                      <div style={{ fontSize: '12px', background: '#fffbe5', border: '1px solid #fde68a', color: '#92400e', padding: '6px 10px', borderRadius: '6px', marginTop: '8px', fontWeight: '600' }}>
                        ⚠️ <strong>Previous Admin Note:</strong> "{job.reject_reason || job.rejectReason}"
                      </div>
                    )}

                    {/* Key Attributes Row */}
                    <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginTop: '12px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <IndianRupee size={14} style={{ color: '#2563eb' }} />
                        <strong>Salary:</strong>&nbsp;{formatSalaryRange(job.salary_min, job.salary_max)}{((Number(job.salary_min) || 0) > 0 || (Number(job.salary_max) || 0) > 0) ? ' / month' : ''}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <GraduationCap size={14} style={{ color: '#2563eb' }} />
                        <strong>Exp:</strong>&nbsp;{((job as any).experience_required === false || (job.min_experience === 0 && (job.max_experience === 0 || !job.max_experience))) ? 'Fresher' : `${job.min_experience} - ${job.max_experience} Yrs`}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Users size={14} style={{ color: '#2563eb' }} />
                        <strong>Vacancies:</strong>&nbsp;{job.openings} openings
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Clock size={14} style={{ color: '#D97706' }} />
                        <strong>Waiting:</strong>&nbsp;<span style={{ color: '#B45309', fontWeight: '700' }}>{getWaitingHours(job.posted_at || job.created_at || (job as any).postedAt)}</span>
                        <span style={{ color: '#94A3B8', fontSize: '11.5px', marginLeft: '3px' }}>({formatDate(job.posted_at || job.postedAt)})</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', justifyContent: 'center', minWidth: '150px' }}>
                  <button className="btn btn-outline" style={{ padding: '8px 16px', fontSize: '13px', width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontWeight: '700' }} onClick={() => handleOpenDetails(job.id)}>
                    <Eye size={14} /> View Details
                  </button>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    {['APPROVED', 'ACTIVE'].includes((job.status || '').toUpperCase()) ? (
                      <button className="btn" disabled style={{ padding: '8px 12px', fontSize: '13px', flex: 1, background: '#DCFCE7', color: '#15803D', border: '1px solid #86EFAC', cursor: 'default', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px', fontWeight: '700' }}>
                        <CheckCircle2 size={14} /> Approved
                      </button>
                    ) : (
                      <button className="btn btn-primary" style={{ padding: '8px 12px', fontSize: '13px', flex: 1, background: 'var(--success)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }} onClick={() => handleApproveClick(job)}>
                        <CheckCircle2 size={14} /> Approve
                      </button>
                    )}
                    {['REJECTED', 'CLOSED'].includes((job.status || '').toUpperCase()) ? (
                      <button className="btn" disabled style={{ padding: '8px 12px', fontSize: '13px', flex: 1, background: '#FEE2E2', color: '#DC2626', border: '1px solid #FECACA', cursor: 'default', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px', fontWeight: '700' }}>
                        <XCircle size={14} /> Rejected
                      </button>
                    ) : (
                      <button className="btn" style={{ padding: '8px 12px', fontSize: '13px', flex: 1, background: 'var(--danger)', color: 'white', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }} onClick={() => { setSelectedJob(job); handleRejectClick(); }}>
                        <XCircle size={14} /> Reject
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Details Modal */}
      {detailsModalOpen && selectedJob && (
        <div className="drawer-backdrop" onClick={() => setDetailsModalOpen(false)}>
          <div className="admin-drawer" style={{ width: '620px', maxWidth: '95vw', background: '#ffffff', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }} onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="drawer-header" style={{ padding: '20px 24px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <h2 className="drawer-title" style={{ fontSize: '18px', fontWeight: '800', color: '#0f172a', margin: 0 }}>Review Job Posting</h2>
                  <span style={{ fontSize: '11.5px', fontWeight: '700', fontFamily: 'monospace', background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', padding: '2px 8px', borderRadius: '5px' }}>
                    ID: {selectedJob.id}
                  </span>
                </div>
                <p style={{ margin: '2px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>Verify posting details before publishing to live website</p>
              </div>
              <button className="drawer-close-btn" style={{ background: '#f1f5f9', border: 'none', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', fontSize: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }} onClick={() => setDetailsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            
            <div className="drawer-body" style={{ padding: '24px', maxHeight: '72vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Job Title & Recruiter Header Card */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px', display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                <CompanyDefaultLogo 
                  logoUrl={selectedJob.company_logo || selectedJob.companyLogo} 
                  companyName={selectedJob.company !== 'na' ? selectedJob.company : selectedJob.title} 
                  size={52} 
                  borderRadius="10px"
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                    <h3 style={{ fontSize: '19px', fontWeight: '800', color: '#0f172a', margin: 0, lineHeight: 1.3 }}>{selectedJob.title}</h3>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#ffffff', border: '1px solid #cbd5e1', padding: '3px 8px', borderRadius: '6px', fontSize: '12px' }}>
                      <span style={{ color: '#64748b', fontWeight: '700', fontSize: '10.5px', letterSpacing: '0.4px', textTransform: 'uppercase' }}>Job ID:</span>
                      <span style={{ fontFamily: 'monospace', fontWeight: '700', color: '#0f172a', userSelect: 'all' }}>{selectedJob.id}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyJobId(selectedJob.id)}
                        style={{ background: 'none', border: 'none', padding: '2px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', color: copiedJobId === selectedJob.id ? '#16a34a' : '#2563eb' }}
                        title="Copy Job ID"
                      >
                        {copiedJobId === selectedJob.id ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                    </div>
                  </div>
                  <div style={{ fontSize: '13px', color: '#475569', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    {selectedJob.company && selectedJob.company !== 'na' && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Building2 size={15} style={{ color: '#2563eb', flexShrink: 0 }} />
                        <span><strong>Company:</strong> {selectedJob.company}</span>
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <UserCheck size={15} style={{ color: '#475569', flexShrink: 0 }} />
                      <span><strong>Employer:</strong> {selectedJob.employer_name || 'Direct Recruiter'}</span>
                      {selectedJob.employer_email && (
                        <span style={{ color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '4px', marginLeft: '6px' }}>
                          <Mail size={13} /> {selectedJob.employer_email}
                        </span>
                      )}
                      {selectedJob.employer_phone && (
                        <span style={{ color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '4px', marginLeft: '6px' }}>
                          <Phone size={13} /> {selectedJob.employer_phone}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Job Metadata Grid */}
              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px' }}>
                <div style={{ fontSize: '11px', fontWeight: '800', letterSpacing: '0.5px', textTransform: 'uppercase', color: '#64748b', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Sparkles size={14} style={{ color: '#2563eb' }} />
                  Job Metadata
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 16px', fontSize: '13.5px' }}>
                  {/* Job ID Row */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', gridColumn: 'span 2', background: '#f8fafc', padding: '10px 14px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Hash size={15} style={{ color: '#2563eb' }} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <div>
                        <span style={{ color: '#64748b', display: 'block', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase' }}>Unique Job ID</span>
                        <strong style={{ color: '#0f172a', fontFamily: 'monospace', fontSize: '13px', userSelect: 'all', wordBreak: 'break-all' }}>{selectedJob.id}</strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyJobId(selectedJob.id)}
                        style={{
                          background: copiedJobId === selectedJob.id ? '#dcfce7' : '#ffffff',
                          border: copiedJobId === selectedJob.id ? '1px solid #86efac' : '1px solid #cbd5e1',
                          borderRadius: '6px',
                          padding: '4px 10px',
                          fontSize: '12px',
                          fontWeight: '600',
                          color: copiedJobId === selectedJob.id ? '#15803d' : '#2563eb',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}
                        title="Copy Job ID to clipboard"
                      >
                        {copiedJobId === selectedJob.id ? <Check size={13} /> : <Copy size={13} />}
                        <span>{copiedJobId === selectedJob.id ? 'Copied' : 'Copy ID'}</span>
                      </button>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <MapPin size={15} style={{ color: '#2563eb' }} />
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '11px' }}>MIDC Zone / Location</span>
                      <strong style={{ color: '#0f172a' }}>{selectedJob.midc_zone || selectedJob.location || 'General'}</strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Layers size={15} style={{ color: '#2563eb' }} />
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '11px' }}>Trade / Role</span>
                      <strong style={{ color: '#0f172a' }}>{selectedJob.trade || selectedJob.category || 'Standard'}</strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Clock size={15} style={{ color: '#2563eb' }} />
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '11px' }}>Job Type</span>
                      <strong style={{ color: '#0f172a' }}>{selectedJob.job_type || 'Full-time'}</strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Home size={15} style={{ color: '#2563eb' }} />
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '11px' }}>Work Mode</span>
                      <strong style={{ color: '#0f172a' }}>{selectedJob.work_mode || 'On-site'}</strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <UserCheck size={15} style={{ color: '#2563eb' }} />
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '11px' }}>Gender Preference</span>
                      <strong style={{ color: '#0f172a' }}>{selectedJob.gender || 'Any'}</strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Users size={15} style={{ color: '#2563eb' }} />
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '11px' }}>Vacancies</span>
                      <strong style={{ color: '#0f172a' }}>{selectedJob.openings} openings</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Salary & Perks Highlight Card */}
              <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '12px', padding: '16px' }}>
                <div style={{ fontSize: '11px', fontWeight: '800', letterSpacing: '0.5px', textTransform: 'uppercase', color: '#1e40af', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <IndianRupee size={15} style={{ color: '#2563eb' }} />
                  Salary & Perks
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', fontWeight: '800', color: '#1e3a8a', marginBottom: '12px' }}>
                  <IndianRupee size={20} style={{ color: '#2563eb' }} />
                  <span>{formatSalaryRange(selectedJob.salary_min, selectedJob.salary_max)}{((Number(selectedJob.salary_min) || 0) > 0 || (Number(selectedJob.salary_max) || 0) > 0) ? ' per month' : ''}</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', fontSize: '12.5px' }}>
                  <span style={{ padding: '6px 12px', borderRadius: '8px', background: selectedJob.overtime ? '#dbeafe' : '#f1f5f9', color: selectedJob.overtime ? '#1d4ed8' : '#64748b', border: selectedJob.overtime ? '1px solid #bfdbfe' : '1px solid #e2e8f0', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Zap size={14} style={{ color: selectedJob.overtime ? '#2563eb' : '#94a3b8' }} /> Overtime: {selectedJob.overtime ? 'Yes' : 'No'}
                  </span>
                  <span style={{ padding: '6px 12px', borderRadius: '8px', background: selectedJob.accommodation ? '#dbeafe' : '#f1f5f9', color: selectedJob.accommodation ? '#1d4ed8' : '#64748b', border: selectedJob.accommodation ? '1px solid #bfdbfe' : '1px solid #e2e8f0', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Home size={14} style={{ color: selectedJob.accommodation ? '#2563eb' : '#94a3b8' }} /> Accommodation: {selectedJob.accommodation ? 'Provided' : 'No'}
                  </span>
                  <span style={{ padding: '6px 12px', borderRadius: '8px', background: selectedJob.canteen ? '#dbeafe' : '#f1f5f9', color: selectedJob.canteen ? '#1d4ed8' : '#64748b', border: selectedJob.canteen ? '1px solid #bfdbfe' : '1px solid #e2e8f0', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Utensils size={14} style={{ color: selectedJob.canteen ? '#2563eb' : '#94a3b8' }} /> Canteen: {selectedJob.canteen ? 'Available' : 'No'}
                  </span>
                  <span style={{ padding: '6px 12px', borderRadius: '8px', background: selectedJob.bus_facility ? '#dbeafe' : '#f1f5f9', color: selectedJob.bus_facility ? '#1d4ed8' : '#64748b', border: selectedJob.bus_facility ? '1px solid #bfdbfe' : '1px solid #e2e8f0', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Bus size={14} style={{ color: selectedJob.bus_facility ? '#2563eb' : '#94a3b8' }} /> Bus Service: {selectedJob.bus_facility ? 'Provided' : 'No'}
                  </span>
                </div>
              </div>

              {/* Job Description */}
              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px' }}>
                <div style={{ fontSize: '11px', fontWeight: '800', letterSpacing: '0.5px', textTransform: 'uppercase', color: '#64748b', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <FileText size={15} style={{ color: '#2563eb' }} />
                  Job Description
                </div>
                <p style={{ fontSize: '13.5px', lineHeight: '1.6', color: '#334155', margin: 0, whiteSpace: 'pre-line' }}>{selectedJob.description}</p>
              </div>

              {/* Requirements */}
              {selectedJob.requirements && selectedJob.requirements.length > 0 && (
                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px' }}>
                  <div style={{ fontSize: '11px', fontWeight: '800', letterSpacing: '0.5px', textTransform: 'uppercase', color: '#64748b', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <ListChecks size={15} style={{ color: '#2563eb' }} />
                    Requirements
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '13.5px', color: '#334155', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {selectedJob.requirements.map((req: string, i: number) => <li key={i}>{req}</li>)}
                  </ul>
                </div>
              )}
            </div>

            {/* Actions Footer */}
            <div style={{ padding: '16px 24px', background: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', gap: '12px' }}>
              <button 
                onClick={() => handleApproveClick(selectedJob)} 
                disabled={actionLoading}
                style={{ flex: 1, padding: '12px', borderRadius: '8px', background: '#2563eb', color: '#ffffff', border: 'none', fontWeight: '700', fontSize: '14px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)' }}
              >
                <CheckCircle2 size={16} /> Approve & Publish Listing
              </button>
              <button 
                onClick={handleRejectClick} 
                style={{ padding: '12px 20px', borderRadius: '8px', background: '#fef2f2', color: '#dc2626', border: '1px solid #fca5a5', fontWeight: '700', fontSize: '14px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <XCircle size={16} /> Reject Listing
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Approval Confirmation Modal */}
      {approveModalOpen && jobToApprove && (
        <div className="drawer-backdrop" style={{ zIndex: 1000 }} onClick={() => setApproveModalOpen(false)}>
          <div className="admin-card" style={{ width: '460px', maxWidth: '95vw', margin: '100px auto', padding: '24px', zIndex: 1001, borderRadius: '16px', border: '1px solid #bbf7d0', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', marginBottom: '16px' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <CheckCircle2 size={22} />
              </div>
              <div style={{ flex: 1 }}>
                <h3 style={{ fontSize: '18px', fontWeight: '800', margin: '0 0 4px 0', color: '#0f172a' }}>
                  Approve & Publish Job?
                </h3>
                <p style={{ margin: 0, fontSize: '13px', color: '#64748b', lineHeight: '18px' }}>
                  This will publish the job live on the marketplace immediately for all job seekers.
                </p>
              </div>
              <button onClick={() => setApproveModalOpen(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}>
                <X size={18} />
              </button>
            </div>

            {/* Job Summary Preview Box */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '14px', marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
                <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: '#0f172a' }}>{jobToApprove.title}</h4>
                <span style={{ fontSize: '11px', fontFamily: 'monospace', fontWeight: '700', background: '#eff6ff', color: '#1d4ed8', padding: '2px 6px', borderRadius: '4px' }}>
                  ID: {jobToApprove.id}
                </span>
              </div>
              <div style={{ fontSize: '12.5px', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div><strong>Company:</strong> {jobToApprove.company || '—'}</div>
                <div><strong>Location:</strong> {jobToApprove.location} ({jobToApprove.midc_zone || 'General'})</div>
                <div><strong>Salary:</strong> {formatSalaryRange(jobToApprove.salary_min, jobToApprove.salary_max)}{((Number(jobToApprove.salary_min) || 0) > 0 || (Number(jobToApprove.salary_max) || 0) > 0) ? ' / month' : ''}</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button 
                type="button" 
                className="btn btn-outline" 
                onClick={() => setApproveModalOpen(false)} 
                style={{ padding: '9px 16px', borderRadius: '6px', fontSize: '13px', fontWeight: '600' }}
              >
                Cancel
              </button>
              <button 
                type="button" 
                onClick={confirmApprove} 
                disabled={actionLoading}
                style={{ background: '#16a34a', color: '#ffffff', border: 'none', padding: '9px 18px', borderRadius: '6px', fontSize: '13px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <CheckCircle2 size={16} /> {actionLoading ? 'Publishing...' : 'Yes, Approve & Publish'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectModalOpen && (
        <div className="drawer-backdrop" style={{ zIndex: 1000 }} onClick={() => setRejectModalOpen(false)}>
          <div className="admin-card" style={{ width: '560px', maxWidth: '95vw', margin: '80px auto', padding: '28px', zIndex: 1001, borderRadius: '16px', border: '1px solid #fecaca', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', marginBottom: '18px' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '50%', backgroundColor: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <XCircle size={24} />
              </div>
              <div style={{ flex: 1 }}>
                <h3 style={{ fontSize: '20px', fontWeight: '800', margin: '0 0 4px 0', color: '#0f172a' }}>
                  Reject Job Posting?
                </h3>
                <p style={{ margin: 0, fontSize: '13.5px', color: '#64748b', lineHeight: '20px' }}>
                  The employer will be notified of this rejection so they can correct and resubmit.
                </p>
              </div>
              <button onClick={() => setRejectModalOpen(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}>
                <X size={20} />
              </button>
            </div>

            {selectedJob && (
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '14px 16px', marginBottom: '18px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
                  <strong style={{ fontSize: '15px', color: '#0f172a' }}>{selectedJob.title}</strong>
                  <span style={{ fontSize: '11px', fontFamily: 'monospace', fontWeight: '700', background: '#fee2e2', color: '#b91c1c', padding: '2px 6px', borderRadius: '4px' }}>
                    ID: {selectedJob.id}
                  </span>
                </div>
                <div style={{ fontSize: '13px', color: '#64748b' }}>{selectedJob.company} • {selectedJob.location}</div>
              </div>
            )}

            <form onSubmit={handleRejectSubmit}>
              <div className="form-group" style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <label className="form-label" style={{ fontWeight: '700', fontSize: '13.5px', color: '#1e293b', margin: 0 }}>
                    Reason for Rejection <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>Employer feedback note</span>
                </div>

                {/* Quick Selection Chips */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                  {[
                    'Below statutory minimum wage',
                    'Incomplete or unclear job description',
                    'Invalid recruiter contact details',
                    'Duplicate job posting'
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setRejectReason(preset)}
                      style={{
                        padding: '4px 10px',
                        fontSize: '11.5px',
                        fontWeight: '600',
                        borderRadius: '6px',
                        border: rejectReason === preset ? '1px solid #dc2626' : '1px solid #e2e8f0',
                        background: rejectReason === preset ? '#fef2f2' : '#f8fafc',
                        color: rejectReason === preset ? '#b91c1c' : '#475569',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      + {preset}
                    </button>
                  ))}
                </div>

                <textarea 
                  className="form-input" 
                  style={{ 
                    height: '140px', 
                    padding: '14px', 
                    width: '100%', 
                    borderRadius: '10px', 
                    border: '1.5px solid #cbd5e1', 
                    fontSize: '14px',
                    lineHeight: '1.5',
                    color: '#0f172a',
                    resize: 'vertical',
                    boxSizing: 'border-box'
                  }} 
                  placeholder="Specify why the job is rejected (e.g. invalid contact information, low wages, spam details)..." 
                  value={rejectReason} 
                  onChange={(e) => setRejectReason(e.target.value)} 
                  required 
                />
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', paddingTop: '4px' }}>
                <button 
                  type="button" 
                  className="btn btn-outline" 
                  onClick={() => setRejectModalOpen(false)} 
                  style={{ padding: '10px 20px', borderRadius: '8px', fontSize: '13.5px', fontWeight: '600' }}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn" 
                  style={{ background: '#dc2626', color: '#ffffff', border: 'none', padding: '10px 22px', borderRadius: '8px', fontSize: '13.5px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px' }} 
                  disabled={actionLoading}
                >
                  <XCircle size={16} /> {actionLoading ? 'Submitting...' : 'Submit Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toggle Confirmation Modal */}
      <AdminConfirmationModal
        isOpen={toggleModalOpen}
        title={pendingToggleValue ? 'Enable Job Approval Queue?' : 'Disable Job Approval Queue (Direct Live)?'}
        variant={pendingToggleValue ? 'primary' : 'warning'}
        confirmText={pendingToggleValue ? 'Yes, Enable Approval Queue' : 'Yes, Turn Off Queue (Direct Live)'}
        cancelText="Cancel"
        loading={toggleUpdating}
        onCancel={() => !toggleUpdating && setToggleModalOpen(false)}
        onConfirm={confirmToggleQueue}
        message={
          pendingToggleValue ? (
            <div>
              <p style={{ margin: '0 0 10px 0' }}>
                Enabling the <strong>Job Approval Queue</strong> ensures that all new employer postings and updates are held in review.
              </p>
              <p style={{ margin: 0 }}>
                Jobs will <strong>only become visible to candidates</strong> once an administrator evaluates and approves them here.
              </p>
            </div>
          ) : (
            <div>
              <p style={{ margin: '0 0 10px 0', color: '#B45309', fontWeight: '600' }}>
                ⚠️ <strong>Warning:</strong> You are switching to Direct Live Publishing mode!
              </p>
              <p style={{ margin: '0 0 10px 0' }}>
                Employer job postings will <strong>immediately become live on the candidate app</strong> upon submission without waiting for admin approval.
              </p>
              <p style={{ margin: 0, fontSize: '12.5px', color: '#64748B' }}>
                You can turn the approval queue back ON at any time.
              </p>
            </div>
          )
        }
      />
    </div>
  );
};
export default JobApprovalPage;
