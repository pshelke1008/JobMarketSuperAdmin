import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdminApiService } from '../services/adminApi';
import { useToast } from '../../../hooks/useToast';
import { LineChartWithNumbers } from '../components/LineChartWithNumbers';
import { ErrorBoundary } from '../../../components/common/ErrorBoundary';

export const AdminDashboardPage: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>(() => new Date().toLocaleTimeString());
  const [userGrowthRange, setUserGrowthRange] = useState<'14d' | '30d' | 'monthly'>('14d');
  const [jobTrendsRange, setJobTrendsRange] = useState<'14d' | '30d' | 'monthly'>('14d');
  const [pendingReportsCount, setPendingReportsCount] = useState<number>(0);
  const { showToast } = useToast();
  const navigate = useNavigate();

  const fetchDashboard = useCallback(async (isSilent = false) => {
    if (isSilent) setRefreshing(true);
    try {
      const [result, reportsRes] = await Promise.all([
        AdminApiService.getDashboard(),
        AdminApiService.getReports({ status: 'PENDING', limit: 1 }).catch(() => null)
      ]);
      setData(result);
      if (reportsRes && typeof reportsRes.total === 'number') {
        setPendingReportsCount(reportsRes.total);
      }
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err: any) {
      if (!isSilent) {
        showToast(err.message || 'Failed to load dashboard data', 'error');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchDashboard(false);

    // Real-time polling every 15 seconds to ensure live database metrics
    const pollInterval = setInterval(() => {
      fetchDashboard(true);
    }, 15000);

    return () => clearInterval(pollInterval);
  }, [fetchDashboard]);

  // Formatter for numbers
  const formatNum = (num: any) => {
    const val = Number(num);
    return new Intl.NumberFormat('en-IN').format(isNaN(val) ? 0 : val);
  };

  const stats = data?.stats || {};
  const charts = data?.charts || {};

  // Accurate real-time User Type Distribution calculation
  const distJs = charts?.userDistribution?.find((u: any) => u.key === 'job_seekers');
  const distEmp = charts?.userDistribution?.find((u: any) => u.key === 'employers');
  const distAdm = charts?.userDistribution?.find((u: any) => u.key === 'admins');

  const workersCount = distJs?.count ?? stats.total_workers ?? 0;
  const employersCount = distEmp?.count ?? stats.total_employers ?? 0;
  const adminsCount = distAdm?.count ?? stats.total_admins ?? 0;
  const totalUsers = stats.total_users || (workersCount + employersCount + adminsCount) || 0;

  const calcPct = (count: number) => {
    if (!totalUsers || totalUsers <= 0) return 0;
    return Number(((count / totalUsers) * 100).toFixed(1));
  };

  const workersPct = distJs?.percentage ?? calcPct(workersCount);
  const employersPct = distEmp?.percentage ?? calcPct(employersCount);
  const adminsPct = distAdm?.percentage ?? calcPct(adminsCount);

  // User Growth Chart Data (Hook: always called on every render)
  const uGrowthData = useMemo(() => {
    try {
      if (userGrowthRange === 'monthly' && Array.isArray(charts?.userGrowthMonthly) && charts.userGrowthMonthly.length > 0) {
        return {
          categories: charts.userGrowthMonthly.map((d: any) => String(d?.label || '')),
          data: charts.userGrowthMonthly.map((d: any) => Number(d?.count) || 0)
        };
      }
      if (userGrowthRange === '30d' && Array.isArray(charts?.userGrowth30d) && charts.userGrowth30d.length > 0) {
        return {
          categories: charts.userGrowth30d.map((d: any) => String(d?.label || '')),
          data: charts.userGrowth30d.map((d: any) => Number(d?.count) || 0)
        };
      }
      if (Array.isArray(charts?.userGrowth14d) && charts.userGrowth14d.length > 0) {
        return {
          categories: charts.userGrowth14d.map((d: any) => String(d?.label || '')),
          data: charts.userGrowth14d.map((d: any) => Number(d?.count) || 0)
        };
      }
      if (Array.isArray(charts?.dailyRegistrations) && charts.dailyRegistrations.length > 0) {
        return {
          categories: charts.dailyRegistrations.map((d: any) => {
            try {
              const dt = new Date(d?.date);
              return isNaN(dt.getTime()) ? 'Day' : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
            } catch {
              return 'Day';
            }
          }),
          data: charts.dailyRegistrations.map((d: any) => Number(d?.count) || 0)
        };
      }
    } catch (e) {
      console.warn('Error formatting user growth data:', e);
    }
    return { categories: ['No Data'], data: [0] };
  }, [charts, userGrowthRange]);

  // Job Posted vs Job Filled Chart Data (Hook: always called on every render)
  const jTrendsData = useMemo(() => {
    try {
      if (jobTrendsRange === 'monthly' && Array.isArray(charts?.jobTrendsMonthly) && charts.jobTrendsMonthly.length > 0) {
        return {
          categories: charts.jobTrendsMonthly.map((d: any) => String(d?.label || '')),
          posted: charts.jobTrendsMonthly.map((d: any) => Number(d?.posted) || 0),
          filled: charts.jobTrendsMonthly.map((d: any) => Number(d?.filled) || 0)
        };
      }
      if (jobTrendsRange === '30d' && Array.isArray(charts?.jobTrends30d) && charts.jobTrends30d.length > 0) {
        return {
          categories: charts.jobTrends30d.map((d: any) => String(d?.label || '')),
          posted: charts.jobTrends30d.map((d: any) => Number(d?.posted) || 0),
          filled: charts.jobTrends30d.map((d: any) => Number(d?.filled) || 0)
        };
      }
      if (Array.isArray(charts?.jobTrends14d) && charts.jobTrends14d.length > 0) {
        return {
          categories: charts.jobTrends14d.map((d: any) => String(d?.label || '')),
          posted: charts.jobTrends14d.map((d: any) => Number(d?.posted) || 0),
          filled: charts.jobTrends14d.map((d: any) => Number(d?.filled) || 0)
        };
      }
      if (Array.isArray(charts?.dailyJobs) && charts.dailyJobs.length > 0) {
        return {
          categories: charts.dailyJobs.map((d: any) => {
            try {
              const dt = new Date(d?.date);
              return isNaN(dt.getTime()) ? 'Day' : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
            } catch {
              return 'Day';
            }
          }),
          posted: charts.dailyJobs.map((d: any) => Number(d?.count) || 0),
          filled: charts.dailyJobs.map(() => 0)
        };
      }
    } catch (e) {
      console.warn('Error formatting job trends data:', e);
    }
    return { categories: ['No Data'], posted: [0], filled: [0] };
  }, [charts, jobTrendsRange]);

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '360px', gap: '16px' }}>
        <div style={{
          width: '44px',
          height: '44px',
          border: '4px solid var(--border)',
          borderTop: '4px solid var(--primary)',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite'
        }}></div>
        <p style={{ color: 'var(--text-secondary)', fontSize: '14px', fontWeight: '600' }}>Fetching real-time database metrics...</p>
        <style>{`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    );
  }

  const widgetConfig = [
    { label: 'Total Users', value: stats.total_users, increase: `${stats.total_users > 0 ? 'Live' : '0'}`, color: 'var(--primary)', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg> },
    { label: 'Job Seekers (Candidates)', value: stats.total_workers, increase: `${workersPct}% of total`, color: '#0EA5E9', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg> },
    { label: 'Employers', value: stats.total_employers, increase: `${employersPct}% of total`, color: '#8B5CF6', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="2" width="16" height="20" rx="2" ry="2" /><line x1="9" y1="22" x2="9" y2="16" /><line x1="15" y1="22" x2="15" y2="16" /><line x1="9" y1="16" x2="15" y2="16" /><path d="M8 6h2v2H8V6zm4 0h2v2h-2V6zm4 0h2v2h-2V6zM8 10h2v2H8v-2zm4 0h2v2h-2v-2zm4 0h2v2h-2v-2z" /></svg> },
    { label: 'Admins', value: stats.total_admins, increase: `${adminsPct}% of total`, color: '#64748B', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg> },
    { label: 'Active Jobs', value: stats.approved_jobs, increase: `${stats.total_jobs > 0 ? Math.round((stats.approved_jobs / (stats.total_jobs || 1)) * 100) : 0}% active`, color: 'var(--success)', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /></svg> },
    { label: 'Pending Jobs', value: stats.pending_jobs, increase: stats.pending_jobs > 0 ? 'Requires Action' : 'All Reviewed', color: 'var(--warning)', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg> },
    { label: 'Job Reports / Scams', value: pendingReportsCount, increase: pendingReportsCount > 0 ? `${pendingReportsCount} Needs Action` : 'All Reviewed', color: pendingReportsCount > 0 ? '#EF4444' : '#10B981', link: '/admin/reports', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><line x1="4" y1="22" x2="4" y2="15" /></svg> },
    { label: 'Rejected Jobs', value: stats.rejected_jobs, increase: `${stats.total_jobs > 0 ? Math.round((stats.rejected_jobs / (stats.total_jobs || 1)) * 100) : 0}% rejected`, color: 'var(--danger)', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" /></svg> },
    { label: 'Online Users', value: stats.online_users, increase: 'Active now', color: '#10B981', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></svg> },
    { label: 'Today\'s Applications', value: stats.applications_today, increase: 'Today', color: '#F59E0B', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></svg> },
    { label: 'Monthly Applications', value: stats.applications_this_month, increase: 'This Month', color: '#EC4899', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></svg> },
    { label: 'Companies Registered', value: stats.total_companies, increase: 'Verified', color: '#3B82F6', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="2" width="16" height="20" rx="2" ry="2" /><line x1="9" y1="22" x2="9" y2="16" /><line x1="15" y1="22" x2="15" y2="16" /><line x1="9" y1="16" x2="15" y2="16" /><path d="M8 6h2v2H8V6zm4 0h2v2h-2V6zm4 0h2v2h-2V6zM8 10h2v2H8v-2zm4 0h2v2h-2v-2zm4 0h2v2h-2v-2z" /></svg> },
    { label: 'New Registrations (7d)', value: stats.new_registrations, increase: 'Last 7 Days', color: '#14B8A6', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><line x1="19" y1="8" x2="19" y2="14" /><line x1="22" y1="11" x2="16" y2="11" /></svg> }
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h1 style={{ fontSize: '20px', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>Dashboard Overview</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '12px', margin: '2px 0 0' }}>Platform activities and real-time statistics</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={() => fetchDashboard(true)}
            disabled={refreshing}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '11px',
              fontWeight: '600',
              color: 'var(--text-secondary)',
              background: 'var(--surface)',
              padding: '6px 10px',
              borderRadius: '4px',
              border: '1px solid var(--border)',
              cursor: refreshing ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s ease',
            }}
            title="Refresh real-time stats"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{
                animation: refreshing ? 'spin 0.8s linear infinite' : 'none',
                color: refreshing ? 'var(--primary)' : 'currentColor',
              }}
            >
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
            <span>{refreshing ? 'Updating...' : 'Live Sync'}</span>
          </button>
          <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', background: 'var(--surface)', padding: '6px 10px', borderRadius: '4px', border: '1px solid var(--border)' }}>
            Last Updated: {lastUpdated}
          </div>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="admin-grid">
        {widgetConfig.map((w: any, index) => (
          <div
            className="stat-card-premium"
            key={index}
            onClick={w.link ? () => navigate(w.link) : undefined}
            style={w.link ? { cursor: 'pointer' } : undefined}
            title={w.link ? `Go to ${w.label}` : undefined}
          >
            <div className="stat-card-header">
              <span className="stat-card-title">{w.label}</span>
              <div className="stat-card-icon-wrapper" style={{ background: `${w.color}15`, color: w.color }}>
                {w.icon}
              </div>
            </div>
            <div className="stat-card-body">
              <span className="stat-card-number">{formatNum(w.value)}</span>
              <span className={`stat-card-trend ${w.increase.startsWith('-') ? 'trend-down' : 'trend-up'}`} style={{ color: w.increase.includes('New') || w.increase.includes('Active') || w.increase.includes('Live') ? 'var(--primary)' : undefined }}>
                {w.increase}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Pending Reports Alert Banner */}
      {pendingReportsCount > 0 && (
        <div style={{
          marginTop: '16px',
          padding: '14px 18px',
          background: 'linear-gradient(90deg, #FEF2F2 0%, #FFFFFF 100%)',
          border: '1px solid #FECACA',
          borderRadius: '8px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '50%', backgroundColor: '#FEE2E2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#DC2626', flexShrink: 0 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>
              </svg>
            </div>
            <div>
              <div style={{ fontSize: '13.5px', fontWeight: '800', color: '#991B1B' }}>
                {pendingReportsCount} Job Listing {pendingReportsCount === 1 ? 'Report' : 'Reports'} Pending Review
              </div>
              <div style={{ fontSize: '12px', color: '#7F1D1D', marginTop: '2px' }}>
                Job seekers have reported listings for suspected scam, advance fees, or fake employer credentials.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/admin/reports')}
            style={{
              padding: '8px 16px',
              backgroundColor: '#DC2626',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '6px',
              fontSize: '12.5px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: '0 2px 6px rgba(220, 38, 38, 0.25)'
            }}
          >
            Review Reports Now
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        </div>
      )}

      {/* Real-Time Line Graphs Section: User Growth & Job Posted vs Job Filled */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))', gap: '16px', marginTop: '16px' }}>
        {/* 1. User Growth Chart */}
        <ErrorBoundary fallbackTitle="User Growth Chart Error">
          <LineChartWithNumbers
            title="User Growth Trends"
            subtitle="New registered users and candidate influx over time"
            categories={uGrowthData?.categories || ['No Data']}
            series={[
              {
                key: 'new_users',
                label: 'New Users',
                color: '#1B4FDF',
                data: Array.isArray(uGrowthData?.data) ? uGrowthData.data : [0]
              }
            ]}
            timeRange={userGrowthRange}
            onTimeRangeChange={setUserGrowthRange}
            summaryBadges={
              (() => {
                const arr = Array.isArray(uGrowthData?.data) ? uGrowthData.data : [0];
                const totalInRange = arr.reduce((a: number, b: number) => (Number(a) || 0) + (Number(b) || 0), 0);
                return (
                  <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                      <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600' }}>Total Users:</span>
                      <strong style={{ fontSize: '14px', color: '#0F172A', fontWeight: '800' }}>{formatNum(totalUsers)}</strong>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                      <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600' }}>In Selected Range:</span>
                      <strong style={{ fontSize: '14px', color: '#1B4FDF', fontWeight: '800' }}>
                        {formatNum(totalInRange)}
                      </strong>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                      <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600' }}>Job Seekers:</span>
                      <strong style={{ fontSize: '14px', color: '#0EA5E9', fontWeight: '800' }}>{formatNum(workersCount)}</strong>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                      <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600' }}>Employers:</span>
                      <strong style={{ fontSize: '14px', color: '#8B5CF6', fontWeight: '800' }}>{formatNum(employersCount)}</strong>
                    </div>
                  </div>
                );
              })()
            }
          />
        </ErrorBoundary>

        {/* 2. Job Posted vs Job Filled Chart */}
        <ErrorBoundary fallbackTitle="Job Trends Chart Error">
          <LineChartWithNumbers
            title="Jobs Posted vs Jobs Filled"
            subtitle="Real-time listing volume and recruitment fulfillment"
            categories={jTrendsData?.categories || ['No Data']}
            series={[
              {
                key: 'posted',
                label: 'Jobs Posted',
                color: '#1B4FDF',
                data: Array.isArray(jTrendsData?.posted) ? jTrendsData.posted : [0]
              },
              {
                key: 'filled',
                label: 'Jobs Filled',
                color: '#10B981',
                data: Array.isArray(jTrendsData?.filled) ? jTrendsData.filled : [0]
              }
            ]}
            timeRange={jobTrendsRange}
            onTimeRangeChange={setJobTrendsRange}
            summaryBadges={
              (() => {
                const postedArr = Array.isArray(jTrendsData?.posted) ? jTrendsData.posted : [0];
                const filledArr = Array.isArray(jTrendsData?.filled) ? jTrendsData.filled : [0];
                const totalP = postedArr.reduce((a: number, b: number) => (Number(a) || 0) + (Number(b) || 0), 0);
                const totalF = filledArr.reduce((a: number, b: number) => (Number(a) || 0) + (Number(b) || 0), 0);
                const fillPct = totalP > 0 ? Number(((totalF / totalP) * 100).toFixed(1)) : 0;
                return (
                  <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                      <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600' }}>Posted in Range:</span>
                      <strong style={{ fontSize: '14px', color: '#1B4FDF', fontWeight: '800' }}>{formatNum(totalP)}</strong>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                      <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600' }}>Filled in Range:</span>
                      <strong style={{ fontSize: '14px', color: '#10B981', fontWeight: '800' }}>{formatNum(totalF)}</strong>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                      <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600' }}>Fulfillment Ratio:</span>
                      <span style={{
                        fontSize: '11.5px',
                        fontWeight: '800',
                        backgroundColor: '#DCFCE7',
                        color: '#15803D',
                        padding: '2px 8px',
                        borderRadius: '4px'
                      }}>
                        {fillPct}%
                      </span>
                    </div>
                  </div>
                );
              })()
            }
          />
        </ErrorBoundary>
      </div>

      {/* Charts & Analytics Breakdown Section */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px', marginTop: '16px' }}>
        
        {/* User Type Distribution Card */}
        <div className="admin-card" style={{ margin: 0 }}>
          <div className="admin-card-header" style={{ padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 className="admin-card-title" style={{ fontSize: '13px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--primary)' }}>
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
              User Type Distribution
            </h3>
            <span style={{
              fontSize: '11px',
              fontWeight: '700',
              padding: '2px 8px',
              borderRadius: '12px',
              backgroundColor: 'rgba(16, 185, 129, 0.12)',
              color: '#10B981',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px'
            }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#10B981' }}></span>
              Real-Time
            </span>
          </div>

          <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* Multi-segment Combined Proportional Bar */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ height: '10px', width: '100%', backgroundColor: 'var(--border)', borderRadius: '5px', overflow: 'hidden', display: 'flex' }}>
                <div style={{ flex: workersCount || 0, backgroundColor: '#0EA5E9', transition: 'all 0.4s ease' }} title={`Job Seekers: ${workersPct}% (${workersCount})`} />
                <div style={{ flex: employersCount || 0, backgroundColor: '#8B5CF6', transition: 'all 0.4s ease' }} title={`Employers: ${employersPct}% (${employersCount})`} />
                <div style={{ flex: adminsCount || 0, backgroundColor: '#64748B', transition: 'all 0.4s ease' }} title={`Admins: ${adminsPct}% (${adminsCount})`} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', color: 'var(--text-tertiary)', fontWeight: '600' }}>
                <span>0%</span>
                <span>Total: {formatNum(totalUsers)} Users</span>
                <span>100%</span>
              </div>
            </div>

            {/* Role Rows Breakdown */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '2px' }}>
              
              {/* 1. Job Seekers (Candidates) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', fontWeight: '600' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                    <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#0EA5E9' }}></div>
                    <span style={{ color: 'var(--text-primary)' }}>Job Seekers</span>
                    <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: '500' }}>({formatNum(workersCount)})</span>
                  </div>
                  <span style={{ color: '#0284C7', fontWeight: '800' }}>{workersPct}%</span>
                </div>
                <div style={{ height: '6px', width: '100%', background: 'var(--border)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${workersPct}%`, background: '#0EA5E9', borderRadius: '3px', transition: 'width 0.4s ease' }}></div>
                </div>
              </div>

              {/* 2. Employers */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', fontWeight: '600' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                    <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#8B5CF6' }}></div>
                    <span style={{ color: 'var(--text-primary)' }}>Employers</span>
                    <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: '500' }}>({formatNum(employersCount)})</span>
                  </div>
                  <span style={{ color: '#7C3AED', fontWeight: '800' }}>{employersPct}%</span>
                </div>
                <div style={{ height: '6px', width: '100%', background: 'var(--border)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${employersPct}%`, background: '#8B5CF6', borderRadius: '3px', transition: 'width 0.4s ease' }}></div>
                </div>
              </div>

              {/* 3. Admins */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', fontWeight: '600' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                    <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#64748B' }}></div>
                    <span style={{ color: 'var(--text-primary)' }}>Admins</span>
                    <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: '500' }}>({formatNum(adminsCount)})</span>
                  </div>
                  <span style={{ color: '#475569', fontWeight: '800' }}>{adminsPct}%</span>
                </div>
                <div style={{ height: '6px', width: '100%', background: 'var(--border)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${adminsPct}%`, background: '#64748B', borderRadius: '3px', transition: 'width 0.4s ease' }}></div>
                </div>
              </div>

            </div>

            {/* Footer Summary */}
            <div style={{
              marginTop: '4px',
              paddingTop: '10px',
              borderTop: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '11px',
              color: 'var(--text-secondary)'
            }}>
              <span>Verified RBAC Platform Accounts</span>
              <span style={{ fontWeight: '700', color: 'var(--text-primary)' }}>
                {Number((workersPct + employersPct + adminsPct).toFixed(1))}% Total
              </span>
            </div>
          </div>
        </div>
        
        {/* Top Trade Categories */}
        <div className="admin-card" style={{ margin: 0 }}>
          <div className="admin-card-header" style={{ padding: '12px 16px' }}>
            <h3 className="admin-card-title" style={{ fontSize: '13px', fontWeight: '700', margin: 0 }}>Top Trade Categories</h3>
          </div>
          <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {charts.topCategories?.map((cat: any, idx: number) => {
              const maxVal = charts.topCategories[0]?.count || 1;
              const percent = Math.round((cat.count / maxVal) * 100);
              return (
                <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: '600' }}>
                    <span>{cat.category}</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{cat.count} Jobs</span>
                  </div>
                  <div style={{ height: '6px', width: '100%', background: 'var(--border)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${percent}%`, background: 'var(--primary)', borderRadius: '3px' }}></div>
                  </div>
                </div>
              );
            })}
            {(!charts.topCategories || charts.topCategories.length === 0) && (
              <p style={{ color: 'var(--text-secondary)', textAlign: 'center', fontSize: '12px' }}>No category data available</p>
            )}
          </div>
        </div>

        {/* Top Locations */}
        <div className="admin-card" style={{ margin: 0 }}>
          <div className="admin-card-header" style={{ padding: '12px 16px' }}>
            <h3 className="admin-card-title" style={{ fontSize: '13px', fontWeight: '700', margin: 0 }}>Top MIDC Job Locations</h3>
          </div>
          <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {charts.topLocations?.map((loc: any, idx: number) => {
              const maxVal = charts.topLocations[0]?.count || 1;
              const percent = Math.round((loc.count / maxVal) * 100);
              return (
                <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: '600' }}>
                    <span>{loc.location}</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{loc.count} Jobs</span>
                  </div>
                  <div style={{ height: '6px', width: '100%', background: 'var(--border)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${percent}%`, background: 'var(--accent)', borderRadius: '3px' }}></div>
                  </div>
                </div>
              );
            })}
            {(!charts.topLocations || charts.topLocations.length === 0) && (
              <p style={{ color: 'var(--text-secondary)', textAlign: 'center', fontSize: '12px' }}>No location data available</p>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
export default AdminDashboardPage;
