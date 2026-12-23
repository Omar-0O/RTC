// Pure helpers for per-branch email tags (the part after "@").
// Shared by the create-user / create-branch-admin Edge Functions and unit-tested from vitest.

export const LOCAL_PART_REGEX = /^[a-z0-9._+-]{1,64}$/
export const CENTRAL_EMAIL_TAG = 'rtc.org'
export const EXECUTIVE_EMAIL_TAG = CENTRAL_EMAIL_TAG

const CENTRAL_EMAIL_TAG_ROLES = new Set(['admin', 'executive', 'branch_admin'])
const BRANCHLESS_ROLES = new Set(['admin', 'executive'])

/** Roles whose new accounts use the central @rtc.org email tag instead of a branch tag. */
export function usesCentralEmailTag(role: string | null | undefined): boolean {
  return Boolean(role && CENTRAL_EMAIL_TAG_ROLES.has(role))
}

/** Central roles that are not tied to a single branch, committee, volunteer level, or dismissal. */
export function isBranchlessRole(role: string | null | undefined): boolean {
  return Boolean(role && BRANCHLESS_ROLES.has(role))
}

export class BranchEmailError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

/** Takes whatever the caller typed (with or without "@domain") and returns the clean local part. */
export function normalizeLocalPart(input: string | null | undefined): string {
  const raw = String(input ?? '').trim().toLowerCase()
  const local = raw.includes('@') ? raw.slice(0, raw.indexOf('@')) : raw
  if (!LOCAL_PART_REGEX.test(local)) {
    throw new BranchEmailError('Invalid email name: use only English letters, numbers, dot, dash, underscore or plus', 400)
  }
  return local
}

/** Rejects a full email whose domain is not the branch tag. Plain local parts pass. */
export function assertEmailMatchesTag(input: string | null | undefined, tag: string): void {
  const raw = String(input ?? '').trim().toLowerCase()
  if (!raw.includes('@')) return
  const domain = raw.slice(raw.indexOf('@') + 1)
  if (domain !== tag.trim().toLowerCase()) {
    throw new BranchEmailError(`Email must end with @${tag.trim().toLowerCase()} for this branch`, 400)
  }
}

export function buildBranchEmail(input: string | null | undefined, tag: string | null | undefined): string {
  const cleanTag = String(tag ?? '').trim().toLowerCase()
  if (!cleanTag) {
    throw new BranchEmailError('Branch email tag is not configured', 400)
  }
  assertEmailMatchesTag(input, cleanTag)
  return `${normalizeLocalPart(input)}@${cleanTag}`
}
