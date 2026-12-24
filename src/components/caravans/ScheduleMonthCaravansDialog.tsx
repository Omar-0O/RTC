import { useState, useId } from 'react';
import { format } from 'date-fns';
import { ar } from 'date-fns/locale';
import { Calendar as CalendarIcon, CalendarPlus, Clock, MapPin, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatCaravanDate, getLocalIsoDate, parseCalendarDate } from '@/utils/caravanSchedule';

type CaravanInsert = Database['public']['Tables']['caravans']['Insert'];

interface DraftScheduledCaravan {
  key: string;
  date: string;
  name: string;
  type: string;
  location: string;
  move_time: string;
}

interface ScheduleMonthCaravansDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isRTL: boolean;
  userId?: string;
  branchId: string | null;
  onSaved: () => void;
}

const createDraftRow = (date: string): DraftScheduledCaravan => ({
  key: `${date}-${Math.random().toString(36).slice(2, 8)}`,
  date,
  name: '',
  type: '',
  location: '',
  move_time: '',
});

export function ScheduleMonthCaravansDialog({
  open,
  onOpenChange,
  isRTL,
  userId,
  branchId,
  onSaved,
}: ScheduleMonthCaravansDialogProps) {
  const idPrefix = useId();
  const [rows, setRows] = useState<DraftScheduledCaravan[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const selectedDates = rows
    .filter((row) => Boolean(row.date))
    .map((row) => parseCalendarDate(row.date));

  const handleCalendarSelect = (dates: Date[] | undefined) => {
    const nextIsoDates = (dates ?? [])
      .map((d) => format(d, 'yyyy-MM-dd'))
      .sort();

    setRows((prev) => {
      const nextSet = new Set(nextIsoDates);
      // Keep existing rows whose date is still selected (preserving any optional fields typed by user)
      const kept = prev.filter((row) => nextSet.has(row.date));
      const keptDates = new Set(kept.map((row) => row.date));
      // Append newly clicked dates
      const added = nextIsoDates
        .filter((iso) => !keptDates.has(iso))
        .map((iso) => createDraftRow(iso));
      return [...kept, ...added].sort((a, b) => a.date.localeCompare(b.date));
    });
  };

  const handleAddManualRow = () => {
    const fallbackDate = getLocalIsoDate();
    setRows((prev) => [...prev, createDraftRow(fallbackDate)]);
  };

  const handleUpdateRow = (key: string, patch: Partial<DraftScheduledCaravan>) => {
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const handleRemoveRow = (key: string) => {
    setRows((prev) => prev.filter((row) => row.key !== key));
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen && !submitting) {
      setRows([]);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (rows.length === 0) {
      toast.error(
        isRTL
          ? 'اختر يوم قافلة واحد على الأقل من التقويم أو أضف صفاً جديداً'
          : 'Pick at least one caravan date from the calendar or add a row'
      );
      return;
    }

    const missingDate = rows.some((row) => !row.date.trim());
    if (missingDate) {
      toast.error(
        isRTL
          ? 'يرجى تحديد تاريخ لكل قافلة مجدولة'
          : 'Please specify a date for every scheduled caravan'
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload: CaravanInsert[] = rows.map((row) => ({
        date: row.date,
        name: row.name.trim() || null,
        type: row.type || null,
        location: row.location.trim() || null,
        move_time: row.move_time || null,
        status: 'scheduled',
        created_by: userId ?? null,
        branch_id: branchId,
      }));

      const { error } = await supabase.from('caravans').insert(payload);
      if (error) throw error;

      toast.success(
        isRTL
          ? payload.length === 1
            ? 'تمت جدولة القافلة مسبقاً بنجاح'
            : `تمت جدولة ${payload.length} قوافل مسبقاً بنجاح`
          : payload.length === 1
            ? 'Caravan pre-scheduled successfully'
            : `${payload.length} caravans pre-scheduled successfully`
      );
      setRows([]);
      onOpenChange(false);
      onSaved();
    } catch (error) {
      console.error('Error pre-scheduling caravans:', error);
      const message = error instanceof Error ? error.message : '';
      toast.error(
        message || (isRTL ? 'حدث خطأ أثناء جدولة القوافل' : 'Failed to pre-schedule caravans')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className="w-[95vw] max-w-[95vw] sm:max-w-3xl lg:max-w-4xl max-h-[92vh] overflow-hidden flex flex-col p-0 rounded-2xl sm:rounded-3xl border border-border/40 shadow-2xl"
        dir={isRTL ? 'rtl' : 'ltr'}
      >
        <DialogHeader className="px-4 sm:px-6 py-5 border-b-2 border-border/50 shrink-0 bg-muted/30 flex flex-col items-center text-center">
          <DialogTitle className="text-xl sm:text-2xl font-bold flex items-center justify-center gap-2">
            <CalendarPlus className="h-5 w-5 sm:h-6 sm:w-6 text-primary" aria-hidden="true" />
            {isRTL ? 'جدولة قوافل الشهر مسبقاً' : 'Pre-Schedule Monthly Caravans'}
          </DialogTitle>
          <DialogDescription className="text-center mt-1.5 max-w-2xl">
            {isRTL
              ? 'اختر أيام قوافل الشهر من البداية — جميع البيانات الأخرى اختيارية حتى يوم القافلة، ومن بعدها يظهر تنبيه عند هيد الفرع وهيد القوافل لحين استكمال البيانات أو الإلغاء.'
              : 'Pick your monthly caravan dates in advance — all other fields are optional until the caravan day, after which Branch Head and Head of Caravans are alerted until completed or cancelled.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex-1 overflow-hidden flex flex-col">
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-5 items-start">
              {/* Multi-date Calendar Picker */}
              <div className="rounded-xl border border-border/60 bg-muted/20 p-3 flex flex-col items-center">
                <p className="text-xs font-semibold text-muted-foreground mb-2 text-center">
                  {isRTL ? 'اضغط على أيام القوافل في الشهر لاختيارها' : 'Tap days on the calendar to schedule'}
                </p>
                <Calendar
                  mode="multiple"
                  selected={selectedDates}
                  onSelect={handleCalendarSelect}
                  locale={isRTL ? ar : undefined}
                  className="rounded-md bg-background border"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddManualRow}
                  className="mt-3 w-full h-10 text-xs font-semibold"
                >
                  <Plus className="h-4 w-4 ltr:mr-1.5 rtl:ml-1.5" aria-hidden="true" />
                  {isRTL ? 'إضافة قافلة أخرى (حتى بنفس اليوم)' : 'Add Another Slot (Same Day Allowed)'}
                </Button>
              </div>

              {/* Scheduled Caravans List */}
              <div className="space-y-3 min-w-0">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm sm:text-base font-bold text-foreground flex items-center gap-2">
                    <span>{isRTL ? 'القوافل المختارة للجدولة' : 'Scheduled Caravan Slots'}</span>
                    <span className="inline-flex items-center justify-center rounded-full bg-primary/15 px-2 py-0.5 text-xs font-bold text-primary">
                      {rows.length}
                    </span>
                  </h3>
                </div>

                {rows.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground space-y-2 bg-muted/10">
                    <CalendarIcon className="h-8 w-8 mx-auto opacity-30" aria-hidden="true" />
                    <p className="text-sm font-medium">
                      {isRTL ? 'لم يتم اختيار أي أيام بعد' : 'No dates selected yet'}
                    </p>
                    <p className="text-xs">
                      {isRTL
                        ? 'اختر يوماً أو أكثر من التقويم لإضافته لخطة قوافل الشهر.'
                        : 'Select one or more dates from the calendar to build your monthly schedule.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[420px] overflow-y-auto pe-1">
                    {rows.map((row, index) => {
                      const rowId = `${idPrefix}-row-${index}`;
                      return (
                        <div
                          key={row.key}
                          className="rounded-xl border border-border/70 bg-card p-3.5 space-y-3 shadow-xs"
                        >
                          <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-xs font-bold text-blue-700 dark:text-blue-300">
                                {index + 1}
                              </span>
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 px-2 font-semibold text-sm justify-start"
                                  >
                                    <CalendarIcon className="h-3.5 w-3.5 ltr:mr-1.5 rtl:ml-1.5 text-primary shrink-0" aria-hidden="true" />
                                    {formatCaravanDate(row.date, isRTL, isRTL ? 'EEEE dd MMM yyyy' : 'EEE, MMM dd, yyyy')}
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                  <Calendar
                                    mode="single"
                                    selected={row.date ? parseCalendarDate(row.date) : undefined}
                                    onSelect={(date) => {
                                      if (date) {
                                        handleUpdateRow(row.key, { date: format(date, 'yyyy-MM-dd') });
                                      }
                                    }}
                                    initialFocus
                                  />
                                </PopoverContent>
                              </Popover>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleRemoveRow(row.key)}
                              className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                              aria-label={isRTL ? `حذف قافلة رقم ${index + 1}` : `Remove slot ${index + 1}`}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <Label htmlFor={`${rowId}-name`} className="text-xs font-medium text-muted-foreground">
                                {isRTL ? 'اسم القافلة (اختياري)' : 'Caravan Name (Optional)'}
                              </Label>
                              <Input
                                id={`${rowId}-name`}
                                value={row.name}
                                onChange={(e) => handleUpdateRow(row.key, { name: e.target.value })}
                                placeholder={isRTL ? 'مثال: قافلة إطعام' : 'e.g., Food Caravan'}
                                className="h-10 text-sm"
                              />
                            </div>

                            <div className="space-y-1">
                              <Label htmlFor={`${rowId}-type`} className="text-xs font-medium text-muted-foreground">
                                {isRTL ? 'نوع القافلة (اختياري)' : 'Caravan Type (Optional)'}
                              </Label>
                              <Select
                                value={row.type || 'unset'}
                                onValueChange={(val) => handleUpdateRow(row.key, { type: val === 'unset' ? '' : val })}
                                dir={isRTL ? 'rtl' : 'ltr'}
                              >
                                <SelectTrigger id={`${rowId}-type`} className="h-10 text-sm">
                                  <SelectValue placeholder={isRTL ? 'غير محدد بعد' : 'Not set yet'} />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="unset">{isRTL ? 'غير محدد بعد' : 'Not set yet'}</SelectItem>
                                  <SelectItem value="food_distribution">{isRTL ? 'إطعام' : 'Food Distribution'}</SelectItem>
                                  <SelectItem value="charity_market">{isRTL ? 'سوق خيري' : 'Charity Market'}</SelectItem>
                                  <SelectItem value="food_and_charity_market">{isRTL ? 'إطعام وسوق خيري' : 'Food & Charity Market'}</SelectItem>
                                  <SelectItem value="eid_carnival">{isRTL ? 'كرنفال العيد' : 'Eid Carnival'}</SelectItem>
                                  <SelectItem value="other">{isRTL ? 'أخرى' : 'Other'}</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="space-y-1">
                              <Label htmlFor={`${rowId}-location`} className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                                <MapPin className="h-3 w-3" aria-hidden="true" />
                                {isRTL ? 'المكان (اختياري)' : 'Location (Optional)'}
                              </Label>
                              <Input
                                id={`${rowId}-location`}
                                value={row.location}
                                onChange={(e) => handleUpdateRow(row.key, { location: e.target.value })}
                                placeholder={isRTL ? 'يحدد لاحقاً' : 'TBD'}
                                className="h-10 text-sm"
                              />
                            </div>

                            <div className="space-y-1">
                              <Label htmlFor={`${rowId}-move-time`} className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                {isRTL ? 'موعد التحرك (اختياري)' : 'Move Time (Optional)'}
                              </Label>
                              <Input
                                id={`${rowId}-move-time`}
                                type="time"
                                value={row.move_time}
                                onChange={(e) => handleUpdateRow(row.key, { move_time: e.target.value })}
                                className="h-10 text-sm"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 px-4 sm:px-6 py-4 border-t-2 border-border/50 bg-muted/10 shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleClose(false)}
              disabled={submitting}
              className="h-11 px-6 w-full sm:w-auto"
            >
              {isRTL ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button
              type="submit"
              disabled={submitting || rows.length === 0}
              className="h-11 px-6 w-full sm:w-auto font-semibold"
            >
              {submitting
                ? (isRTL ? 'جاري الحفظ...' : 'Saving...')
                : isRTL
                  ? `حفظ الجدول المسبق (${rows.length})`
                  : `Save Schedule (${rows.length})`}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
