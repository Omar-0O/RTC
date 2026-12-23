import { describe, expect, it } from 'vitest';
import {
  canSeeUnrecordedCaravanAlerts,
  formatCaravanDate,
  getCaravanDisplayName,
  getCaravanLifecycleState,
  getCaravanOverdueDays,
  getLocalIsoDate,
  isCaravanUnrecorded,
  normalizeCaravanStatus,
  parseCalendarDate,
  validateCompletedCaravanFields,
} from './caravanSchedule';

describe('caravanSchedule utilities', () => {
  it('formats local calendar dates without UTC timezone drift', () => {
    const localDate = new Date(2026, 0, 5, 23, 45, 0);
    expect(getLocalIsoDate(localDate)).toBe('2026-01-05');

    const parsed = parseCalendarDate('2026-12-23');
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(11);
    expect(parsed.getDate()).toBe(23);
  });

  it('keeps pre-scheduled caravans upcoming before their day and marks them unrecorded from that day onward', () => {
    const today = '2026-12-23';

    // Future scheduled caravan -> upcoming, NOT unrecorded
    expect(isCaravanUnrecorded({ date: '2026-12-24', status: 'scheduled' }, today)).toBe(false);
    expect(getCaravanLifecycleState({ date: '2026-12-24', status: 'scheduled' }, today)).toBe('upcoming');

    // On the exact caravan day -> unrecorded
    expect(isCaravanUnrecorded({ date: '2026-12-23', status: 'scheduled' }, today)).toBe(true);
    expect(getCaravanLifecycleState({ date: '2026-12-23', status: 'scheduled' }, today)).toBe('unrecorded');
    expect(getCaravanOverdueDays('2026-12-23', today)).toBe(0);

    // Past scheduled caravan -> unrecorded with overdue days count
    expect(isCaravanUnrecorded({ date: '2026-12-20', status: 'scheduled' }, today)).toBe(true);
    expect(getCaravanLifecycleState({ date: '2026-12-20', status: 'scheduled' }, today)).toBe('unrecorded');
    expect(getCaravanOverdueDays('2026-12-20', today)).toBe(3);

    // Completed caravan -> never unrecorded
    expect(isCaravanUnrecorded({ date: '2026-12-20', status: 'completed' }, today)).toBe(false);
    expect(getCaravanLifecycleState({ date: '2026-12-20', status: 'completed' }, today)).toBe('completed');

    // Cancelled caravan -> never unrecorded
    expect(isCaravanUnrecorded({ date: '2026-12-20', status: 'cancelled' }, today)).toBe(false);
    expect(getCaravanLifecycleState({ date: '2026-12-20', status: 'cancelled' }, today)).toBe('cancelled');

    // Legacy row without status -> defaults to completed
    expect(normalizeCaravanStatus(undefined)).toBe('completed');
    expect(isCaravanUnrecorded({ date: '2026-12-20', status: null }, today)).toBe(false);
  });

  it('builds a readable display name fallback when optional caravan name is blank', () => {
    expect(getCaravanDisplayName({ name: 'قافلة إطعام', date: '2026-12-23' }, true)).toBe('قافلة إطعام');
    expect(getCaravanDisplayName({ name: null, date: '2026-12-23' }, false)).toBe('Caravan (Dec 23)');
    expect(getCaravanDisplayName({ name: '   ', date: '2026-12-23' }, true)).toContain('قافلة');
    expect(formatCaravanDate('2026-12-23', false)).toBe('Dec 23, 2026');
  });

  it('shows unrecorded caravan alerts strictly to Head of Branch (supervisor) and Head of Caravans (head_caravans)', () => {
    expect(canSeeUnrecordedCaravanAlerts(['supervisor'])).toBe(true);
    expect(canSeeUnrecordedCaravanAlerts(['head_caravans'])).toBe(true);
    expect(canSeeUnrecordedCaravanAlerts(['volunteer', 'head_caravans'])).toBe(true);

    expect(canSeeUnrecordedCaravanAlerts(['volunteer'])).toBe(false);
    expect(canSeeUnrecordedCaravanAlerts(['hr'])).toBe(false);
    expect(canSeeUnrecordedCaravanAlerts(['head_hr'])).toBe(false);
    expect(canSeeUnrecordedCaravanAlerts(['committee_leader'])).toBe(false);
    expect(canSeeUnrecordedCaravanAlerts(['admin'])).toBe(false);
    expect(canSeeUnrecordedCaravanAlerts(['executive'])).toBe(false);
    expect(canSeeUnrecordedCaravanAlerts(['branch_admin'])).toBe(false);
  });

  it('validates all required fields when completing a caravan', () => {
    expect(validateCompletedCaravanFields({ name: '', type: '', location: '', date: '' }, false)).toEqual([
      'Caravan name',
      'Caravan type',
      'Location',
      'Date',
    ]);
    expect(
      validateCompletedCaravanFields(
        { name: 'Food Caravan', type: 'food_distribution', location: 'Giza', date: '2026-12-23' },
        false
      )
    ).toEqual([]);
  });
});
