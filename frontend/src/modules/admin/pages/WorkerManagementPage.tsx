import React, { useState } from 'react';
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

export const WorkerManagementPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [preview, setPreview] = useState<{ resume: any; userId: string } | null>(null);

  const query = { search, status, page, limit: LIMIT };
  const { data, error, loading, reload } = useLiveData<any>(() => AdminApiService.getWorkers(query), JSON.stringify(query));
  const workers: any[] = data?.data || [];
  const { profile, profileOpen, profileLoading, openProfile, closeProfile, changeStatus, deleteAccount, dialog } = useAccountActions('worker', reload);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearch(searchText.trim());
    setPage(1);
    reload();
  };

  return (
    <div>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: '800', color: 'var(--text-primary)' }}>Worker Roster</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '4px' }}>Manage candidate credentials, specialized industrial trades, and background verifications</p>
      </div>

      {/* Filter toolbar */}
      <div className="admin-card" style={{ marginBottom: '24px' }}>
        <form onSubmit={handleSearchSubmit} className="filter-toolbar" style={{ background: 'var(--surface)' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
            <input
              type="text"
              placeholder="Search by name, phone, trade..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="navbar-search-input"
              style={{ width: '100%', paddingLeft: '12px' }}
            />
          </div>

          <select className="filter-select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="BLOCKED">Blocked</option>
          </select>

          <button type="submit" className="btn btn-primary" style={{ padding: '8px 16px', fontSize: '13px' }}>
            Apply Filter
          </button>
        </form>
      </div>

      {/* Table grid */}
      <div className="admin-card">
        <ListState
          loading={loading} error={error} hasData={Boolean(data)} empty={workers.length === 0} onRetry={reload}
          emptyText={search || status ? 'No workers match these filters.' : 'No workers have registered yet.'}
        >
          <div className="table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Avatar</th>
                  <th>Name</th>
                  <th>Contact Details</th>
                  <th>Trade Specialization</th>
                  <th>Status</th>
                  <th>Resume</th>
                  <th>Registration Date</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {workers.map((worker) => (
                  <tr 
                    key={worker.id}
                    onClick={() => openProfile(worker.id)}
                    style={{ cursor: 'pointer', transition: 'background-color 0.15s ease' }}
                    className="clickable-user-row"
                  >
                    <td>
                      <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: '#10b981', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '12px', overflow: 'hidden' }}>
                        {worker.profile_picture_url ? (
                          <img src={worker.profile_picture_url} alt={worker.name} referrerPolicy="no-referrer" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          getInitials(worker.name)
                        )}
                      </div>
                    </td>
                    <td>
                      <strong style={{ color: 'var(--primary)', cursor: 'pointer' }}>
                        {worker.name}
                      </strong>
                    </td>
                    <td>{worker.email} <br /><span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{worker.phone || '—'}</span></td>
                    <td>
                      {worker.trade_specialization
                        ? <span className="status-badge" style={{ background: '#e0e4ff', color: '#1a2eb8' }}>{worker.trade_specialization}</span>
                        : '—'}
                    </td>
                    <td>
                      <span className={`status-badge ${worker.status === 'ACTIVE' ? 'status-active' : worker.status === 'BLOCKED' ? 'status-blocked' : 'status-pending'}`}>
                        {worker.status}
                      </span>
                    </td>
                    <td>
                      {worker.resume ? (
                        <button
                          className="btn btn-outline"
                          style={{ padding: '4px 8px', fontSize: '11px', background: 'var(--surface)', border: '1px solid var(--border)' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreview({ resume: worker.resume, userId: worker.id });
                          }}
                        >
                          View Resume
                        </button>
                      ) : '—'}
                    </td>
                    <td>{showDate(worker.created_at)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                        <button
                          className="btn btn-outline"
                          style={{ padding: '4px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            openProfile(worker.id);
                          }}
                          title="View Profile"
                        >
                          <Eye size={12} /> View
                        </button>
                        {worker.status === 'BLOCKED' ? (
                          <button className="btn btn-outline" style={{ padding: '4px 8px', fontSize: '11px' }} onClick={(e) => { e.stopPropagation(); changeStatus(worker.id, 'ACTIVE', worker.name); }}>
                            Activate
                          </button>
                        ) : (
                          <button className="btn btn-outline" style={{ padding: '4px 8px', fontSize: '11px', color: 'var(--danger)' }} onClick={(e) => { e.stopPropagation(); changeStatus(worker.id, 'BLOCKED', worker.name); }}>
                            Block
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <TablePager shown={workers.length} total={data?.total || 0} what="workers" page={page} limit={LIMIT} onPage={setPage} />
          </div>
        </ListState>
      </div>

      {/* User Dossier Drawer */}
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
export default WorkerManagementPage;
