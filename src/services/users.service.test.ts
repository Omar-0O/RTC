import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UpdateUserPayload } from './users.service';

const { mockSelect, mockEq, mockUpdate, mockDelete, mockDeleteEq, mockUpsert, mockFrom } = vi.hoisted(() => {
  const select = vi.fn();
  const eq = vi.fn();
  const update = vi.fn(() => ({ eq }));
  const deleteEq = vi.fn();
  const del = vi.fn(() => ({ eq: deleteEq }));
  const upsert = vi.fn();
  const from = vi.fn(() => ({ update, delete: del, upsert }));
  return {
    mockSelect: select,
    mockEq: eq,
    mockUpdate: update,
    mockDelete: del,
    mockDeleteEq: deleteEq,
    mockUpsert: upsert,
    mockFrom: from,
  };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: mockFrom,
    storage: {
      from: vi.fn(),
    },
    functions: {
      invoke: vi.fn(),
    },
    rpc: vi.fn(),
  },
}));

const basePayload: UpdateUserPayload = {
  userId: 'u1',
  fullName: 'Test Volunteer',
  fullNameAr: 'متطوع تجريبي',
  email: 'volunteer@rtc.org',
  phone: '01000000000',
  committeeId: 'c2',
  branchId: 'b1',
  level: 'under_follow_up',
  attendedMiniCamp: true,
  attendedCamp: false,
  isAshbal: false,
  autoDismissalEnabled: false,
  joinDate: '2026-01-01',
  birthDate: '2000-01-01',
  role: 'volunteer',
  previousRole: 'volunteer',
  avatarFile: null,
};

describe('users.service schema-cache fallback', () => {
  beforeEach(() => {
    vi.resetModules();
    mockFrom.mockClear();
    mockUpdate.mockClear();
    mockEq.mockReset();
    mockSelect.mockReset();
    mockDelete.mockClear();
    mockDeleteEq.mockReset();
    mockUpsert.mockReset();

    mockEq.mockImplementation(() => ({
      select: mockSelect,
    }));
  });

  it('retries updateUser without auto_dismissal_enabled on PGRST204 schema cache error and caches fallback for session', async () => {
    const { updateUser } = await import('./users.service');

    // First call fails with PostgREST PGRST204 schema cache error
    mockSelect
      .mockResolvedValueOnce({
        data: null,
        error: {
          code: 'PGRST204',
          message: "Could not find the 'auto_dismissal_enabled' column of 'profiles' in the schema cache",
        },
      })
      // Fallback retry without auto_dismissal_enabled succeeds
      .mockResolvedValueOnce({
        data: [{ id: 'u1', committee_id: 'c2' }],
        error: null,
      })
      // Second updateUser call in same module instance succeeds on first attempt
      .mockResolvedValueOnce({
        data: [{ id: 'u1', committee_id: 'c3' }],
        error: null,
      });

    await expect(updateUser(basePayload)).resolves.toBeUndefined();

    expect(mockUpdate).toHaveBeenCalledTimes(2);
    expect(mockUpdate.mock.calls[0][0]).toHaveProperty('auto_dismissal_enabled', false);
    expect(mockUpdate.mock.calls[0][0]).toHaveProperty('committee_id', 'c2');
    expect(mockUpdate.mock.calls[1][0]).not.toHaveProperty('auto_dismissal_enabled');
    expect(mockUpdate.mock.calls[1][0]).toHaveProperty('committee_id', 'c2');

    // Subsequent call in same session skips auto_dismissal_enabled from the start
    await expect(
      updateUser({ ...basePayload, committeeId: 'c3', autoDismissalEnabled: true })
    ).resolves.toBeUndefined();

    expect(mockUpdate).toHaveBeenCalledTimes(3);
    expect(mockUpdate.mock.calls[2][0]).not.toHaveProperty('auto_dismissal_enabled');
    expect(mockUpdate.mock.calls[2][0]).toHaveProperty('committee_id', 'c3');
  });

  it('throws non-missing-column errors from updateUser instead of retrying silently', async () => {
    const { updateUser } = await import('./users.service');

    mockSelect.mockResolvedValueOnce({
      data: null,
      error: {
        code: '42501',
        message: 'new row violates row-level security policy',
      },
    });

    await expect(updateUser(basePayload)).rejects.toMatchObject({
      code: '42501',
    });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  it('falls back cleanly in toggleUserActive on PGRST204 / 42703 and skips dismissal columns afterward', async () => {
    const { toggleUserActive } = await import('./users.service');

    mockEq
      // First attempt includes dismissal_reason & dismissed_at -> fails with 42703
      .mockResolvedValueOnce({
        error: {
          code: '42703',
          message: 'column profiles.dismissal_reason does not exist',
        },
      })
      // Fallback attempt updates only is_active -> succeeds
      .mockResolvedValueOnce({
        error: null,
      })
      // Subsequent call in same session directly updates only is_active
      .mockResolvedValueOnce({
        error: null,
      });

    await expect(toggleUserActive('u1', false)).resolves.toBeUndefined();

    expect(mockUpdate).toHaveBeenCalledTimes(2);
    expect(mockUpdate.mock.calls[0][0]).toMatchObject({
      is_active: false,
      dismissal_reason: 'manual',
    });
    expect(mockUpdate.mock.calls[0][0]).toHaveProperty('dismissed_at');
    expect(mockUpdate.mock.calls[1][0]).toEqual({ is_active: false });

    await expect(toggleUserActive('u1', true)).resolves.toBeUndefined();

    expect(mockUpdate).toHaveBeenCalledTimes(3);
    expect(mockUpdate.mock.calls[2][0]).toEqual({ is_active: true });
  });

  it('uses upsert without deleting when promoting a volunteer to head_marketing via updateUser', async () => {
    const { updateUser } = await import('./users.service');

    mockSelect.mockResolvedValueOnce({
      data: [{ id: 'u1' }],
      error: null,
    });
    mockUpsert.mockResolvedValueOnce({ error: null });

    await expect(
      updateUser({
        ...basePayload,
        role: 'head_marketing',
        previousRole: 'volunteer',
      })
    ).resolves.toBeUndefined();

    expect(mockDelete).not.toHaveBeenCalled();
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    expect(mockUpsert).toHaveBeenCalledWith(
      { user_id: 'u1', role: 'head_marketing' },
      { onConflict: 'user_id' }
    );
  });

  it('deletes the user_roles row when changing a user back to volunteer via updateUser', async () => {
    const { updateUser } = await import('./users.service');

    mockSelect.mockResolvedValueOnce({
      data: [{ id: 'u1' }],
      error: null,
    });
    mockDeleteEq.mockResolvedValueOnce({ error: null });

    await expect(
      updateUser({
        ...basePayload,
        role: 'volunteer',
        previousRole: 'head_marketing',
      })
    ).resolves.toBeUndefined();

    expect(mockUpsert).not.toHaveBeenCalled();
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(mockDeleteEq).toHaveBeenCalledWith('user_id', 'u1');
  });

  it('uses upsert for non-volunteer roles and delete for volunteer in updateUserRole', async () => {
    const { updateUserRole } = await import('./users.service');

    mockUpsert.mockResolvedValueOnce({ error: null });
    await expect(updateUserRole('u1', 'head_marketing')).resolves.toBeUndefined();
    expect(mockUpsert).toHaveBeenCalledWith(
      { user_id: 'u1', role: 'head_marketing' },
      { onConflict: 'user_id' }
    );
    expect(mockDelete).not.toHaveBeenCalled();

    mockDeleteEq.mockResolvedValueOnce({ error: null });
    await expect(updateUserRole('u1', 'volunteer')).resolves.toBeUndefined();
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(mockDeleteEq).toHaveBeenCalledWith('user_id', 'u1');
  });

  it('clears branch, committee, camp flags, and dismissal settings when saving an executive or admin user', async () => {
    const { updateUser } = await import('./users.service');

    mockSelect
      .mockResolvedValueOnce({
        data: [{ id: 'exec-1' }],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [{ id: 'admin-1' }],
        error: null,
      });

    await expect(
      updateUser({
        ...basePayload,
        userId: 'exec-1',
        email: 'director@rtc.org',
        role: 'executive',
        previousRole: 'executive',
        branchId: 'b1',
        committeeId: 'c2',
        level: 'under_follow_up',
        attendedMiniCamp: true,
        attendedCamp: true,
        isAshbal: true,
        autoDismissalEnabled: true,
      })
    ).resolves.toBeUndefined();

    await expect(
      updateUser({
        ...basePayload,
        userId: 'admin-1',
        email: 'admin2@rtc.org',
        role: 'admin',
        previousRole: 'admin',
        branchId: 'b1',
        committeeId: 'c2',
        level: 'under_follow_up',
        attendedMiniCamp: true,
        attendedCamp: true,
        isAshbal: true,
        autoDismissalEnabled: true,
      })
    ).resolves.toBeUndefined();

    for (const call of mockUpdate.mock.calls) {
      expect(call[0]).toMatchObject({
        branch_id: null,
        committee_id: null,
        attended_mini_camp: null,
        attended_camp: null,
        is_ashbal: false,
        auto_dismissal_enabled: false,
        is_active: true,
      });
    }
  });
});
