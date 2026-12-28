/** Who is signed in. The token is kept on the phone; "me" (name, program) is fetched again on each start. */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AppMe } from '@workspace/api-zod';
import { api, ApiError, setSignedOutHandler, setToken } from './api';
import { endVisit, flushActivity } from './activity';
import { loadToken, saveToken } from './storage';

type Auth = { ready: boolean; me: AppMe | null; error: string | null; signIn: (name: string, password: string) => Promise<void>; signOut: () => Promise<void>; refresh: () => Promise<void>; signInWithToken: (token: string) => Promise<void> };
const AuthContext = createContext<Auth>({ ready: false, me: null, error: null, signIn: async () => {}, signOut: async () => {}, refresh: async () => {}, signInWithToken: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<AppMe | null>(null);
  const [error, setError] = useState<string | null>(null);

  const clear = useCallback(async () => { setToken(null); await saveToken(null); setMe(null); endVisit(); }, []);
  const refresh = useCallback(async () => {
    try { setMe(await api.me()); setError(null); }
    catch (e) { if (e instanceof ApiError && e.status === 401) await clear(); else setError((e as Error).message); }
  }, [clear]);

  useEffect(() => {
    setSignedOutHandler(() => { void clear(); });
    (async () => {
      const t = await loadToken();
      if (t) { setToken(t); await refresh(); }
      setReady(true);
    })();
    return () => setSignedOutHandler(null);
  }, [clear, refresh]);

  const signIn = useCallback(async (name: string, password: string) => {
    const s = await api.login(name.trim(), password);
    setToken(s.token); await saveToken(s.token);
    await refresh();
  }, [refresh]);
  // Email-code sign-in returns a token directly.
  const signInWithToken = useCallback(async (token: string) => { setToken(token); await saveToken(token); await refresh(); }, [refresh]);
  const signOut = useCallback(async () => { await flushActivity(); await api.logout().catch(() => undefined); await clear(); }, [clear]);

  return <AuthContext.Provider value={{ ready, me, error, signIn, signOut, refresh, signInWithToken }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
