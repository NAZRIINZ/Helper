import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi } from '../api/services';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async () => {
    const token = localStorage.getItem('helper_access_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await authApi.me();
      setUser(res.data);
    } catch {
      localStorage.removeItem('helper_access_token');
      localStorage.removeItem('helper_refresh_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    const handleAuthExpired = () => {
      setUser(null);
    };
    window.addEventListener('helper:auth-expired', handleAuthExpired);
    return () => window.removeEventListener('helper:auth-expired', handleAuthExpired);
  }, []);

  const formatRoleLabel = (role) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return 'Super Admin';
      case 'FRANCHISE_ADMIN':
        return 'Franchise Admin';
      case 'FRANCHISE_STAFF':
        return 'Franchise Staff';
      case 'WORKER':
        return 'Worker';
      case 'CUSTOMER':
        return 'Customer';
      default:
        return role || 'another';
    }
  };

  const enforceExpectedRole = async (loggedUser, refreshToken, expectedRoles) => {
    if (
      Array.isArray(expectedRoles) &&
      expectedRoles.length > 0 &&
      !expectedRoles.includes(loggedUser?.role)
    ) {
      if (refreshToken) {
        await authApi.logout(refreshToken).catch(() => {});
      }
      localStorage.removeItem('helper_access_token');
      localStorage.removeItem('helper_refresh_token');
      setUser(null);
      const err = new Error(
        `This account is registered as ${formatRoleLabel(loggedUser?.role)}. Please sign in using the ${formatRoleLabel(loggedUser?.role)} login page.`
      );
      err.code = 'ROLE_MISMATCH';
      throw err;
    }
  };

  const requestOtp = async (phone, purpose = 'LOGIN') => {
    const res = await authApi.requestOtp({ phone, purpose });
    return res.data;
  };

  const verifyOtp = async (payload, options = {}) => {
    const res = await authApi.verifyOtp(payload);
    const { accessToken, refreshToken, user: loggedUser } = res.data;
    await enforceExpectedRole(loggedUser, refreshToken, options.expectedRoles);
    localStorage.setItem('helper_access_token', accessToken);
    localStorage.setItem('helper_refresh_token', refreshToken);
    setUser(loggedUser);
    return loggedUser;
  };

  const loginWithPassword = async (identifier, password, options = {}) => {
    const res = await authApi.login({ identifier, password });
    const { accessToken, refreshToken, user: loggedUser } = res.data;
    await enforceExpectedRole(loggedUser, refreshToken, options.expectedRoles);
    localStorage.setItem('helper_access_token', accessToken);
    localStorage.setItem('helper_refresh_token', refreshToken);
    setUser(loggedUser);
    return loggedUser;
  };

  const logout = async () => {
    const refreshToken = localStorage.getItem('helper_refresh_token');
    if (refreshToken) {
      try {
        await authApi.logout(refreshToken);
      } catch {
        // Ignore network errors during logout cleanup
      }
    }
    localStorage.removeItem('helper_access_token');
    localStorage.removeItem('helper_refresh_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        requestOtp,
        verifyOtp,
        loginWithPassword,
        logout,
        refreshProfile: fetchProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
