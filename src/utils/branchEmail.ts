// Frontend mirror of supabase/functions/_shared/branchEmail.ts plus UI-only helpers.
import {
  BranchEmailError,
  CENTRAL_EMAIL_TAG,
  EXECUTIVE_EMAIL_TAG,
  assertEmailMatchesTag,
  buildBranchEmail,
  isBranchlessRole,
  normalizeLocalPart,
  usesCentralEmailTag,
} from '../../supabase/functions/_shared/branchEmail';

export {
  BranchEmailError,
  CENTRAL_EMAIL_TAG,
  EXECUTIVE_EMAIL_TAG,
  assertEmailMatchesTag,
  buildBranchEmail,
  isBranchlessRole,
  normalizeLocalPart,
  usesCentralEmailTag,
};

export const EMAIL_TAG_REGEX = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

export function isValidEmailTag(tag: string | null | undefined): boolean {
  return EMAIL_TAG_REGEX.test(String(tag ?? '').trim());
}

/** Suggests an email tag from the English branch name, e.g. "Nasr City" -> "nasrcity.org". */
export function suggestEmailTag(nameEn: string | null | undefined): string {
  const slug = String(nameEn ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return slug ? `${slug}.org` : '';
}

/** Local part the user typed -> full branch email, or null if input/tag is not usable yet. */
export function tryBuildBranchEmail(input: string, tag: string | null | undefined): string | null {
  try {
    return buildBranchEmail(input, tag);
  } catch {
    return null;
  }
}
