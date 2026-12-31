/**
 * Who is signed in, in this browser.
 *
 * The refresh token is in a cookie that page scripts cannot read. The short-lived access token is kept only
 * in memory, so every page load asks for a new one. localStorage has just the session's id, which opens
 * nothing by itself: it says that someone is signed in, and tells other tabs when that changes.
 */
const SESSION_KEY = 'sessionId';
const RENEW_EARLY_MS = 30_000;
export const AUTH_CLIENT_HEADER = { 'X-Auth-Client': 'admin' };

let accessToken: { value: string; expiresAt: number } | null = null;
let renewal: Promise<string | null> | null = null;

// Left behind by versions that kept the tokens where any script could read them
['accessToken', 'refreshToken', 'token'].forEach((key) => localStorage.removeItem(key));

// Another tab signed out, or signed in as someone else
window.addEventListener('storage', (event) => {
  if (event.key !== SESSION_KEY && event.key !== null) return;
  accessToken = null;
  window.dispatchEvent(new Event(hasSession() ? 'auth:changed' : 'auth:logout'));
});

export const getSessionId = (): string | null => localStorage.getItem(SESSION_KEY);
export const hasSession = (): boolean => Boolean(getSessionId());

const readLifetimeMs = (token: string): number => {
  try {
    const { iat, exp } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return (exp - iat) * 1000 || 0;
  } catch {
    return 0;
  }
};

export const startSession = (login: { accessToken: string; sessionId: string }): void => {
  // Counted from now on this device's own clock, which may be set wrong
  accessToken = { value: login.accessToken, expiresAt: Date.now() + readLifetimeMs(login.accessToken) };
  localStorage.setItem(SESSION_KEY, login.sessionId);
};

export const endSession = (): void => {
  accessToken = null;
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem('superadmin_user');
  window.dispatchEvent(new Event('auth:logout'));
};

const requestRenewal = async (): Promise<string | null> => {
  const sessionId = getSessionId();
  if (!sessionId) return null;
  const response = await fetch('/api/v1/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...AUTH_CLIENT_HEADER },
    body: JSON.stringify({ sessionId }),
  });
  // Signed out or switched account while waiting
  if (getSessionId() !== sessionId) return null;
  if (response.status === 401 || response.status === 403) {
    endSession();
    return null;
  }
  // The server is busy or restarting. That says nothing about the login, so it stays.
  if (!response.ok) throw new Error(`Could not renew the login (${response.status})`);
  const { data } = await response.json();
  startSession(data);
  return data.accessToken;
};

/** Tabs share one cookie, so only one tab renews at a time. */
export const renewAccessToken = (): Promise<string | null> => {
  renewal ??= (navigator.locks ? navigator.locks.request('gk-renew-login', requestRenewal) : requestRenewal())
    .finally(() => { renewal = null; });
  return renewal;
};

/** A token that still works, or null for a guest. Throws when the server cannot be reached to get one. */
export const getAccessToken = async (): Promise<string | null> => {
  if (!hasSession()) return null;
  if (accessToken && accessToken.expiresAt - RENEW_EARLY_MS > Date.now()) return accessToken.value;
  return renewAccessToken();
};
