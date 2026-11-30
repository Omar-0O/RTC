import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ar } from 'date-fns/locale';
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronsUpDown,
  Copy,
  FileSpreadsheet,
  Heart,
  MessageCircle,
  Trash2,
  User,
} from 'lucide-react';
import { toast } from 'sonner';

import { useLanguage } from '@/contexts/LanguageContext';
import { useBranch } from '@/contexts/BranchContext';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { downloadCsv } from '@/utils/csv';
import { waPhoneLink } from '@/utils/phoneUtils';
import {
  getEmotionalBalanceTarget,
  isEligibleForEmotionalBalance,
  isMissingEmotionalBalanceTableError,
  normalizeEmotionalBalanceGrade,
} from '@/utils/emotionalBalance';
import { getHrVolunteers, type Profile } from '@/services/hrSubmissions.service';
import {
  fetchMonthlyEmotionalBalanceSubmissions,
  type HrEmotionalBalanceSubmission,
} from '@/services/emotionalBalance.service';

import { ProofImagePreview } from '@/components/ProofImagePreview';
import { VolunteerProfilePreview } from '@/components/volunteer/VolunteerProfilePreview';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MonthPicker } from '@/components/ui/calendar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface VolunteerSummary {
  volunteer: Profile;
  submission_count: number;
  target: number;
}

export default function EmotionalBalanceSubmissions() {
  const { language } = useLanguage();
  const { activeBranch } = useBranch();
  const isRTL = language === 'ar';

  const [searchParams] = useSearchParams();
  const queryMonth = searchParams.get('month');
  const queryLevel = searchParams.get('level');

  const [allSubmissions, setAllSubmissions] = useState<HrEmotionalBalanceSubmission[]>([]);
  const [volunteers, setVolunteers] = useState<Profile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [tableUnavailable, setTableUnavailable] = useState(false);

  // Filters
  const [selectedMonth, setSelectedMonth] = useState(queryMonth || format(new Date(), 'yyyy-MM'));
  const [selectedLevel, setSelectedLevel] = useState(queryLevel || 'all');
  const [selectedVolunteer, setSelectedVolunteer] = useState<string>('');
  const [open, setOpen] = useState(false);

  // Dialogs
  const [showLowParticipationDialog, setShowLowParticipationDialog] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [submissionToDelete, setSubmissionToDelete] = useState<string | null>(null);
  const [viewProfileUserId, setViewProfileUserId] = useState<string | null>(null);

  useEffect(() => {
    if (queryMonth) setSelectedMonth(queryMonth);
    if (queryLevel) setSelectedLevel(queryLevel);
  }, [queryMonth, queryLevel]);

  const volunteerLevels = [
    { value: 'all', label: { ar: 'كل الدرجات المستهدفة', en: 'All Eligible Grades' } },
    { value: 'project_responsible', label: { ar: 'مشروع مسئول (تارجت 10)', en: 'Project Responsible (10)' } },
    { value: 'responsible', label: { ar: 'مسؤول (تارجت 20)', en: 'Responsible (20)' } },
  ];

  const eligibleVolunteers = useMemo(
    () => volunteers.filter((v) => isEligibleForEmotionalBalance(v.level)),
    [volunteers],
  );

  const fetchVolunteers = useCallback(async () => {
    try {
      setVolunteers(await getHrVolunteers(activeBranch?.id));
    } catch (error) {
      console.error('Error fetching volunteers:', error);
    }
  }, [activeBranch?.id]);

  const fetchSubmissions = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchMonthlyEmotionalBalanceSubmissions({
        selectedMonth,
        activeBranchId: activeBranch?.id,
      });
      setAllSubmissions(data);
      setTableUnavailable(false);
    } catch (error) {
      if (isMissingEmotionalBalanceTableError(error)) {
        setAllSubmissions([]);
        setTableUnavailable(true);
      } else {
        console.error('Error fetching emotional balance submissions:', error);
        toast.error(isRTL ? 'فشل في تحميل البيانات' : 'Failed to load data');
      }
    } finally {
      setIsLoading(false);
    }
  }, [activeBranch?.id, isRTL, selectedMonth]);

  useEffect(() => {
    void fetchVolunteers();
  }, [fetchVolunteers]);

  useEffect(() => {
    void fetchSubmissions();
  }, [fetchSubmissions]);

  const submissions = useMemo(
    () =>
      allSubmissions.filter((submission) => {
        if (selectedVolunteer && submission.volunteer_id !== selectedVolunteer) {
          return false;
        }
        if (selectedLevel !== 'all') {
          if (!submission.volunteer) return false;
          if (normalizeEmotionalBalanceGrade(submission.volunteer.level) !== selectedLevel) {
            return false;
          }
        }
        return true;
      }),
    [allSubmissions, selectedLevel, selectedVolunteer],
  );

  const getLevelLabel = (levelValue: string) => {
    const grade = normalizeEmotionalBalanceGrade(levelValue);
    if (grade === 'responsible') return isRTL ? 'مسؤول' : 'Responsible';
    if (grade === 'project_responsible') return isRTL ? 'مشروع مسؤول' : 'Project Responsible';
    return isRTL ? 'تحت المتابعة' : 'Under Follow-up';
  };

  const exportReport = () => {
    const reportData = submissions.map((s) => {
      const volunteerName = s.volunteer
        ? isRTL
          ? s.volunteer.full_name_ar || s.volunteer.full_name || ''
          : s.volunteer.full_name || s.volunteer.full_name_ar || ''
        : '';
      const recipientName = s.recipient
        ? isRTL
          ? s.recipient.full_name_ar || s.recipient.full_name || ''
          : s.recipient.full_name || s.recipient.full_name_ar || ''
        : '';

      return {
        [isRTL ? 'المتطوع' : 'Volunteer']: volunteerName,
        [isRTL ? 'الدرجة' : 'Grade']: s.volunteer ? getLevelLabel(s.volunteer.level) : '',
        [isRTL ? 'رقم الهاتف' : 'Phone']: `'${s.volunteer?.phone || ''}'`,
        [isRTL ? 'المتطوع المُرسَل إليه' : 'Recipient Volunteer']: recipientName,
        [isRTL ? 'التفاصيل' : 'Details']: s.details,
        [isRTL ? 'تاريخ المشاركة' : 'Date']: format(new Date(s.submitted_at), 'yyyy-MM-dd'),
        [isRTL ? 'الحالة' : 'Status']: s.status === 'approved' ? (isRTL ? 'مقبول' : 'Approved') : s.status,
        [isRTL ? 'رابط الإثبات' : 'Proof Link']: s.proof_url || '',
      };
    });

    if (reportData.length === 0) {
      toast.error(isRTL ? 'لا توجد بيانات للتصدير' : 'No data to export');
      return;
    }

    downloadCsv(reportData, `emotional_balance_log_${selectedMonth}.csv`);
    toast.success(isRTL ? 'تم تصدير الملف بنجاح' : 'File exported successfully');
  };

  const handleDelete = (id: string) => {
    setSubmissionToDelete(id);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!submissionToDelete) return;

    try {
      const { data, error } = await supabase
        .from('emotional_balance_submissions')
        .delete()
        .eq('id', submissionToDelete)
        .select();

      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('NOT_FOUND_OR_FORBIDDEN');
      }

      toast.success(isRTL ? 'تم حذف المشاركة بنجاح' : 'Submission deleted successfully');
      await fetchSubmissions();
    } catch (error) {
      if (error instanceof Error && error.message === 'NOT_FOUND_OR_FORBIDDEN') {
        toast.error(
          isRTL
            ? 'تعذر حذف المشاركة. قد لا تملك الصلاحية أو تم حذفها بالفعل.'
            : 'Could not delete. You might lack permissions or it was already deleted.',
        );
      } else {
        console.error('Error deleting emotional balance submission:', error);
        toast.error(isRTL ? 'فشل في حذف المشاركة' : 'Failed to delete submission');
      }
    } finally {
      setDeleteDialogOpen(false);
      setSubmissionToDelete(null);
    }
  };

  const volunteerSummaries: VolunteerSummary[] = useMemo(() => {
    const countMap = new Map<string, number>();
    allSubmissions.forEach((s) => {
      if (s.status === 'approved') {
        countMap.set(s.volunteer_id, (countMap.get(s.volunteer_id) ?? 0) + 1);
      }
    });

    return eligibleVolunteers
      .map((volunteer) => ({
        volunteer,
        submission_count: countMap.get(volunteer.id) ?? 0,
        target: getEmotionalBalanceTarget(volunteer.level),
      }))
      .sort((a, b) => b.submission_count - a.submission_count);
  }, [allSubmissions, eligibleVolunteers]);

  const lowParticipationVolunteers = useMemo(
    () =>
      volunteerSummaries.filter((summary) => {
        if (
          selectedLevel !== 'all' &&
          normalizeEmotionalBalanceGrade(summary.volunteer.level) !== selectedLevel
        ) {
          return false;
        }
        if (selectedVolunteer && summary.volunteer.id !== selectedVolunteer) {
          return false;
        }
        return summary.submission_count < summary.target;
      }),
    [volunteerSummaries, selectedLevel, selectedVolunteer],
  );

  const selectedVolunteerProfile = useMemo(
    () => eligibleVolunteers.find((v) => v.id === selectedVolunteer) ?? null,
    [selectedVolunteer, eligibleVolunteers],
  );

  const selectedVolunteerName = selectedVolunteerProfile
    ? isRTL
      ? selectedVolunteerProfile.full_name_ar || selectedVolunteerProfile.full_name
      : selectedVolunteerProfile.full_name
    : '';

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
        <div>
          <h1 className="text-3xl font-bold">
            {isRTL ? 'مشاركات الرصيد العاطفي' : 'Emotional Balance Participations'}
          </h1>
          <p className="text-muted-foreground">
            {isRTL
              ? 'عرض ومتابعة جميع مشاركات الرصيد العاطفي المسجلة'
              : 'View and track all logged Emotional Balance participations'}
          </p>
        </div>
        <Button variant="outline" onClick={exportReport}>
          <FileSpreadsheet className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
          {isRTL ? 'تصدير السجل' : 'Export Log'}
        </Button>
      </div>

      {tableUnavailable && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
          {isRTL
            ? 'تنبيه: جدول مشاركات الرصيد العاطفي في قاعدة البيانات غير مفعّل بعد. يرجى تطبيق التحديث البرمجي لقاعدة البيانات.'
            : 'Notice: The Emotional Balance database table is not yet available. Please apply the latest database migration.'}
        </div>
      )}

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle>{isRTL ? 'الفلاتر' : 'Filters'}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2 flex flex-col justify-end">
            <Label>{isRTL ? 'الشهر' : 'Month'}</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className="w-full justify-start text-start font-normal h-10 bg-background border border-input"
                >
                  <Calendar className="ltr:mr-2 rtl:ml-2 h-4 w-4 shrink-0 text-muted-foreground" />
                  <span>
                    {format(new Date(selectedMonth + '-02'), 'LLLL yyyy', {
                      locale: isRTL ? ar : undefined,
                    })}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <MonthPicker
                  className="w-72"
                  selected={new Date(selectedMonth + '-02')}
                  onSelect={(date) => {
                    setSelectedMonth(format(date, 'yyyy-MM'));
                  }}
                />
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-2">
            <Label>{isRTL ? 'الدرجة التطوعية' : 'Volunteer Degree'}</Label>
            <Select value={selectedLevel} onValueChange={setSelectedLevel}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {volunteerLevels.map((level) => (
                  <SelectItem key={level.value} value={level.value}>
                    {level.label[language as 'en' | 'ar']}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>{isRTL ? 'بحث بالاسم' : 'Search by Name'}</Label>
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  aria-expanded={open}
                  className="w-full justify-between"
                >
                  {selectedVolunteer ? (
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar className="h-6 w-6 shrink-0">
                        <AvatarImage src={selectedVolunteerProfile?.avatar_url || undefined} />
                        <AvatarFallback className="text-[10px]">
                          {selectedVolunteerProfile?.full_name?.substring(0, 2) || 'U'}
                        </AvatarFallback>
                      </Avatar>
                      <span className="truncate">{selectedVolunteerName}</span>
                    </div>
                  ) : isRTL ? (
                    'اختر متطوع...'
                  ) : (
                    'Select volunteer...'
                  )}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[300px] p-0">
                <Command>
                  <CommandInput
                    placeholder={isRTL ? 'ابحث عن متطوع...' : 'Search volunteer...'}
                  />
                  <CommandList>
                    <CommandEmpty>{isRTL ? 'لا يوجد متطوع.' : 'No volunteer found.'}</CommandEmpty>
                    <CommandGroup>
                      <CommandItem
                        value="all_volunteers_clear_selection"
                        onSelect={() => {
                          setSelectedVolunteer('');
                          setOpen(false);
                        }}
                        className="cursor-pointer font-medium text-primary"
                      >
                        <Check
                          className={cn(
                            'mr-2 h-4 w-4',
                            selectedVolunteer === '' ? 'opacity-100' : 'opacity-0',
                          )}
                        />
                        {isRTL ? 'الكل' : 'All'}
                      </CommandItem>
                      {eligibleVolunteers.map((volunteer) => (
                        <CommandItem
                          key={volunteer.id}
                          value={
                            (isRTL ? volunteer.full_name_ar : volunteer.full_name) || 'unknown'
                          }
                          onSelect={() => {
                            setSelectedVolunteer(
                              volunteer.id === selectedVolunteer ? '' : volunteer.id,
                            );
                            setOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              'mr-2 h-4 w-4',
                              selectedVolunteer === volunteer.id ? 'opacity-100' : 'opacity-0',
                            )}
                          />
                          <Avatar className="h-6 w-6 mr-2 ml-2">
                            <AvatarImage src={volunteer.avatar_url || undefined} />
                            <AvatarFallback className="text-[10px]">
                              {volunteer.full_name?.substring(0, 2) || 'U'}
                            </AvatarFallback>
                          </Avatar>
                          {isRTL
                            ? volunteer.full_name_ar || volunteer.full_name
                            : volunteer.full_name}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          <div className="flex flex-col gap-2 justify-end">
            <Label>{isRTL ? 'غير المكملين للتارجت' : 'Below Target'}</Label>
            <Dialog open={showLowParticipationDialog} onOpenChange={setShowLowParticipationDialog}>
              <DialogTrigger asChild>
                <Button variant="outline" className="w-full h-10 justify-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-orange-500" />
                  {isRTL
                    ? `عرض (${lowParticipationVolunteers.length}) متطوع`
                    : `View (${lowParticipationVolunteers.length}) Volunteers`}
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-3xl max-h-[80vh] overflow-hidden flex flex-col">
                <DialogHeader>
                  <DialogTitle>
                    {isRTL
                      ? 'المتطوعين غير المكملين لتارجت الرصيد العاطفي'
                      : 'Volunteers Below Emotional Balance Target'}
                  </DialogTitle>
                  <DialogDescription>
                    {isRTL
                      ? 'مشروع مسئول: أقل من 10 مشاركات رصيد عاطفي. مسئول: أقل من 20 مشاركة رصيد عاطفي.'
                      : 'Project Responsible: fewer than 10. Responsible: fewer than 20.'}
                  </DialogDescription>
                </DialogHeader>
                <div className="overflow-auto flex-1">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="whitespace-nowrap">
                            {isRTL ? 'المتطوع' : 'Volunteer'}
                          </TableHead>
                          <TableHead className="whitespace-nowrap">
                            {isRTL ? 'الدرجة' : 'Level'}
                          </TableHead>
                          <TableHead className="text-center whitespace-nowrap">
                            {isRTL ? 'المسجل / التارجت' : 'Logged / Target'}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lowParticipationVolunteers.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={3} className="text-center text-muted-foreground py-8">
                              {isRTL
                                ? 'جميع المتطوعين أتموا تارجت الرصيد العاطفي 🎉'
                                : 'All eligible volunteers completed their target 🎉'}
                            </TableCell>
                          </TableRow>
                        ) : (
                          lowParticipationVolunteers.map((summary) => (
                            <TableRow key={summary.volunteer.id}>
                              <TableCell className="whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <Avatar className="h-8 w-8">
                                    <AvatarImage src={summary.volunteer.avatar_url || undefined} />
                                    <AvatarFallback className="text-xs">
                                      {summary.volunteer.full_name?.substring(0, 2) || 'U'}
                                    </AvatarFallback>
                                  </Avatar>
                                  <span className="font-medium">
                                    {isRTL
                                      ? summary.volunteer.full_name_ar || summary.volunteer.full_name
                                      : summary.volunteer.full_name}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                                <Badge variant="outline" className="text-xs">
                                  {getLevelLabel(summary.volunteer.level)}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-center whitespace-nowrap">
                                <Badge
                                  variant={
                                    summary.submission_count === 0 ? 'destructive' : 'secondary'
                                  }
                                >
                                  {summary.submission_count} / {summary.target}
                                </Badge>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </CardContent>
      </Card>

      {/* Submissions Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {submissions.length === 0 ? (
          <Card className="col-span-full">
            <CardContent className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <Heart className="h-12 w-12 mb-4 opacity-20" />
              <p>
                {isRTL
                  ? 'لا توجد مشاركات رصيد عاطفي'
                  : 'No Emotional Balance participations found'}
              </p>
            </CardContent>
          </Card>
        ) : (
          submissions.map((submission) => {
            const displayName = submission.volunteer
              ? isRTL
                ? submission.volunteer.full_name_ar || submission.volunteer.full_name
                : submission.volunteer.full_name || submission.volunteer.full_name_ar
              : '-';

            const recipientName = submission.recipient
              ? isRTL
                ? submission.recipient.full_name_ar || submission.recipient.full_name
                : submission.recipient.full_name || submission.recipient.full_name_ar
              : '-';

            const displayPhone = submission.volunteer?.phone;
            const profileId = submission.volunteer?.id;
            const grade = normalizeEmotionalBalanceGrade(submission.volunteer?.level);

            return (
              <Card
                key={submission.id}
                className="overflow-hidden hover:shadow-lg hover:-translate-y-1 hover:border-rose-500/30 transition-all duration-300 flex flex-col h-full bg-card shadow-sm border border-border/80 relative"
              >
                <CardContent className="p-5 flex-1 flex flex-col justify-between">
                  <div className="absolute top-0 bottom-0 start-0 w-1.5 bg-rose-500" />

                  <div className="ps-3 space-y-4 flex-1 flex flex-col justify-between">
                    <div className="space-y-4">
                      {/* Header Area */}
                      <div className="flex justify-between items-start gap-2 border-b border-border/40 pb-3">
                        <div
                          className={cn(
                            'flex items-center gap-3 min-w-0 select-none',
                            profileId && 'cursor-pointer hover:opacity-80 transition-opacity',
                          )}
                          onClick={() => {
                            if (profileId) setViewProfileUserId(profileId);
                          }}
                        >
                          <Avatar className="h-10 w-10 sm:h-11 sm:w-11 border-2 border-rose-500/15 shrink-0">
                            <AvatarImage src={submission.volunteer?.avatar_url || undefined} />
                            <AvatarFallback className="text-sm">
                              {displayName?.substring(0, 2) || 'U'}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="font-semibold text-base sm:text-lg text-foreground leading-tight truncate max-w-[150px] sm:max-w-[180px]">
                                {displayName}
                              </h3>
                              <Badge
                                variant="outline"
                                className={cn(
                                  'text-[10px] shrink-0 px-1.5 py-0',
                                  grade === 'responsible' &&
                                    'text-blue-500 border-blue-200 bg-blue-50',
                                  grade === 'project_responsible' &&
                                    'text-purple-500 border-purple-200 bg-purple-50',
                                )}
                              >
                                {getLevelLabel(submission.volunteer?.level || '')}
                              </Badge>
                            </div>
                            <p className="text-xs sm:text-sm text-muted-foreground leading-none">
                              {format(new Date(submission.submitted_at), 'PPP', {
                                locale: isRTL ? ar : undefined,
                              })}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {profileId && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-full"
                              onClick={() => setViewProfileUserId(profileId)}
                              title={isRTL ? 'عرض الملف الشخصي' : 'View Profile'}
                            >
                              <User className="h-4 w-4" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10 rounded-full"
                            onClick={() => handleDelete(submission.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>

                      {/* Recipient & Phone Area */}
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-sm">
                          <span className="inline-flex items-center gap-1.5 bg-rose-500/10 text-rose-700 dark:text-rose-300 px-2.5 py-0.5 rounded font-semibold">
                            <Heart className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {isRTL ? `إلى: ${recipientName}` : `To: ${recipientName}`}
                            </span>
                          </span>

                          {displayPhone && (
                            <div
                              className="inline-flex items-center gap-1 bg-muted/40 px-1.5 py-0.5 rounded shrink-0 select-none"
                              dir="ltr"
                            >
                              <span className="text-muted-foreground text-xs font-mono">
                                {displayPhone}
                              </span>
                              <button
                                type="button"
                                className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors"
                                title={isRTL ? 'نسخ الرقم' : 'Copy Number'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigator.clipboard.writeText(displayPhone);
                                  toast.success(
                                    isRTL ? 'تم نسخ رقم الهاتف' : 'Phone number copied',
                                  );
                                }}
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                              {(() => {
                                const waUrl = waPhoneLink(displayPhone);
                                return waUrl ? (
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-0.5 rounded text-muted-foreground hover:text-green-600 hover:bg-green-50 dark:hover:bg-green-950/30 transition-colors"
                                    title={isRTL ? 'إرسال رسالة واتساب' : 'Send WhatsApp Message'}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <MessageCircle className="h-3 w-3" />
                                  </a>
                                ) : null;
                              })()}
                            </div>
                          )}
                        </div>

                        {/* Details */}
                        <div className="text-sm sm:text-base text-foreground/80 bg-muted/30 p-3 rounded-lg border border-border/50 break-words whitespace-pre-wrap leading-relaxed">
                          {submission.details}
                        </div>

                        {/* Optional Proof Image */}
                        {submission.proof_url && (
                          <div className="mt-2">
                            <ProofImagePreview
                              proofUrl={submission.proof_url}
                              alt={isRTL ? 'إثبات المشاركة' : 'Submission Proof'}
                              className="relative group max-w-[150px] rounded-lg overflow-hidden border shadow-sm cursor-pointer"
                              imgClassName="h-20 w-auto object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Footer Status */}
                    <div className="flex items-center justify-between pt-3 border-t border-border/30 mt-auto">
                      <span className="inline-flex items-center rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 px-2.5 py-0.5 text-xs font-bold border border-rose-500/20">
                        {isRTL ? 'رصيد عاطفي' : 'Emotional Balance'}
                      </span>

                      <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs sm:text-sm font-semibold shadow-sm border bg-emerald-50 text-emerald-700 border-emerald-200">
                        {isRTL ? 'مقبول' : 'Approved'}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{isRTL ? 'تأكيد الحذف' : 'Confirm Deletion'}</AlertDialogTitle>
            <AlertDialogDescription>
              {isRTL
                ? 'هل أنت متأكد من حذف هذه المشاركة؟ لا يمكن التراجع عن هذا الإجراء.'
                : 'Are you sure you want to delete this submission? This action cannot be undone.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{isRTL ? 'إلغاء' : 'Cancel'}</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isRTL ? 'حذف' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Profile View Dialog */}
      <Dialog
        open={!!viewProfileUserId}
        onOpenChange={(isOpen) => !isOpen && setViewProfileUserId(null)}
      >
        <DialogContent className="w-[95vw] max-w-[95vw] sm:max-w-4xl max-h-[90vh] overflow-y-auto p-0 rounded-2xl sm:rounded-3xl gap-0 border-none bg-background">
          <DialogHeader className="sr-only">
            <DialogTitle>{isRTL ? 'الملف الشخصي للمتطوع' : 'Volunteer Profile'}</DialogTitle>
            <DialogDescription>
              {isRTL ? 'عرض تفاصيل الملف الشخصي' : 'View profile details'}
            </DialogDescription>
          </DialogHeader>
          {viewProfileUserId && <VolunteerProfilePreview userId={viewProfileUserId} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
