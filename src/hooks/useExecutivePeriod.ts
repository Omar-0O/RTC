import { useCallback, useState } from 'react';
import type { ExecutivePeriodFilter } from '@/services/executiveDashboard.service';

const PERIOD_STORAGE_KEY = 'rtc_executive_period';
const MONTH_STORAGE_KEY = 'rtc_executive_custom_month';

const VALID_PERIODS: readonly ExecutivePeriodFilter[] = [
  'this_month',
  'custom_month',
  'last_3_months',
  'this_year',
  'all_time',
];

function readStoredPeriod(): ExecutivePeriodFilter {
  try {
    if (typeof sessionStorage === 'undefined') return 'this_year';
    const raw = sessionStorage.getItem(PERIOD_STORAGE_KEY);
    if (raw && (VALID_PERIODS as readonly string[]).includes(raw)) {
      return raw as ExecutivePeriodFilter;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return 'this_year';
}

function readStoredMonth(): string {
  const fallback = new Date().toISOString().slice(0, 7);
  try {
    if (typeof sessionStorage === 'undefined') return fallback;
    const raw = sessionStorage.getItem(MONTH_STORAGE_KEY);
    if (raw && /^\d{4}-\d{2}$/.test(raw)) {
      return raw;
    }
  } catch {
    // Ignore storage access errors
  }
  return fallback;
}

/**
 * Keeps the Technical Director's selected time period & custom month synced
 * across Overview (/executive) and Sheets (/executive/exports).
 */
export function useExecutivePeriod() {
  const [period, setPeriodState] = useState<ExecutivePeriodFilter>(readStoredPeriod);
  const [customMonth, setCustomMonthState] = useState<string>(readStoredMonth);

  const setPeriod = useCallback((next: ExecutivePeriodFilter) => {
    setPeriodState(next);
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(PERIOD_STORAGE_KEY, next);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setCustomMonth = useCallback((next: string) => {
    setCustomMonthState(next);
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(MONTH_STORAGE_KEY, next);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  return { period, setPeriod, customMonth, setCustomMonth };
}
