import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, waitFor } from '@testing-library/react';
import type { Session } from '@supabase/supabase-js';
import type * as ClientModule from '@/integrations/supabase/client';

type AuthStateCallback = (event: string, session: Session | null) => void;

const {
  mockGetSession,
  mockOnAuthStateChange,
  mockSignOut,
  mockStartAutoRefresh,
  mockStopAutoRefresh,
  mockRealtimeDisconnect,
  mockGetAuthData,
  stateChangeCallbacks,
} = vi.hoisted(() => {
  const callbacks = new Set<AuthStateCallback>();
  return {
    mockGetSession: vi.fn(),
    mockOnAuthStateChange: vi.fn((cb: AuthStateCallback) => {
      callbacks.add(cb);
      return {
        data: {
          subscription: {
            unsubscribe: () => callbacks.delete(cb),
          },
        },
      };
    }),
    mockSignOut: vi.fn(),
    mockStartAutoRefresh: vi.fn(),
    mockStopAutoRefresh: vi.fn(),
    mockRealtimeDisconnect: vi.fn(),
    mockGetAuthData: vi.fn(),
    stateChangeCallbacks: callbacks,
  };
});

vi.mock('@/integrations/supabase/client', async () => {
  const actual = await vi.importActual<typeof ClientModule>('@/integrations/supabase/client');
  return {
    ...actual,
    supabase: {
      auth: {
        getSession: mockGetSession,
        onAuthStateChange: mockOnAuthStateChange,
        signOut: mockSignOut,
        startAutoRefresh: mockStartAutoRefresh,
        stopAutoRefresh: mockStopAutoRefresh,
      },
      realtime: {
        disconnect: mockRealtimeDisconnect,
      },
    },
  };
});

vi.mock('@/hooks/useProfileHeartbeat', () => ({
  useProfileHeartbeat: vi.fn(),
}));

vi.mock('@/services/auth.service', () => ({
  getAuthData: mockGetAuthData,
}));

import { AuthProvider, useAuth } from './AuthContext';
import {
  AUTH_STORAGE_KEY,
  clockSkewCorrectedStorage,
  isAuthRateLimitCircuitOpen,
  openAuthRateLimitCircuit,
  resetAuthRateLimitCircuit,
} from '@/integrations/supabase/client';

const createSession = (overrides: Partial<Session> = {}): Session =>
  ({
    access_token: 'access-1',
    refresh_token: 'refresh-1',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: 'bearer',
    user: {
      id: 'user-1',
      email: 'volunteer@rtc.org',
      aud: 'authenticated',
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-01-01T00:00:00Z',
    },
    ...overrides,
  }) as Session;

const storeRawSession = (session: Session) => {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
};

function AuthStateObserver({
  onChange,
}: {
  onChange: (state: ReturnType<typeof useAuth>) => void;
}) {
  const auth = useAuth();
  onChange(auth);
  return null;
}

describe('AuthContext session persistence lifecycle', () => {
  const originalOnLine = navigator.onLine;
  const originalVisibility = Object.getOwnPropertyDescriptor(document, 'visibilityState');

  const setOnline = (online: boolean) => {
    Object.defineProperty(navigator, 'onLine', { value: online, configurable: true });
  };

  const setVisibility = (state: 'visible' | 'hidden') => {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    stateChangeCallbacks.clear();
    localStorage.clear();
    sessionStorage.clear();
    clockSkewCorrectedStorage.removeItem(AUTH_STORAGE_KEY);
    resetAuthRateLimitCircuit();
    setOnline(true);
    setVisibility('visible');

    mockGetAuthData.mockResolvedValue({
      profile: { id: 'user-1', email: 'volunteer@rtc.org', is_active: true },
      roles: ['volunteer'],
      features: [],
      rolesError: null,
    });
    mockSignOut.mockResolvedValue({ error: null });
    mockStartAutoRefresh.mockResolvedValue(undefined);
    mockStopAutoRefresh.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    resetAuthRateLimitCircuit();
    Object.defineProperty(navigator, 'onLine', { value: originalOnLine, configurable: true });
    if (originalVisibility) {
      Object.defineProperty(document, 'visibilityState', originalVisibility);
    }
  });

  it('fast-paths offline boot from stored session without opening 429 circuit and recovers immediately on online', async () => {
    setOnline(false);
    const expiredSession = createSession({
      access_token: 'expired-access',
      refresh_token: 'valid-refresh',
      expires_at: Math.floor(Date.now() / 1000) - 300,
    });
    storeRawSession(expiredSession);

    const refreshedSession = createSession({
      access_token: 'fresh-access',
      refresh_token: 'fresh-refresh',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });
    mockGetSession.mockResolvedValue({ data: { session: refreshedSession }, error: null });

    let latestAuth!: ReturnType<typeof useAuth>;
    render(
      <AuthProvider>
        <AuthStateObserver onChange={(state) => { latestAuth = state; }} />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(latestAuth.isLoading).toBe(false);
    });

    // Hydrated immediately offline without blocking on getSession() and without tripping 429 circuit
    expect(latestAuth.isAuthenticated).toBe(true);
    expect(latestAuth.session?.access_token).toBe('expired-access');
    expect(mockGetSession).not.toHaveBeenCalled();
    expect(mockStopAutoRefresh).toHaveBeenCalledTimes(1);
    expect(isAuthRateLimitCircuitOpen()).toBe(false);

    // Coming back online immediately resumes auto-refresh and refreshes the expired token
    setOnline(true);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => {
      expect(latestAuth.session?.access_token).toBe('fresh-access');
    });
    expect(mockStartAutoRefresh).toHaveBeenCalledTimes(1);
    expect(mockGetSession).toHaveBeenCalledTimes(1);
  });

  it('preserves stored session on transient network error without opening 429 circuit', async () => {
    const storedSession = createSession({
      access_token: 'cached-access',
      refresh_token: 'cached-refresh',
      expires_at: Math.floor(Date.now() / 1000) - 60,
    });
    storeRawSession(storedSession);

    mockGetSession.mockResolvedValueOnce({
      data: { session: null },
      error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch' },
    });

    let latestAuth!: ReturnType<typeof useAuth>;
    render(
      <AuthProvider>
        <AuthStateObserver onChange={(state) => { latestAuth = state; }} />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(latestAuth.isLoading).toBe(false);
    });

    expect(latestAuth.isAuthenticated).toBe(true);
    expect(latestAuth.session?.access_token).toBe('cached-access');
    // Ordinary network error must NOT open the 60s 429 rate-limit circuit
    expect(isAuthRateLimitCircuitOpen()).toBe(false);
  });

  it('hydrates immediately when 429 circuit opens during boot and auto-recovers once cooldown expires', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const storedSession = createSession({
      access_token: 'expired-before-429',
      refresh_token: 'preserved-refresh',
      expires_at: Math.floor(Date.now() / 1000) - 120,
    });
    storeRawSession(storedSession);

    // First getSession hangs (simulating GoTrueClient 25s retryable backoff after 429)
    let resolvePendingBoot!: (val: unknown) => void;
    mockGetSession.mockImplementationOnce(
      () => new Promise((resolve) => { resolvePendingBoot = resolve; })
    );

    const recoveredSession = createSession({
      access_token: 'recovered-after-cooldown',
      refresh_token: 'rotated-refresh-2',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });
    mockGetSession.mockResolvedValueOnce({ data: { session: recoveredSession }, error: null });

    let latestAuth!: ReturnType<typeof useAuth>;
    render(
      <AuthProvider>
        <AuthStateObserver onChange={(state) => { latestAuth = state; }} />
      </AuthProvider>
    );

    // Simulate createOfflineAwareFetch intercepting HTTP 429 and opening a 5s cooldown
    await act(async () => {
      openAuthRateLimitCircuit(5_000);
      await vi.advanceTimersByTimeAsync(20);
    });

    // Must hydrate immediately from stored session without waiting for the hanging getSession
    expect(latestAuth.isLoading).toBe(false);
    expect(latestAuth.isAuthenticated).toBe(true);
    expect(latestAuth.session?.access_token).toBe('expired-before-429');

    // Advance past cooldown + recovery buffer -> must automatically restart auto-refresh and recover
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_300);
    });

    expect(mockStartAutoRefresh).toHaveBeenCalled();
    expect(latestAuth.session?.access_token).toBe('recovered-after-cooldown');

    // Clean up pending promise
    resolvePendingBoot({ data: { session: null }, error: null });
  });

  it('ignores stale cross-tab SIGNED_OUT when storage holds a valid non-expired session, but clears state on real sign-out', async () => {
    const validSession = createSession({
      access_token: 'live-access',
      refresh_token: 'live-refresh',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });
    storeRawSession(validSession);
    mockGetSession.mockResolvedValue({ data: { session: validSession }, error: null });

    let latestAuth!: ReturnType<typeof useAuth>;
    render(
      <AuthProvider>
        <AuthStateObserver onChange={(state) => { latestAuth = state; }} />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(latestAuth.isLoading).toBe(false);
      expect(latestAuth.isAuthenticated).toBe(true);
    });

    // Stale tab emits SIGNED_OUT while storage still holds live non-expired session
    await act(async () => {
      stateChangeCallbacks.forEach((cb) => cb('SIGNED_OUT', null));
    });
    expect(latestAuth.isAuthenticated).toBe(true);
    expect(latestAuth.session?.access_token).toBe('live-access');

    // Real sign-out removes storage first and emits SIGNED_OUT
    localStorage.removeItem(AUTH_STORAGE_KEY);
    await act(async () => {
      stateChangeCallbacks.forEach((cb) => cb('SIGNED_OUT', null));
    });
    expect(latestAuth.isAuthenticated).toBe(false);
    expect(latestAuth.user).toBeNull();
  });

  it('reconciles rotated session from storage when returning to a visible tab', async () => {
    const initialSession = createSession({
      access_token: 'tab-a-access',
      refresh_token: 'tab-a-refresh',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });
    storeRawSession(initialSession);
    mockGetSession.mockResolvedValue({ data: { session: initialSession }, error: null });

    let latestAuth!: ReturnType<typeof useAuth>;
    render(
      <AuthProvider>
        <AuthStateObserver onChange={(state) => { latestAuth = state; }} />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(latestAuth.isLoading).toBe(false);
      expect(latestAuth.session?.access_token).toBe('tab-a-access');
    });

    // Tab becomes hidden -> stops auto-refresh
    setVisibility('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(mockStopAutoRefresh).toHaveBeenCalledTimes(1);

    // Another tab rotates the token in localStorage while this tab was suspended
    const rotatedSession = createSession({
      access_token: 'tab-b-rotated-access',
      refresh_token: 'tab-b-rotated-refresh',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });
    storeRawSession(rotatedSession);

    // User returns to this tab -> reconciles immediately and resumes auto-refresh
    setVisibility('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(latestAuth.session?.access_token).toBe('tab-b-rotated-access');
    expect(mockStartAutoRefresh).toHaveBeenCalledTimes(1);
  });

  it('falls back to local signOut when global signOut returns an error (e.g. offline)', async () => {
    const validSession = createSession();
    storeRawSession(validSession);
    mockGetSession.mockResolvedValue({ data: { session: validSession }, error: null });
    mockSignOut
      .mockResolvedValueOnce({ error: { message: 'Failed to fetch' } })
      .mockResolvedValueOnce({ error: null });

    let latestAuth!: ReturnType<typeof useAuth>;
    render(
      <AuthProvider>
        <AuthStateObserver onChange={(state) => { latestAuth = state; }} />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(latestAuth.isLoading).toBe(false);
      expect(latestAuth.isAuthenticated).toBe(true);
    });

    await act(async () => {
      await latestAuth.signOut();
    });

    expect(mockSignOut).toHaveBeenNthCalledWith(1);
    expect(mockSignOut).toHaveBeenNthCalledWith(2, { scope: 'local' });
    expect(latestAuth.isAuthenticated).toBe(false);
  });
});
