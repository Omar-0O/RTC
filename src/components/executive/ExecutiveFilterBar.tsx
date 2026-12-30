import { Building2, RefreshCw } from 'lucide-react';
import type { Branch } from '@/contexts/BranchContext';
import type { ExecutivePeriodFilter } from '@/services/executiveDashboard.service';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

interface ExecutiveFilterBarProps {
  branches: Branch[];
  activeBranch: Branch | null;
  onSelectBranch: (branch: Branch | null) => void;
  period: ExecutivePeriodFilter;
  onChangePeriod: (period: ExecutivePeriodFilter) => void;
  customMonth: string;
  onChangeCustomMonth: (month: string) => void;
  onRefresh: () => void;
  loading: boolean;
  isRTL: boolean;
}

export function ExecutiveFilterBar({
  branches,
  activeBranch,
  onSelectBranch,
  period,
  onChangePeriod,
  customMonth,
  onChangeCustomMonth,
  onRefresh,
  loading,
  isRTL,
}: ExecutiveFilterBarProps) {
  const ar = (arabic: string, english: string) => (isRTL ? arabic : english);

  return (
    <div className="rounded-2xl border border-border/60 bg-muted/20 p-3 sm:px-4 space-y-3">
      {/* Row 1: 1-Tap Branch Pills */}
      {branches.length > 1 && (
        <div
          role="group"
          aria-label={ar('اختيار الفرع', 'Select branch')}
          className="flex items-center gap-1.5 overflow-x-auto flex-nowrap snap-x snap-proximity pb-0.5"
        >
          <Button
            type="button"
            size="sm"
            variant={!activeBranch ? 'default' : 'outline'}
            aria-pressed={!activeBranch}
            onClick={() => onSelectBranch(null)}
            className={cn(
              'shrink-0 snap-start rounded-xl min-h-10 sm:min-h-9 px-3.5 text-xs sm:text-sm gap-1.5',
              activeBranch && 'bg-background text-muted-foreground hover:text-foreground',
            )}
          >
            <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{ar('كل الفروع', 'All Branches')}</span>
          </Button>

          {branches.map((branch) => {
            const isSelected = activeBranch?.id === branch.id;
            const label = isRTL ? branch.name_ar || branch.name : branch.name || branch.name_ar;
            return (
              <Button
                key={branch.id}
                type="button"
                size="sm"
                variant={isSelected ? 'default' : 'outline'}
                aria-pressed={isSelected}
                onClick={() => onSelectBranch(isSelected ? null : branch)}
                className={cn(
                  'shrink-0 snap-start rounded-xl min-h-10 sm:min-h-9 px-3.5 text-xs sm:text-sm',
                  !isSelected && 'bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </Button>
            );
          })}
        </div>
      )}

      {/* Row 2: Period Selector + Custom Month + Refresh */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <Select
            value={period}
            onValueChange={(v) => onChangePeriod(v as ExecutivePeriodFilter)}
            dir={isRTL ? 'rtl' : 'ltr'}
          >
            <SelectTrigger className="w-full sm:w-[175px] bg-background min-h-11 sm:min-h-9 rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="this_month">{ar('هذا الشهر', 'This Month')}</SelectItem>
              <SelectItem value="custom_month">{ar('شهر مخصص', 'Custom Month')}</SelectItem>
              <SelectItem value="last_3_months">{ar('آخر 3 شهور', 'Last 3 Months')}</SelectItem>
              <SelectItem value="this_year">{ar('السنة الحالية', 'This Year')}</SelectItem>
              <SelectItem value="all_time">{ar('كل الوقت', 'All Time')}</SelectItem>
            </SelectContent>
          </Select>

          {period === 'custom_month' && (
            <Input
              type="month"
              value={customMonth}
              onChange={(e) => onChangeCustomMonth(e.target.value)}
              className="w-full sm:w-[165px] bg-background min-h-11 sm:min-h-9 rounded-xl"
            />
          )}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onRefresh}
          disabled={loading}
          className="min-h-10 sm:min-h-9 gap-1.5 text-xs text-muted-foreground hover:text-foreground self-end sm:self-auto"
          aria-label={ar('تحديث البيانات', 'Refresh data')}
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          <span>{ar('تحديث', 'Refresh')}</span>
        </Button>
      </div>
    </div>
  );
}
