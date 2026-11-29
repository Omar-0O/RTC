import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const {
  mockGetPendingItems,
  mockUpdateItemStatus,
  mockClearSynced,
  mockDeleteCircle,
} = vi.hoisted(() => ({
  mockGetPendingItems: vi.fn(),
  mockUpdateItemStatus: vi.fn(),
  mockClearSynced: vi.fn(),
  mockDeleteCircle: vi.fn(),
}));

vi.mock('./offlineQueue', () => ({
  getPendingItems: mockGetPendingItems,
  updateItemStatus: mockUpdateItemStatus,
  clearSynced: mockClearSynced,
}));

vi.mock('@/services/users.service', () => ({}));
vi.mock('@/services/circles.service', () => ({
  deleteCircle: mockDeleteCircle,
}));
vi.mock('@/services/followup.service', () => ({}));

import { flushQueue, onSyncStateChange, type SyncState } from './syncManager';

describe('syncManager.flushQueue', () => {
  const originalOnLine = navigator.onLine;

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    mockUpdateItemStatus.mockResolvedValue(undefined);
    mockClearSynced.mockResolvedValue(undefined);
    mockDeleteCircle.mockResolvedValue(undefined);
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'onLine', { value: originalOnLine, configurable: true });
  });

  it('does not emit syncing when there are no pending items in the offline queue', async () => {
    mockGetPendingItems.mockResolvedValueOnce([]);
    const states: SyncState[] = [];
    const unsubscribe = onSyncStateChange((state) => states.push(state));

    try {
      const result = await flushQueue();
      expect(result).toEqual({ synced: 0, failed: 0 });
      expect(states).toEqual([]);
      expect(mockClearSynced).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });

  it('emits syncing then idle when pending items are flushed', async () => {
    mockGetPendingItems.mockResolvedValueOnce([
      {
        id: 'item-1',
        type: 'DELETE_CIRCLE',
        payload: { circleId: 'circle-1' },
        status: 'pending',
        retryCount: 0,
        createdAt: Date.now(),
      },
    ]);
    const states: SyncState[] = [];
    const unsubscribe = onSyncStateChange((state) => states.push(state));

    try {
      const result = await flushQueue();
      expect(result).toEqual({ synced: 1, failed: 0 });
      expect(states).toEqual(['syncing', 'idle']);
      expect(mockDeleteCircle).toHaveBeenCalledWith('circle-1');
      expect(mockClearSynced).toHaveBeenCalledTimes(1);
    } finally {
      unsubscribe();
    }
  });
});
