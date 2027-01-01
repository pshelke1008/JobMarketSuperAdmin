import React from 'react';

/** Says that something could not be loaded, so it is never mistaken for an empty list. */
export const LoadError: React.FC<{ message: string; onRetry: () => void; stale?: boolean }> = ({ message, onRetry, stale }) => (
  <div
    role="alert"
    style={{
      padding: stale ? '10px 16px' : '40px', textAlign: 'center', fontSize: '13px', color: '#b91c1c',
      ...(stale ? { background: '#fef2f2', borderBottom: '1px solid #fecaca' } : {}),
    }}
  >
    {stale ? 'This list could not be refreshed, so it may be out of date. ' : ''}{message}{' '}
    <button type="button" className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '12px', marginLeft: '8px' }} onClick={onRetry}>
      Try again
    </button>
  </div>
);

export const LoadingRows: React.FC = () => (
  <div style={{ padding: '40px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
    {Array.from({ length: 5 }).map((_, i) => (
      <div key={i} style={{ height: '35px', background: '#e2e8f0', borderRadius: '4px', animation: 'pulse 1.5s infinite' }} />
    ))}
  </div>
);

export const TablePager: React.FC<{
  shown: number; total: number; what: string; page: number; limit: number; onPage: (page: number) => void;
}> = ({ shown, total, what, page, limit, onPage }) => {
  const pages = Math.ceil(total / limit) || 1;
  return (
    <div className="table-pagination">
      <span>Showing {shown} of {total} {what}</span>
      <div className="pagination-btn-group">
        <button className="pagination-btn" onClick={() => onPage(Math.max(page - 1, 1))} disabled={page === 1}>Previous</button>
        <span style={{ display: 'flex', alignItems: 'center', padding: '0 8px' }}>Page {page} of {pages}</span>
        <button className="pagination-btn" onClick={() => onPage(page + 1)} disabled={page >= pages}>Next</button>
      </div>
    </div>
  );
};

/** The three states every list shares: loading, failed and empty. Otherwise shows the list itself. */
export const ListState: React.FC<{
  loading: boolean; error: string | null; hasData: boolean; empty: boolean; emptyText: string; onRetry: () => void; children: React.ReactNode;
}> = ({ loading, error, hasData, empty, emptyText, onRetry, children }) => {
  if (loading) return <LoadingRows />;
  if (!hasData) return <LoadError message={error || 'The data could not be loaded.'} onRetry={onRetry} />;
  return (
    <>
      {error && <LoadError stale message={error} onRetry={onRetry} />}
      {empty ? <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-secondary)' }}>{emptyText}</div> : children}
    </>
  );
};
