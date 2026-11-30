import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AuthUser } from '../shared/types.ts';

export type AuthModalMode = 'signin' | 'signup';

// Stored strictly in memory (never localStorage or sessionStorage)
let inMemorySessionToken: string | null = null;

export function getAuthRequestHeaders(extraHeaders?: HeadersInit): Headers {
  const headers = new Headers(extraHeaders);
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (inMemorySessionToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemorySessionToken}`);
  }
  return headers;
}

export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = getAuthRequestHeaders(init.headers);
  return fetch(input, {
    ...init,
    credentials: init.credentials ?? 'same-origin',
    headers,
  });
}

interface AuthContextValue {
  user: AuthUser | null;
  sessionToken: string | null;
  authLoading: boolean;
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
  openAuthModal: (mode?: AuthModalMode) => void;
  closeAuthModal: () => void;
  setAuthModalMode: (mode: AuthModalMode) => void;
  setAuthenticatedSession: (user: AuthUser, sessionToken: string) => void;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('signin');

  const refreshSession = useCallback(async () => {
    try {
      const res = await authFetch('/api/auth/session');
      if (!res.ok) {
        inMemorySessionToken = null;
        setSessionToken(null);
        setUser(null);
        return;
      }
      const data = (await res.json()) as { authenticated?: boolean; user?: AuthUser | null };
      if (data.authenticated && data.user) {
        setUser(data.user);
      } else {
        inMemorySessionToken = null;
        setSessionToken(null);
        setUser(null);
      }
    } catch {
      // Keep current in-memory state on transient network failure
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const openAuthModal = useCallback((mode: AuthModalMode = 'signin') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const setAuthenticatedSession = useCallback((nextUser: AuthUser, nextToken: string) => {
    inMemorySessionToken = nextToken;
    setSessionToken(nextToken);
    setUser(nextUser);
    setAuthLoading(false);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors during logout
    } finally {
      inMemorySessionToken = null;
      setSessionToken(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        sessionToken,
        authLoading,
        authModalOpen,
        authModalMode,
        openAuthModal,
        closeAuthModal,
        setAuthModalMode,
        setAuthenticatedSession,
        logout,
        refreshSession,
        authFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
