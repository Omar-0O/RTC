export type EmotionalBalanceGrade = 'responsible' | 'project_responsible' | 'under_follow_up';

export interface EmotionalBalanceProgress {
  target: number;
  completed: number;
  remaining: number;
  progressPercent: number;
  isCompleted: boolean;
}

/**
 * Normalizes legacy and current volunteer level values into canonical grade tiers
 * for Emotional Balance ("الرصيد العاطفي") target calculation.
 */
export function normalizeEmotionalBalanceGrade(
  level: string | null | undefined,
): EmotionalBalanceGrade {
  const normalized = (level ?? '').trim().toLowerCase();
  if (normalized === 'responsible' || normalized === 'platinum' || normalized === 'diamond') {
    return 'responsible';
  }
  if (normalized === 'project_responsible' || normalized === 'gold') {
    return 'project_responsible';
  }
  return 'under_follow_up';
}

/**
 * Returns the monthly Emotional Balance target:
 * - Responsible ("مسئول"): 20
 * - Project Responsible ("مشروع مسئول"): 10
 * - Under Follow-up ("تحت المتابعة"): 0 (not eligible)
 */
export function getEmotionalBalanceTarget(level: string | null | undefined): number {
  switch (normalizeEmotionalBalanceGrade(level)) {
    case 'responsible':
      return 20;
    case 'project_responsible':
      return 10;
    default:
      return 0;
  }
}

/**
 * Returns true strictly for Project Responsible and Responsible grades.
 */
export function isEligibleForEmotionalBalance(level: string | null | undefined): boolean {
  return getEmotionalBalanceTarget(level) > 0;
}

/**
 * Computes monthly completion progress for Emotional Balance participations.
 */
export function getEmotionalBalanceProgress(
  completedCount: number,
  level: string | null | undefined,
): EmotionalBalanceProgress {
  const target = getEmotionalBalanceTarget(level);
  const completed = Math.max(0, Number.isFinite(completedCount) ? completedCount : 0);
  const remaining = target > 0 ? Math.max(0, target - completed) : 0;
  const progressPercent = target > 0 ? Math.min(100, Math.round((completed / target) * 100)) : 0;

  return {
    target,
    completed,
    remaining,
    progressPercent,
    isCompleted: target > 0 && completed >= target,
  };
}

/**
 * Detects PostgREST/Postgres missing-table errors when the emotional_balance_submissions
 * migration has not yet been applied so dashboards degrade gracefully.
 */
export function isMissingEmotionalBalanceTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: unknown; message?: unknown; details?: unknown; hint?: unknown };
  const code = typeof err.code === 'string' ? err.code : '';
  if (code === 'PGRST205' || code === '42P01') return true;

  const combined = [err.message, err.details, err.hint]
    .filter((part): part is string => typeof part === 'string')
    .join(' ')
    .toLowerCase();

  return (
    combined.includes('emotional_balance_submissions') &&
    (combined.includes('does not exist') ||
      combined.includes('could not find the table') ||
      combined.includes('schema cache'))
  );
}
