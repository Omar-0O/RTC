import { describe, expect, it } from 'vitest';
import {
  BranchEmailError,
  CENTRAL_EMAIL_TAG,
  EXECUTIVE_EMAIL_TAG,
  buildBranchEmail,
  isBranchlessRole,
  isValidEmailTag,
  normalizeLocalPart,
  suggestEmailTag,
  tryBuildBranchEmail,
  usesCentralEmailTag,
} from './branchEmail';

describe('branch email helpers', () => {
  it('builds local@tag from a plain local part', () => {
    expect(buildBranchEmail('Omar.Ali', 'mohandseen.org')).toBe('omar.ali@mohandseen.org');
    expect(buildBranchEmail('  ma  ', 'Faisal.org')).toBe('ma@faisal.org');
  });

  it('accepts a full email only if it already uses the branch tag', () => {
    expect(buildBranchEmail('omar@mohandseen.org', 'mohandseen.org')).toBe('omar@mohandseen.org');
    expect(() => buildBranchEmail('omar@gmail.com', 'mohandseen.org')).toThrow(/must end with @mohandseen\.org/);
    expect(() => buildBranchEmail('omar@rtc.org', 'faisal.org')).toThrow(BranchEmailError);
  });

  it('rejects invalid local parts and missing tags', () => {
    expect(() => normalizeLocalPart('')).toThrow(/Invalid email name/);
    expect(() => normalizeLocalPart('عمر')).toThrow(/Invalid email name/);
    expect(() => normalizeLocalPart('a b')).toThrow(/Invalid email name/);
    expect(() => buildBranchEmail('omar', '')).toThrow(/not configured/);
    expect(() => buildBranchEmail('omar', null)).toThrow(/not configured/);
  });

  it('suggests and validates email tags', () => {
    expect(suggestEmailTag('Nasr City')).toBe('nasrcity.org');
    expect(suggestEmailTag('Mohandeseen')).toBe('mohandeseen.org');
    expect(suggestEmailTag('')).toBe('');
    expect(isValidEmailTag('faisal.org')).toBe(true);
    expect(isValidEmailTag('Faisal.org')).toBe(false);
    expect(isValidEmailTag('faisal')).toBe(false);
    expect(isValidEmailTag('@faisal.org')).toBe(false);
  });

  it('tryBuildBranchEmail returns null instead of throwing', () => {
    expect(tryBuildBranchEmail('omar', 'faisal.org')).toBe('omar@faisal.org');
    expect(tryBuildBranchEmail('', 'faisal.org')).toBeNull();
    expect(tryBuildBranchEmail('omar', undefined)).toBeNull();
  });

  it('uses @rtc.org as the central email tag for admin, branch_admin, and executive', () => {
    expect(CENTRAL_EMAIL_TAG).toBe('rtc.org');
    expect(EXECUTIVE_EMAIL_TAG).toBe('rtc.org');
    expect(isValidEmailTag(CENTRAL_EMAIL_TAG)).toBe(true);
    expect(buildBranchEmail('director', CENTRAL_EMAIL_TAG)).toBe('director@rtc.org');
    expect(buildBranchEmail('ma', CENTRAL_EMAIL_TAG)).toBe('ma@rtc.org');
    expect(() => buildBranchEmail('director@faisal.org', CENTRAL_EMAIL_TAG)).toThrow(BranchEmailError);

    expect(usesCentralEmailTag('admin')).toBe(true);
    expect(usesCentralEmailTag('executive')).toBe(true);
    expect(usesCentralEmailTag('branch_admin')).toBe(true);
    expect(usesCentralEmailTag('supervisor')).toBe(false);
    expect(usesCentralEmailTag('volunteer')).toBe(false);

    expect(isBranchlessRole('admin')).toBe(true);
    expect(isBranchlessRole('executive')).toBe(true);
    expect(isBranchlessRole('branch_admin')).toBe(false);
    expect(isBranchlessRole('volunteer')).toBe(false);
  });
});
