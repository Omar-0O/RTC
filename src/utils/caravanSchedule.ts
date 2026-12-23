import { differenceInCalendarDays, format } from 'date-fns';
import { ar } from 'date-fns/locale';
import type { UserRole } from '@/types';

export type CaravanStatus = 'scheduled' | 'completed' | 'cancelled';
export type CaravanLifecycleState = 'upcoming' | 'unrecorded' | 'completed' | 'cancelled';

export interface CaravanScheduleLike {
  id?: string;
  name?: string | null;
  type?: string | null;
  location?: string | null;
  date: string;
  status?: string | null;
}

const UNRECORDED_ALERT_ROLES: readonly UserRole[] = ['supervisor', 'head_caravans'];

/**
 * Returns the viewer's local calendar date as `YYYY-MM-DD` without UTC drift.
 */
export function getLocalIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses a calendar `YYYY-MM-DD` string into a local calendar `Date`
 * (avoiding `new Date('YYYY-MM-DD')` UTC midnight timezone shift).
 */
export function parseCalendarDate(isoDate: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) {
    return new Date(isoDate);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(year, month - 1, day);
}

/**
 * Normalizes a persisted status value, defaulting legacy rows to `'completed'`.
 */
export function normalizeCaravanStatus(status: string | null | undefined): CaravanStatus {
  if (status === 'scheduled' || status === 'cancelled' || status === 'completed') {
    return status;
  }
  return 'completed';
}

/**
 * Returns whether a caravan is pre-scheduled AND its scheduled day has arrived or passed
 * without yet being completed or cancelled.
 */
export function isCaravanUnrecorded(
  caravan: Pick<CaravanScheduleLike, 'date' | 'status'>,
  todayIso: string = getLocalIsoDate()
): boolean {
  if (normalizeCaravanStatus(caravan.status) !== 'scheduled') {
    return false;
  }
  if (!caravan.date) {
    return false;
  }
  return caravan.date.slice(0, 10) <= todayIso;
}

/**
 * Computes the UI lifecycle state for a caravan given today's calendar date.
 */
export function getCaravanLifecycleState(
  caravan: Pick<CaravanScheduleLike, 'date' | 'status'>,
  todayIso: string = getLocalIsoDate()
): CaravanLifecycleState {
  const status = normalizeCaravanStatus(caravan.status);
  if (status === 'cancelled') return 'cancelled';
  if (status === 'completed') return 'completed';
  return isCaravanUnrecorded(caravan, todayIso) ? 'unrecorded' : 'upcoming';
}

/**
 * Returns how many calendar days have elapsed since the caravan date (`0` = today).
 */
export function getCaravanOverdueDays(
  caravanDate: string,
  todayIso: string = getLocalIsoDate()
): number {
  if (!caravanDate) return 0;
  const diff = differenceInCalendarDays(
    parseCalendarDate(todayIso),
    parseCalendarDate(caravanDate)
  );
  return Math.max(0, diff);
}

/**
 * Formats a calendar `YYYY-MM-DD` date safely without UTC timezone drift.
 */
export function formatCaravanDate(
  isoDate: string | null | undefined,
  isRTL: boolean,
  pattern?: string
): string {
  if (!isoDate) return isRTL ? 'غير محدد' : 'N/A';
  const parsed = parseCalendarDate(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  const targetPattern = pattern ?? (isRTL ? 'dd MMM yyyy' : 'MMM dd, yyyy');
  return format(parsed, targetPattern, { locale: isRTL ? ar : undefined });
}

/**
 * Returns a human-readable display name even when a pre-scheduled caravan
 * has not yet been given a title.
 */
export function getCaravanDisplayName(
  caravan: Pick<CaravanScheduleLike, 'name' | 'date'>,
  isRTL: boolean
): string {
  const trimmed = caravan.name?.trim();
  if (trimmed) return trimmed;
  const formattedDate = formatCaravanDate(caravan.date, isRTL, isRTL ? 'dd MMMM' : 'MMM dd');
  return isRTL ? `قافلة ${formattedDate}` : `Caravan (${formattedDate})`;
}

/**
 * Returns whether the signed-in user should see global unrecorded-caravan alerts
 * (Head of Branch `supervisor` and Head of Caravans `head_caravans`).
 */
export function canSeeUnrecordedCaravanAlerts(roles: readonly UserRole[]): boolean {
  return roles.some((role) => UNRECORDED_ALERT_ROLES.includes(role));
}

/**
 * Validates required fields before marking a caravan as completed.
 */
export function validateCompletedCaravanFields(
  fields: {
    name?: string | null;
    type?: string | null;
    location?: string | null;
    date?: string | null;
  },
  isRTL: boolean
): string[] {
  const missing: string[] = [];
  if (!fields.name?.trim()) {
    missing.push(isRTL ? 'اسم القافلة' : 'Caravan name');
  }
  if (!fields.type?.trim()) {
    missing.push(isRTL ? 'نوع القافلة' : 'Caravan type');
  }
  if (!fields.location?.trim()) {
    missing.push(isRTL ? 'الموقع' : 'Location');
  }
  if (!fields.date?.trim()) {
    missing.push(isRTL ? 'التاريخ' : 'Date');
  }
  return missing;
}
