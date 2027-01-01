import React, { useState } from 'react';
import { isAdminRole } from '../../../types';
import { AdminApiService } from '../services/adminApi';
import { getInitials } from '../../../utils/helpers';
import { showDate } from '../../../utils/adminDates';
import { ResumePreviewModal } from '../../../components/profile/ResumePreviewModal';
import { ListState, TablePager } from '../components/ListParts';
import { UserDossierDrawer } from '../components/UserDossierDrawer';
import { useAccountActions } from '../hooks/useAccountActions';
import { useLiveData } from '../hooks/useLiveData';
import { Eye } from 'lucide-react';

const LIMIT = 10;
const NO_FILTERS = { search: '', role: '', status: '', verified: '' };

export const UserManagementPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState('');
  // The search counts once it is applied, the other filters at once
  const [filters, setFilters] = useState(NO_FILTERS);
  const [preview, setPreview] = useState<{ resume: any; userId: string } | null>(null);

  const query = { ...filters, page, limit: LIMIT };
  const { data, error, loading, reload } = useLiveData<any>(() => AdminApiService.getUsers(query), JSON.stringify(query));
  const users: any[] = data?.data || [];
  const { profile, profileOpen, profileLoading, openProfile, closeProfile, changeStatus, deleteAccount, dialog } = useAccountActions('user', reload);

  const filter = (change: Partial<typeof NO_FILTERS>) => {
    setFilters((current) => ({ ...current, ...change }));
    setPage(1);
  };
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    filter({ search: searchText.trim() });
    reload();
  };
  const handleClearFilters = () => {
    setSearchText('');
    filter(NO_FILTERS);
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
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="navbar-search-input"
              style={{ width: '100%', paddingLeft: '12px' }}
            />
          </div>

          <select className="filter-select" value={filters.role} onChange={(e) => filter({ role: e.target.value })}>
            <option value="">All Roles</option>
            <option value="candidate">Worker</option>
            <option value="employer">Employer</option>
            <option value="admin">Admin</option>
          </select>

          <select className="filter-select" value={filters.status} onChange={(e) => filter({ status: e.target.value })}>
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="BLOCKED">Blocked</option>
          </select>

          <select className="filter-select" value={filters.verified} onChange={(e) => filter({ verified: e.target.value })}>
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
        <ListState
          loading={loading} error={error} hasData={Boolean(data)} empty={users.length === 0} onRetry={reload}
          emptyText={Object.values(filters).some(Boolean) ? 'No users match these filters.' : 'No users have registered yet.'}
        >
          <div className="table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Avatar</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Joined Date</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr 
                    key={u.id}
                    onClick={() => openProfile(u.id)}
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
                    <td><strong style={{ cursor: 'pointer', color: 'var(--primary)' }}>{u.name}</strong></td>
                    <td>{u.email}</td>
                    <td>{u.phone || '—'}</td>
                    <td>
                      <span className="status-badge" style={{ background: isAdminRole(u.role) ? '#e0e4ff' : u.role === 'employer' ? '#fef3c7' : '#d1fae5', color: isAdminRole(u.role) ? '#1a2eb8' : u.role === 'employer' ? '#b45309' : '#047857' }}>
                        {u.role === 'candidate' ? 'Worker' : isAdminRole(u.role) ? 'Admin' : u.role === 'employer' ? 'Employer' : u.role}
                      </span>
                    </td>
                    <td>
                      <span className={`status-badge ${u.status === 'ACTIVE' ? 'status-active' : u.status === 'BLOCKED' ? 'status-blocked' : 'status-pending'}`}>
                        {u.status || '—'}
                      </span>
                    </td>
                    <td>{showDate(u.created_at)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <button 
                          className="btn btn-outline" 
                          style={{ padding: '4px 10px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }} 
                          onClick={(e) => { e.stopPropagation(); openProfile(u.id); }}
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

            <TablePager shown={users.length} total={data?.total || 0} what="users" page={page} limit={LIMIT} onPage={setPage} />
          </div>
        </ListState>
      </div>

      {/* Comprehensive Industry-Grade User Dossier Drawer */}
      <UserDossierDrawer
        isOpen={profileOpen}
        onClose={closeProfile}
        loading={profileLoading}
        userData={profile}
        onStatusChange={changeStatus}
        onDeleteUser={deleteAccount}
        onViewResume={(resume, userId) => setPreview({ resume, userId })}
      />
      {preview && <ResumePreviewModal resume={preview.resume} userId={preview.userId} onClose={() => setPreview(null)} />}

      {dialog}
    </div>
  );
};
export default UserManagementPage;
