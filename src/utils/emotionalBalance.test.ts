import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getEmotionalBalanceProgress,
  getEmotionalBalanceTarget,
  isEligibleForEmotionalBalance,
  isMissingEmotionalBalanceTableError,
  normalizeEmotionalBalanceGrade,
} from './emotionalBalance';

const REPO_ROOT = path.resolve(__dirname, '../..');
const MIGRATION_PATH = path.join(
  REPO_ROOT,
  'supabase/migrations/20261129223000_create_emotional_balance.sql',
);

describe('emotionalBalance domain helpers', () => {
  it('normalizes canonical and legacy grades accurately', () => {
    expect(normalizeEmotionalBalanceGrade('responsible')).toBe('responsible');
    expect(normalizeEmotionalBalanceGrade('RESPONSIBLE')).toBe('responsible');
    expect(normalizeEmotionalBalanceGrade('platinum')).toBe('responsible');
    expect(normalizeEmotionalBalanceGrade('diamond')).toBe('responsible');

    expect(normalizeEmotionalBalanceGrade('project_responsible')).toBe('project_responsible');
    expect(normalizeEmotionalBalanceGrade('gold')).toBe('project_responsible');

    expect(normalizeEmotionalBalanceGrade('under_follow_up')).toBe('under_follow_up');
    expect(normalizeEmotionalBalanceGrade('bronze')).toBe('under_follow_up');
    expect(normalizeEmotionalBalanceGrade('silver')).toBe('under_follow_up');
    expect(normalizeEmotionalBalanceGrade('active')).toBe('under_follow_up');
    expect(normalizeEmotionalBalanceGrade(null)).toBe('under_follow_up');
    expect(normalizeEmotionalBalanceGrade(undefined)).toBe('under_follow_up');
  });

  it('assigns monthly target of 10 to project_responsible, 20 to responsible, and 0 to others', () => {
    expect(getEmotionalBalanceTarget('project_responsible')).toBe(10);
    expect(getEmotionalBalanceTarget('gold')).toBe(10);
    expect(getEmotionalBalanceTarget('responsible')).toBe(20);
    expect(getEmotionalBalanceTarget('platinum')).toBe(20);
    expect(getEmotionalBalanceTarget('diamond')).toBe(20);
    expect(getEmotionalBalanceTarget('under_follow_up')).toBe(0);
    expect(getEmotionalBalanceTarget('silver')).toBe(0);
    expect(getEmotionalBalanceTarget(null)).toBe(0);
  });

  it('grants eligibility strictly to project_responsible and responsible grades', () => {
    expect(isEligibleForEmotionalBalance('project_responsible')).toBe(true);
    expect(isEligibleForEmotionalBalance('gold')).toBe(true);
    expect(isEligibleForEmotionalBalance('responsible')).toBe(true);
    expect(isEligibleForEmotionalBalance('platinum')).toBe(true);
    expect(isEligibleForEmotionalBalance('under_follow_up')).toBe(false);
    expect(isEligibleForEmotionalBalance('bronze')).toBe(false);
    expect(isEligibleForEmotionalBalance(undefined)).toBe(false);
  });

  it('computes progress metrics and clamps negative or over-target counts cleanly', () => {
    expect(getEmotionalBalanceProgress(4, 'project_responsible')).toEqual({
      target: 10,
      completed: 4,
      remaining: 6,
      progressPercent: 40,
      isCompleted: false,
    });

    expect(getEmotionalBalanceProgress(24, 'responsible')).toEqual({
      target: 20,
      completed: 24,
      remaining: 0,
      progressPercent: 100,
      isCompleted: true,
    });

    expect(getEmotionalBalanceProgress(-2, 'under_follow_up')).toEqual({
      target: 0,
      completed: 0,
      remaining: 0,
      progressPercent: 0,
      isCompleted: false,
    });
  });

  it('detects missing emotional_balance_submissions table errors gracefully', () => {
    expect(isMissingEmotionalBalanceTableError({ code: 'PGRST205' })).toBe(true);
    expect(isMissingEmotionalBalanceTableError({ code: '42P01' })).toBe(true);
    expect(
      isMissingEmotionalBalanceTableError({
        message: 'relation "public.emotional_balance_submissions" does not exist',
      }),
    ).toBe(true);
    expect(isMissingEmotionalBalanceTableError({ code: '42501', message: 'permission denied' })).toBe(
      false,
    );
    expect(isMissingEmotionalBalanceTableError(null)).toBe(false);
  });
});

describe('Emotional Balance SQL migration', () => {
  it('defines emotional_balance_submissions with transaction safety, indexes, RLS, and auto-dismissal targets', () => {
    expect(existsSync(MIGRATION_PATH)).toBe(true);
    const sql = readFileSync(MIGRATION_PATH, 'utf8');

    expect(sql).toMatch(/\bBEGIN;/);
    expect(sql.trimEnd()).toMatch(/\bCOMMIT;$/);
    expect(sql).toContain("SET LOCAL lock_timeout = '5s';");
    expect(sql).toContain("SET LOCAL statement_timeout = '60s';");
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.emotional_balance_submissions');
    expect(sql).toContain('CONSTRAINT emotional_balance_no_self_submission CHECK (volunteer_id <> recipient_volunteer_id)');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS idx_emotional_balance_volunteer_status_submitted');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS idx_emotional_balance_recipient_id');
    expect(sql).toContain('CREATE POLICY "ebs_select"');
    expect(sql).toContain('CREATE POLICY "ebs_insert"');
    expect(sql).toContain('CREATE POLICY "ebs_delete"');
    expect(sql).toContain('CREATE POLICY "ebs_update"');
    expect(sql).toContain('(SELECT auth.uid())');
    expect(sql).toContain('emotional_approved_counts AS');
    expect(sql).toContain("v_emotional_dismissal_active BOOLEAN := (v_current_ym >= '2027-01');");
    expect(sql).toContain('WHEN NOT v_emotional_dismissal_active THEN 0');
    expect(sql).toContain("WHEN lower(COALESCE(p.level::text, '')) IN ('responsible', 'platinum', 'diamond') THEN 20");
    expect(sql).toContain("WHEN lower(COALESCE(p.level::text, '')) IN ('project_responsible', 'gold') THEN 10");
    expect(sql).toContain('AND COALESCE(p.is_ashbal, false) = false');
    expect(sql).toContain('disable_auto_dismissal_for_ashbal');
    expect(sql).toContain("'emotional_target_not_met'");
    expect(sql).toContain("'both_targets_not_met'");
    expect(sql).toContain("'emotional_target_and_fine'");
    expect(sql).toContain('ANALYZE public.emotional_balance_submissions;');
  });
});
