import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { STORAGE_KEYS } from '../utils/constants';
import { fetchCurrentUser, loginRequest, signupRequest } from '../services/authService';

export const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USER);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);
  const [token, setToken] = useState(() => localStorage.getItem(STORAGE_KEYS.TOKEN));
  const [isInitializing, setIsInitializing] = useState(() => Boolean(localStorage.getItem(STORAGE_KEYS.TOKEN)));

  const persistSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem(STORAGE_KEYS.TOKEN, nextToken);
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const clearSession = useCallback(() => {
    localStorage.removeItem(STORAGE_KEYS.TOKEN);
    localStorage.removeItem(STORAGE_KEYS.USER);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;

    async function verifySession() {
      if (!token) {
        setIsInitializing(false);
        return;
      }
      try {
        const data = await fetchCurrentUser();
        if (active && data?.user) {
          setUser(data.user);
          localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(data.user));
        }
      } catch {
        if (active) {
          clearSession();
        }
      } finally {
        if (active) {
          setIsInitializing(false);
        }
      }
    }

    verifySession();

    const handleUnauthorized = () => clearSession();
    window.addEventListener('krikbuzz:unauthorized', handleUnauthorized);

    return () => {
      active = false;
      window.removeEventListener('krikbuzz:unauthorized', handleUnauthorized);
    };
  }, [token, clearSession]);

  const login = useCallback(
    async (credentials) => {
      const data = await loginRequest(credentials);
      persistSession(data.token, data.user);
      return data.user;
    },
    [persistSession]
  );

  const signup = useCallback(
    async (payload) => {
      const data = await signupRequest(payload);
      persistSession(data.token, data.user);
      return data.user;
    },
    [persistSession]
  );

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      isAdmin: user?.role === 'admin',
      isInitializing,
      login,
      signup,
      logout,
    }),
    [user, token, isInitializing, login, signup, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
