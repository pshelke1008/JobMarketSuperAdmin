import { AUTH_CLIENT_HEADER, endSession, getAccessToken, hasSession, renewAccessToken } from './session';

const NETWORK_ERROR = 'Network error: Unable to connect to backend server. Please check network connection.';

/** Tries once more after a moment, in case the server was restarting. Only for reading: a repeated change could happen twice. */
const send = async (url: string, options: RequestInit): Promise<Response> => {
  try {
    return await fetch(url, options);
  } catch (error: any) {
    if (options.signal?.aborted || error?.name === 'AbortError') throw error;
    if ((options.method || 'GET').toUpperCase() !== 'GET') throw new Error(NETWORK_ERROR);
  }
  await new Promise((resolve) => setTimeout(resolve, 1500));
  try {
    return await fetch(url, options);
  } catch (error: any) {
    if (options.signal?.aborted || error?.name === 'AbortError') throw error;
    throw new Error(NETWORK_ERROR);
  }
};

const isAuthUrl = (url: string): boolean => url.startsWith('/api/v1/auth/');
/** These start or end a login, so an old one must not get in the way. */
const isSignInOrOut = (url: string): boolean => /^\/api\/v1\/auth\/(login|signup|google|verify-otp|2fa\/verify-login|logout)(\?|$)/.test(url);

/** Calls the API on this site's own address. Callers pass paths such as /api/v1/admin/users. */
export async function apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (isAuthUrl(url)) {
    Object.entries(AUTH_CLIENT_HEADER).forEach(([name, value]) => headers.set(name, value));
  }
  if (isSignInOrOut(url)) return send(url, { ...options, headers });

  const token = await getAccessToken().catch(() => null);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let response = await send(url, { ...options, headers });

  if (response.status === 401) {
    if (!hasSession()) {
      endSession();
      return response;
    }
    // Without a token the renewal above has just failed, so asking again would not help
    const renewed = token ? await renewAccessToken().catch(() => null) : null;
    if (renewed) {
      headers.set('Authorization', `Bearer ${renewed}`);
      response = await send(url, { ...options, headers });
    }
  }

  return response;
}

export async function safeParseJson<T = any>(res: Response): Promise<{ ok: boolean; status: number; data: T }> {
  const text = await res.text();
  let data: any = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch (_) {
      data = { message: text };
    }
  }
  return {
    ok: res.ok,
    status: res.status,
    data
  };
}

const SESSION_CHECK_MS = 15_000;

/**
 * Notices when this browser was logged out from another device, so an open page doesn't keep looking
 * signed in. The server refuses the session from the first moment; apiFetch then ends it here.
 */
export function watchSession(): () => void {
  const check = () => {
    if (document.visibilityState === 'visible' && hasSession()) apiFetch('/api/v1/auth/session').catch(() => {});
  };
  const timer = setInterval(check, SESSION_CHECK_MS);
  document.addEventListener('visibilitychange', check);
  window.addEventListener('focus', check);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', check);
    window.removeEventListener('focus', check);
  };
}
