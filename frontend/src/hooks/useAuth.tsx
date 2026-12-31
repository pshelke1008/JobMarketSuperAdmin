import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { apiFetch } from '../utils/api';
import { User, UserRole, isAdminRole } from '../types';

interface LoginResult {
  success: boolean;
  error?: string;
  user?: User;
  /** Set when a code was emailed and has to be entered to finish signing in. */
  mfaToken?: string;
}

interface AuthContextType {
  currentUser: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  verifyLoginCode: (mfaToken: string, otpCode: string) => Promise<LoginResult>;
  logout: () => void;
  syncUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem('superadmin_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const syncUser = useCallback(async () => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      setCurrentUser(null);
      setIsLoading(false);
      return;
    }

    try {
      const response = await apiFetch('/api/v1/auth/me');
      if (response.ok) {
        const data = await response.json();
        const apiUser = data.data?.user || data.data || data.user;
        if (apiUser) {
          const user: User = {
            id: apiUser.id,
            name: apiUser.name || 'Admin',
            email: apiUser.email || '',
            role: (apiUser.role || 'admin') as UserRole,
            phone: apiUser.phone || '',
            profilePictureUrl: apiUser.profile_picture_url || apiUser.avatar_url || '',
            createdAt: apiUser.created_at || new Date().toISOString(),
            profileComplete: true,
          };
          setCurrentUser(user);
          localStorage.setItem('superadmin_user', JSON.stringify(user));
        }
      }
    } catch (err) {
      console.error('Failed to sync admin user profile:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    syncUser();

    const handleAuthLogout = () => {
      setCurrentUser(null);
      localStorage.removeItem('superadmin_user');
    };
    window.addEventListener('auth:logout', handleAuthLogout);
    return () => window.removeEventListener('auth:logout', handleAuthLogout);
  }, [syncUser]);

  const signIn = useCallback(async (path: string, body: object): Promise<LoginResult> => {
    try {
      const response = await apiFetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json();

      if (!response.ok) {
        return { success: false, error: data.errors?.[0]?.message || data.message || data.error || 'Login failed' };
      }
      if (data.data?.require2FA) {
        return { success: false, mfaToken: data.data.mfaToken };
      }

      const { accessToken, refreshToken, sessionId, user: apiUser } = data.data;

      // The main backend signs in every kind of account, so other accounts are turned away here.
      // This is only for a clear message: the server refuses them on every admin address.
      if (!isAdminRole(apiUser.role)) {
        apiFetch('/api/v1/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
        }).catch(() => {});
        return { success: false, error: 'This account does not have access to the admin panel.' };
      }

      localStorage.setItem('accessToken', accessToken);
      localStorage.setItem('refreshToken', refreshToken);
      if (sessionId) {
        localStorage.setItem('sessionId', sessionId);
      }

      const user: User = {
        id: apiUser.id,
        name: apiUser.name || 'Admin',
        email: apiUser.email || '',
        role: (apiUser.role || 'admin') as UserRole,
        phone: apiUser.phone || '',
        profilePictureUrl: apiUser.profile_picture_url || apiUser.avatar_url || '',
        createdAt: apiUser.created_at || new Date().toISOString(),
        profileComplete: true,
      };

      setCurrentUser(user);
      localStorage.setItem('superadmin_user', JSON.stringify(user));
      return { success: true, user };
    } catch {
      return { success: false, error: 'Network error. Please try again later.' };
    }
  }, []);

  const login = useCallback(
    (email: string, password: string) => signIn('/api/v1/auth/login', { email, password }),
    [signIn]
  );

  const verifyLoginCode = useCallback(
    (mfaToken: string, otpCode: string) => signIn('/api/v1/auth/2fa/verify-login', { mfaToken, otpCode }),
    [signIn]
  );

  const logout = useCallback(() => {
    // Started before the token is cleared, so the server can end the session too
    apiFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {});

    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('sessionId');
    localStorage.removeItem('superadmin_user');
    setCurrentUser(null);
    window.dispatchEvent(new Event('auth:logout'));
  }, []);

  return (
    <AuthContext.Provider value={{ currentUser, isLoading, login, verifyLoginCode, logout, syncUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default useAuth;
