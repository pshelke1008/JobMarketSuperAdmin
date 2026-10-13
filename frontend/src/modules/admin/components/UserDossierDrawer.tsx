import React, { useState, useMemo } from 'react';
import {
  Activity,
  FileText,
  Bookmark,
  LifeBuoy,
  User,
  Clock,
  MapPin,
  Briefcase,
  Calendar,
  CheckCircle2,
  XCircle,
  AlertCircle,
  HelpCircle,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  Trash2,
  KeyRound,
  Eye,
  Building2,
  Phone,
  Mail,
  GraduationCap,
  X,
  Search,
  Laptop,
  Globe,
  Layers
} from 'lucide-react';
import { getInitials } from '../../../utils/helpers';

export type DossierTab = 'overview' | 'activity' | 'applications' | 'saved_jobs' | 'support_tickets';

interface UserDossierDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  loading: boolean;
  userData: any;
  onStatusChange: (userId: string, newStatus: 'ACTIVE' | 'INACTIVE' | 'BLOCKED', userName?: string) => void;
  onResetPassword: (userId: string, userName?: string) => void;
  onDeleteUser: (userId: string, userName?: string) => void;
  onViewResume: (resume: any, userId: string) => void;
}

export const UserDossierDrawer: React.FC<UserDossierDrawerProps> = ({
  isOpen,
  onClose,
  loading,
  userData,
  onStatusChange,
  onResetPassword,
  onDeleteUser,
  onViewResume,
}) => {
  const [activeTab, setActiveTab] = useState<DossierTab>('overview');
  const [activityFilter, setActivityFilter] = useState<string>('ALL');
  const [activitySearch, setActivitySearch] = useState<string>('');
  const [appStatusFilter, setAppStatusFilter] = useState<string>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const profile = userData?.profile || {};
  const applications: any[] = userData?.applications || [];
  const receivedApplications: any[] = userData?.receivedApplications || [];
  const savedJobs: any[] = userData?.savedJobs || [];
  const supportTickets: any[] = userData?.supportTickets || [];
  const activities: any[] = userData?.activities || [];
  const stats = userData?.stats || {
    applicationsCount: applications.length,
    savedJobsCount: savedJobs.length,
    supportTicketsCount: supportTickets.length,
    activityCount: activities.length,
  };

  // Non-auth activity count (excludes login, logout, and session activity)
  const nonAuthActivities = useMemo(() => {
    return activities.filter((act: any) => {
      const actUpper = (act.action || '').toUpperCase();
      const typeUpper = (act.type || '').toUpperCase();
      const isAuthOrSession =
        typeUpper === 'AUTH' ||
        act.module === 'Session' ||
        actUpper.includes('LOGIN') ||
        actUpper.includes('LOGOUT') ||
        actUpper.includes('SESSION');
      return !isAuthOrSession;
    });
  }, [activities]);

  // Filtered activities
  const filteredActivities = useMemo(() => {
    return nonAuthActivities.filter((act: any) => {
      const actUpper = (act.action || '').toUpperCase();
      const matchesType =
        activityFilter === 'ALL' ||
        (activityFilter === 'APPLICATION' && act.type === 'APPLICATION') ||
        (activityFilter === 'SAVED_JOB' && act.type === 'SAVED_JOB') ||
        (activityFilter === 'SUPPORT' && act.type === 'SUPPORT') ||
        (activityFilter === 'SECURITY' && (act.type === 'SECURITY' || actUpper.includes('PASSWORD'))) ||
        (activityFilter === 'ADMIN' && (act.type === 'ADMIN_ACTION' || act.type === 'SECURITY'));

      const q = activitySearch.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (act.title && act.title.toLowerCase().includes(q)) ||
        (act.description && act.description.toLowerCase().includes(q)) ||
        (act.ipAddress && act.ipAddress.toLowerCase().includes(q)) ||
        (act.action && act.action.toLowerCase().includes(q));

      return matchesType && matchesSearch;
    });
  }, [nonAuthActivities, activityFilter, activitySearch]);

  // Filtered applications
  const filteredApplications = useMemo(() => {
    if (appStatusFilter === 'ALL') return applications;
    return applications.filter(
      (app: any) => (app.status || '').toLowerCase() === appStatusFilter.toLowerCase()
    );
  }, [applications, appStatusFilter]);

  if (!isOpen) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose} style={{ zIndex: 1050 }}>
      <div
        className="admin-drawer"
        style={{
          width: 'min(860px, 96vw)',
          maxWidth: '100%',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: '#FFFFFF',
          borderRadius: 0,
          boxShadow: '0 20px 45px rgba(15, 23, 42, 0.18)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div
          style={{
            padding: '18px 24px',
            borderBottom: '1px solid #E2E8F0',
            backgroundColor: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flex: 1, minWidth: 0 }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                backgroundColor: '#1B4FDF',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '18px',
                fontWeight: 700,
                flexShrink: 0,
                overflow: 'hidden',
              }}
            >
              {profile.profile_picture_url ? (
                <img
                  src={profile.profile_picture_url}
                  alt={profile.name || 'User'}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                getInitials(profile.name || 'User')
              )}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h2
                  style={{
                    fontSize: '18px',
                    fontWeight: 700,
                    color: '#0F172A',
                    margin: 0,
                    lineHeight: 1.2,
                  }}
                >
                  {profile.name || 'User Dossier'}
                </h2>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: 0,
                    backgroundColor:
                      profile.role === 'admin'
                        ? '#EFF6FF'
                        : profile.role === 'employer'
                        ? '#FEF3C7'
                        : '#ECFDF5',
                    color:
                      profile.role === 'admin'
                        ? '#1B4FDF'
                        : profile.role === 'employer'
                        ? '#B45309'
                        : '#047857',
                    border: '1px solid currentColor',
                    textTransform: 'uppercase',
                  }}
                >
                  {profile.role === 'candidate' ? 'Worker' : profile.role || 'User'}
                </span>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: 0,
                    backgroundColor:
                      profile.status === 'ACTIVE'
                        ? '#ECFDF5'
                        : profile.status === 'BLOCKED'
                        ? '#FEF2F2'
                        : '#F1F5F9',
                    color:
                      profile.status === 'ACTIVE'
                        ? '#047857'
                        : profile.status === 'BLOCKED'
                        ? '#DC2626'
                        : '#64748B',
                    border: '1px solid currentColor',
                  }}
                >
                  {profile.status || 'ACTIVE'}
                </span>
                {profile.aadhaar_verified && (
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 600,
                      padding: '2px 8px',
                      backgroundColor: '#EFF6FF',
                      color: '#1B4FDF',
                      border: '1px solid #BFDBFE',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <CheckCircle2 size={12} /> Aadhaar Verified
                  </span>
                )}
              </div>
              <p
                style={{
                  fontSize: '12px',
                  color: '#64748B',
                  margin: '4px 0 0 0',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {profile.email} {profile.phone ? `• ${profile.phone}` : ''}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close dossier"
            style={{
              background: 'transparent',
              border: '1px solid #CBD5E1',
              borderRadius: 0,
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#64748B',
              transition: 'all 0.15s ease',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Dossier Tabs Navigation */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            backgroundColor: '#F8FAFC',
            borderBottom: '1px solid #E2E8F0',
            padding: '0 24px',
            overflowX: 'auto',
          }}
        >
          {[
            {
              id: 'overview',
              label: 'Overview',
              icon: <User size={15} />,
              count: null,
            },
            {
              id: 'activity',
              label: 'Activity',
              icon: <Activity size={15} />,
              count: nonAuthActivities.length,
            },
            {
              id: 'applications',
              label: profile.role === 'employer' ? 'Applications' : 'Applications',
              icon: <FileText size={15} />,
              count: stats.applicationsCount ?? applications.length,
            },
            {
              id: 'saved_jobs',
              label: 'Saved Jobs',
              icon: <Bookmark size={15} />,
              count: stats.savedJobsCount ?? savedJobs.length,
            },
            {
              id: 'support_tickets',
              label: 'Support Tickets',
              icon: <LifeBuoy size={15} />,
              count: stats.supportTicketsCount ?? supportTickets.length,
            },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as DossierTab)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '12px 16px',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: isActive ? '3px solid #1B4FDF' : '3px solid transparent',
                  color: isActive ? '#1B4FDF' : '#64748B',
                  fontWeight: isActive ? 700 : 500,
                  fontSize: '13px',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.15s ease',
                }}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span
                    style={{
                      fontSize: '11px',
                      padding: '1px 6px',
                      borderRadius: 0,
                      backgroundColor: isActive ? '#1B4FDF' : '#E2E8F0',
                      color: isActive ? '#FFFFFF' : '#475569',
                      fontWeight: 700,
                    }}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Drawer Body Container */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '24px',
            backgroundColor: '#FFFFFF',
          }}
        >
          {loading ? (
            <div
              style={{
                padding: '80px 20px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '16px',
              }}
            >
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  border: '3px solid #E2E8F0',
                  borderTop: '3px solid #1B4FDF',
                  borderRadius: '50%',
                  animation: 'spin 1s linear infinite',
                }}
              />
              <span style={{ fontSize: '13px', color: '#64748B', fontWeight: 500 }}>
                Loading comprehensive dossier...
              </span>
            </div>
          ) : !userData ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748B' }}>
              User dossier not found or failed to load.
            </div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {/* Account Metadata Summary Box */}
                  <div
                    style={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: 0,
                      padding: '16px',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '13px',
                        fontWeight: 700,
                        color: '#0F172A',
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px',
                        marginBottom: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span>Account Information</span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(profile.id, 'user_id')}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#1B4FDF',
                          fontSize: '11px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        {copiedId === 'user_id' ? <Check size={12} /> : <Copy size={12} />}
                        {copiedId === 'user_id' ? 'Copied ID' : 'Copy User ID'}
                      </button>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                        gap: '12px 16px',
                        fontSize: '13px',
                        color: '#334155',
                      }}
                    >
                      <div>
                        <span style={{ color: '#64748B', display: 'block', fontSize: '11px' }}>
                          EMAIL ADDRESS
                        </span>
                        <strong style={{ color: '#0F172A' }}>{profile.email || '—'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748B', display: 'block', fontSize: '11px' }}>
                          PHONE NUMBER
                        </span>
                        <strong style={{ color: '#0F172A' }}>{profile.phone || 'None recorded'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748B', display: 'block', fontSize: '11px' }}>
                          JOINED DATE
                        </span>
                        <strong style={{ color: '#0F172A' }}>
                          {profile.created_at
                            ? new Date(profile.created_at).toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })
                            : '—'}
                        </strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748B', display: 'block', fontSize: '11px' }}>
                          AADHAAR STATUS
                        </span>
                        <strong
                          style={{
                            color: profile.aadhaar_verified ? '#047857' : '#B45309',
                          }}
                        >
                          {profile.aadhaar_verified ? 'Verified ✓' : 'Unverified'}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Section Separator */}
                  <div style={{ height: 1, backgroundColor: '#94A3B8', margin: '6px 0' }} />

                  {/* Candidate Professional Information */}
                  {profile.role?.toLowerCase() === 'candidate' && (
                    <>
                      <div
                        style={{
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #E2E8F0',
                          borderRadius: 0,
                          padding: '16px',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '13px',
                            fontWeight: 700,
                            color: '#0F172A',
                            textTransform: 'uppercase',
                            letterSpacing: '0.5px',
                            marginBottom: '12px',
                          }}
                        >
                          Candidate Profile & Trade
                        </div>

                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                            gap: '12px 16px',
                            fontSize: '13px',
                            color: '#334155',
                            marginBottom: '16px',
                          }}
                        >
                          <div>
                            <span style={{ color: '#64748B', display: 'block', fontSize: '11px' }}>
                              HEADLINE
                            </span>
                            <strong>{profile.headline || 'None'}</strong>
                          </div>
                          <div>
                            <span style={{ color: '#64748B', display: 'block', fontSize: '11px' }}>
                              TRADE SPECIALIZATION
                            </span>
                            <strong>{profile.trade_specialization || 'None'}</strong>
                          </div>
                          <div>
                            <span style={{ color: '#64748B', display: 'block', fontSize: '11px' }}>
                              LOCATION
                            </span>
                            <strong>{profile.location || 'Not specified'}</strong>
                          </div>
                          <div>
                            <span style={{ color: '#64748B', display: 'block', fontSize: '11px' }}>
                              SHIFT & LOGISTICS
                            </span>
                            <span>
                              {profile.preferred_shift || 'Any'}
                              {profile.requires_bus ? ' • Bus Req.' : ''}
                              {profile.requires_accommodation ? ' • Acc. Req.' : ''}
                            </span>
                          </div>
                        </div>

                        {profile.skills && profile.skills.length > 0 && (
                          <div>
                            <span
                              style={{
                                color: '#64748B',
                                display: 'block',
                                fontSize: '11px',
                                marginBottom: '6px',
                              }}
                            >
                              SKILLS & CERTIFICATIONS
                            </span>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                              {profile.skills.map((skill: string, idx: number) => (
                                <span
                                  key={idx}
                                  style={{
                                    fontSize: '12px',
                                    padding: '3px 8px',
                                    backgroundColor: '#F1F5F9',
                                    color: '#334155',
                                    borderRadius: 0,
                                    border: '1px solid #CBD5E1',
                                  }}
                                >
                                  {skill}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Work Experience */}
                      <div
                        style={{
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #E2E8F0',
                          borderRadius: 0,
                          padding: '16px',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '13px',
                            fontWeight: 700,
                            color: '#0F172A',
                            textTransform: 'uppercase',
                            letterSpacing: '0.5px',
                            marginBottom: '12px',
                          }}
                        >
                          Work Experience ({profile.experience?.length || 0})
                        </div>

                        {profile.experience && profile.experience.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            {profile.experience.map((exp: any, i: number) => (
                              <div
                                key={i}
                                style={{
                                  borderLeft: '3px solid #1B4FDF',
                                  paddingLeft: '12px',
                                  paddingBottom: '4px',
                                }}
                              >
                                <div style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A' }}>
                                  {exp.title} at {exp.company}
                                </div>
                                <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                                  {exp.duration || 'Duration unspecified'}
                                </div>
                                {exp.description && (
                                  <p
                                    style={{
                                      fontSize: '12px',
                                      color: '#475569',
                                      marginTop: '4px',
                                      lineHeight: 1.4,
                                    }}
                                  >
                                    {exp.description}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
                            No formal work experience added to profile.
                          </p>
                        )}
                      </div>

                      {/* Education History */}
                      <div
                        style={{
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #E2E8F0',
                          borderRadius: 0,
                          padding: '16px',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '13px',
                            fontWeight: 700,
                            color: '#0F172A',
                            textTransform: 'uppercase',
                            letterSpacing: '0.5px',
                            marginBottom: '12px',
                          }}
                        >
                          Education & Credentials ({profile.education?.length || 0})
                        </div>

                        {profile.education && profile.education.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            {profile.education.map((edu: any, i: number) => (
                              <div
                                key={i}
                                style={{
                                  borderLeft: '3px solid #64748B',
                                  paddingLeft: '12px',
                                  paddingBottom: '4px',
                                }}
                              >
                                <div style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A' }}>
                                  {edu.degree} {edu.fieldOfStudy ? `in ${edu.fieldOfStudy}` : ''}
                                </div>
                                <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                                  {edu.institution} {edu.year ? `(${edu.year})` : ''}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
                            No education entries uploaded.
                          </p>
                        )}
                      </div>

                      {/* Resume Dossier Element */}
                      <div
                        style={{
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #E2E8F0',
                          borderRadius: 0,
                          padding: '16px',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '13px',
                            fontWeight: 700,
                            color: '#0F172A',
                            textTransform: 'uppercase',
                            letterSpacing: '0.5px',
                            marginBottom: '12px',
                          }}
                        >
                          Resume Document
                        </div>

                        {profile.resume ? (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              backgroundColor: '#F8FAFC',
                              border: '1px solid #E2E8F0',
                              padding: '10px 14px',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <FileText size={18} color="#1B4FDF" />
                              <span style={{ fontSize: '13px', fontWeight: 600, color: '#0F172A' }}>
                                {profile.resume.name || 'Resume.pdf'}
                              </span>
                              {profile.resume.size && (
                                <span style={{ fontSize: '11px', color: '#64748B' }}>
                                  ({profile.resume.size})
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onViewResume(profile.resume, profile.id)}
                              style={{
                                background: '#1B4FDF',
                                color: '#FFFFFF',
                                border: 'none',
                                borderRadius: 0,
                                padding: '6px 14px',
                                fontSize: '12px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                              }}
                            >
                              <Eye size={13} /> View Resume
                            </button>
                          </div>
                        ) : (
                          <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
                            No resume file uploaded yet.
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  {/* Employer Corporate Information */}
                  {profile.role?.toLowerCase() === 'employer' && (
                    <div
                      style={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: 0,
                        padding: '16px',
                      }}
                    >
                      <div
                        style={{
                          fontSize: '13px',
                          fontWeight: 700,
                          color: '#0F172A',
                          textTransform: 'uppercase',
                          letterSpacing: '0.5px',
                          marginBottom: '12px',
                        }}
                      >
                        Company Information
                      </div>

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                          gap: '12px 16px',
                          fontSize: '13px',
                          color: '#334155',
                        }}
                      >
                        <div>
                          <span style={{ color: '#64748B', display: 'block', fontSize: '11px' }}>
                            COMPANY NAME
                          </span>
                          <strong style={{ color: '#0F172A' }}>
                            {profile.company_name || 'Not provided'}
                          </strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748B', display: 'block', fontSize: '11px' }}>
                            GST NUMBER
                          </span>
                          <strong style={{ color: '#0F172A' }}>
                            {profile.gst_number || 'Unregistered'}
                          </strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748B', display: 'block', fontSize: '11px' }}>
                            INDUSTRY / SECTOR
                          </span>
                          <strong>{profile.industry || 'Manufacturing'}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748B', display: 'block', fontSize: '11px' }}>
                            MIDC / LOCATION
                          </span>
                          <strong>{profile.midc_zone || profile.location || 'Pune / Chakan'}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748B', display: 'block', fontSize: '11px' }}>
                            COMPANY SIZE
                          </span>
                          <strong>{profile.company_size || '—'}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748B', display: 'block', fontSize: '11px' }}>
                            WEBSITE
                          </span>
                          {profile.website ? (
                            <a
                              href={profile.website}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: '#1B4FDF', textDecoration: 'none' }}
                            >
                              {profile.website}
                            </a>
                          ) : (
                            'None'
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: ACTIVITY STREAM */}
              {activeTab === 'activity' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {/* Activity Filter & Search Bar */}
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '10px',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: '#F8FAFC',
                      padding: '10px 14px',
                      border: '1px solid #E2E8F0',
                    }}
                  >
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {[
                        { id: 'ALL', label: 'All Activities' },
                        { id: 'APPLICATION', label: 'Applications' },
                        { id: 'SAVED_JOB', label: 'Saved Jobs' },
                        { id: 'SUPPORT', label: 'Support' },
                        { id: 'SECURITY', label: 'Security' },
                        { id: 'ADMIN', label: 'Admin Actions' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setActivityFilter(f.id)}
                          style={{
                            padding: '4px 10px',
                            fontSize: '11px',
                            fontWeight: 700,
                            border:
                              activityFilter === f.id
                                ? '1px solid #1B4FDF'
                                : '1px solid #CBD5E1',
                            backgroundColor:
                              activityFilter === f.id ? '#1B4FDF' : '#FFFFFF',
                            color: activityFilter === f.id ? '#FFFFFF' : '#475569',
                            cursor: 'pointer',
                            borderRadius: 0,
                          }}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    <div style={{ position: 'relative', width: '220px' }}>
                      <input
                        type="text"
                        placeholder="Search timeline..."
                        value={activitySearch}
                        onChange={(e) => setActivitySearch(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '5px 8px 5px 28px',
                          fontSize: '12px',
                          border: '1px solid #CBD5E1',
                          borderRadius: 0,
                        }}
                      />
                      <Search
                        size={14}
                        color="#94A3B8"
                        style={{ position: 'absolute', left: '8px', top: '8px' }}
                      />
                    </div>
                  </div>

                  {/* Section Divider */}
                  <div style={{ height: 1, backgroundColor: '#94A3B8', margin: '4px 0' }} />

                  {/* Activity Timeline List */}
                  {filteredActivities.length === 0 ? (
                    <div
                      style={{
                        padding: '40px 20px',
                        textAlign: 'center',
                        backgroundColor: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                      }}
                    >
                      <Activity size={32} color="#94A3B8" style={{ marginBottom: '8px' }} />
                      <div style={{ fontSize: '14px', fontWeight: 600, color: '#334155' }}>
                        No activity records found
                      </div>
                      <p style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
                        No recorded events match the selected criteria for this account.
                      </p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {filteredActivities.map((act: any) => {
                        const dateStr = act.timestamp
                          ? new Date(act.timestamp).toLocaleString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '—';

                        const getBadgeStyle = () => {
                          if (act.status === 'error') {
                            return { bg: '#FEF2F2', text: '#DC2626', border: '#FCA5A5' };
                          }
                          if (act.status === 'warning') {
                            return { bg: '#FFFBEB', text: '#D97706', border: '#FDE68A' };
                          }
                          if (act.status === 'success') {
                            return { bg: '#ECFDF5', text: '#059669', border: '#A7F3D0' };
                          }
                          return { bg: '#EFF6FF', text: '#1B4FDF', border: '#BFDBFE' };
                        };

                        const badge = getBadgeStyle();

                        return (
                          <div
                            key={act.id}
                            style={{
                              backgroundColor: '#FFFFFF',
                              border: '1px solid #E2E8F0',
                              borderLeft: '4px solid #1B4FDF',
                              padding: '12px 16px',
                              borderRadius: 0,
                              display: 'flex',
                              alignItems: 'flex-start',
                              justifyContent: 'space-between',
                              gap: '12px',
                            }}
                          >
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '8px',
                                  marginBottom: '3px',
                                  flexWrap: 'wrap',
                                }}
                              >
                                <span
                                  style={{
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    padding: '1px 6px',
                                    borderRadius: 0,
                                    backgroundColor: badge.bg,
                                    color: badge.text,
                                    border: `1px solid ${badge.border}`,
                                    textTransform: 'uppercase',
                                  }}
                                >
                                  {act.type || 'SYSTEM'}
                                </span>
                                <strong
                                  style={{
                                    fontSize: '13px',
                                    color: '#0F172A',
                                    lineHeight: 1.3,
                                  }}
                                >
                                  {act.title}
                                </strong>
                              </div>

                              <p
                                style={{
                                  fontSize: '12px',
                                  color: '#475569',
                                  margin: '2px 0 6px 0',
                                  lineHeight: 1.4,
                                }}
                              >
                                {act.description}
                              </p>

                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '12px',
                                  fontSize: '11px',
                                  color: '#64748B',
                                  flexWrap: 'wrap',
                                }}
                              >
                                {act.ipAddress && <span>IP: {act.ipAddress}</span>}
                                {act.userAgent && (
                                  <span
                                    style={{
                                      maxWidth: '260px',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    Agent: {act.userAgent}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div
                              style={{
                                fontSize: '11px',
                                color: '#64748B',
                                fontWeight: 600,
                                whiteSpace: 'nowrap',
                                textAlign: 'right',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Clock size={12} />
                                {dateStr}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: APPLICATIONS */}
              {activeTab === 'applications' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {/* Status Filter Header */}
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '8px',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: '#F8FAFC',
                      padding: '10px 14px',
                      border: '1px solid #E2E8F0',
                    }}
                  >
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {[
                        { id: 'ALL', label: `All (${applications.length})` },
                        {
                          id: 'applied',
                          label: `Applied (${
                            applications.filter((a) => a.status === 'applied').length
                          })`,
                        },
                        {
                          id: 'shortlisted',
                          label: `Shortlisted (${
                            applications.filter((a) => a.status === 'shortlisted').length
                          })`,
                        },
                        {
                          id: 'hired',
                          label: `Hired (${
                            applications.filter((a) => a.status === 'hired').length
                          })`,
                        },
                        {
                          id: 'rejected',
                          label: `Rejected (${
                            applications.filter((a) => a.status === 'rejected').length
                          })`,
                        },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setAppStatusFilter(f.id)}
                          style={{
                            padding: '4px 10px',
                            fontSize: '11px',
                            fontWeight: 700,
                            border:
                              appStatusFilter === f.id
                                ? '1px solid #1B4FDF'
                                : '1px solid #CBD5E1',
                            backgroundColor:
                              appStatusFilter === f.id ? '#1B4FDF' : '#FFFFFF',
                            color: appStatusFilter === f.id ? '#FFFFFF' : '#475569',
                            cursor: 'pointer',
                            borderRadius: 0,
                          }}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    <span style={{ fontSize: '12px', color: '#64748B', fontWeight: 600 }}>
                      Showing {filteredApplications.length} of {applications.length}
                    </span>
                  </div>

                  {/* Section Divider */}
                  <div style={{ height: 1, backgroundColor: '#94A3B8', margin: '4px 0' }} />

                  {/* Applications List */}
                  {filteredApplications.length === 0 ? (
                    <div
                      style={{
                        padding: '40px 20px',
                        textAlign: 'center',
                        backgroundColor: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                      }}
                    >
                      <FileText size={32} color="#94A3B8" style={{ marginBottom: '8px' }} />
                      <div style={{ fontSize: '14px', fontWeight: 600, color: '#334155' }}>
                        No job applications found
                      </div>
                      <p style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
                        {profile.role === 'employer'
                          ? 'This employer has not submitted candidate applications.'
                          : 'This candidate has not submitted any job applications yet.'}
                      </p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {filteredApplications.map((app: any) => {
                        const statusColor =
                          app.status === 'hired'
                            ? { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0' }
                            : app.status === 'shortlisted'
                            ? { bg: '#EFF6FF', text: '#1B4FDF', border: '#BFDBFE' }
                            : app.status === 'rejected'
                            ? { bg: '#FEF2F2', text: '#DC2626', border: '#FCA5A5' }
                            : { bg: '#FEF3C7', text: '#B45309', border: '#FDE68A' };

                        return (
                          <div
                            key={app.id}
                            style={{
                              backgroundColor: '#FFFFFF',
                              border: '1px solid #E2E8F0',
                              borderLeft: '4px solid #1B4FDF',
                              padding: '14px 16px',
                              borderRadius: 0,
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                justifyContent: 'space-between',
                                gap: '12px',
                                marginBottom: '8px',
                              }}
                            >
                              <div>
                                <h4
                                  style={{
                                    fontSize: '14px',
                                    fontWeight: 700,
                                    color: '#0F172A',
                                    margin: 0,
                                  }}
                                >
                                  {app.job_title || 'Job Application'}
                                </h4>
                                <div
                                  style={{
                                    fontSize: '12px',
                                    color: '#475569',
                                    marginTop: '2px',
                                    display: 'flex',
                                    gap: '12px',
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                  }}
                                >
                                  <span>🏢 {app.job_company || 'Employer'}</span>
                                  {app.job_location && <span>📍 {app.job_location}</span>}
                                  {app.salary_min && (
                                    <span>
                                      💰 ₹{Number(app.salary_min).toLocaleString()}
                                      {app.salary_max
                                        ? ` - ₹${Number(app.salary_max).toLocaleString()}`
                                        : ''}
                                      /mo
                                    </span>
                                  )}
                                </div>
                              </div>

                              <span
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  padding: '3px 8px',
                                  borderRadius: 0,
                                  backgroundColor: statusColor.bg,
                                  color: statusColor.text,
                                  border: `1px solid ${statusColor.border}`,
                                  textTransform: 'uppercase',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {app.status || 'applied'}
                              </span>
                            </div>

                            {/* Additional metadata row */}
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                fontSize: '11px',
                                color: '#64748B',
                                borderTop: '1px solid #F1F5F9',
                                paddingTop: '8px',
                                marginTop: '8px',
                                flexWrap: 'wrap',
                                gap: '8px',
                              }}
                            >
                              <span>
                                Applied:{' '}
                                {app.applied_at
                                  ? new Date(app.applied_at).toLocaleDateString('en-IN', {
                                      day: 'numeric',
                                      month: 'short',
                                      year: 'numeric',
                                    })
                                  : '—'}
                              </span>

                              {app.interview_date && (
                                <span style={{ color: '#1B4FDF', fontWeight: 600 }}>
                                  Interview: {app.interview_date} {app.interview_time || ''}
                                </span>
                              )}

                              {app.reject_reason && (
                                <span style={{ color: '#DC2626' }}>
                                  Reason: {app.reject_reason}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Employer Received Applications Callout (if Employer) */}
                  {profile.role === 'employer' && receivedApplications.length > 0 && (
                    <div style={{ marginTop: '16px' }}>
                      <div
                        style={{
                          fontSize: '13px',
                          fontWeight: 700,
                          color: '#0F172A',
                          textTransform: 'uppercase',
                          letterSpacing: '0.5px',
                          marginBottom: '8px',
                        }}
                      >
                        Applicants Received On Employer's Jobs ({receivedApplications.length})
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {receivedApplications.map((rec: any) => (
                          <div
                            key={rec.id}
                            style={{
                              backgroundColor: '#F8FAFC',
                              border: '1px solid #E2E8F0',
                              padding: '10px 14px',
                              fontSize: '12px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                            }}
                          >
                            <div>
                              <strong>{rec.applicant_name}</strong> applied for{' '}
                              <span style={{ color: '#1B4FDF' }}>{rec.job_title}</span>
                              <div style={{ fontSize: '11px', color: '#64748B' }}>
                                {rec.applicant_email} {rec.applicant_phone ? `• ${rec.applicant_phone}` : ''}
                              </div>
                            </div>
                            <span
                              style={{
                                fontSize: '11px',
                                fontWeight: 700,
                                textTransform: 'uppercase',
                                color: '#1B4FDF',
                              }}
                            >
                              {rec.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: SAVED JOBS */}
              {activeTab === 'saved_jobs' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: '#F8FAFC',
                      padding: '10px 14px',
                      border: '1px solid #E2E8F0',
                    }}
                  >
                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A' }}>
                      Bookmarked / Saved Jobs ({savedJobs.length})
                    </span>
                    <span style={{ fontSize: '11px', color: '#64748B' }}>
                      Jobs saved by user for future applications
                    </span>
                  </div>

                  {/* Section Divider */}
                  <div style={{ height: 1, backgroundColor: '#94A3B8', margin: '4px 0' }} />

                  {savedJobs.length === 0 ? (
                    <div
                      style={{
                        padding: '40px 20px',
                        textAlign: 'center',
                        backgroundColor: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                      }}
                    >
                      <Bookmark size={32} color="#94A3B8" style={{ marginBottom: '8px' }} />
                      <div style={{ fontSize: '14px', fontWeight: 600, color: '#334155' }}>
                        No saved jobs recorded
                      </div>
                      <p style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
                        This user has not bookmarked or saved any job postings yet.
                      </p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {savedJobs.map((sj: any) => (
                        <div
                          key={sj.saved_id}
                          style={{
                            backgroundColor: '#FFFFFF',
                            border: '1px solid #E2E8F0',
                            borderLeft: '4px solid #1B4FDF',
                            padding: '14px 16px',
                            borderRadius: 0,
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              justifyContent: 'space-between',
                              gap: '12px',
                            }}
                          >
                            <div>
                              <h4
                                style={{
                                  fontSize: '14px',
                                  fontWeight: 700,
                                  color: '#0F172A',
                                  margin: 0,
                                }}
                              >
                                {sj.title || 'Untitled Job'}
                              </h4>
                              <div
                                style={{
                                  fontSize: '12px',
                                  color: '#475569',
                                  marginTop: '3px',
                                  display: 'flex',
                                  gap: '12px',
                                  alignItems: 'center',
                                  flexWrap: 'wrap',
                                }}
                              >
                                <span>🏢 {sj.company || 'Employer'}</span>
                                {sj.location && <span>📍 {sj.location}</span>}
                                {sj.salary_min && (
                                  <span>
                                    💰 ₹{Number(sj.salary_min).toLocaleString()}
                                    {sj.salary_max
                                      ? ` - ₹${Number(sj.salary_max).toLocaleString()}`
                                      : ''}
                                    /mo
                                  </span>
                                )}
                                {sj.job_type && <span>⏱ {sj.job_type}</span>}
                              </div>
                            </div>

                            <span
                              style={{
                                fontSize: '11px',
                                fontWeight: 700,
                                padding: '2px 8px',
                                backgroundColor: '#EFF6FF',
                                color: '#1B4FDF',
                                border: '1px solid #BFDBFE',
                                textTransform: 'uppercase',
                              }}
                            >
                              {sj.job_status || 'ACTIVE'}
                            </span>
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              fontSize: '11px',
                              color: '#64748B',
                              borderTop: '1px solid #F1F5F9',
                              paddingTop: '8px',
                              marginTop: '8px',
                            }}
                          >
                            <span>
                              Saved on:{' '}
                              {sj.saved_at
                                ? new Date(sj.saved_at).toLocaleDateString('en-IN', {
                                    day: 'numeric',
                                    month: 'short',
                                    year: 'numeric',
                                  })
                                : '—'}
                            </span>
                            {sj.job_id && (
                              <button
                                type="button"
                                onClick={() => copyToClipboard(sj.job_id, `job_${sj.saved_id}`)}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: '#1B4FDF',
                                  fontSize: '11px',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                              >
                                {copiedId === `job_${sj.saved_id}` ? (
                                  <Check size={11} />
                                ) : (
                                  <Copy size={11} />
                                )}
                                Copy Job ID
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: SUPPORT TICKETS */}
              {activeTab === 'support_tickets' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: '#F8FAFC',
                      padding: '10px 14px',
                      border: '1px solid #E2E8F0',
                    }}
                  >
                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A' }}>
                      Support Inquiries & Tickets ({supportTickets.length})
                    </span>
                    <span style={{ fontSize: '11px', color: '#64748B' }}>
                      Tickets submitted by user or linked by verified email
                    </span>
                  </div>

                  {/* Section Divider */}
                  <div style={{ height: 1, backgroundColor: '#94A3B8', margin: '4px 0' }} />

                  {supportTickets.length === 0 ? (
                    <div
                      style={{
                        padding: '40px 20px',
                        textAlign: 'center',
                        backgroundColor: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                      }}
                    >
                      <LifeBuoy size={32} color="#94A3B8" style={{ marginBottom: '8px' }} />
                      <div style={{ fontSize: '14px', fontWeight: 600, color: '#334155' }}>
                        No support tickets found
                      </div>
                      <p style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
                        This user has never raised any support tickets or disputes.
                      </p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {supportTickets.map((t: any) => {
                        const statusColor =
                          t.status === 'resolved' || t.status === 'closed'
                            ? { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0' }
                            : t.status === 'in_progress'
                            ? { bg: '#EFF6FF', text: '#1B4FDF', border: '#BFDBFE' }
                            : t.status === 'waiting_for_user'
                            ? { bg: '#FFFBEB', text: '#D97706', border: '#FDE68A' }
                            : { bg: '#FEF2F2', text: '#DC2626', border: '#FCA5A5' };

                        const priorityColor =
                          t.priority === 'high'
                            ? { bg: '#FEF2F2', text: '#DC2626' }
                            : t.priority === 'medium'
                            ? { bg: '#FFFBEB', text: '#D97706' }
                            : { bg: '#F1F5F9', text: '#475569' };

                        return (
                          <div
                            key={t.id}
                            style={{
                              backgroundColor: '#FFFFFF',
                              border: '1px solid #E2E8F0',
                              borderLeft: '4px solid #1B4FDF',
                              padding: '14px 16px',
                              borderRadius: 0,
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                justifyContent: 'space-between',
                                gap: '12px',
                                marginBottom: '6px',
                              }}
                            >
                              <div>
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    marginBottom: '4px',
                                    flexWrap: 'wrap',
                                  }}
                                >
                                  <span
                                    style={{
                                      fontFamily: 'monospace',
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      padding: '2px 6px',
                                      backgroundColor: '#F1F5F9',
                                      border: '1px solid #CBD5E1',
                                      color: '#0F172A',
                                    }}
                                  >
                                    #{t.ticket_number}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: '11px',
                                      fontWeight: 600,
                                      padding: '2px 6px',
                                      backgroundColor: priorityColor.bg,
                                      color: priorityColor.text,
                                      textTransform: 'uppercase',
                                    }}
                                  >
                                    {t.priority || 'medium'} priority
                                  </span>
                                  <span
                                    style={{
                                      fontSize: '11px',
                                      color: '#64748B',
                                      backgroundColor: '#F8FAFC',
                                      padding: '2px 6px',
                                      border: '1px solid #E2E8F0',
                                    }}
                                  >
                                    Category: {t.category}
                                  </span>
                                </div>
                                <h4
                                  style={{
                                    fontSize: '14px',
                                    fontWeight: 700,
                                    color: '#0F172A',
                                    margin: 0,
                                  }}
                                >
                                  {t.subject}
                                </h4>
                              </div>

                              <span
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  padding: '3px 8px',
                                  borderRadius: 0,
                                  backgroundColor: statusColor.bg,
                                  color: statusColor.text,
                                  border: `1px solid ${statusColor.border}`,
                                  textTransform: 'uppercase',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {t.status ? t.status.replace(/_/g, ' ') : 'open'}
                              </span>
                            </div>

                            {t.description && (
                              <p
                                style={{
                                  fontSize: '12px',
                                  color: '#475569',
                                  margin: '6px 0 10px 0',
                                  lineHeight: 1.4,
                                }}
                              >
                                {t.description}
                              </p>
                            )}

                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                fontSize: '11px',
                                color: '#64748B',
                                borderTop: '1px solid #F1F5F9',
                                paddingTop: '8px',
                                flexWrap: 'wrap',
                                gap: '8px',
                              }}
                            >
                              <span>
                                Created:{' '}
                                {t.created_at
                                  ? new Date(t.created_at).toLocaleString('en-IN', {
                                      day: 'numeric',
                                      month: 'short',
                                      year: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                  : '—'}
                              </span>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                {t.message_count !== undefined && (
                                  <span>{t.message_count} messages</span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => copyToClipboard(t.ticket_number, `tkt_${t.id}`)}
                                  style={{
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#1B4FDF',
                                    fontSize: '11px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                  }}
                                >
                                  {copiedId === `tkt_${t.id}` ? (
                                    <Check size={11} />
                                  ) : (
                                    <Copy size={11} />
                                  )}
                                  Copy Ticket #
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Drawer Footer Actions */}
        <div
          style={{
            padding: '16px 24px',
            borderTop: '1px solid #E2E8F0',
            backgroundColor: '#FFFFFF',
            display: 'flex',
            gap: '10px',
            alignItems: 'center',
            justifyContent: 'flex-end',
            flexWrap: 'wrap',
          }}
        >
          {profile.id && (
            <>
              {profile.status === 'BLOCKED' ? (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => onStatusChange(profile.id, 'ACTIVE', profile.name)}
                  style={{
                    borderColor: '#059669',
                    color: '#059669',
                    borderRadius: 0,
                    padding: '8px 16px',
                    fontSize: '13px',
                    fontWeight: 700,
                  }}
                >
                  <ShieldCheck size={14} style={{ marginRight: '6px' }} />
                  Unlock Account
                </button>
              ) : (
                <button
                  type="button"
                  className="btn"
                  onClick={() => onStatusChange(profile.id, 'BLOCKED', profile.name)}
                  style={{
                    backgroundColor: '#FEF2F2',
                    border: '1px solid #F87171',
                    color: '#DC2626',
                    borderRadius: 0,
                    padding: '8px 16px',
                    fontSize: '13px',
                    fontWeight: 700,
                  }}
                >
                  <ShieldAlert size={14} style={{ marginRight: '6px' }} />
                  Block Account
                </button>
              )}

              <button
                type="button"
                className="btn btn-outline"
                onClick={() => onResetPassword(profile.id, profile.name)}
                style={{
                  borderRadius: 0,
                  padding: '8px 16px',
                  fontSize: '13px',
                  fontWeight: 700,
                }}
              >
                <KeyRound size={14} style={{ marginRight: '6px' }} />
                Reset Password
              </button>

              <button
                type="button"
                className="btn"
                onClick={() => onDeleteUser(profile.id, profile.name)}
                style={{
                  backgroundColor: '#DC2626',
                  color: '#FFFFFF',
                  borderRadius: 0,
                  padding: '8px 16px',
                  fontSize: '13px',
                  fontWeight: 700,
                }}
              >
                <Trash2 size={14} style={{ marginRight: '6px' }} />
                Delete Permanently
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
export default UserDossierDrawer;
