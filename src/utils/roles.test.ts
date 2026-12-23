import { describe, it, expect } from 'vitest';
import {
  ADMIN_ASSIGNABLE_ROLES,
  ALL_ASSIGNABLE_ROLES,
  BRANCH_DELEGATED_ROLES,
  canManageTargetUser,
  canManageUserRoles,
  canModifyTargetUserRole,
  canResetTargetUserPassword,
  getAssignableRoles,
  getPrimaryRole,
  getRoleLabel,
} from './roles';
import {
  assertCanAssignRole,
  assertCanCreateUsers,
  assertCanManageTarget,
  normalizeRole,
  type RequesterContext,
  type TargetContext,
} from '../../supabase/functions/_shared/authz';
import type { UserRole } from '@/types';

describe('roles utility', () => {
  describe('getPrimaryRole', () => {
    it('returns the highest priority role when user has multiple roles', () => {
      expect(getPrimaryRole(['volunteer', 'admin'])).toBe('admin');
      expect(getPrimaryRole(['volunteer', 'supervisor', 'committee_leader'])).toBe('supervisor');
      expect(getPrimaryRole(['volunteer', 'hr'])).toBe('hr');
    });

    it('defaults to volunteer if list is empty or unrecognized', () => {
      expect(getPrimaryRole([])).toBe('volunteer');
      expect(getPrimaryRole(['unknown_role' as unknown as UserRole])).toBe('volunteer');
    });
  });

  describe('getRoleLabel', () => {
    it('returns correct Arabic labels when isRTL is true', () => {
      expect(getRoleLabel('volunteer', true)).toBe('متطوع');
      expect(getRoleLabel('admin', true)).toBe('مسؤول');
      expect(getRoleLabel('supervisor', true)).toBe('هيد الفرع');
      expect(getRoleLabel('committee_leader', true)).toBe('هيد اللجنة');
      expect(getRoleLabel('branch_admin', true)).toBe('أدمن الفرع');
      expect(getRoleLabel('executive', true)).toBe('المدير الفني');
      expect(getRoleLabel('hr', true)).toBe('HR');
    });

    it('returns correct English labels when isRTL is false', () => {
      expect(getRoleLabel('volunteer', false)).toBe('Volunteer');
      expect(getRoleLabel('admin', false)).toBe('Admin');
      expect(getRoleLabel('supervisor', false)).toBe('Head of Branch');
      expect(getRoleLabel('committee_leader', false)).toBe('Committee Head');
      expect(getRoleLabel('branch_admin', false)).toBe('Branch Admin');
      expect(getRoleLabel('executive', false)).toBe('Technical Director');
      expect(getRoleLabel('hr', false)).toBe('HR');
    });

    it('handles undefined or null role gracefully', () => {
      expect(getRoleLabel(null, true)).toBe('متطوع');
      expect(getRoleLabel(undefined, false)).toBe('Volunteer');
    });

    it('formats unmapped roles nicely', () => {
      expect(getRoleLabel('custom_role', false)).toBe('custom role');
    });
  });

  describe('Edge Function AuthZ Boundaries', () => {
    const branchA = '11111111-1111-1111-1111-111111111111';
    const branchB = '22222222-2222-2222-2222-222222222222';

    it('prevents non-global-admins from assigning admin or executive roles', () => {
      const committeeLeader: RequesterContext = {
        id: 'leader-1',
        roles: ['committee_leader'],
        branchId: branchA,
      };
      const branchAdmin: RequesterContext = {
        id: 'badmin-1',
        roles: ['branch_admin'],
        branchId: branchA,
      };
      const executive: RequesterContext = {
        id: 'exec-1',
        roles: ['executive'],
        branchId: branchA,
      };
      const globalAdmin: RequesterContext = {
        id: 'admin-1',
        roles: ['admin'],
        branchId: branchA,
      };

      expect(() => assertCanAssignRole(committeeLeader, 'admin')).toThrow(/only global admins/);
      expect(() => assertCanAssignRole(committeeLeader, 'committee_leader')).toThrow(/only branch or HR managers/);
      expect(() => assertCanAssignRole(committeeLeader, 'volunteer')).not.toThrow();
      expect(() => assertCanAssignRole(branchAdmin, 'committee_leader')).not.toThrow();
      expect(() => assertCanAssignRole(branchAdmin, 'head_marketing')).not.toThrow();
      expect(() => assertCanAssignRole(branchAdmin, 'hr')).not.toThrow();
      expect(() => assertCanAssignRole(branchAdmin, 'branch_admin')).toThrow(/only global admins/);
      expect(() => assertCanAssignRole(branchAdmin, 'head_hr')).toThrow(/only global admins/);
      expect(() => assertCanAssignRole(branchAdmin, 'supervisor')).toThrow(/only global admins/);
      expect(() => assertCanAssignRole(branchAdmin, 'admin')).toThrow(/only global admins/);
      expect(() => assertCanAssignRole(executive, 'admin')).toThrow(/read-only/);
      expect(() => assertCanAssignRole(executive, 'executive')).toThrow(/read-only/);
      expect(() => assertCanAssignRole(executive, 'branch_admin')).toThrow(/read-only/);
      expect(() => assertCanAssignRole(executive, 'supervisor')).toThrow(/read-only/);
      expect(() => assertCanAssignRole(executive, 'volunteer')).toThrow(/read-only/);
      expect(() => assertCanAssignRole(globalAdmin, 'executive')).not.toThrow();
      expect(() => assertCanAssignRole(globalAdmin, 'admin')).not.toThrow();
    });

    it('enforces UI role assignment helpers consistently with RLS policies', () => {
      for (const actor of ['branch_admin', 'head_hr', 'supervisor'] as const) {
        expect(canManageUserRoles(actor)).toBe(true);
        const assignable = getAssignableRoles(actor);
        expect(assignable).toEqual(BRANCH_DELEGATED_ROLES);
        expect(assignable).toContain('head_marketing');
        expect(assignable).toContain('hr');
        expect(assignable).not.toContain('admin');
        expect(assignable).not.toContain('executive');
        expect(assignable).not.toContain('branch_admin');
        expect(assignable).not.toContain('head_hr');
        expect(assignable).not.toContain('supervisor');

        expect(canModifyTargetUserRole(actor, 'volunteer')).toBe(true);
        expect(canModifyTargetUserRole(actor, 'head_marketing')).toBe(true);
        expect(canModifyTargetUserRole(actor, 'admin')).toBe(false);
        expect(canModifyTargetUserRole(actor, 'executive')).toBe(false);
        expect(canModifyTargetUserRole(actor, 'branch_admin')).toBe(false);
        expect(canModifyTargetUserRole(actor, 'head_hr')).toBe(false);
        expect(canModifyTargetUserRole(actor, 'supervisor')).toBe(false);
        expect(canManageTargetUser(actor, 'admin')).toBe(false);
        expect(canManageTargetUser(actor, 'executive')).toBe(false);
        expect(canManageTargetUser(actor, 'volunteer')).toBe(true);
      }

      expect(canManageUserRoles('admin')).toBe(true);
      expect(getAssignableRoles('admin')).toEqual(ADMIN_ASSIGNABLE_ROLES);
      expect(ADMIN_ASSIGNABLE_ROLES).toContain('executive');
      expect(ADMIN_ASSIGNABLE_ROLES).not.toContain('admin');
      expect(canModifyTargetUserRole('admin', 'executive')).toBe(true);
      expect(canModifyTargetUserRole('admin', 'branch_admin')).toBe(true);
      expect(canManageTargetUser('admin', 'executive')).toBe(true);
      expect(canManageTargetUser('admin', 'branch_admin')).toBe(true);
      expect(canManageTargetUser('admin', 'admin')).toBe(false);

      expect(canManageUserRoles('executive')).toBe(false);
      expect(getAssignableRoles('executive')).toEqual(['volunteer']);
      expect(ALL_ASSIGNABLE_ROLES).not.toContain('executive');
      expect(ALL_ASSIGNABLE_ROLES).not.toContain('admin');
      expect(canModifyTargetUserRole('executive', 'branch_admin')).toBe(false);
      expect(canModifyTargetUserRole('executive', 'head_marketing')).toBe(false);
      expect(canModifyTargetUserRole('executive', 'admin')).toBe(false);
      expect(canModifyTargetUserRole('executive', 'executive')).toBe(false);
      expect(canManageTargetUser('executive', 'branch_admin')).toBe(false);
      expect(canManageTargetUser('executive', 'supervisor')).toBe(false);
      expect(canManageTargetUser('executive', 'head_hr')).toBe(false);
      expect(canManageTargetUser('executive', 'volunteer')).toBe(false);
      expect(canManageTargetUser('executive', 'admin')).toBe(false);
      expect(canManageTargetUser('executive', 'executive')).toBe(false);

      for (const actor of ['volunteer', 'committee_leader', 'hr'] as const) {
        expect(canManageUserRoles(actor)).toBe(false);
        expect(getAssignableRoles(actor)).toEqual(['volunteer']);
        expect(canModifyTargetUserRole(actor, 'volunteer')).toBe(false);
      }
      expect(canManageTargetUser('hr', 'admin')).toBe(false);
      expect(canManageTargetUser('hr', 'executive')).toBe(false);
      expect(canManageTargetUser('hr', 'volunteer')).toBe(true);
      expect(canManageTargetUser('volunteer', 'volunteer')).toBe(false);
      expect(canManageTargetUser('committee_leader', 'volunteer')).toBe(false);
    });

    it('prevents volunteers and cross-branch or lower-role managers from managing protected targets', () => {
      const volunteerRequester: RequesterContext = {
        id: 'vol-1',
        roles: ['volunteer'],
        branchId: branchA,
      };
      const committeeLeaderRequester: RequesterContext = {
        id: 'leader-1',
        roles: ['committee_leader'],
        branchId: branchA,
      };
      const executiveRequester: RequesterContext = {
        id: 'exec-1',
        roles: ['executive'],
        branchId: branchA,
      };
      const hrRequester: RequesterContext = {
        id: 'hr-1',
        roles: ['hr'],
        branchId: branchA,
      };

      const adminTarget: TargetContext = {
        id: 'admin-target',
        roles: ['admin'],
        branchId: branchA,
        isAshbal: false,
      };
      const executiveTarget: TargetContext = {
        id: 'exec-target',
        roles: ['executive'],
        branchId: branchA,
        isAshbal: false,
      };
      const branchAdminOtherBranch: TargetContext = {
        id: 'badmin-other-branch',
        roles: ['branch_admin'],
        branchId: branchB,
        isAshbal: false,
      };
      const peerLeaderTarget: TargetContext = {
        id: 'leader-target',
        roles: ['committee_leader'],
        branchId: branchA,
        isAshbal: false,
      };
      const sameBranchVolunteer: TargetContext = {
        id: 'vol-target',
        roles: ['volunteer'],
        branchId: branchA,
        isAshbal: false,
      };
      const otherBranchVolunteer: TargetContext = {
        id: 'vol-other-branch',
        roles: ['volunteer'],
        branchId: branchB,
        isAshbal: false,
      };
      const headHrRequester: RequesterContext = {
        id: 'head-hr-1',
        roles: ['head_hr'],
        branchId: branchA,
      };
      const headCaravansTarget: TargetContext = {
        id: 'caravans-target',
        roles: ['head_caravans'],
        branchId: branchA,
        isAshbal: false,
      };
      const peerHeadHrTarget: TargetContext = {
        id: 'head-hr-2',
        roles: ['head_hr'],
        branchId: branchA,
        isAshbal: false,
      };
      const hrTarget: TargetContext = {
        id: 'hr-target',
        roles: ['hr'],
        branchId: branchA,
        isAshbal: false,
      };

      expect(() => assertCanCreateUsers(volunteerRequester)).toThrow(/user creation access required/);
      expect(() => assertCanManageTarget(volunteerRequester, sameBranchVolunteer)).toThrow(/user creation access required/);
      expect(() => assertCanManageTarget(committeeLeaderRequester, adminTarget)).toThrow(/only admins can manage/);
      expect(() => assertCanManageTarget(committeeLeaderRequester, peerLeaderTarget)).toThrow(/only branch or HR managers/);
      expect(() => assertCanManageTarget(committeeLeaderRequester, headCaravansTarget)).toThrow(/only branch or HR managers/);
      expect(() => assertCanManageTarget(committeeLeaderRequester, hrTarget)).toThrow(/only branch or HR managers/);
      expect(() => assertCanManageTarget(committeeLeaderRequester, otherBranchVolunteer)).toThrow(/outside your branch scope/);
      expect(() => assertCanManageTarget(committeeLeaderRequester, sameBranchVolunteer)).not.toThrow();
      expect(() => assertCanManageTarget(headHrRequester, headCaravansTarget)).not.toThrow();
      expect(() => assertCanManageTarget(headHrRequester, hrTarget)).not.toThrow();
      expect(() => assertCanManageTarget(headHrRequester, peerHeadHrTarget)).toThrow(/only global admins can manage privileged/);
      expect(() => assertCanManageTarget(headHrRequester, otherBranchVolunteer)).toThrow(/outside your branch scope/);
      expect(() => assertCanManageTarget(hrRequester, peerLeaderTarget)).not.toThrow();
      expect(() => assertCanManageTarget(hrRequester, headCaravansTarget)).not.toThrow();
      expect(() => assertCanManageTarget(hrRequester, adminTarget)).toThrow(/only admins can manage/);
      expect(() => assertCanManageTarget(hrRequester, executiveTarget)).toThrow(/only admins can manage/);
      expect(() => assertCanCreateUsers(executiveRequester)).toThrow(/user creation access required/);
      expect(() => assertCanManageTarget(executiveRequester, adminTarget)).toThrow(/user creation access required/);
      expect(() => assertCanManageTarget(executiveRequester, executiveTarget)).toThrow(/user creation access required/);
      expect(() => assertCanManageTarget(executiveRequester, otherBranchVolunteer)).toThrow(/user creation access required/);
      expect(() => assertCanManageTarget(executiveRequester, branchAdminOtherBranch)).toThrow(/user creation access required/);
    });

    it('aligns canResetTargetUserPassword with delegated branch role boundaries', () => {
      for (const actor of ['head_hr', 'hr', 'supervisor', 'branch_admin'] as const) {
        for (const delegated of BRANCH_DELEGATED_ROLES) {
          expect(canResetTargetUserPassword(actor, delegated)).toBe(true);
        }
        for (const protectedRole of ['admin', 'executive', 'branch_admin', 'head_hr', 'supervisor'] as const) {
          expect(canResetTargetUserPassword(actor, protectedRole)).toBe(false);
        }
      }

      for (const actor of ['head_ashbal', 'head_quran', 'committee_leader'] as const) {
        expect(canResetTargetUserPassword(actor, 'volunteer')).toBe(true);
        expect(canResetTargetUserPassword(actor, 'marketing_member')).toBe(true);
        expect(canResetTargetUserPassword(actor, 'committee_leader')).toBe(false);
        expect(canResetTargetUserPassword(actor, 'head_caravans')).toBe(false);
        expect(canResetTargetUserPassword(actor, 'hr')).toBe(false);
        expect(canResetTargetUserPassword(actor, 'head_hr')).toBe(false);
      }

      expect(canResetTargetUserPassword('executive', 'head_hr')).toBe(false);
      expect(canResetTargetUserPassword('executive', 'branch_admin')).toBe(false);
      expect(canResetTargetUserPassword('executive', 'volunteer')).toBe(false);
      expect(canResetTargetUserPassword('executive', 'executive')).toBe(false);
      expect(canResetTargetUserPassword('executive', 'admin')).toBe(false);
      expect(canResetTargetUserPassword('admin', 'executive')).toBe(true);
      expect(canResetTargetUserPassword('volunteer', 'volunteer')).toBe(false);
    });

    it('validates role normalization strictly', () => {
      expect(normalizeRole(undefined)).toBe('volunteer');
      expect(normalizeRole('volunteer')).toBe('volunteer');
      expect(() => normalizeRole('super_root')).toThrow(/Invalid role requested/);
    });
  });
});
