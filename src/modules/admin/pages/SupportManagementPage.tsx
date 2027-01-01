import React, { useState, useEffect, useRef } from 'react';
import { useToast } from '../../../hooks/useToast';
import { showDateTime } from '../../../utils/adminDates';
import { AdminConfirmationModal } from '../components/AdminConfirmationModal';
import { LoadError } from '../components/ListParts';
import { useLiveData } from '../hooks/useLiveData';
import { AdminApiService } from '../services/adminApi';
import { isAdminRole } from '../../../types';

interface SupportTicket {
  id: string;
  ticket_number: string;
  user_id: string | null;
  full_name: string;
  email: string;
  phone: string | null;
  category: string;
  subject: string;
  description: string;
  attachment: string | null;
  preferred_contact: string;
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'waiting_for_user' | 'resolved' | 'closed';
  assigned_admin: string | null;
  created_at: string;
  updated_at: string;
  last_reply_at: string;
  last_message_at?: string;
  last_message?: string;
  last_message_sender_name?: string;
  last_message_sender_role?: string;
  device: string | null;
  browser: string | null;
}

interface SupportMessage {
  id: string;
  ticket_id: string;
  sender_id: string | null;
  message: string;
  attachment: string | null;
  seen: boolean;
  created_at: string;
  sender_name?: string;
  sender_role?: string;
}

const getAttachmentName = (attachment: string): string => {
  if (attachment.startsWith('data:')) {
    const mimeType = attachment.match(/^data:([^;,]+)/)?.[1];
    return mimeType?.startsWith('image/') ? 'Attached image' : `Attached ${mimeType?.split('/')[1] || 'file'}`;
  }
  try {
    const name = decodeURIComponent(new URL(attachment).pathname.split('/').pop() || '');
    return name || 'Open attachment';
  } catch {
    return 'Open attachment';
  }
};

const isImageAttachment = (attachment: string): boolean => {
  if (attachment.startsWith('data:image/')) return true;
  try {
    return /\.(avif|gif|jpe?g|png|svg|webp)$/i.test(new URL(attachment).pathname);
  } catch {
    return false;
  }
};

const SupportAttachment: React.FC<{
  attachment: string;
  onPreview: (attachment: string) => void;
}> = ({ attachment, onPreview }) => {
  const image = isImageAttachment(attachment);
  const name = getAttachmentName(attachment);

  return (
    <div style={{ marginTop: '8px' }}>
      {image ? (
        <>
          <button
            type="button"
            onClick={() => onPreview(attachment)}
            aria-label={`Preview ${name}`}
            style={{ padding: 0, border: 0, background: 'none', cursor: 'zoom-in' }}
          >
            <img
              src={attachment}
              alt={name}
              style={{
                maxWidth: '100%',
                maxHeight: '220px',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                objectFit: 'cover',
                display: 'block'
              }}
            />
          </button>
        </>
      ) : (
        <div style={{ padding: '10px', borderRadius: '6px', border: '1px solid var(--border)' }}>
          <span style={{ display: 'block', marginBottom: '6px', fontSize: '12px' }}>{name}</span>
          <a href={attachment} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary)', fontSize: '12px', fontWeight: 600 }}>
            Open attachment
          </a>
        </div>
      )}
      {image && (
        <div style={{ marginTop: '6px' }}>
          <button
            type="button"
            onClick={() => onPreview(attachment)}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              color: 'var(--primary)',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '11.5px'
            }}
          >
            Open image preview
          </button>
        </div>
      )}
    </div>
  );
};

const PAGE_SIZE = 10;
const EXPORT_LIMIT = 5000;

/** A cell for a CSV file. A spreadsheet would run text that starts like a formula, so that gets a quote in front. */
const csvCell = (value: unknown): string => {
  const text = String(value ?? '');
  return `"${(/^[=@\t\r]|^[+-](?!\d[\d\s-]*$)/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

export const SupportManagementPage: React.FC = () => {
  const { showToast } = useToast();

  // Delete confirmation modal state
  const [deleteTicketModal, setDeleteTicketModal] = useState<{
    isOpen: boolean;
    ticketId: string;
    ticketNumber: string;
  }>({ isOpen: false, ticketId: '', ticketNumber: '' });
  const [isDeletingTicket, setIsDeletingTicket] = useState(false);
  const [exporting, setExporting] = useState(false);
  
  // Filters State
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [searchText, setSearchText] = useState('');
  const [activeSearch, setActiveSearch] = useState('');

  const filters = { status: statusFilter, priority: priorityFilter, category: categoryFilter, assignedAdmin: assigneeFilter, search: activeSearch };
  const question = JSON.stringify(filters);
  // How many tickets are loaded so far. It grows when the list is scrolled to its end.
  const wanted = useRef({ question, count: PAGE_SIZE });
  if (wanted.current.question !== question) wanted.current = { question, count: PAGE_SIZE };
  const list = useLiveData(() => AdminApiService.getTickets(filters, wanted.current.count), question);
  const tickets: SupportTicket[] = list.data?.tickets || [];
  const totalTickets = list.data?.total || 0;
  const [loadingMore, setLoadingMore] = useState(false);

  const analytics = useLiveData(() => AdminApiService.getSupportAnalytics(), 'counts');
  const admins = useLiveData<{ data: { id: string; name: string; email: string }[] }>(
    () => AdminApiService.getUsers({ role: 'admin', status: 'ACTIVE', limit: 100, sortBy: 'name', sortOrder: 'ASC' }), 'admins', { everyMs: 60_000 }
  );
  const adminList = (admins.data?.data || []).map(({ id, name, email }) => ({ id, name: name || email }));

  // The open ticket: the row from the list until its conversation has loaded
  const [openTicket, setOpenTicket] = useState<SupportTicket | null>(null);
  const details = useLiveData<{ ticket: SupportTicket; messages: SupportMessage[] }>(
    () => AdminApiService.getTicket(openTicket!.id), openTicket?.id || '', { everyMs: 8000, enabled: Boolean(openTicket) }
  );
  const selectedTicket = openTicket && (details.data?.ticket || openTicket);
  const messages = (openTicket && details.data?.messages) || [];

  const [replyText, setReplyText] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);
  
  // Reply attachment state
  const [replyBase64, setReplyBase64] = useState<string | undefined>(undefined);
  const [replyFileName, setReplyFileName] = useState<string | undefined>(undefined);
  const replyFileInputRef = useRef<HTMLInputElement>(null);

  // Fullscreen Image Preview Lightbox State (No Download Triggered)
  const [previewImage, setPreviewImage] = useState<string | null>(null);


  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveSearch(searchText.trim());
    list.reload();
  };

  const refreshAll = () => Promise.all([list.reload(), analytics.reload(), details.reload()]);

  const handleScroll = async (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop > clientHeight + 40 || loadingMore || tickets.length >= totalTickets) return;
    setLoadingMore(true);
    wanted.current.count = tickets.length + PAGE_SIZE;
    await list.reload();
    setLoadingMore(false);
  };

  const chatRef = useRef<HTMLDivElement>(null);

  // Shows the newest message when a ticket opens or a message arrives, without moving the page itself
  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: 'smooth' });
  }, [openTicket?.id, messages.length]);

  const clearReply = () => {
    setReplyText('');
    setReplyBase64(undefined);
    setReplyFileName(undefined);
    if (replyFileInputRef.current) replyFileInputRef.current.value = '';
  };

  const handleTicketClick = (ticket: SupportTicket) => {
    if (ticket.id === openTicket?.id) return;
    clearReply(); // A reply written for one person never goes to the next
    setOpenTicket(ticket);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      if (file.size > 10 * 1024 * 1024) {
        showToast('File size must be under 10MB', 'error');
        return;
      }
      setReplyFileName(file.name);
      const reader = new FileReader();
      reader.onloadend = () => {
        setReplyBase64(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSendAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() && !replyBase64) return;
    if (!selectedTicket) return;

    setIsSendingReply(true);
    try {
      await AdminApiService.replyToTicket({
        ticketId: selectedTicket.id, message: replyText, attachmentBase64: replyBase64, attachmentName: replyFileName,
      });
      clearReply();
      await refreshAll();
    } catch (err: any) {
      showToast(err.message || 'Failed to send reply', 'error');
    } finally {
      setIsSendingReply(false);
    }
  };

  const change = async (action: () => Promise<unknown>, done: string) => {
    try {
      await action();
      showToast(done, 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to change the ticket', 'error');
    }
    await refreshAll();
  };
  const handleAssignAdmin = (adminId: string) => selectedTicket &&
    change(() => AdminApiService.assignTicket(selectedTicket.id, adminId), adminId ? 'Ticket assigned successfully' : 'Ticket is no longer assigned');
  const handleUpdateStatus = (status: string) => selectedTicket &&
    change(() => AdminApiService.updateTicket(selectedTicket.id, { status }), 'Status updated successfully');
  const handleUpdatePriority = (priority: string) => selectedTicket &&
    change(() => AdminApiService.updateTicket(selectedTicket.id, { priority }), 'Priority updated successfully');

  const handleDeleteTicket = (id: string, ticketNumber: string) => {
    setDeleteTicketModal({ isOpen: true, ticketId: id, ticketNumber });
  };

  const handleConfirmDeleteTicket = async () => {
    if (!deleteTicketModal.ticketId) return;
    setIsDeletingTicket(true);
    try {
      await AdminApiService.deleteTicket(deleteTicketModal.ticketId);
      showToast('Ticket deleted successfully', 'success');
      setOpenTicket(null);
      await Promise.all([list.reload(), analytics.reload()]);
    } catch (err: any) {
      showToast(err.message || 'Failed to delete ticket', 'error');
    } finally {
      setIsDeletingTicket(false);
      setDeleteTicketModal({ isOpen: false, ticketId: '', ticketNumber: '' });
    }
  };

  /** Every ticket that matches the filters, not only the ones scrolled into view. */
  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const { tickets: all, total } = await AdminApiService.getTickets(filters, EXPORT_LIMIT);
      if (!all.length) {
        showToast('No tickets to export', 'error');
        return;
      }
      const rows = [
        ['Ticket Number', 'Full Name', 'Email', 'Phone', 'Category', 'Subject', 'Priority', 'Status', 'Created At'],
        ...all.map((t) => [t.ticket_number, t.full_name, t.email, t.phone, t.category, t.subject, t.priority, t.status, showDateTime(t.created_at)]),
      ];
      // The mark at the start makes Excel read Hindi and Marathi text correctly
      const file = new Blob(['\ufeff', rows.map((row) => row.map(csvCell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = `support_tickets_${new Date().toISOString().split('T')[0]}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      showToast(all.length < total ? `Exported the newest ${all.length} of ${total} tickets` : `Exported ${all.length} tickets`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to export the tickets', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      
      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: '28px', fontWeight: '800', color: 'var(--text-primary)' }}>Support Tickets</h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: '4px' }}>Resolve candidate and employer help desk inquiries</p>
        </div>
        <button className="btn btn-primary" onClick={handleExportCSV} disabled={exporting} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          Export CSV
        </button>
      </div>

      {/* Analytics Dashboard Grid */}
      {analytics.error && <LoadError stale={Boolean(analytics.data)} message={analytics.error} onRetry={analytics.reload} />}
      {analytics.data && (
        <div className="admin-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
          <div className="stat-card-premium">
            <div className="stat-card-header">
              <span className="stat-card-title">Total Tickets</span>
            </div>
            <div className="stat-card-body">
              <span className="stat-card-number">{analytics.data.total}</span>
            </div>
          </div>
          <div className="stat-card-premium">
            <div className="stat-card-header">
              <span className="stat-card-title" style={{ color: 'var(--primary)' }}>Open Tickets</span>
            </div>
            <div className="stat-card-body">
              <span className="stat-card-number" style={{ color: 'var(--primary)' }}>{analytics.data.open}</span>
            </div>
          </div>
          <div className="stat-card-premium">
            <div className="stat-card-header">
              <span className="stat-card-title" style={{ color: 'var(--warning)' }}>In Progress</span>
            </div>
            <div className="stat-card-body">
              <span className="stat-card-number" style={{ color: 'var(--warning)' }}>{analytics.data.in_progress}</span>
            </div>
          </div>
          <div className="stat-card-premium">
            <div className="stat-card-header">
              <span className="stat-card-title" style={{ color: 'var(--success)' }}>Resolved</span>
            </div>
            <div className="stat-card-body">
              <span className="stat-card-number" style={{ color: 'var(--success)' }}>{analytics.data.resolved}</span>
            </div>
          </div>
          <div className="stat-card-premium">
            <div className="stat-card-header">
              <span className="stat-card-title">Closed</span>
            </div>
            <div className="stat-card-body">
              <span className="stat-card-number">{analytics.data.closed}</span>
            </div>
          </div>
          <div className="stat-card-premium">
            <div className="stat-card-header">
              <span className="stat-card-title" style={{ color: 'var(--accent)' }}>Resolution Rate</span>
            </div>
            <div className="stat-card-body">
              <span className="stat-card-number" style={{ color: 'var(--accent)' }}>{analytics.data.resolutionRate === null ? '—' : `${analytics.data.resolutionRate}%`}</span>
            </div>
          </div>
        </div>
      )}

      {/* Main Layout Workspace */}
      <div style={{ display: 'grid', gridTemplateColumns: selectedTicket ? '4fr 5fr' : '1fr', gap: '24px', alignItems: 'start' }}>
        
        {/* Left Column: Tickets Queue list */}
        <div className="admin-card" style={{ margin: 0, padding: '24px' }}>
          
          {/* Filters Bar */}
          <form onSubmit={handleSearchSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '24px' }}>
            <div style={{ display: 'flex', gap: '12px' }}>
              <input
                type="text"
                className="form-input"
                placeholder="Search ticket, email, name..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                style={{ flex: 1 }}
              />
              <button type="submit" className="btn btn-secondary" style={{ padding: '0 20px' }}>Search</button>
            </div>
            
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '12px' }}>
              <select className="form-input" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); }} style={{ background: 'var(--surface)', fontSize: '13px' }}>
                <option value="">All Statuses</option>
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="waiting_for_user">Waiting for User</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>

              <select className="form-input" value={priorityFilter} onChange={(e) => { setPriorityFilter(e.target.value); }} style={{ background: 'var(--surface)', fontSize: '13px' }}>
                <option value="">All Priorities</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>

              <select className="form-input" value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); }} style={{ background: 'var(--surface)', fontSize: '13px' }}>
                <option value="">All Categories</option>
                {(analytics.data?.categories || []).map(({ category, count }: { category: string; count: number }) => (
                  <option key={category} value={category}>{category} ({count})</option>
                ))}
              </select>

              <select className="form-input" value={assigneeFilter} onChange={(e) => { setAssigneeFilter(e.target.value); }} style={{ background: 'var(--surface)', fontSize: '13px' }}>
                <option value="">All Assignees</option>
                <option value="unassigned">Unassigned</option>
                {adminList.map(a => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
          </form>

          {/* Ticket Listings Queue (Infinite Scroll Container) */}
          {list.data && list.error && <LoadError stale message={list.error} onRetry={list.reload} />}
          {!list.data && list.error ? (
            <LoadError message={list.error} onRetry={list.reload} />
          ) : list.loading ? (
            <div style={{ textAlign: 'center', padding: '40px' }}>
              <svg className="animate-spin" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="3" style={{ animation: 'spin 1s linear infinite' }}>
                <circle cx="12" cy="12" r="10" stroke="rgba(0,0,0,0.1)"/>
                <path d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4" fill="currentColor"/>
              </svg>
            </div>
          ) : tickets.length > 0 ? (
            <div>
              <div
                onScroll={handleScroll}
                style={{
                  maxHeight: '650px',
                  overflowY: 'auto',
                  paddingRight: '6px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}
              >
                {tickets.map(t => {
                  const isSelected = selectedTicket?.id === t.id;
                  const latestSender = isAdminRole(t.last_message_sender_role)
                    ? 'Support team'
                    : (t.last_message_sender_name || t.full_name);
                  const latestMessage = t.last_message || t.description || 'No messages yet';
                  return (
                    <div
                      key={t.id}
                      onClick={() => handleTicketClick(t)}
                      style={{
                        padding: '16px',
                        borderRadius: '10px',
                        border: `1px solid ${isSelected ? 'var(--primary)' : 'var(--border)'}`,
                        background: isSelected ? 'rgba(52, 75, 253, 0.06)' : 'var(--bg-secondary)',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '8px', minWidth: 0 }}>
                          <span style={{ fontWeight: '700', fontSize: '15px', color: 'var(--text-primary)' }}>{t.subject}</span>
                          <span style={{ fontSize: '12px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{t.ticket_number}</span>
                        </div>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <span className={`status-badge status-${t.status}`} style={{ fontSize: '10px', padding: '3px 8px', borderRadius: '4px', textTransform: 'capitalize' }}>
                            {t.status.replace(/_/g, ' ')}
                          </span>
                          <span style={{ 
                            fontSize: '10px',
                            padding: '3px 8px',
                            borderRadius: '4px',
                            background: t.priority === 'high' ? 'rgba(231,76,60,0.15)' : (t.priority === 'medium' ? 'rgba(241,196,15,0.15)' : 'rgba(127,140,141,0.15)'),
                            color: t.priority === 'high' ? 'var(--danger)' : (t.priority === 'medium' ? 'var(--warning)' : 'var(--text-secondary)'),
                            fontWeight: '600',
                            textTransform: 'uppercase'
                          }}>
                            {t.priority}
                          </span>
                        </div>
                      </div>
                      
                      <p
                        title={`${latestSender}: ${latestMessage}`}
                        style={{
                          margin: 0,
                          fontSize: '13px',
                          color: 'var(--text-primary)',
                          lineHeight: 1.4,
                          overflow: 'hidden',
                          display: '-webkit-box',
                          WebkitBoxOrient: 'vertical',
                          WebkitLineClamp: 2,
                          wordBreak: 'break-word'
                        }}
                      >
                        <strong>{latestSender}:</strong> {latestMessage}
                      </p>
                      
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-tertiary)' }}>
                        <span>{t.full_name} &bull; {t.category}</span>
                        <span title="Sorted by most recent chat activity">
                          Last message: {showDateTime(t.last_message_at || t.last_reply_at || t.created_at)}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {loadingMore && (
                  <div style={{ textAlign: 'center', padding: '16px 0' }}>
                    <svg className="animate-spin" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="3" style={{ animation: 'spin 1s linear infinite' }}>
                      <circle cx="12" cy="12" r="10" stroke="rgba(0,0,0,0.1)"/>
                      <path d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4" fill="currentColor"/>
                    </svg>
                  </div>
                )}
              </div>

              {/* Status Footer info (Without Previous/Next buttons) */}
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '14px', marginTop: '16px', fontSize: '12px', color: 'var(--text-tertiary)', textAlign: 'center' }}>
                Loaded <strong>{tickets.length}</strong> of <strong>{totalTickets}</strong> total tickets
              </div>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-secondary)' }}>
              {Object.values(filters).some(Boolean) ? 'No support tickets match your filters.' : 'There are no support tickets yet.'}
            </div>
          )}
        </div>

        {/* Right Column: Ticket Conversation & Details (Stagnant / Sticky Panel Beside List) */}
        {selectedTicket && (
          <div className="admin-card" style={{ margin: 0, padding: '24px', display: 'flex', flexDirection: 'column', gap: '24px', border: '1px solid var(--border)', position: 'sticky', top: '84px' }}>
            
            {/* Meta Control Dashboard Panel */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: '8px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700' }}>Manage Ticket</h3>
                <button
                  onClick={() => handleDeleteTicket(selectedTicket.id, selectedTicket.ticket_number)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--danger)',
                    fontWeight: '600',
                    fontSize: '13px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  Delete Ticket
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '11px' }}>Status</label>
                  <select
                    className="form-input"
                    value={selectedTicket.status}
                    onChange={(e) => handleUpdateStatus(e.target.value)}
                    style={{ background: 'var(--surface)', fontSize: '13px', padding: '8px 12px' }}
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="waiting_for_user">Waiting for User</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '11px' }}>Priority</label>
                  <select
                    className="form-input"
                    value={selectedTicket.priority}
                    onChange={(e) => handleUpdatePriority(e.target.value)}
                    style={{ background: 'var(--surface)', fontSize: '13px', padding: '8px 12px' }}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: '11px' }}>Assigned Support Staff</label>
                <select
                  className="form-input"
                  value={selectedTicket.assigned_admin || ''}
                  onChange={(e) => handleAssignAdmin(e.target.value)}
                  style={{ background: 'var(--surface)', fontSize: '13px', padding: '8px 12px' }}
                >
                  <option value="">Unassigned</option>
                  {selectedTicket.assigned_admin && !adminList.some((a) => a.id === selectedTicket.assigned_admin) && (
                    <option value={selectedTicket.assigned_admin}>An admin who is no longer active</option>
                  )}
                  {adminList.map(a => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>

              {/* Sender info */}
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '12px', fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div><strong>Contact Name:</strong> {selectedTicket.full_name}</div>
                <div><strong>Email Address:</strong> <a href={`mailto:${selectedTicket.email}`} style={{ color: 'var(--primary)' }}>{selectedTicket.email}</a></div>
                {selectedTicket.phone && <div><strong>Phone Number:</strong> {selectedTicket.phone}</div>}
                <div><strong>Preferred Contact:</strong> {selectedTicket.preferred_contact}</div>
                <div><strong>Ticket Category:</strong> {selectedTicket.category}</div>
                <div><strong>Source Device:</strong> {selectedTicket.device || 'Not recorded'}{selectedTicket.browser ? ` (${selectedTicket.browser})` : ''}</div>
              </div>
            </div>

            {/* Conversation Thread */}
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: '700', marginBottom: '16px' }}>Conversation History</h3>
              
              <div ref={chatRef} style={{
                maxHeight: '380px',
                overflowY: 'auto',
                border: '1px solid var(--border)',
                borderRadius: '8px',
                padding: '16px',
                background: 'var(--surface)',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px'
              }}>
                
                {/* Original ticket request message */}
                <div style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border)',
                  borderRadius: '6px',
                  padding: '12px',
                  fontSize: '13px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-tertiary)', marginBottom: '6px', fontSize: '11px' }}>
                    <strong>{selectedTicket.full_name} &bull; Opening Message</strong>
                    <span>{showDateTime(selectedTicket.created_at)}</span>
                  </div>
                  <p style={{ margin: 0, color: 'var(--text-primary)', whiteSpace: 'pre-wrap', lineHeight: 1.4 }}>{selectedTicket.description}</p>
                  
                  {selectedTicket.attachment && (
                    <SupportAttachment attachment={selectedTicket.attachment} onPreview={setPreviewImage} />
                  )}
                </div>

                {/* List thread messages */}
                {!details.data && details.error ? (
                  <LoadError message={details.error} onRetry={details.reload} />
                ) : details.loading ? (
                  <div style={{ textAlign: 'center', padding: '24px' }}>
                    <svg className="animate-spin" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="3" style={{ animation: 'spin 1s linear infinite' }}>
                      <circle cx="12" cy="12" r="10" stroke="rgba(0,0,0,0.1)"/>
                      <path d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4" fill="currentColor"/>
                    </svg>
                  </div>
                ) : messages.length > 0 ? (
                  messages.map(m => {
                    const isMe = isAdminRole(m.sender_role) || Boolean(m.sender_id && selectedTicket.user_id && m.sender_id !== selectedTicket.user_id);
                    return (
                      <div
                        key={m.id}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignSelf: isMe ? 'flex-end' : 'flex-start',
                          maxWidth: '85%'
                        }}
                      >
                        <div style={{
                          fontSize: '10px',
                          color: 'var(--text-tertiary)',
                          marginBottom: '2px',
                          alignSelf: isMe ? 'flex-end' : 'flex-start'
                        }}>
                          <strong>{m.sender_name || 'Deleted account'}</strong> {isMe && '(Staff)'}
                        </div>
                        
                        <div style={{
                          padding: '10px 14px',
                          borderRadius: '8px',
                          background: isMe ? 'var(--primary)' : 'var(--bg-secondary)',
                          color: isMe ? '#ffffff' : 'var(--text-primary)',
                          border: isMe ? 'none' : '1px solid var(--border)',
                          fontSize: '13px',
                          lineHeight: 1.4,
                          wordBreak: 'break-word'
                        }}>
                          <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{m.message}</p>
                          {m.attachment && (
                            <SupportAttachment attachment={m.attachment} onPreview={setPreviewImage} />
                          )}
                        </div>
                        
                        <div style={{
                          fontSize: '9px',
                          color: 'var(--text-tertiary)',
                          marginTop: '2px',
                          alignSelf: isMe ? 'flex-end' : 'flex-start'
                        }}>
                          {showDateTime(m.created_at)} &bull; {m.seen ? 'Read' : 'Delivered'}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div style={{ textAlign: 'center', fontSize: '12px', color: 'var(--text-tertiary)', padding: '16px 0' }}>
                    No replies yet.
                  </div>
                )}
              </div>
            </div>

            {/* Reply Input Form */}
            {selectedTicket.status !== 'closed' && (
              <form onSubmit={handleSendAdminReply} style={{ display: 'flex', flexDirection: 'column', gap: '12px', borderTop: '1px solid var(--border)', paddingTop: '16px' }}>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end' }}>
                  <textarea
                    className="form-input"
                    placeholder="Type an official response to the user..."
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    style={{ flex: 1, minHeight: '60px', maxHeight: '120px' }}
                  />
                  <button
                    type="submit"
                    disabled={isSendingReply || (!replyText.trim() && !replyBase64)}
                    className="btn btn-primary"
                    style={{ height: '44px', padding: '0 24px' }}
                  >
                    Send Reply
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '13px' }}>
                  <button
                    type="button"
                    onClick={() => replyFileInputRef.current?.click()}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--primary)',
                      fontWeight: '600',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: 0
                    }}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
                    </svg>
                    Attach Document
                  </button>
                  <span style={{ color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '250px' }}>
                    {replyFileName || ''}
                  </span>
                </div>

                <input
                  type="file"
                  ref={replyFileInputRef}
                  onChange={handleFileChange}
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  style={{ display: 'none' }}
                />
              </form>
            )}

          </div>
        )}

      </div>

      {/* Fullscreen Big Window Image Preview Lightbox (No Download Triggered) */}
      {previewImage && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            backgroundColor: 'rgba(15, 23, 42, 0.88)',
            backdropFilter: 'blur(10px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px'
          }}
          onClick={() => setPreviewImage(null)}
        >
          <div
            style={{
              position: 'relative',
              maxWidth: '92vw',
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              backgroundColor: '#0F172A',
              borderRadius: '16px',
              padding: '16px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.6)',
              border: '1px solid rgba(255, 255, 255, 0.15)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Close Bar */}
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', color: '#FFFFFF' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '14px', fontWeight: 700, color: '#F8FAFC' }}>Attachment Full Preview</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                style={{
                  background: 'rgba(255, 255, 255, 0.15)',
                  border: 'none',
                  borderRadius: '50%',
                  width: '34px',
                  height: '34px',
                  color: '#FFFFFF',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '18px',
                  fontWeight: 'bold',
                  transition: 'background 0.2s'
                }}
              >
                ✕
              </button>
            </div>

            {/* High Resolution Image */}
            <img
              src={previewImage}
              alt="Attachment Full View"
              style={{
                maxWidth: '88vw',
                maxHeight: '80vh',
                objectFit: 'contain',
                borderRadius: '8px',
                backgroundColor: '#020617'
              }}
            />
          </div>
        </div>
      )}
      {/* DELETE TICKET CONFIRMATION MODAL */}
      <AdminConfirmationModal
        isOpen={deleteTicketModal.isOpen}
        title="Delete Support Ticket"
        message={
          <>
            Are you sure you want to <strong>permanently delete</strong> ticket{' '}
            <strong>{deleteTicketModal.ticketNumber}</strong>?{' '}
            All messages and history associated with this ticket will be permanently lost.
          </>
        }
        confirmText="Delete Ticket"
        cancelText="Cancel"
        variant="danger"
        loading={isDeletingTicket}
        onConfirm={handleConfirmDeleteTicket}
        onCancel={() => {
          if (!isDeletingTicket) setDeleteTicketModal({ isOpen: false, ticketId: '', ticketNumber: '' });
        }}
      />
    </div>
  );
};

export default SupportManagementPage;
