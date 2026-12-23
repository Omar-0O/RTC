import { Link, useLocation } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowRight, Bus } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useUnrecordedCaravans } from '@/hooks/useUnrecordedCaravans';
import { Button } from '@/components/ui/button';
import {
  canSeeUnrecordedCaravanAlerts,
  formatCaravanDate,
  getCaravanDisplayName,
} from '@/utils/caravanSchedule';

export function UnrecordedCaravansBanner() {
  const { roles } = useAuth();
  const { isRTL } = useLanguage();
  const location = useLocation();
  const shouldShowForRole = canSeeUnrecordedCaravanAlerts(roles);
  const { unrecordedCaravans, count } = useUnrecordedCaravans();

  // On /caravans the page renders its own full actionable unrecorded-caravans panel.
  if (!shouldShowForRole || count === 0 || location.pathname.startsWith('/caravans')) {
    return null;
  }

  const targetUrl =
    count === 1
      ? `/caravans?status=unrecorded&complete=${unrecordedCaravans[0].id}`
      : '/caravans?status=unrecorded';

  const ArrowIcon = isRTL ? ArrowLeft : ArrowRight;

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 sm:px-4 shadow-xs"
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-bold text-foreground">
              {isRTL
                ? count === 1
                  ? 'تنبيه: توجد قافلة لم يتم تسجيلها بعد'
                  : `تنبيه: توجد ${count} قوافل لم يتم تسجيلها بعد`
                : count === 1
                  ? 'Alert: 1 scheduled caravan has not been recorded yet'
                  : `Alert: ${count} scheduled caravans have not been recorded yet`}
            </p>
            <p className="text-xs sm:text-sm text-muted-foreground">
              {isRTL
                ? 'يرجى استكمال بيانات القافلة أو إلغائها لإزالة هذا التنبيه.'
                : 'Please complete the caravan details or cancel it to clear this alert.'}
            </p>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {unrecordedCaravans.slice(0, 3).map((caravan) => (
                <Link
                  key={caravan.id}
                  to={`/caravans?status=unrecorded&complete=${caravan.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-background/80 px-2.5 py-0.5 text-xs font-medium text-foreground hover:border-amber-500 hover:bg-amber-500/10 transition-colors"
                >
                  <Bus className="h-3 w-3 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                  <span className="truncate max-w-[180px]">{getCaravanDisplayName(caravan, isRTL)}</span>
                  <span className="text-muted-foreground">•</span>
                  <span className="text-muted-foreground shrink-0">
                    {formatCaravanDate(caravan.date, isRTL)}
                  </span>
                </Link>
              ))}
              {count > 3 && (
                <span className="inline-flex items-center rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
                  +{count - 3}
                </span>
              )}
            </div>
          </div>
        </div>

        <Button
          asChild
          size="sm"
          className="h-10 sm:h-9 px-4 shrink-0 bg-amber-600 hover:bg-amber-700 text-white font-semibold"
        >
          <Link to={targetUrl} className="inline-flex items-center justify-center gap-1.5">
            <span>{isRTL ? 'استكمال أو إلغاء' : 'Complete or Cancel'}</span>
            <ArrowIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
