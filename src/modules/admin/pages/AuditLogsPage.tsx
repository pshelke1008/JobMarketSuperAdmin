import React, { useState } from 'react';
import { AdminApiService } from '../services/adminApi';
import { showDateTime } from '../../../utils/adminDates';
import { ListState, TablePager } from '../components/ListParts';
import { useLiveData } from '../hooks/useLiveData';

const LIMIT = 15;

// Most browsers also call themselves Chrome or Safari, so the more special names come first
const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, 'Edge'], [/OPR\//, 'Opera'], [/SamsungBrowser\//, 'Samsung Internet'],
  [/(Firefox|FxiOS)\//, 'Firefox'], [/(Chrome|CriOS)\//, 'Chrome'], [/Safari\//, 'Safari'],
];
const getBrowserName = (agent?: string | null) => (agent ? BROWSERS.find(([pattern]) => pattern.test(agent))?.[1] || 'Other' : '—');

export const AuditLogsPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');

  const query = { search, page, limit: LIMIT };
  const { data, error, loading, reload } = useLiveData<any>(() => AdminApiService.getAuditLogs(query), JSON.stringify(query));
  const logs: any[] = data?.data || [];

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearch(searchText.trim());
    setPage(1);
    reload();
  };

  return (
    <div>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: '800', color: 'var(--text-primary)' }}>System Security & Audit Trail</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '4px' }}>Inspect platform audit logs, track security operations, and review admin actions</p>
      </div>

      {/* Filter toolbar */}
      <div className="admin-card" style={{ marginBottom: '24px' }}>
        <form onSubmit={handleSearch} className="filter-toolbar" style={{ background: 'var(--surface)' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
            <input
              type="text"
              placeholder="Search by action, module, admin name..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="navbar-search-input"
              style={{ width: '100%', paddingLeft: '12px' }}
            />
          </div>
          <button type="submit" className="btn btn-primary" style={{ padding: '8px 16px', fontSize: '13px' }}>
            Search Trail
          </button>
        </form>
      </div>

      {/* Table grid */}
      <div className="admin-card">
        <ListState
          loading={loading} error={error} hasData={Boolean(data)} empty={logs.length === 0} onRetry={reload}
          emptyText={search ? 'No activity matches this search.' : 'No activity has been recorded yet.'}
        >
          <div className="table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Admin User</th>
                  <th>Action / Operation</th>
                  <th>Module</th>
                  <th>IP Address</th>
                  <th>Client Agent</th>
                  <th>Metadata Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{showDateTime(log.created_at)}</td>
                    <td>
                      <strong>{log.admin_name || 'No account recorded'}</strong> <br />
                      <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{log.admin_email || '—'}</span>
                    </td>
                    <td>
                      <span className="status-badge" style={{ background: '#e0e4ff', color: '#1a2eb8', fontWeight: 'bold' }}>
                        {log.action}
                      </span>
                    </td>
                    <td>{log.module || '—'}</td>
                    <td>{log.ip_address || '—'}</td>
                    <td style={{ fontSize: '12px' }} title={log.user_agent}>
                      {getBrowserName(log.user_agent)}
                    </td>
                    <td style={{ maxWidth: '280px', fontSize: '11px' }}>
                      <pre style={{ margin: 0, padding: '4px', background: 'var(--border-light)', borderRadius: '3px', overflowX: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
                        {JSON.stringify(log.metadata || {}, null, 2)}
                      </pre>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <TablePager shown={logs.length} total={data?.total || 0} what="audit records" page={page} limit={LIMIT} onPage={setPage} />
          </div>
        </ListState>
      </div>
    </div>
  );
};
export default AuditLogsPage;
