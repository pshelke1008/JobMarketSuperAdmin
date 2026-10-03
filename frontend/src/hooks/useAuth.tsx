import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { apiFetch } from '../utils/api';
import { User, UserRole } from '../types';

interface AuthContextType {
  currentUser: User | null;
  isLoading: boolean;
  login: (email: string, password: string, role?: UserRole) => Promise<{ success: boolean; error?: string; user?: User }>;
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

  const login = useCallback(async (email: string, password: string, role: UserRole = 'admin') => {
    try {
      const response = await apiFetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, role }),
      });

      const data = await response.json();

      if (!response.ok) {
        let errorMessage = data.error || data.message || 'Login failed';
        if (data.errors && data.errors.length > 0) {
          if (typeof data.errors[0] === 'object' && data.errors[0].message) {
            errorMessage = data.errors[0].message;
          } else if (typeof data.errors[0] === 'string') {
            errorMessage = data.errors[0];
          }
        }
        return { success: false, error: errorMessage };
      }

      const { accessToken, refreshToken, sessionId, user: apiUser } = data.data;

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

  const logout = useCallback(() => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('sessionId');
    localStorage.removeItem('superadmin_user');
    setCurrentUser(null);

    apiFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {});
    window.dispatchEvent(new Event('auth:logout'));
  }, []);

  return (
    <AuthContext.Provider value={{ currentUser, isLoading, login, logout, syncUser }}>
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
