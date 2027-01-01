import React, { useCallback, useEffect, useState } from 'react';
import { Laptop, Smartphone } from 'lucide-react';
import { apiFetch } from '../../../utils/api';
import { useAuth } from '../../../hooks/useAuth';
import { useToast } from '../../../hooks/useToast';

interface AdminSession {
  id: string;
  deviceName: string;
  deviceType: string;
  location: string;
  lastUsedAt: string;
  isCurrent: boolean;
}

/** Where this admin account is signed in, with a button to log out each place. */
export const ActiveSessionsCard: React.FC = () => {
  const { logout } = useAuth();
  const { showToast } = useToast();
  const [sessions, setSessions] = useState<AdminSession[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [endingId, setEndingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const res = await apiFetch('/api/v1/auth/sessions');
      const json = await res.json();
      if (!res.ok || !Array.isArray(json.data)) throw new Error();
      setSessions(json.data);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const endSession = async (session: AdminSession) => {
    if (session.isCurrent) {
      logout();
      return;
    }
    setEndingId(session.id);
    try {
      const res = await apiFetch(`/api/v1/auth/sessions/${session.id}`, { method: 'DELETE' });
      // 404: it had already ended
      if (!res.ok && res.status !== 404) throw new Error();
      setSessions((prev) => prev && prev.filter((s) => s.id !== session.id));
      showToast(`Logged out ${session.deviceName}.`, 'success');
    } catch {
      showToast('Could not log out that device. Please try again.', 'error');
    } finally {
      setEndingId(null);
    }
  };

  return (
    <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 2px 12px rgba(15, 23, 42, 0.04)', overflow: 'hidden', marginTop: '24px' }}>
      <div style={{ padding: '16px 20px', borderBottom: '1px solid #f1f5f9', background: '#f8fafc' }}>
        <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: '#0f172a' }}>Your Active Sessions</h3>
        <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: '#64748b' }}>Everywhere your own account is signed in, on the website and app too.</p>
      </div>
      <div style={{ padding: '4px 20px' }}>
        {failed ? (
          <p style={{ fontSize: '13px', color: '#b91c1c' }}>
            Could not load your sessions.{' '}
            <button type="button" onClick={load} style={{ background: 'none', border: 'none', padding: 0, color: '#344BFD', fontWeight: 600, cursor: 'pointer' }}>Try again</button>
          </p>
        ) : !sessions ? (
          <p style={{ fontSize: '13px', color: '#64748b' }}>Loading...</p>
        ) : (
          sessions.map((session, index) => {
            const Icon = /mobile|tablet/i.test(session.deviceType) ? Smartphone : Laptop;
            return (
              <div key={session.id} data-session={session.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 0', borderTop: index ? '1px solid #f1f5f9' : 'none' }}>
                <Icon size={18} color="#64748b" />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#0f172a' }}>
                    {session.deviceName}{session.isCurrent && <span style={{ color: '#344BFD' }}> (this device)</span>}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>
                    {session.location} • {session.isCurrent ? 'Active now' : `Last active ${new Date(session.lastUsedAt).toLocaleString()}`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => endSession(session)}
                  disabled={endingId !== null}
                  aria-label={`Log out ${session.deviceName}`}
                  style={{ background: '#fef2f2', border: '1px solid #fca5a5', color: '#dc2626', borderRadius: '6px', padding: '6px 12px', fontSize: '12.5px', fontWeight: 600, cursor: endingId ? 'wait' : 'pointer' }}
                >
                  {endingId === session.id ? 'Logging out...' : 'Logout'}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
