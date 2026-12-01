import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { type BusinessSummary, fetchMyBusinesses } from './onboarding';

type AuthState = {
  client: SupabaseClient;
  session: Session | null;
  /** True until the stored session and memberships have loaded. */
  loading: boolean;
  businesses: BusinessSummary[];
  businessesError: string | null;
  /** The business shown in the workspace. v1 uses the first membership. */
  activeBusiness: BusinessSummary | null;
  /** Set when the user arrived from a password reset email. */
  recovering: boolean;
  refreshBusinesses: () => Promise<void>;
  clearRecovery: () => void;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ client, children }: { client: SupabaseClient; children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [businesses, setBusinesses] = useState<BusinessSummary[]>([]);
  // The user id whose memberships are loaded; differs from userId while loading.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [businessesError, setBusinessesError] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    let mounted = true;
    client.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setSessionLoaded(true);
    });
    const { data: sub } = client.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      if (event === 'SIGNED_OUT') setRecovering(false);
      setSession(next);
      setSessionLoaded(true);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [client]);

  // On native, only refresh tokens while the app is in the foreground.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    });
    return () => sub.remove();
  }, [client]);

  const userId = session?.user.id ?? null;

  const loadBusinesses = useCallback(
    (uid: string) =>
      fetchMyBusinesses(client).then(
        (list) => {
          setBusinesses(list);
          setBusinessesError(null);
          setLoadedFor(uid);
        },
        () => {
          setBusinessesError('We could not load your business. Check your connection and try again.');
          setLoadedFor(uid);
        },
      ),
    [client],
  );

  // Load memberships whenever a different user signs in.
  useEffect(() => {
    if (!userId) return;
    fetchMyBusinesses(client).then(
      (list) => {
        setBusinesses(list);
        setBusinessesError(null);
        setLoadedFor(userId);
      },
      () => {
        setBusinessesError('We could not load your business. Check your connection and try again.');
        setLoadedFor(userId);
      },
    );
  }, [client, userId]);

  const refreshBusinesses = useCallback(async () => {
    if (userId) await loadBusinesses(userId);
  }, [userId, loadBusinesses]);

  const signOut = useCallback(async () => {
    await client.auth.signOut();
    setBusinesses([]);
  }, [client]);

  const value = useMemo<AuthState>(
    () => ({
      client,
      session,
      loading: !sessionLoaded || (Boolean(userId) && loadedFor !== userId),
      businesses: userId ? businesses : [],
      businessesError,
      activeBusiness: userId ? (businesses[0] ?? null) : null,
      recovering,
      refreshBusinesses,
      clearRecovery: () => setRecovering(false),
      signOut,
    }),
    [client, session, sessionLoaded, userId, loadedFor, businesses, businessesError, recovering, refreshBusinesses, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
