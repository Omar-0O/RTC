import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockEq = vi.fn();
const mockRange = vi.fn();
const mockSelect = vi.fn();
const mockFrom = vi.fn();
const mockGetUser = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
    auth: {
      getUser: (...args: unknown[]) => mockGetUser(...args),
    },
  },
}));

import { applyBranchFilter, invalidateBranchCache, scopedInsert, scopedUpdate } from './branchGuard';
import { fetchAllReportActivitySubmissions } from './reportData.service';

describe('Multi-branch scoping guards & report data filtering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invalidateBranchCache();
  });

  it('locks non-admin scopedInsert to userBranchId and ignores spoofed branch_id', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-fs' } } });
    mockFrom.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({ data: { branch_id: 'branch-fs' } }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: async () => ({ data: [{ role: 'branch_admin' }] }),
        }),
      };
    });

    const result = await scopedInsert('courses', { name: 'Test', branch_id: 'branch-ma' });
    expect((result.data as { branch_id: string }).branch_id).toBe('branch-fs');
    expect(result.scope.isAdmin).toBe(false);
  });

  it('strips branch_id on non-admin scopedUpdate to prevent cross-branch moves', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-fs' } } });
    mockFrom.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({ data: { branch_id: 'branch-fs' } }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: async () => ({ data: [{ role: 'hr' }] }),
        }),
      };
    });

    const result = await scopedUpdate('courses', { name: 'Updated', branch_id: 'branch-ma' });
    expect('branch_id' in result.data).toBe(false);
  });

  it('allows global admin applyBranchFilter to scope queries by viewingBranchId', () => {
    const queryBuilder = { eq: mockEq.mockReturnThis() };
    applyBranchFilter(queryBuilder, { userBranchId: 'branch-ma', isAdmin: true }, 'branch-nc');
    expect(mockEq).toHaveBeenCalledWith('branch_id', 'branch-nc');

    mockEq.mockClear();
    applyBranchFilter(queryBuilder, { userBranchId: 'branch-fs', isAdmin: false }, 'branch-ma');
    expect(mockEq).not.toHaveBeenCalled();
  });

  it('passes branch_id filter to paginated fetchAllReportActivitySubmissions requests', async () => {
    const batch1 = [{ id: 's1', branch_id: 'branch-fs' }];
    const batch2 = [{ id: 's2', branch_id: 'branch-fs' }];
    let callIdx = 0;

    mockFrom.mockReturnValue({
      select: mockSelect.mockReturnValue({
        range: mockRange.mockImplementation(() => {
          callIdx += 1;
          const payload =
            callIdx === 1
              ? { data: batch1, count: 2, error: null }
              : { data: batch2, error: null };
          return {
            eq: mockEq.mockResolvedValue(payload),
          };
        }),
      }),
    });

    const res = await fetchAllReportActivitySubmissions(1, 'branch-fs');
    expect(res.error).toBeNull();
    expect(res.data).toHaveLength(2);
    expect(mockEq).toHaveBeenCalledTimes(2);
    expect(mockEq).toHaveBeenNthCalledWith(1, 'branch_id', 'branch-fs');
    expect(mockEq).toHaveBeenNthCalledWith(2, 'branch_id', 'branch-fs');
  });
});
