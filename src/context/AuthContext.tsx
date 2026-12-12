import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authService, type LoginPayload, type RegisterPayload } from '../services/authService';
import { registerUnauthorizedHandler, setAuthToken } from '../services/apiClient';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (payload: LoginPayload) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  setSession: (authToken: string, authUser: User) => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const clearSession = useCallback(() => {
    setAuthToken(null);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(clearSession);
  }, [clearSession]);

  const setSession = useCallback((authToken: string, authUser: User) => {
    setAuthToken(authToken);
    setToken(authToken);
    setUser(authUser);
  }, []);

  const login = useCallback(async (payload: LoginPayload) => {
    const res = await authService.login(payload);
    setSession(res.token, res.user);
    return res.user;
  }, [setSession]);

  const register = useCallback(async (payload: RegisterPayload) => {
    const res = await authService.register(payload);
    setSession(res.token, res.user);
    return res.user;
  }, [setSession]);

  const logout = useCallback(async () => {
    try {
      if (token) {
        await authService.logout();
      }
    } finally {
      clearSession();
    }
  }, [token, clearSession]);

  const refreshUser = useCallback(async () => {
    if (!token) return;
    const me = await authService.getMe();
    setUser(me);
  }, [token]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user && token),
        login,
        register,
        setSession,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
