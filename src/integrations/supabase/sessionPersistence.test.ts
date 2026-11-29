import { describe, it, expect, vi, afterEach } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import {
  AUTH_RATE_LIMIT_CIRCUIT_MS,
  createClockSkewCorrectedStorage,
  createOfflineAwareFetch,
  getAuthRateLimitCircuitRemainingMs,
  getStoredSessionSnapshot,
  isAuthRateLimitCircuitOpen,
  isRateLimitAuthError,
  isRateLimitOrTransientAuthError,
  isRevokedTokenError,
  purgeSessionAndMarkReauth,
  resetAuthRateLimitCircuit,
} from './client';

const createMemoryStorage = () => {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
};

describe('Session Persistence & Clock-Skew Storage Adapter', () => {
  afterEach(() => {
    resetAuthRateLimitCircuit();
    vi.useRealTimers();
  });

  describe('createClockSkewCorrectedStorage', () => {
    it('anchors expires_at when a new access_token is stored, but preserves expires_at when the same access_token is re-saved later', () => {
      vi.useFakeTimers();
      const baseTimeMs = new Date('2026-10-25T12:00:00Z').getTime();
      vi.setSystemTime(baseTimeMs);

      const backing = createMemoryStorage();
      const adapter = createClockSkewCorrectedStorage(backing);
      const key = 'sb-test-auth-token';

      // 1. Initial sign-in writes token-1
      adapter.setItem(
        key,
        JSON.stringify({
          access_token: 'token-1',
          refresh_token: 'refresh-1',
          expires_in: 3600,
          expires_at: 999999, // skewed server timestamp
          user: { id: 'user-1' },
        })
      );

      const firstSaved = JSON.parse(backing.getItem(key)!);
      const expectedInitialExpiry = Math.floor(baseTimeMs / 1000) + 3600;
      expect(firstSaved.expires_at).toBe(expectedInitialExpiry);

      // 2. Advance clock by 45 minutes and re-save the SAME access_token (e.g. user metadata update)
      vi.setSystemTime(baseTimeMs + 45 * 60 * 1000);
      adapter.setItem(
        key,
        JSON.stringify({
          ...firstSaved,
          user: { id: 'user-1', email: 'updated@rtc.org' },
        })
      );

      const reSaved = JSON.parse(backing.getItem(key)!);
      // MUST preserve the original expiry so the SDK refreshes on time in 15 minutes
      expect(reSaved.expires_at).toBe(expectedInitialExpiry);

      // 3. Advance clock by another 15 minutes and save a NEW rotated access_token (token-2)
      const refreshTimeMs = baseTimeMs + 60 * 60 * 1000;
      vi.setSystemTime(refreshTimeMs);
      adapter.setItem(
        key,
        JSON.stringify({
          access_token: 'token-2',
          refresh_token: 'refresh-2',
          expires_in: 3600,
          user: { id: 'user-1' },
        })
      );

      const rotatedSaved = JSON.parse(backing.getItem(key)!);
      expect(rotatedSaved.expires_at).toBe(Math.floor(refreshTimeMs / 1000) + 3600);
    });

    it('backfills expires_at on getItem only when expires_at is missing', () => {
      vi.useFakeTimers();
      const baseTimeMs = new Date('2026-10-25T14:00:00Z').getTime();
      vi.setSystemTime(baseTimeMs);

      const backing = createMemoryStorage();
      const adapter = createClockSkewCorrectedStorage(backing);
      const key = 'sb-test-auth-token';

      backing.setItem(
        key,
        JSON.stringify({
          access_token: 'token-legacy',
          refresh_token: 'refresh-legacy',
          expires_in: 3600,
        })
      );

      const readBack = JSON.parse(adapter.getItem(key)!);
      expect(readBack.expires_at).toBe(Math.floor(baseTimeMs / 1000) + 3600);
    });

    it('falls back to in-memory storage when backing setItem throws QuotaExceededError and resumes cross-tab sync once writes succeed', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-25T15:00:00Z'));

      const backing = createMemoryStorage();
      let failWrites = true;
      const flakyBacking = {
        getItem: (key: string) => backing.getItem(key),
        setItem: (key: string, value: string) => {
          if (failWrites) {
            throw new DOMException('QuotaExceededError');
          }
          backing.setItem(key, value);
        },
        removeItem: (key: string) => backing.removeItem(key),
      };

      const adapter = createClockSkewCorrectedStorage(flakyBacking);
      const key = 'sb-test-auth-token';

      // Initial write fails on backing storage -> must survive in memory fallback
      adapter.setItem(
        key,
        JSON.stringify({
          access_token: 'rotated-access',
          refresh_token: 'rotated-refresh',
          expires_in: 3600,
          user: { id: 'user-1' },
        })
      );

      expect(backing.getItem(key)).toBeNull();
      const fallbackSnapshot = getStoredSessionSnapshot(adapter, key);
      expect(fallbackSnapshot?.access_token).toBe('rotated-access');
      expect(fallbackSnapshot?.refresh_token).toBe('rotated-refresh');

      // Once backing storage is writable again, memory fallback clears so cross-tab writes are visible
      failWrites = false;
      adapter.setItem(
        key,
        JSON.stringify({
          access_token: 'persisted-access',
          refresh_token: 'persisted-refresh',
          expires_in: 3600,
          user: { id: 'user-1' },
        })
      );
      expect(backing.getItem(key)).not.toBeNull();

      // Simulate another tab writing directly to backing storage
      backing.setItem(
        key,
        JSON.stringify({
          access_token: 'other-tab-access',
          refresh_token: 'other-tab-refresh',
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: { id: 'user-1' },
        })
      );
      expect(getStoredSessionSnapshot(adapter, key)?.refresh_token).toBe('other-tab-refresh');
    });
  });

  describe('Auth Error Classification', () => {
    it('classifies network blips, offline errors, and 429 rate-limits as transient (never revoked)', () => {
      const transientErrors = [
        { status: 429, message: 'Too Many Requests' },
        { status: 503, message: 'Service Unavailable' },
        { name: 'AuthRetryableFetchError', message: 'Failed to fetch' },
        new TypeError('Failed to fetch'),
        new Error('NetworkError when attempting to fetch resource.'),
        new Error('Load failed'),
      ];

      for (const err of transientErrors) {
        expect(isRateLimitOrTransientAuthError(err)).toBe(true);
        expect(isRevokedTokenError(err)).toBe(false);
      }
    });

    it('distinguishes HTTP 429 rate-limit errors from ordinary offline/network errors', () => {
      expect(isRateLimitAuthError({ status: 429, message: 'Too Many Requests' })).toBe(true);
      expect(isRateLimitAuthError({ code: 'over_request_rate_limit', message: 'Limit' })).toBe(true);
      expect(isRateLimitAuthError(new Error('Too Many Requests (429)'))).toBe(true);

      // Ordinary offline / 5xx errors must NOT open the 60s 429 circuit breaker
      expect(isRateLimitAuthError(new TypeError('Failed to fetch'))).toBe(false);
      expect(isRateLimitAuthError({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' })).toBe(false);
      expect(isRateLimitAuthError({ status: 503, message: 'Service Unavailable' })).toBe(false);
    });

    it('classifies invalid_grant and revoked refresh token responses as terminal revoked errors', () => {
      const revokedErrors = [
        { status: 400, message: 'Invalid Refresh Token: Refresh Token Not Found' },
        { status: 400, message: 'Invalid Refresh Token: Already Used' },
        { status: 400, code: 'refresh_token_not_found', message: 'Not found' },
        { status: 400, code: 'refresh_token_already_used', message: 'Reused' },
        new Error('invalid_grant: refresh token revoked'),
      ];

      for (const err of revokedErrors) {
        expect(isRevokedTokenError(err)).toBe(true);
        expect(isRateLimitOrTransientAuthError(err)).toBe(false);
      }
    });
  });

  describe('Multi-Tab Safe Session Purge', () => {
    it('refuses to purge storage if another tab already rotated the refresh_token', () => {
      const storage = createMemoryStorage();
      const key = 'sb-test-auth-token';
      const nowSec = Math.floor(Date.now() / 1000);

      // Tab A already rotated refresh-1 -> refresh-2
      storage.setItem(
        key,
        JSON.stringify({
          access_token: 'token-2',
          refresh_token: 'refresh-2',
          expires_at: nowSec + 3600,
          user: { id: 'user-1' },
        })
      );

      // Tab B's stale refresh with refresh-1 failed; attempt purge with failedRefreshToken: 'refresh-1'
      const didPurge = purgeSessionAndMarkReauth({
        failedRefreshToken: 'refresh-1',
        storage,
        storageKey: key,
      });

      expect(didPurge).toBe(false);
      expect(getStoredSessionSnapshot(storage, key)?.refresh_token).toBe('refresh-2');
    });

    it('purges storage when the stored refresh_token matches the failed refresh_token', () => {
      const storage = createMemoryStorage();
      const key = 'sb-test-auth-token';
      const nowSec = Math.floor(Date.now() / 1000);

      storage.setItem(
        key,
        JSON.stringify({
          access_token: 'token-1',
          refresh_token: 'refresh-dead',
          expires_at: nowSec - 10,
          user: { id: 'user-1' },
        })
      );

      const didPurge = purgeSessionAndMarkReauth({
        failedRefreshToken: 'refresh-dead',
        storage,
        storageKey: key,
      });

      expect(didPurge).toBe(true);
      expect(getStoredSessionSnapshot(storage, key)).toBeNull();
    });
  });

  describe('Offline- & Rate-Limit-Aware Fetch Guard', () => {
    it('rejects immediately without calling baseFetch when navigator.onLine is false', async () => {
      const originalOnLine = navigator.onLine;
      Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
      const baseFetch = vi.fn();

      try {
        const guardedFetch = createOfflineAwareFetch(baseFetch as unknown as typeof fetch);
        await expect(guardedFetch('https://example.supabase.co/auth/v1/token')).rejects.toThrow('Failed to fetch');
        expect(baseFetch).not.toHaveBeenCalled();
      } finally {
        Object.defineProperty(navigator, 'onLine', { value: originalOnLine, configurable: true });
      }
    });

    it('delegates to baseFetch when navigator.onLine is true', async () => {
      const originalOnLine = navigator.onLine;
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
      const mockResponse = new Response('{}', { status: 200 });
      const baseFetch = vi.fn().mockResolvedValue(mockResponse);

      try {
        const guardedFetch = createOfflineAwareFetch(baseFetch as unknown as typeof fetch);
        const result = await guardedFetch('https://example.supabase.co/rest/v1/profiles');
        expect(result).toBe(mockResponse);
        expect(baseFetch).toHaveBeenCalledTimes(1);
      } finally {
        Object.defineProperty(navigator, 'onLine', { value: originalOnLine, configurable: true });
      }
    });

    it('converts HTTP 429 on grant_type=refresh_token into retryable 503, opens circuit breaker, and short-circuits follow-up refresh calls', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-25T16:00:00Z'));

      const originalOnLine = navigator.onLine;
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
      const baseFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'Too Many Requests' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json', 'Retry-After': '45' },
        })
      );

      try {
        const guardedFetch = createOfflineAwareFetch(baseFetch as unknown as typeof fetch);
        const refreshUrl = 'https://example.supabase.co/auth/v1/token?grant_type=refresh_token';

        // First call hits server and receives 429 -> converted to retryable 503 so SDK preserves localStorage
        const first = await guardedFetch(refreshUrl, { method: 'POST' });
        expect(first.status).toBe(503);
        const firstBody = await first.json();
        expect(firstBody.message).toMatch(/429|Too Many Requests/i);
        expect(isAuthRateLimitCircuitOpen()).toBe(true);
        expect(getAuthRateLimitCircuitRemainingMs()).toBe(45_000);
        expect(baseFetch).toHaveBeenCalledTimes(1);

        // Subsequent refresh calls while circuit is open are short-circuited locally (0 network traffic)
        const second = await guardedFetch(refreshUrl, { method: 'POST' });
        expect(second.status).toBe(503);
        expect(baseFetch).toHaveBeenCalledTimes(1);

        // Non-refresh API calls are unaffected during cooldown
        baseFetch.mockResolvedValueOnce(new Response('[]', { status: 200 }));
        const restCall = await guardedFetch('https://example.supabase.co/rest/v1/profiles');
        expect(restCall.status).toBe(200);
        expect(baseFetch).toHaveBeenCalledTimes(2);

        // Once cooldown expires, refresh calls hit baseFetch again
        vi.advanceTimersByTime(45_001);
        expect(isAuthRateLimitCircuitOpen()).toBe(false);
        baseFetch.mockResolvedValueOnce(new Response('{}', { status: 200 }));
        const afterCooldown = await guardedFetch(refreshUrl, { method: 'POST' });
        expect(afterCooldown.status).toBe(200);
        expect(baseFetch).toHaveBeenCalledTimes(3);
      } finally {
        Object.defineProperty(navigator, 'onLine', { value: originalOnLine, configurable: true });
      }
    });

    it('passes HTTP 429 on grant_type=password and HTTP 400 revoked-token responses through untouched', async () => {
      const originalOnLine = navigator.onLine;
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
      const baseFetch = vi.fn();

      try {
        const guardedFetch = createOfflineAwareFetch(baseFetch as unknown as typeof fetch);

        // Password login 429 must pass through so Auth.tsx shows rate-limit error toast
        baseFetch.mockResolvedValueOnce(new Response('{"message":"Too Many Requests"}', { status: 429 }));
        const passwordRes = await guardedFetch('https://example.supabase.co/auth/v1/token?grant_type=password', {
          method: 'POST',
        });
        expect(passwordRes.status).toBe(429);
        expect(isAuthRateLimitCircuitOpen()).toBe(false);

        // Revoked refresh token 400 must pass through so invalid sessions are still rejected
        baseFetch.mockResolvedValueOnce(
          new Response('{"error":"invalid_grant","error_description":"Invalid Refresh Token: Already Used"}', {
            status: 400,
          })
        );
        const revokedRes = await guardedFetch('https://example.supabase.co/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
        });
        expect(revokedRes.status).toBe(400);
        expect(isAuthRateLimitCircuitOpen()).toBe(false);

        // Default Retry-After fallback uses AUTH_RATE_LIMIT_CIRCUIT_MS
        baseFetch.mockResolvedValueOnce(new Response('{"message":"Too Many Requests"}', { status: 429 }));
        const default429 = await guardedFetch('https://example.supabase.co/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
        });
        expect(default429.status).toBe(503);
        expect(getAuthRateLimitCircuitRemainingMs()).toBeGreaterThan(AUTH_RATE_LIMIT_CIRCUIT_MS - 1000);
      } finally {
        Object.defineProperty(navigator, 'onLine', { value: originalOnLine, configurable: true });
      }
    });

    it('prevents real Supabase GoTrueClient from wiping storage or emitting SIGNED_OUT on HTTP 429 with an expired access_token', async () => {
      vi.useFakeTimers();
      const nowMs = new Date('2026-10-25T18:00:00Z').getTime();
      vi.setSystemTime(nowMs);

      const originalOnLine = navigator.onLine;
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });

      const backing = createMemoryStorage();
      const storageKey = 'sb-sdk-429-test-token';
      backing.setItem(
        storageKey,
        JSON.stringify({
          access_token: 'expired-jwt',
          refresh_token: 'valid-refresh-token-must-survive',
          expires_in: 3600,
          expires_at: Math.floor(nowMs / 1000) - 600, // expired 10 minutes ago
          token_type: 'bearer',
          user: { id: 'user-429', email: 'volunteer@rtc.org' },
        })
      );

      const baseFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'Too Many Requests' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const client = createClient('https://example.supabase.co', 'anon-key', {
        auth: {
          storage: createClockSkewCorrectedStorage(backing),
          storageKey,
          persistSession: true,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: {
          fetch: createOfflineAwareFetch(baseFetch as unknown as typeof fetch),
        },
      });

      const events: string[] = [];
      const { data: { subscription } } = client.auth.onAuthStateChange((event) => {
        events.push(event);
      });

      try {
        const sessionPromise = client.auth.getSession();
        await vi.advanceTimersByTimeAsync(35_000);
        const { error } = await sessionPromise;

        // Only 1 network call hit the server (follow-up SDK retries were short-circuited)
        expect(baseFetch).toHaveBeenCalledTimes(1);
        expect(isAuthRateLimitCircuitOpen()).toBe(true);
        // Stored refresh_token MUST still be intact in storage
        expect(getStoredSessionSnapshot(backing, storageKey)?.refresh_token).toBe(
          'valid-refresh-token-must-survive'
        );
        // GoTrueClient MUST NOT have emitted SIGNED_OUT
        expect(events).not.toContain('SIGNED_OUT');
        expect(error ? isRateLimitOrTransientAuthError(error) : true).toBe(true);
      } finally {
        subscription.unsubscribe();
        await client.auth.dispose();
        Object.defineProperty(navigator, 'onLine', { value: originalOnLine, configurable: true });
      }
    });
  });
});
