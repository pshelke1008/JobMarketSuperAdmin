import React, { useEffect, useState } from 'react';
import { AdminApiService, type Broadcast, type BroadcastChannel } from '../services/adminApi';
import { BroadcastResultDetails, BroadcastStatusLabel, describeBroadcast } from '../components/BroadcastResult';
import { useToast } from '../../../hooks/useToast';
import { showDateTime } from '../../../utils/adminDates';
import { LoadError, TablePager } from '../components/ListParts';
import { useLiveData } from '../hooks/useLiveData';
import { AdminConfirmationModal } from '../components/AdminConfirmationModal';
import { Megaphone } from 'lucide-react';

const HISTORY_LIMIT = 20;

export const BroadcastPage: React.FC = () => {
  const { showToast } = useToast();

  const [targetAudience, setTargetAudience] = useState<'ALL' | 'WORKERS' | 'EMPLOYERS' | 'CATEGORY_WORKERS' | 'ME'>('ALL');
  const [category, setCategory] = useState('');
  const [channels, setChannels] = useState<BroadcastChannel[]>(['IN_APP', 'EMAIL', 'PUSH']);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [actionLink, setActionLink] = useState('');
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<Broadcast | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const history = useLiveData(
    () => AdminApiService.getBroadcastHistory({ page: historyPage, limit: HISTORY_LIMIT }), String(historyPage)
  );
  const historyLogs = history.data?.data || [];
  const categories = useLiveData(() => AdminApiService.getWorkerCategories(), 'categories', {
    everyMs: 60_000, enabled: targetAudience === 'CATEGORY_WORKERS',
  });

  // Email and push go out in the background, so keep asking until everyone has a result
  const sendingId = lastResult && !lastResult.finished ? lastResult.id : null;
  useEffect(() => {
    if (!sendingId) return;
    const timer = setInterval(async () => {
      const latest = await AdminApiService.getBroadcast(sendingId).catch(() => null);
      if (!latest) return;
      setLastResult((shown) => (shown?.id === sendingId ? latest : shown));
      if (latest.finished) history.reload();
    }, 3000);
    return () => clearInterval(timer);
  }, [sendingId]);

  const handleChannelToggle = (channel: BroadcastChannel) => {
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

      const { label, tone } = describeBroadcast(res);
      showToast(
        res.totalRecipients ? `Broadcast to ${res.totalRecipients} users: ${label}` : 'Nobody matched this audience, so nothing was sent.',
        tone === 'good' ? 'success' : tone === 'bad' ? 'error' : 'info'
      );
      setLastResult(res);
      setSubject('');
      setMessage('');
      setActionLink('');
      history.reload();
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
      sub: 'Brevo, or Gmail as backup',
    },
    {
      key: 'PUSH' as const,
      label: 'Push',
      sub: 'Android app only for now',
    },
  ];

  const audienceLabel = {
    ALL: 'All Platform Users',
    WORKERS: 'Workers / Candidates',
    EMPLOYERS: 'Employers / Recruiters',
    ME: 'only your own account',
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

      {/* Result of the last broadcast, updated while it is being sent */}
      {lastResult && (
        <div style={{ marginBottom: '18px', padding: '14px 20px', background: '#fff', border: '1px solid #cbd5e1', borderRadius: '8px', display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
          <div role="status" style={{ flex: 1 }}>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'baseline', marginBottom: '6px' }}>
              <strong style={{ fontSize: '13px', color: '#0f172a' }}>{lastResult.subject}</strong>
              <BroadcastStatusLabel broadcast={lastResult} />
            </div>
            <BroadcastResultDetails broadcast={lastResult} />
          </div>
          <button onClick={() => setLastResult(null)} aria-label="Close" style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: '20px', lineHeight: '1' }}>×</button>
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
                <option value="ME">Only me (test)</option>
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
                  <option value="">{categories.loading ? 'Loading...' : categories.data?.length === 0 ? 'No categories or trades saved yet' : 'Select Category...'}</option>
                    {(categories.data || []).map((name) => <option key={name} value={name}>{name}</option>)}
                  </select>
                  {categories.error && <LoadError message={categories.error} onRetry={categories.reload} />}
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
                maxLength={255}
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
              <button onClick={history.reload} style={{ fontSize: '11px', color: '#2563eb', border: '1px solid #bfdbfe', background: '#eff6ff', borderRadius: '6px', padding: '4px 10px', fontWeight: '700', cursor: 'pointer' }}>
                Refresh
              </button>
            </div>

            {history.data && history.error && <LoadError stale message={history.error} onRetry={history.reload} />}
            {history.loading ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>Loading history...</div>
            ) : !history.data ? (
              <LoadError message={history.error || ''} onRetry={history.reload} />
            ) : historyLogs.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', background: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1', fontSize: '12px' }}>
                No broadcasts sent yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '420px', overflowY: 'auto' }}>
                {historyLogs.map((log) => (
                  <div key={log.id} style={{ padding: '11px 13px', borderRadius: '8px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
                      <strong style={{ fontSize: '13px', color: '#0f172a', flex: 1 }}>{log.subject}</strong>
                      <span style={{ fontSize: '10px', background: '#eff6ff', color: '#2563eb', padding: '2px 6px', borderRadius: '4px', fontWeight: '700', border: '1px solid #bfdbfe', whiteSpace: 'nowrap' }}>{log.targetAudience}</span>
                    </div>
                    {log.message && (
                      <p style={{ fontSize: '11px', color: '#64748b', margin: '0 0 6px', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                        {log.message}
                      </p>
                    )}
                    <BroadcastResultDetails broadcast={log} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px' }}>
                      <BroadcastStatusLabel broadcast={log} />
                      <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                        <strong style={{ color: '#475569' }}>{log.totalRecipients ?? '—'}</strong> users · {showDateTime(log.created_at)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {history.data && history.data.total > HISTORY_LIMIT && (
              <TablePager
                shown={historyLogs.length} total={history.data.total} what="broadcasts" page={historyPage} limit={HISTORY_LIMIT} onPage={setHistoryPage}
              />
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
