import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { User, Session } from '@supabase/supabase-js';
import {
  getAuthRateLimitCircuitRemainingMs,
  getStoredSessionSnapshot,
  isAuthRateLimitCircuitOpen,
  isRateLimitAuthError,
  isRateLimitOrTransientAuthError,
  isRevokedTokenError,
  openAuthRateLimitCircuit,
  purgeSessionAndMarkReauth,
  subscribeAuthRateLimitCircuit,
  supabase,
} from '@/integrations/supabase/client';
import { useProfileHeartbeat } from '@/hooks/useProfileHeartbeat';
import { getAuthData, type AuthProfile } from '@/services/auth.service';
import { getPrimaryRole } from '@/utils/roles';
import type { UserRole } from '@/types';

type AppRole = UserRole;

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: AuthProfile | null;
  roles: AppRole[];
  features: string[];
  isAuthenticated: boolean;
  isLoading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  hasRole: (role: AppRole) => boolean;
  primaryRole: AppRole;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const REFRESH_MARGIN_MS = 90_000;
const CIRCUIT_RECOVERY_BUFFER_MS = 250;

const isSessionAccessTokenValid = (candidate: Session | null | undefined): boolean =>
  Boolean(candidate && typeof candidate.expires_at === 'number' && candidate.expires_at * 1000 > Date.now());

const sessionNeedsRefreshSoon = (candidate: Session | null | undefined): boolean =>
  Boolean(
    candidate &&
      typeof candidate.expires_at === 'number' &&
      candidate.expires_at * 1000 <= Date.now() + REFRESH_MARGIN_MS
  );

const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof (error as { message?: unknown }).message === 'string') {
    return (error as { message: string }).message;
  }
  return String(error);
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [features, setFeatures] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const profileRef = useRef<AuthProfile | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const isSigningOutRef = useRef(false);
  // Tracks whether an async profile fetch (triggered inside applySession) is still in-flight.
  // We use refs instead of state to avoid triggering extra re-renders or duplicate DB queries.
  const pendingProfileFetch = useRef<Promise<void> | null>(null);
  const fetchingProfileForUserIdRef = useRef<string | null>(null);

  const clearAuthState = useCallback(() => {
    profileRef.current = null;
    sessionRef.current = null;
    fetchingProfileForUserIdRef.current = null;
    setUser(null);
    setSession(null);
    setProfile(null);
    setRoles([]);
    setFeatures([]);
  }, []);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useProfileHeartbeat(user?.id);

  const fetchProfile = useCallback(async (userId: string) => {
    try {
      const { profile: profileData, roles: userRoles, features: userFeatures, rolesError } = await getAuthData(userId);
      if (rolesError) {
        console.error('Error fetching roles:', rolesError);
      }

      if (profileData) {
        profileRef.current = profileData;
        setProfile(profileData);
      }
      setRoles(userRoles);
      setFeatures(userFeatures);
    } catch (error) {
      console.error('Error in fetchProfile:', error);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) {
      await fetchProfile(user.id);
    }
  }, [user, fetchProfile]);

  const applySession = useCallback((nextSession: Session | null) => {
    if (!nextSession) {
      clearAuthState();
      return;
    }

    sessionRef.current = nextSession;
    setSession(nextSession);
    setUser(nextSession.user);

    const currentProfile = profileRef.current;
    const userId = nextSession.user.id;
    if (
      (!currentProfile || currentProfile.id !== userId) &&
      fetchingProfileForUserIdRef.current !== userId
    ) {
      fetchingProfileForUserIdRef.current = userId;
      // Defer profile fetch by one tick so the SDK fully settles the new
      // session/token before we fire DB queries that call _getAccessToken
      // internally.
      const fetchPromise = new Promise<void>((resolve) => {
        setTimeout(() => {
          void fetchProfile(userId).finally(() => {
            if (fetchingProfileForUserIdRef.current === userId) {
              fetchingProfileForUserIdRef.current = null;
            }
            resolve();
          });
        }, 0);
      });
      pendingProfileFetch.current = fetchPromise;
    }
  }, [clearAuthState, fetchProfile]);

  useEffect(() => {
    let mounted = true;
    let circuitRecoveryTimer: ReturnType<typeof setTimeout> | null = null;

    const clearCircuitRecoveryTimer = () => {
      if (circuitRecoveryTimer !== null) {
        clearTimeout(circuitRecoveryTimer);
        circuitRecoveryTimer = null;
      }
    };

    const finishLoadingAfterProfile = () => {
      const pending = pendingProfileFetch.current;
      if (pending) {
        void pending.finally(() => {
          if (pendingProfileFetch.current === pending) {
            pendingProfileFetch.current = null;
          }
          if (mounted) setIsLoading(false);
        });
      } else if (mounted) {
        setIsLoading(false);
      }
    };

    const recoverSessionFromNetwork = async () => {
      if (!mounted || isAuthRateLimitCircuitOpen()) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      const storedBefore = getStoredSessionSnapshot();
      try {
        const { data: { session: refreshedSession }, error } = await supabase.auth.getSession();
        if (!mounted) return;

        if (error) {
          if (isRateLimitAuthError(error)) {
            openAuthRateLimitCircuit();
            return;
          }
          if (isRateLimitOrTransientAuthError(error) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
            return;
          }
          if (isRevokedTokenError(error)) {
            const didPurge = purgeSessionAndMarkReauth({
              failedRefreshToken: storedBefore?.refresh_token,
            });
            if (didPurge) {
              clearAuthState();
            } else {
              const latestSession = getStoredSessionSnapshot();
              if (latestSession) applySession(latestSession);
            }
          }
          return;
        }

        if (refreshedSession) {
          applySession(refreshedSession);
        }
      } catch {
        // Ignore transient reconnect errors
      }
    };

    const scheduleCircuitRecovery = () => {
      clearCircuitRecoveryTimer();
      const remainingMs = getAuthRateLimitCircuitRemainingMs();
      if (remainingMs <= 0) return;

      circuitRecoveryTimer = setTimeout(() => {
        circuitRecoveryTimer = null;
        if (!mounted) return;
        if (typeof navigator !== 'undefined' && !navigator.onLine) return;
        if (isAuthRateLimitCircuitOpen()) {
          scheduleCircuitRecovery();
          return;
        }
        if (document.visibilityState === 'visible') {
          void supabase.auth.startAutoRefresh();
        }
        void recoverSessionFromNetwork();
      }, remainingMs + CIRCUIT_RECOVERY_BUFFER_MS);
    };

    const unsubscribeCircuit = subscribeAuthRateLimitCircuit(() => {
      if (mounted) {
        scheduleCircuitRecovery();
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;

      if (event === 'SIGNED_OUT') {
        if (!isSigningOutRef.current) {
          const storedNow = getStoredSessionSnapshot();
          if (isSessionAccessTokenValid(storedNow)) {
            // A stale cross-tab SIGNED_OUT arrived after another tab persisted a fresh
            // valid session; keep the user signed in with the live stored session.
            applySession(storedNow);
            finishLoadingAfterProfile();
            return;
          }
        }
        clearAuthState();
        setIsLoading(false);
      } else if (
        event === 'TOKEN_REFRESHED' ||
        event === 'SIGNED_IN' ||
        event === 'INITIAL_SESSION' ||
        event === 'USER_UPDATED'
      ) {
        if (!nextSession) {
          if (event === 'INITIAL_SESSION') {
            // If INITIAL_SESSION arrives as null due to a transient offline/rate-limit error,
            // let initializeAuth inspect storage before clearing state.
            return;
          }
          const storedNow = getStoredSessionSnapshot();
          if (
            storedNow &&
            (isAuthRateLimitCircuitOpen() ||
              (typeof navigator !== 'undefined' && !navigator.onLine) ||
              isSessionAccessTokenValid(storedNow))
          ) {
            applySession(storedNow);
            finishLoadingAfterProfile();
            return;
          }
        }
        applySession(nextSession);
        finishLoadingAfterProfile();
      } else {
        setIsLoading(false);
      }
    });

    async function initializeAuth() {
      const storedBefore = getStoredSessionSnapshot();

      if (isAuthRateLimitCircuitOpen()) {
        console.warn('[Auth] Rate-limit cooldown active. Hydrating from stored session without network refresh.');
        scheduleCircuitRecovery();
        if (mounted) {
          applySession(storedBefore);
          finishLoadingAfterProfile();
        }
        return;
      }

      // Fast-path offline launch: avoid waiting up to ~25s for SDK exponential-backoff
      // retries when the browser already reports offline.
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (mounted) {
          applySession(storedBefore);
          finishLoadingAfterProfile();
        }
        return;
      }

      let unsubscribeBootCircuit: (() => void) | null = null;
      try {
        type SessionRaceOutcome =
          | { kind: 'session'; session: Session | null; error: unknown }
          | { kind: 'circuit-opened' };

        const getSessionPromise: Promise<SessionRaceOutcome> = supabase.auth
          .getSession()
          .then(({ data: { session: initialSession }, error }) => ({
            kind: 'session' as const,
            session: initialSession,
            error,
          }));

        let outcome: SessionRaceOutcome;
        if (storedBefore) {
          const circuitOpenedPromise = new Promise<SessionRaceOutcome>((resolve) => {
            unsubscribeBootCircuit = subscribeAuthRateLimitCircuit(() => {
              resolve({ kind: 'circuit-opened' });
            });
          });
          outcome = await Promise.race([getSessionPromise, circuitOpenedPromise]);
        } else {
          outcome = await getSessionPromise;
        }

        if (outcome.kind === 'circuit-opened') {
          console.warn('[Auth] Rate-limit triggered during session restore; hydrating immediately from stored session.');
          scheduleCircuitRecovery();
          const fallbackSession = getStoredSessionSnapshot() ?? storedBefore;
          if (mounted) {
            applySession(fallbackSession);
            finishLoadingAfterProfile();
          }
          return;
        }

        const { session: initialSession, error } = outcome;

        if (error) {
          const storedAfter = getStoredSessionSnapshot();

          // 1. Check if another tab concurrently rotated the session while getSession() was in flight
          if (
            storedAfter &&
            ((storedBefore && storedAfter.refresh_token !== storedBefore.refresh_token) ||
              isSessionAccessTokenValid(storedAfter))
          ) {
            if (mounted) {
              applySession(storedAfter);
              finishLoadingAfterProfile();
            }
            return;
          }

          // 2. HTTP 429 rate-limit, transient network error, or offline state:
          // NEVER destroy the stored refresh_token! Only open the 60s circuit breaker
          // for actual 429 rate-limit errors so ordinary offline/network blips recover
          // immediately when connectivity returns.
          if (isRateLimitOrTransientAuthError(error) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
            if (isRateLimitAuthError(error)) {
              openAuthRateLimitCircuit();
              scheduleCircuitRecovery();
            }
            console.warn(
              '[Auth] Transient network or rate-limit error during session restore; preserving stored session:',
              getErrorMessage(error)
            );
            const fallbackSession = storedAfter ?? storedBefore;
            if (mounted) {
              applySession(fallbackSession);
              finishLoadingAfterProfile();
            }
            return;
          }

          // 3. Genuinely revoked / invalid refresh token:
          if (isRevokedTokenError(error)) {
            console.warn('[Auth] Refresh token rejected by server:', getErrorMessage(error));
            const didPurge = purgeSessionAndMarkReauth({
              failedRefreshToken: storedBefore?.refresh_token,
            });
            if (!didPurge) {
              const latestSession = getStoredSessionSnapshot();
              if (latestSession && mounted) {
                applySession(latestSession);
                finishLoadingAfterProfile();
                return;
              }
            }
          } else {
            console.error('Unable to restore auth session:', getErrorMessage(error));
          }

          if (mounted) {
            clearAuthState();
            setIsLoading(false);
          }
          return;
        }

        if (mounted) {
          if (!initialSession) {
            if (sessionRef.current) {
              // Do not clobber a session that was already established via onAuthStateChange.
              finishLoadingAfterProfile();
              return;
            }
            if (
              storedBefore &&
              (isAuthRateLimitCircuitOpen() || (typeof navigator !== 'undefined' && !navigator.onLine))
            ) {
              applySession(getStoredSessionSnapshot() ?? storedBefore);
              finishLoadingAfterProfile();
              return;
            }
          }
          applySession(initialSession);
          finishLoadingAfterProfile();
        }
      } catch (error) {
        console.error('Error during auth initialization:', error);
        const fallbackSession = getStoredSessionSnapshot() ?? storedBefore;
        if (
          (isRateLimitOrTransientAuthError(error) || (typeof navigator !== 'undefined' && !navigator.onLine)) &&
          fallbackSession
        ) {
          if (isRateLimitAuthError(error)) {
            openAuthRateLimitCircuit();
            scheduleCircuitRecovery();
          }
          if (mounted) {
            applySession(fallbackSession);
            finishLoadingAfterProfile();
          }
          return;
        }

        if (isRevokedTokenError(error)) {
          const didPurge = purgeSessionAndMarkReauth({ failedRefreshToken: storedBefore?.refresh_token });
          if (!didPurge) {
            const latestSession = getStoredSessionSnapshot();
            if (latestSession && mounted) {
              applySession(latestSession);
              finishLoadingAfterProfile();
              return;
            }
          }
        }
        if (mounted) {
          clearAuthState();
          setIsLoading(false);
        }
      } finally {
        unsubscribeBootCircuit?.();
      }
    }

    void initializeAuth();

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      void supabase.auth.stopAutoRefresh();
      supabase.realtime.disconnect();
    }

    const handleOffline = () => {
      if (!mounted) return;
      void supabase.auth.stopAutoRefresh();
      supabase.realtime.disconnect();
    };

    // Recover session seamlessly when returning online after sleep or Wi-Fi switch
    const handleOnline = () => {
      if (!mounted) return;
      if (isAuthRateLimitCircuitOpen()) {
        scheduleCircuitRecovery();
        return;
      }
      if (document.visibilityState === 'visible') {
        void supabase.auth.startAutoRefresh();
      }
      void recoverSessionFromNetwork();
    };

    const handleVisibilityChange = () => {
      if (!mounted) return;
      if (document.visibilityState === 'visible') {
        // Reconcile state with storage in case another tab rotated tokens while this
        // tab was suspended (e.g., mobile PWA / BFCache) and missed BroadcastChannel events.
        const storedNow = getStoredSessionSnapshot();
        if (
          storedNow &&
          (!sessionRef.current || storedNow.access_token !== sessionRef.current.access_token)
        ) {
          applySession(storedNow);
        }

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          return;
        }
        if (isAuthRateLimitCircuitOpen()) {
          scheduleCircuitRecovery();
          return;
        }

        void supabase.auth.startAutoRefresh();
        if (sessionNeedsRefreshSoon(storedNow)) {
          void recoverSessionFromNetwork();
        }
      } else if (document.visibilityState === 'hidden') {
        void supabase.auth.stopAutoRefresh();
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      mounted = false;
      clearCircuitRecoveryTimer();
      unsubscribeCircuit();
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      subscription.unsubscribe();
    };
  }, [applySession, clearAuthState]);

  const signOut = useCallback(async () => {
    isSigningOutRef.current = true;
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.warn('SignOut warning:', error);
        try {
          await supabase.auth.signOut({ scope: 'local' });
        } catch {
          // ignore fallback errors
        }
      }
    } catch (error) {
      console.warn('SignOut warning:', error);
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch {
        // ignore fallback errors
      }
    } finally {
      clearAuthState();
      isSigningOutRef.current = false;
    }
  }, [clearAuthState]);

  const hasRole = useCallback((role: AppRole) => {
    return roles.includes(role);
  }, [roles]);

  // Determine primary role (highest privilege) - memoized
  const primaryRole = useMemo(() => getPrimaryRole(roles), [roles]);

  // Memoize context value to prevent unnecessary re-renders
  const contextValue = useMemo(() => ({
    user,
    session,
    profile,
    roles,
    features,
    isAuthenticated: !!user,
    isLoading,
    signOut,
    refreshProfile,
    hasRole,
    primaryRole,
  }), [user, session, profile, roles, features, isLoading, signOut, refreshProfile, hasRole, primaryRole]);

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
