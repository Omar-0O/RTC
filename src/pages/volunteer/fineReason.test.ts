import { describe, expect, it } from 'vitest';
import {
  doesFineRequireDescription,
  filterFineTypesForBranch,
  type FineTypeOption,
} from './hooks/useVolunteerProfile';

describe('doesFineRequireDescription', () => {
  it('returns true when requires_description flag is enabled', () => {
    expect(
      doesFineRequireDescription({
        name: 'General Fine',
        name_ar: 'غرامة عامة',
        requires_description: true,
      }),
    ).toBe(true);
  });

  it('returns true for fallback name matching in Arabic and English', () => {
    expect(
      doesFineRequireDescription({
        name: 'Custom Fine',
        name_ar: 'غرامة (مع الشرح في الوصف)',
        requires_description: false,
      }),
    ).toBe(true);

    expect(
      doesFineRequireDescription({
        name: 'Custom Fine (With Explanation)',
        name_ar: 'غرامة مخصصة',
        requires_description: false,
      }),
    ).toBe(true);
  });

  it('returns false for standard fines or null input', () => {
    expect(
      doesFineRequireDescription({
        name: 'Forgotten Vest',
        name_ar: 'نسيان الفيست',
        requires_description: false,
      }),
    ).toBe(false);
    expect(doesFineRequireDescription(null)).toBe(false);
    expect(doesFineRequireDescription(undefined)).toBe(false);
  });
});

describe('filterFineTypesForBranch', () => {
  const options: FineTypeOption[] = [
    { id: '1', name: 'Vest Ma', name_ar: 'فيست', amount: 10, branch_id: 'ma', requires_description: false },
    { id: '2', name: 'Vest Fs', name_ar: 'فيست', amount: 10, branch_id: 'fs', requires_description: false },
    { id: '3', name: 'Global', name_ar: 'عام', amount: 10, branch_id: null, requires_description: true },
  ];

  it('keeps only target branch and unscoped fine types', () => {
    expect(filterFineTypesForBranch(options, 'ma').map((f) => f.id)).toEqual(['1', '3']);
    expect(filterFineTypesForBranch(options, 'fs').map((f) => f.id)).toEqual(['2', '3']);
  });

  it('returns all options when target branch is missing', () => {
    expect(filterFineTypesForBranch(options, null)).toHaveLength(3);
  });
});
