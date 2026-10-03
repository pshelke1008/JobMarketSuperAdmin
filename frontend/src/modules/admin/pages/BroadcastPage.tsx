import React, { useState, useEffect } from 'react';
import { AdminApiService } from '../services/adminApi';
import { useToast } from '../../../hooks/useToast';
import { AdminConfirmationModal } from '../components/AdminConfirmationModal';
import { Megaphone } from 'lucide-react';

export const BroadcastPage: React.FC = () => {
  const { showToast } = useToast();

  const [targetAudience, setTargetAudience] = useState<'ALL' | 'WORKERS' | 'EMPLOYERS' | 'CATEGORY_WORKERS'>('ALL');
  const [category, setCategory] = useState('');
  const [categoriesList, setCategoriesList] = useState<any[]>([]);
  const [channels, setChannels] = useState<('IN_APP' | 'EMAIL' | 'PUSH')[]>(['IN_APP', 'EMAIL']);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [actionLink, setActionLink] = useState('');
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<any>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [historyLogs, setHistoryLogs] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const fetchHistory = async () => {
    try {
      setLoadingHistory(true);
      const logs = await AdminApiService.getBroadcastHistory({ page: 1, limit: 50 });
      setHistoryLogs(Array.isArray(logs) ? logs : []);
    } catch (err: any) {
      console.error('Failed to fetch broadcast history', err);
      setHistoryLogs([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    AdminApiService.getCategories()
      .then(res => setCategoriesList(Array.isArray(res) ? res : []))
      .catch(() => setCategoriesList([]));
    fetchHistory();
  }, []);

  const handleChannelToggle = (channel: 'IN_APP' | 'EMAIL' | 'PUSH') => {
    if (channels.includes(channel)) {
      if (channels.length === 1) {
        showToast('At least one channel must remain selected', 'warning');
        return;
      }
      setChannels(channels.filter(c => c !== channel));
    } else {
      setChannels([...channels, channel]);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) { showToast('Please enter a subject title', 'error'); return; }
    if (!message.trim()) { showToast('Please enter the message body', 'error'); return; }
    if (targetAudience === 'CATEGORY_WORKERS' && !category) {
      showToast('Please select a target industry category', 'error'); return;
    }
    setShowConfirmModal(true);
  };

  const executeSendBroadcast = async () => {
    try {
      setSending(true);
      setShowConfirmModal(false);
      const res = await AdminApiService.broadcastNotifications({
        targetAudience,
        category: targetAudience === 'CATEGORY_WORKERS' ? category : undefined,
        channels,
        subject: subject.trim(),
        message: message.trim(),
        actionLink: actionLink.trim() || undefined,
      });

      const count = res.totalRecipients ?? res.data?.totalRecipients ?? 0;
      showToast(res.message || `Broadcast dispatched to ${count} users!`, 'success');
      setLastResult(res);
      setSubject('');
      setMessage('');
      setActionLink('');
      fetchHistory();
    } catch (err: any) {
      console.error('Broadcast error:', err);
      showToast(err?.message || 'Failed to dispatch broadcast. Please try again.', 'error');
    } finally {
      setSending(false);
    }
  };

  const channelConfig = [
    {
      key: 'IN_APP' as const,
      label: 'In-App',
      sub: 'Bell & Notification Drawer',
    },
    {
      key: 'EMAIL' as const,
      label: 'Email',
      sub: 'Brevo SMTP Transactional',
    },
    {
      key: 'PUSH' as const,
      label: 'Push',
      sub: 'FCM Mobile Devices',
    },
  ];

  const audienceLabel = {
    ALL: 'All Platform Users',
    WORKERS: 'Workers / Candidates',
    EMPLOYERS: 'Employers / Recruiters',
    CATEGORY_WORKERS: `Workers in "${category || 'Selected Category'}"`,
  }[targetAudience];

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: '24px', background: '#fff', padding: '20px 28px', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: '800', color: '#0f172a', margin: 0 }}>
            Broadcast Notifications
          </h1>
          <p style={{ color: '#64748b', fontSize: '13px', margin: '4px 0 0' }}>
            Multi-channel announcement engine — In-App · Email · Push
          </p>
        </div>
        <span style={{ background: '#eff6ff', color: '#2563eb', padding: '6px 14px', borderRadius: '999px', fontSize: '12px', fontWeight: '700', border: '1px solid #bfdbfe' }}>
          SYSTEM BROADCAST
        </span>
      </div>

      {/* Success Banner */}
      {lastResult && (
        <div style={{ marginBottom: '18px', padding: '14px 20px', background: '#f0fdf4', border: '1px solid #86efac', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
          <div>
            <strong style={{ fontSize: '13px', color: '#15803d' }}>Broadcast Dispatched Successfully</strong>
            <div style={{ fontSize: '12px', color: '#166534', marginTop: '2px' }}>
              Sent to <strong>{lastResult.totalRecipients ?? 0}</strong> users ·
              In-App: <strong>{lastResult.inAppDelivered ?? 0}</strong> ·
              Push Queued: <strong>{lastResult.pushSent ?? 0}</strong>
            </div>
          </div>
          <button onClick={() => setLastResult(null)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#16a34a', cursor: 'pointer', fontSize: '20px', lineHeight: '1' }}>×</button>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 0.75fr', gap: '24px', alignItems: 'start' }}>
        {/* Form */}
        <div style={{ background: '#fff', padding: '28px', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
          <div style={{ paddingBottom: '16px', marginBottom: '22px', borderBottom: '1px solid #f1f5f9' }}>
            <h2 style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a', margin: '0 0 2px' }}>Compose Campaign</h2>
            <p style={{ fontSize: '12px', color: '#64748b', margin: 0 }}>Configure audience, channels, and message</p>
          </div>

          <form onSubmit={handleSendBroadcast} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Audience */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '7px', color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Target Audience</label>
              <select
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value as any)}
                style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '14px', background: '#f8fafc', color: '#0f172a', outline: 'none', cursor: 'pointer' }}
              >
                <option value="ALL">All Platform Users (Workers & Employers)</option>
                <option value="WORKERS">Workers / Candidates Only</option>
                <option value="EMPLOYERS">Employers / Hiring Managers Only</option>
                <option value="CATEGORY_WORKERS">Targeted Industry Category (Workers)</option>
              </select>
            </div>

            {/* Category */}
            {targetAudience === 'CATEGORY_WORKERS' && (
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '7px', color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Industry / Trade Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '14px', background: '#f8fafc', color: '#0f172a', outline: 'none' }}
                >
                  <option value="">Select Category...</option>
                  {categoriesList.map((cat) => (
                    <option key={cat.id || cat.name} value={cat.name}>{cat.name}</option>
                  ))}
                  <option value="Welder">Welder</option>
                  <option value="CNC Operator">CNC Operator</option>
                  <option value="Fitter">Fitter</option>
                  <option value="Electrician">Electrician</option>
                  <option value="Turner">Turner</option>
                </select>
              </div>
            )}

            {/* Channels */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '10px', color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Dispatch Channels</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                {channelConfig.map(ch => {
                  const active = channels.includes(ch.key);
                  return (
                    <label key={ch.key} style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '12px', borderRadius: '8px', border: active ? '2px solid #2563eb' : '1.5px solid #cbd5e1', background: active ? '#eff6ff' : '#fff', cursor: 'pointer', transition: 'all 0.15s' }}>
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => handleChannelToggle(ch.key)}
                        style={{ width: '16px', height: '16px', accentColor: '#2563eb', flexShrink: 0, marginTop: '2px' }}
                      />
                      <div>
                        <span style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: active ? '#1d4ed8' : '#0f172a' }}>{ch.label}</span>
                        <span style={{ fontSize: '10px', color: '#64748b' }}>{ch.sub}</span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Subject */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '7px', color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Subject *</label>
              <input
                type="text"
                placeholder="e.g., Special MIDC Industrial Hiring Drive"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                required
                style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '14px', background: '#fff', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            {/* Action Link */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '7px', color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Action URL <span style={{ color: '#94a3b8', fontWeight: '400', textTransform: 'none' }}>(optional)</span></label>
              <input
                type="text"
                placeholder="e.g., /jobs or /dashboard?tab=applied"
                value={actionLink}
                onChange={(e) => setActionLink(e.target.value)}
                style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '14px', background: '#fff', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            {/* Message */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '7px', color: '#334155', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Message Body *</label>
              <textarea
                rows={5}
                placeholder="Write your announcement message..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
                style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '14px', background: '#fff', color: '#0f172a', resize: 'vertical', fontFamily: 'inherit', outline: 'none', lineHeight: '1.5', boxSizing: 'border-box' }}
              />
              <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px', textAlign: 'right' }}>{message.length} chars</div>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={sending || !subject.trim() || !message.trim()}
              style={{
                width: '100%', padding: '13px', borderRadius: '8px',
                background: (sending || !subject.trim() || !message.trim()) ? '#94a3b8' : 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                color: '#fff', border: 'none', fontSize: '14px', fontWeight: '700',
                cursor: (sending || !subject.trim() || !message.trim()) ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                transition: 'all 0.2s', marginTop: '4px'
              }}
            >
              {sending ? 'Dispatching Campaign...' : 'Send Broadcast Campaign'}
            </button>
          </form>
        </div>

        {/* Right Panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Live Preview */}
          <div style={{ background: '#fff', padding: '18px', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <span style={{ fontSize: '11px', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Live Preview</span>
              <span style={{ fontSize: '10px', background: '#eff6ff', color: '#2563eb', padding: '2px 8px', borderRadius: '4px', fontWeight: '700', border: '1px solid #bfdbfe' }}>{targetAudience}</span>
            </div>

            <div style={{ background: '#f8fafc', borderRadius: '8px', padding: '13px', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <strong style={{ fontSize: '13px', color: '#0f172a' }}>{subject || 'Subject Title'}</strong>
                <span style={{ fontSize: '10px', color: '#94a3b8' }}>Now</span>
              </div>
              <p style={{ fontSize: '12px', color: '#475569', margin: '0 0 8px', lineHeight: '1.5' }}>
                {message || 'Your broadcast message will appear here...'}
              </p>
              {actionLink && <span style={{ fontSize: '11px', color: '#2563eb', fontWeight: '700' }}>View Details →</span>}
            </div>

            <div style={{ marginTop: '10px', display: 'flex', gap: '6px' }}>
              {channels.map(ch => (
                <span key={ch} style={{ fontSize: '10px', fontWeight: '700', padding: '2px 8px', borderRadius: '4px', background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe' }}>{ch}</span>
              ))}
            </div>
          </div>

          {/* History */}
          <div style={{ background: '#fff', padding: '18px', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid #f1f5f9' }}>
              <span style={{ fontSize: '11px', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Broadcast History</span>
              <button onClick={fetchHistory} style={{ fontSize: '11px', color: '#2563eb', border: '1px solid #bfdbfe', background: '#eff6ff', borderRadius: '6px', padding: '4px 10px', fontWeight: '700', cursor: 'pointer' }}>
                Refresh
              </button>
            </div>

            {loadingHistory ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>Loading history...</div>
            ) : historyLogs.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', background: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1', fontSize: '12px' }}>
                No broadcasts sent yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '420px', overflowY: 'auto' }}>
                {historyLogs.map((log: any, idx: number) => {
                  const meta = typeof log.details === 'string' ? JSON.parse(log.details || '{}') : (log.details || {});
                  const title = log.subject || meta.subject || log.title || 'System Broadcast';
                  const msg = log.message || meta.message || '';
                  const recipients = log.totalRecipients ?? meta.totalRecipients ?? log.total_recipients ?? 0;
                  const audience = log.targetAudience || meta.targetAudience || 'ALL';
                  const chs: string[] = log.channels || meta.channels || ['IN_APP'];
                  const createdAt = log.created_at
                    ? new Date(log.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                    : 'Recent';

                  return (
                    <div key={log.id || idx} style={{ padding: '11px 13px', borderRadius: '8px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
                        <strong style={{ fontSize: '13px', color: '#0f172a', flex: 1 }}>{title}</strong>
                        <span style={{ fontSize: '10px', background: '#eff6ff', color: '#2563eb', padding: '2px 6px', borderRadius: '4px', fontWeight: '700', border: '1px solid #bfdbfe', whiteSpace: 'nowrap' }}>{audience}</span>
                      </div>
                      {msg && (
                        <p style={{ fontSize: '11px', color: '#64748b', margin: '0 0 6px', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                          {msg}
                        </p>
                      )}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                        {chs.map((ch: string) => (
                          <span key={ch} style={{ fontSize: '9px', fontWeight: '700', padding: '2px 5px', borderRadius: '3px', background: '#f0fdf4', color: '#16a34a', border: '1px solid #86efac' }}>{ch}</span>
                        ))}
                        <span style={{ marginLeft: 'auto', fontSize: '11px', color: '#94a3b8' }}>
                          <strong style={{ color: '#475569' }}>{recipients}</strong> users · {createdAt}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      <AdminConfirmationModal
        isOpen={showConfirmModal}
        title="Dispatch Broadcast Announcement?"
        variant="primary"
        icon={<Megaphone size={26} />}
        confirmText="Yes, Send Broadcast"
        cancelText="Cancel"
        loading={sending}
        message={
          <div>
            You are about to dispatch this announcement to{' '}
            <strong>{audienceLabel}</strong> via{' '}
            <strong>{channels.join(', ')}</strong>.
            <br />
            <span style={{ fontSize: '12px', color: '#94a3b8', marginTop: '6px', display: 'block' }}>
              This action cannot be undone.
            </span>
          </div>
        }
        onConfirm={executeSendBroadcast}
        onCancel={() => setShowConfirmModal(false)}
      />
    </div>
  );
};
export default BroadcastPage;
