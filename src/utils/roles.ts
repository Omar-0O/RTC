import type { UserRole } from '@/types';

const ROLE_PRIORITY: readonly UserRole[] = [
  'admin',
  'executive',
  'branch_admin',
  'head_hr',
  'hr',
  'supervisor',
  'committee_leader',
  'head_production',
  'head_fourth_year',
  'head_caravans',
  'head_events',
  'head_ethics',
  'head_quran',
  'head_marketing',
  'head_ashbal',
  'marketing_member',
  'volunteer',
];

export function getPrimaryRole(roles: readonly UserRole[]): UserRole {
  return ROLE_PRIORITY.find(role => roles.includes(role)) ?? 'volunteer';
}

const ROLE_LABELS: Record<UserRole, { ar: string; en: string }> = {
  volunteer: { ar: 'متطوع', en: 'Volunteer' },
  committee_leader: { ar: 'هيد اللجنة', en: 'Committee Head' },
  supervisor: { ar: 'هيد الفرع', en: 'Head of Branch' },
  admin: { ar: 'مسؤول', en: 'Admin' },
  executive: { ar: 'المدير الفني', en: 'Technical Director' },
  branch_admin: { ar: 'أدمن الفرع', en: 'Branch Admin' },
  hr: { ar: 'HR', en: 'HR' },
  head_hr: { ar: 'هيد HR', en: 'Head HR' },
  head_caravans: { ar: 'هيد لجنة القوافل', en: 'Head of Caravans' },
  head_events: { ar: 'هيد لجنة الفعاليات', en: 'Head of Events' },
  head_production: { ar: 'هيد لجان الإنتاج', en: 'Production Head' },
  head_fourth_year: { ar: 'هيد لجان سنة رابعة', en: 'Fourth Year Head' },
  head_ethics: { ar: 'هيد نشر الأخلاقيات', en: 'Ethics Publishing Head' },
  head_quran: { ar: 'هيد لجنة القرآن', en: 'Head of Quran Committee' },
  head_marketing: { ar: 'هيد لجنة التسويق', en: 'Head of Marketing Committee' },
  head_ashbal: { ar: 'هيد لجنة الأشبال', en: 'Head of Ashbal Committee' },
  marketing_member: { ar: 'عضو لجنة التسويق', en: 'Marketing Team Member' },
};

export const BRANCH_DELEGATED_ROLES: readonly UserRole[] = [
  'volunteer',
  'committee_leader',
  'marketing_member',
  'hr',
  'head_production',
  'head_fourth_year',
  'head_caravans',
  'head_events',
  'head_ethics',
  'head_quran',
  'head_marketing',
  'head_ashbal',
];

export const ALL_ASSIGNABLE_ROLES: readonly UserRole[] = [
  'volunteer',
  'committee_leader',
  'supervisor',
  'branch_admin',
  'hr',
  'head_hr',
  'head_caravans',
  'head_events',
  'head_ethics',
  'head_quran',
  'head_marketing',
  'head_ashbal',
  'head_production',
  'head_fourth_year',
  'marketing_member',
];

export const ADMIN_ASSIGNABLE_ROLES: readonly UserRole[] = [
  'volunteer',
  'executive',
  'branch_admin',
  'supervisor',
  'committee_leader',
  'hr',
  'head_hr',
  'head_caravans',
  'head_events',
  'head_ethics',
  'head_quran',
  'head_marketing',
  'head_ashbal',
  'head_production',
  'head_fourth_year',
  'marketing_member',
];

const GLOBAL_ROLE_MANAGERS: readonly UserRole[] = ['admin', 'executive'];
const BRANCH_ROLE_MANAGERS: readonly UserRole[] = ['branch_admin', 'head_hr', 'supervisor'];
const USER_ACCOUNT_MANAGERS: readonly UserRole[] = ['branch_admin', 'head_hr', 'supervisor', 'hr'];
const NON_LEADERSHIP_ROLES: readonly UserRole[] = ['volunteer', 'marketing_member'];
const LOWER_TIER_PASSWORD_MANAGERS: readonly UserRole[] = ['head_ashbal', 'head_quran', 'committee_leader'];

/**
 * Returns whether an actor with `actorRole` is permitted to assign user roles.
 */
export function canManageUserRoles(actorRole: UserRole): boolean {
  return GLOBAL_ROLE_MANAGERS.includes(actorRole) || BRANCH_ROLE_MANAGERS.includes(actorRole);
}

/**
 * Returns the list of target roles that `actorRole` may assign, matching RLS boundaries.
 */
export function getAssignableRoles(actorRole: UserRole): readonly UserRole[] {
  if (actorRole === 'admin') {
    return ADMIN_ASSIGNABLE_ROLES;
  }
  if (actorRole === 'executive') {
    return ALL_ASSIGNABLE_ROLES;
  }
  if (BRANCH_ROLE_MANAGERS.includes(actorRole)) {
    return BRANCH_DELEGATED_ROLES;
  }
  return ['volunteer'];
}

/**
 * Returns whether `actorRole` can change the role of a target user currently holding `currentTargetRole`.
 */
export function canModifyTargetUserRole(actorRole: UserRole, currentTargetRole: UserRole): boolean {
  if (actorRole === 'admin') {
    return true;
  }
  if (actorRole === 'executive') {
    return currentTargetRole !== 'admin' && currentTargetRole !== 'executive';
  }
  if (BRANCH_ROLE_MANAGERS.includes(actorRole)) {
    return BRANCH_DELEGATED_ROLES.includes(currentTargetRole);
  }
  return false;
}

/**
 * Returns whether `actorRole` can edit, dismiss, customize, or delete an account holding `targetRole`.
 */
export function canManageTargetUser(actorRole: UserRole, targetRole: UserRole): boolean {
  if (actorRole === 'admin') {
    return targetRole !== 'admin';
  }
  if (actorRole === 'executive') {
    return targetRole !== 'admin' && targetRole !== 'executive';
  }
  if (USER_ACCOUNT_MANAGERS.includes(actorRole)) {
    return targetRole !== 'admin' && targetRole !== 'executive';
  }
  return false;
}

/**
 * Returns whether `actorRole` is permitted to reset the password of an account
 * holding `targetRole`, matching the `update_user_password` RPC hierarchy.
 */
export function canResetTargetUserPassword(actorRole: UserRole, targetRole: UserRole): boolean {
  if (actorRole === 'admin') {
    return true;
  }
  if (actorRole === 'executive') {
    return targetRole !== 'admin' && targetRole !== 'executive';
  }
  if (USER_ACCOUNT_MANAGERS.includes(actorRole)) {
    return BRANCH_DELEGATED_ROLES.includes(targetRole);
  }
  if (LOWER_TIER_PASSWORD_MANAGERS.includes(actorRole)) {
    return NON_LEADERSHIP_ROLES.includes(targetRole);
  }
  return false;
}

export function getRoleLabel(role: string | null | undefined, isRTL: boolean): string {
  if (!role) return isRTL ? 'متطوع' : 'Volunteer';
  const match = ROLE_LABELS[role as UserRole];
  if (match) {
    return isRTL ? match.ar : match.en;
  }
  return role.replace(/_/g, ' ');
}
