import React, { useEffect, useState, useCallback } from 'react';
import { isAdminRole } from '../../../types';
import { AdminApiService } from '../services/adminApi';
import { useToast } from '../../../hooks/useToast';
import { getInitials } from '../../../utils/helpers';
import { ResumePreviewModal } from '../../../components/profile/ResumePreviewModal';
import { AdminConfirmationModal } from '../components/AdminConfirmationModal';
import { UserDossierDrawer } from '../components/UserDossierDrawer';
import { ShieldAlert, ShieldCheck, Trash2, KeyRound, Eye } from 'lucide-react';

export const UserManagementPage: React.FC = () => {
  const [users, setUsers] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [loading, setLoading] = useState(true);
  const [previewResume, setPreviewResume] = useState<any>(null);
  const [previewUserId, setPreviewUserId] = useState<string>('');

  // Filters
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [verified, setVerified] = useState('');

  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerLoading, setDrawerLoading] = useState(false);

  // In-Screen Professional Confirmation Modal State
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: React.ReactNode;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'primary' | 'success' | 'info';
    icon?: React.ReactNode;
    loading?: boolean;
    showCancel?: boolean;
    onConfirm: () => void | Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const { showToast } = useToast();

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      const res = await AdminApiService.getUsers({
        page,
        limit,
        search,
        role,
        status,
        verified
      });
      setUsers(res.data || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      showToast(err.message || 'Failed to fetch users', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, role, status, verified, showToast]);

  useEffect(() => {
    fetchUsers();
  }, [page, role, status, verified]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchUsers();
  };

  const handleClearFilters = () => {
    setSearch('');
    setRole('');
    setStatus('');
    setVerified('');
    setPage(1);
  };

  const handleOpenDrawer = async (userId: string) => {
    try {
      setDrawerLoading(true);
      setDrawerOpen(true);
      const details = await AdminApiService.getUser(userId);
      setSelectedUser(details);
    } catch (err: any) {
      showToast('Failed to fetch user details', 'error');
      setDrawerOpen(false);
    } finally {
      setDrawerLoading(false);
    }
  };

  const handleStatusChange = (userId: string, newStatus: 'ACTIVE' | 'INACTIVE' | 'BLOCKED', userName?: string) => {
    const nameStr = userName || (selectedUser?.profile?.id === userId ? selectedUser.profile.name : '') || 'this user';
    
    if (newStatus === 'BLOCKED') {
      setConfirmModal({
        isOpen: true,
        title: 'Block User Account?',
        icon: <ShieldAlert size={28} />,
        variant: 'danger',
        confirmText: 'Yes, Block Account',
        cancelText: 'Cancel',
        message: (
          <div>
            Are you sure you want to block <strong>"{nameStr}"</strong>?
            <br />
            The user will be immediately logged out and prevented from accessing the platform or applying to jobs.
          </div>
        ),
        onConfirm: async () => {
          setConfirmModal(prev => ({ ...prev, loading: true }));
          try {
            await AdminApiService.updateUserStatus(userId, 'BLOCKED');
            showToast(`User account successfully blocked`, 'success');
            if (selectedUser && selectedUser.profile.id === userId) {
              setSelectedUser((prev: any) => ({
                ...prev,
                profile: { ...prev.profile, status: 'BLOCKED' }
              }));
            }
            fetchUsers();
          } catch (err: any) {
            showToast(err.message || 'Failed to update user status', 'error');
          } finally {
            setConfirmModal(prev => ({ ...prev, isOpen: false, loading: false }));
          }
        },
      });
    } else {
      setConfirmModal({
        isOpen: true,
        title: 'Activate User Account?',
        icon: <ShieldCheck size={28} />,
        variant: 'success',
        confirmText: 'Yes, Activate Account',
        cancelText: 'Cancel',
        message: (
          <div>
            Are you sure you want to activate <strong>"{nameStr}"</strong>?
            <br />
            The user account will be unlocked with full access to login and apply to jobs.
          </div>
        ),
        onConfirm: async () => {
          setConfirmModal(prev => ({ ...prev, loading: true }));
          try {
            await AdminApiService.updateUserStatus(userId, 'ACTIVE');
            showToast(`User account successfully activated`, 'success');
            if (selectedUser && selectedUser.profile.id === userId) {
              setSelectedUser((prev: any) => ({
                ...prev,
                profile: { ...prev.profile, status: 'ACTIVE' }
              }));
            }
            fetchUsers();
          } catch (err: any) {
            showToast(err.message || 'Failed to update user status', 'error');
          } finally {
            setConfirmModal(prev => ({ ...prev, isOpen: false, loading: false }));
          }
        },
      });
    }
  };

  const handleResetPassword = (userId: string, userName?: string) => {
    const nameStr = userName || (selectedUser?.profile?.id === userId ? selectedUser.profile.name : '') || 'this user';
    setConfirmModal({
      isOpen: true,
      title: 'Reset User Password?',
      icon: <KeyRound size={28} />,
      variant: 'warning',
      confirmText: 'Reset Password',
      cancelText: 'Cancel',
      message: (
        <div>
          Are you sure you want to generate a new temporary password for <strong>"{nameStr}"</strong>?
          <br />
          Their existing password will be invalidated immediately.
        </div>
      ),
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, loading: true }));
        try {
          const res = await AdminApiService.resetUserPassword(userId);
          setConfirmModal({
            isOpen: true,
            title: 'Password Successfully Reset',
            icon: <KeyRound size={28} />,
            variant: 'info',
            confirmText: 'Done',
            showCancel: false,
            message: (
              <div>
                <p style={{ margin: '0 0 12px 0' }}>Share this temporary password with the user:</p>
                <div style={{
                  background: '#f8fafc',
                  border: '1.5px dashed #cbd5e1',
                  borderRadius: '8px',
                  padding: '12px',
                  fontSize: '16px',
                  fontWeight: '800',
                  color: '#0f172a',
                  letterSpacing: '0.5px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px'
                }}>
                  <code>{res.tempPassword}</code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(res.tempPassword);
                      showToast('Password copied to clipboard!', 'success');
                    }}
                    style={{
                      background: '#eff6ff',
                      color: '#1b4fdf',
                      border: '1px solid #bfdbfe',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    Copy
                  </button>
                </div>
              </div>
            ),
            onConfirm: () => {
              setConfirmModal(prev => ({ ...prev, isOpen: false }));
            }
          });
        } catch (err: any) {
          showToast(err.message || 'Failed to reset password', 'error');
          setConfirmModal(prev => ({ ...prev, isOpen: false, loading: false }));
        }
      }
    });
  };

  const handleDeleteUser = (userId: string, userName?: string) => {
    const nameStr = userName || (selectedUser?.profile?.id === userId ? selectedUser.profile.name : '') || 'this user';
    setConfirmModal({
      isOpen: true,
      title: 'Permanently Delete User?',
      icon: <Trash2 size={28} />,
      variant: 'danger',
      confirmText: 'Yes, Delete Permanently',
      cancelText: 'Cancel',
      message: (
        <div>
          Are you sure you want to delete <strong>"{nameStr}"</strong>?
          <br />
          <span style={{ color: '#dc2626', fontWeight: '600' }}>
            Warning: This will permanently remove their profile, jobs, and applications. This action cannot be undone.
          </span>
        </div>
      ),
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, loading: true }));
        try {
          await AdminApiService.deleteUser(userId);
          showToast('User permanently deleted', 'success');
          setDrawerOpen(false);
          fetchUsers();
        } catch (err: any) {
          showToast(err.message || 'Failed to delete user', 'error');
        } finally {
          setConfirmModal(prev => ({ ...prev, isOpen: false, loading: false }));
        }
      }
    });
  };

  return (
    <div>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: '800', color: 'var(--text-primary)' }}>User Management</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '4px' }}>Monitor profiles, manage roles, and review audit/session details</p>
      </div>

      {/* Advanced Filters Toolbar */}
      <div className="admin-card" style={{ marginBottom: '24px' }}>
        <form onSubmit={handleSearchSubmit} className="filter-toolbar" style={{ background: 'var(--surface)' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
            <input
              type="text"
              placeholder="Search by name, email, phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="navbar-search-input"
              style={{ width: '100%', paddingLeft: '12px' }}
            />
          </div>

          <select className="filter-select" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}>
            <option value="">All Roles</option>
            <option value="candidate">Worker</option>
            <option value="employer">Employer</option>
            <option value="admin">Admin</option>
          </select>

          <select className="filter-select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="BLOCKED">Blocked</option>
          </select>

          <select className="filter-select" value={verified} onChange={(e) => { setVerified(e.target.value); setPage(1); }}>
            <option value="">Verification</option>
            <option value="true">Aadhaar Verified</option>
            <option value="false">Unverified</option>
          </select>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="submit" className="btn btn-primary" style={{ padding: '8px 16px', fontSize: '13px' }}>
              Apply
            </button>
            <button type="button" className="btn btn-outline" style={{ padding: '8px 16px', fontSize: '13px' }} onClick={handleClearFilters}>
              Clear
            </button>
          </div>
        </form>
      </div>

      {/* Users Table */}
      <div className="admin-card">
        {loading ? (
          <div style={{ padding: '40px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} style={{ height: '35px', background: '#e2e8f0', borderRadius: '4px', animation: 'pulse 1.5s infinite' }}></div>
            ))}
          </div>
        ) : users.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-secondary)' }}>
            No users found matching the query filters.
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Avatar</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Role</th>
                  <th>Joined Date</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr 
                    key={u.id}
                    onClick={() => handleOpenDrawer(u.id)}
                    style={{ cursor: 'pointer', transition: 'background-color 0.15s ease' }}
                    className="clickable-user-row"
                  >
                    <td>
                      <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: '#344bfd', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '12px', overflow: 'hidden' }}>
                        {u.profile_picture_url ? (
                          <img src={u.profile_picture_url} alt={u.name} referrerPolicy="no-referrer" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          getInitials(u.name)
                        )}
                      </div>
                    </td>
                    <td><strong style={{ cursor: 'pointer', color: 'var(--primary)' }} onClick={() => handleOpenDrawer(u.id)}>{u.name}</strong></td>
                    <td>{u.email}</td>
                    <td>{u.phone || '—'}</td>
                    <td>
                      <span className="status-badge" style={{ background: isAdminRole(u.role) ? '#e0e4ff' : u.role === 'employer' ? '#fef3c7' : '#d1fae5', color: isAdminRole(u.role) ? '#1a2eb8' : u.role === 'employer' ? '#b45309' : '#047857' }}>
                        {u.role === 'candidate' ? 'Worker' : u.role}
                      </span>
                    </td>
                    <td>{new Date(u.created_at).toLocaleDateString()}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <button 
                          className="btn btn-outline" 
                          style={{ padding: '4px 10px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }} 
                          onClick={() => handleOpenDrawer(u.id)}
                          title="View Profile"
                        >
                          <Eye size={12} /> View Profile
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Pagination Controls */}
            <div className="table-pagination">
              <span>Showing {users.length} of {total} users</span>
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

      {/* Comprehensive Industry-Grade User Dossier Drawer */}
      <UserDossierDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        loading={drawerLoading}
        userData={selectedUser}
        onStatusChange={(userId, newStatus, name) => handleStatusChange(userId, newStatus, name)}
        onResetPassword={(userId, name) => handleResetPassword(userId, name)}
        onDeleteUser={(userId, name) => handleDeleteUser(userId, name)}
        onViewResume={(resume, userId) => {
          setPreviewResume(resume);
          setPreviewUserId(userId);
        }}
      />
      {previewResume && (
        <ResumePreviewModal
          resume={previewResume}
          userId={previewUserId}
          onClose={() => {
            setPreviewResume(null);
            setPreviewUserId('');
          }}
        />
      )}

      {/* In-Screen Professional Confirmation Modal */}
      <AdminConfirmationModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmText={confirmModal.confirmText}
        cancelText={confirmModal.cancelText}
        variant={confirmModal.variant}
        icon={confirmModal.icon}
        loading={confirmModal.loading}
        showCancel={confirmModal.showCancel}
        onConfirm={confirmModal.onConfirm}
        onCancel={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
export default UserManagementPage;
