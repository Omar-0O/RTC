import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  FileText,
  Heart,
  History,
  Loader2,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { isFutureDate } from '@/utils/dateUtils';
import { compressImage } from '@/utils/imageCompression';
import { getSafeImageExtension, isSafeImageFile, SAFE_IMAGE_ACCEPT } from '@/utils/safeImages';
import {
  fetchAllVolunteerProfiles,
  filterAndRankVolunteers,
  getVolunteerDisplayName,
  type SearchableVolunteer,
} from '@/utils/volunteerSearch';
import {
  getEmotionalBalanceProgress,
  isEligibleForEmotionalBalance,
  isMissingEmotionalBalanceTableError,
} from '@/utils/emotionalBalance';
import {
  createEmotionalBalanceSubmission,
  deleteEmotionalBalanceSubmission,
  fetchMyEmotionalBalanceData,
  type EmotionalBalanceSubmissionItem,
} from '@/services/emotionalBalance.service';

import { ProofImagePreview } from '@/components/ProofImagePreview';
import { DismissalNoticeBanner } from '@/components/volunteer/DismissalNoticeBanner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';

const MAX_VISIBLE_VOLUNTEERS = 80;
const MAX_PROOF_SIZE_BYTES = 5 * 1024 * 1024;

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseLocalDateString(dateStr: string): Date | undefined {
  if (!dateStr) return undefined;
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return undefined;
  return new Date(year, month - 1, day);
}

export default function EmotionalBalance() {
  const { user, profile, isLoading: authLoading } = useAuth();
  const { isRTL } = useLanguage();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [monthlyCount, setMonthlyCount] = useState(0);
  const [submissions, setSubmissions] = useState<EmotionalBalanceSubmissionItem[]>([]);
  const [tableUnavailable, setTableUnavailable] = useState(false);

  // Volunteers picker state
  const [volunteers, setVolunteers] = useState<SearchableVolunteer[]>([]);
  const [volunteersLoading, setVolunteersLoading] = useState(true);
  const [recipientOpen, setRecipientOpen] = useState(false);
  const [recipientSearch, setRecipientSearch] = useState('');
  const [recipientId, setRecipientId] = useState('');

  // Form state
  const [participationDate, setParticipationDate] = useState<string>(getTodayDateString);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [details, setDetails] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const isEligible = isEligibleForEmotionalBalance(profile?.level);

  const loadEmotionalBalanceData = useCallback(async () => {
    if (!user?.id || !isEligible) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const data = await fetchMyEmotionalBalanceData(user.id);
      setMonthlyCount(data.monthlyCount);
      setSubmissions(data.submissions);
      setTableUnavailable(false);
    } catch (error) {
      if (isMissingEmotionalBalanceTableError(error)) {
        setTableUnavailable(true);
      } else {
        console.error('Error loading emotional balance data:', error);
        toast.error(
          isRTL ? 'فشل في تحميل بيانات الرصيد العاطفي' : 'Failed to load Emotional Balance data',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [user?.id, isEligible, isRTL]);

  const loadVolunteers = useCallback(async () => {
    if (!user?.id || !isEligible) {
      setVolunteersLoading(false);
      return;
    }

    setVolunteersLoading(true);
    try {
      const profiles = await fetchAllVolunteerProfiles(supabase);
      setVolunteers(profiles.filter((v) => v.id !== user.id));
    } catch (error) {
      console.error('Error fetching volunteers for emotional balance:', error);
    } finally {
      setVolunteersLoading(false);
    }
  }, [user?.id, isEligible]);

  useEffect(() => {
    if (!authLoading && isEligible) {
      void Promise.all([loadEmotionalBalanceData(), loadVolunteers()]);
    }
  }, [authLoading, isEligible, loadEmotionalBalanceData, loadVolunteers]);

  const rankedVolunteers = useMemo(
    () =>
      filterAndRankVolunteers(volunteers, recipientSearch, user?.id, {
        locale: isRTL ? 'ar' : 'en',
      }),
    [volunteers, recipientSearch, user?.id, isRTL],
  );

  const visibleVolunteers = useMemo(
    () => rankedVolunteers.slice(0, MAX_VISIBLE_VOLUNTEERS),
    [rankedVolunteers],
  );

  const selectedVolunteer = useMemo(
    () => volunteers.find((v) => v.id === recipientId) ?? null,
    [volunteers, recipientId],
  );

  const progress = useMemo(
    () => getEmotionalBalanceProgress(monthlyCount, profile?.level),
    [monthlyCount, profile?.level],
  );

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!isSafeImageFile(file)) {
      toast.error(
        isRTL
          ? 'يرجى اختيار صورة بصيغة JPG أو PNG أو WebP'
          : 'Please select a JPG, PNG, or WebP image',
      );
      return;
    }

    if (file.size > MAX_PROOF_SIZE_BYTES) {
      toast.error(isRTL ? 'حجم الصورة يجب أن يكون أقل من 5 ميجابايت' : 'Image must be less than 5MB');
      return;
    }

    setProofFile(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setProofPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const removeProofFile = () => {
    setProofFile(null);
    setProofPreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const uploadOptionalProof = async (): Promise<string | null> => {
    if (!proofFile || !user) return null;

    setIsUploading(true);
    try {
      const fileToUpload = await compressImage(proofFile, { preset: 'proof' });
      const fileExt = getSafeImageExtension(fileToUpload);
      const fileName = `${user.id}/emotional-balance/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('activity-proofs')
        .upload(fileName, fileToUpload, {
          cacheControl: '3600',
          contentType: fileToUpload.type || 'image/webp',
        });

      if (uploadError) throw uploadError;
      return fileName;
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;

    if (!recipientId) {
      toast.error(
        isRTL
          ? 'يرجى اختيار الشخص الذي زودت الرصيد العاطفي معه'
          : 'Please select the volunteer you connected with',
      );
      return;
    }

    if (!details.trim()) {
      toast.error(
        isRTL
          ? 'يرجى كتابة تفاصيل ما فعلته'
          : 'Please describe what you did',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      let proofUrl: string | null = null;
      if (proofFile) {
        proofUrl = await uploadOptionalProof();
      }

      const [year, month, day] = participationDate.split('-').map(Number);
      const submissionDateObj = new Date(year, month - 1, day, 12, 0, 0);

      await createEmotionalBalanceSubmission({
        volunteerId: user.id,
        recipientVolunteerId: recipientId,
        details: details.trim(),
        submittedAt: submissionDateObj.toISOString(),
        proofUrl,
        branchId: profile.branch_id ?? null,
      });

      toast.success(
        isRTL
          ? 'تم تسجيل مشاركة الرصيد العاطفي بنجاح ❤️'
          : 'Emotional Balance participation logged successfully ❤️',
      );

      setRecipientId('');
      setRecipientSearch('');
      setParticipationDate(getTodayDateString());
      setDetails('');
      removeProofFile();

      await loadEmotionalBalanceData();
    } catch (error) {
      console.error('Error submitting emotional balance:', error);
      toast.error(
        isRTL
          ? 'فشل في تسجيل مشاركة الرصيد العاطفي'
          : 'Failed to log Emotional Balance participation',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId || !user?.id) return;
    setIsDeleting(true);
    try {
      await deleteEmotionalBalanceSubmission(deleteTargetId, user.id);
      toast.success(isRTL ? 'تم حذف المشاركة بنجاح' : 'Participation deleted successfully');
      setDeleteTargetId(null);
      await loadEmotionalBalanceData();
    } catch (error) {
      console.error('Error deleting emotional balance submission:', error);
      toast.error(isRTL ? 'فشل في حذف المشاركة' : 'Failed to delete participation');
    } finally {
      setIsDeleting(false);
    }
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return '-';
    try {
      return new Date(dateString).toLocaleDateString(isRTL ? 'ar-EG' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return '-';
    }
  };

  if (authLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isEligible) {
    return <Navigate to={profile?.is_active === false ? '/activity' : '/dashboard'} replace />;
  }

  const locale = isRTL ? 'ar' : 'en';

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-slide-up" dir={isRTL ? 'rtl' : 'ltr'}>
      {profile?.is_active === false && (
        <DismissalNoticeBanner
          isRTL={isRTL}
          volunteerName={
            isRTL
              ? (profile.full_name_ar || profile.full_name)
              : (profile.full_name || profile.full_name_ar)
          }
          dismissalReason={(profile as { dismissal_reason?: string | null }).dismissal_reason}
        />
      )}

      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-rose-500/15 via-primary/10 to-amber-500/10 p-6 border border-rose-500/20">
        <div className="absolute top-0 right-0 w-32 h-32 bg-rose-500/10 rounded-full -translate-y-1/2 translate-x-1/2" />
        <div className="absolute bottom-0 left-0 w-24 h-24 bg-primary/10 rounded-full translate-y-1/2 -translate-x-1/2" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 flex items-center justify-center shadow-lg shrink-0">
              <Heart className="h-7 w-7 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">
                {isRTL ? 'الرصيد العاطفي' : 'Emotional Balance'}
              </h1>
            </div>
          </div>

          <div className="flex items-baseline gap-1.5 shrink-0 bg-background/80 backdrop-blur-xs border border-rose-500/25 rounded-xl px-4 py-2.5 shadow-sm self-start sm:self-center">
            <span className="text-2xl font-extrabold text-rose-600 dark:text-rose-400">
              {progress.completed}
            </span>
            <span className="text-sm text-muted-foreground font-semibold">/ {progress.target}</span>
            <span className="text-xs font-medium text-rose-700 dark:text-rose-300 ms-1">
              {isRTL ? 'مشاركات رصيد عاطفي' : 'participations'}
            </span>
          </div>
        </div>
      </div>

      {tableUnavailable && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
          {isRTL
            ? 'تنبيه: جدول مشاركات الرصيد العاطفي في قاعدة البيانات غير مفعّل بعد. يرجى تطبيق التحديث البرمجي لقاعدة البيانات.'
            : 'Notice: The Emotional Balance database table is not yet available. Please apply the latest database migration.'}
        </div>
      )}

      {/* Main Grid: Form + History */}
      <div className="grid gap-8 lg:grid-cols-2">
        {/* Form Card */}
        <Card className="border-0 shadow-xl bg-gradient-to-b from-card to-card/95 overflow-hidden">
          <CardHeader className="pb-4 border-b border-border/50 bg-muted/30">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-rose-500/10 flex items-center justify-center">
                <Heart className="h-5 w-5 text-rose-500" />
              </div>
              <div>
                <CardTitle className="text-xl">
                  {isRTL ? 'تسجيل مشاركة رصيد عاطفي' : 'Log Emotional Balance'}
                </CardTitle>
                <CardDescription className="text-sm">
                  {isRTL
                    ? 'سجّل مشاركتك مع زميلك لإضافتها إلى تارجت الشهر'
                    : 'Log your connection with a teammate toward your monthly target'}
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-6">
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Volunteer Picker */}
              <div className="space-y-2.5">
                <Label className="text-sm font-medium flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-muted-foreground" />
                  <span>
                    {isRTL
                      ? 'اختار الشخص الي زودت الرصيد العاطفي معاه'
                      : 'Select the volunteer you connected with'}
                  </span>
                  <span className="text-destructive">*</span>
                </Label>

                <Popover open={recipientOpen} onOpenChange={setRecipientOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      role="combobox"
                      aria-expanded={recipientOpen}
                      className="w-full justify-between h-12 px-4 border-2 hover:border-primary/50 bg-background font-normal"
                    >
                      {selectedVolunteer ? (
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar className="h-7 w-7 shrink-0">
                            <AvatarImage src={selectedVolunteer.avatar_url || undefined} />
                            <AvatarFallback className="text-xs bg-rose-500/15 text-rose-600 font-bold">
                              {getVolunteerDisplayName(selectedVolunteer, locale).charAt(0)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="truncate font-medium">
                            {getVolunteerDisplayName(selectedVolunteer, locale)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">
                          {volunteersLoading
                            ? isRTL
                              ? 'جاري تحميل قائمة المتطوعين...'
                              : 'Loading volunteers...'
                            : isRTL
                              ? 'اختر المتطوع...'
                              : 'Choose a volunteer...'}
                        </span>
                      )}
                      <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>

                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command shouldFilter={false}>
                      <CommandInput
                        placeholder={
                          isRTL ? 'ابحث بالاسم أو رقم الموبايل...' : 'Search by name or phone...'
                        }
                        value={recipientSearch}
                        onValueChange={setRecipientSearch}
                      />
                      <CommandList>
                        <CommandEmpty>
                          {volunteersLoading
                            ? isRTL
                              ? 'جاري التحميل...'
                              : 'Loading...'
                            : isRTL
                              ? 'لا يوجد متطوعون مطابقون'
                              : 'No matching volunteers found'}
                        </CommandEmpty>
                        <CommandGroup>
                          {visibleVolunteers.map((v) => {
                            const displayName = getVolunteerDisplayName(v, locale);
                            const isSelected = recipientId === v.id;
                            return (
                              <CommandItem
                                key={v.id}
                                value={v.id}
                                onSelect={() => {
                                  setRecipientId(v.id);
                                  setRecipientOpen(false);
                                }}
                                className="flex items-center gap-2.5 py-2.5"
                              >
                                <Avatar className="h-7 w-7 shrink-0">
                                  <AvatarImage src={v.avatar_url || undefined} />
                                  <AvatarFallback className="text-xs bg-primary/10 text-primary font-bold">
                                    {displayName.charAt(0)}
                                  </AvatarFallback>
                                </Avatar>
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium truncate">{displayName}</p>
                                  {v.phone && (
                                    <p className="text-xs text-muted-foreground" dir="ltr">
                                      {v.phone}
                                    </p>
                                  )}
                                </div>
                                <Check
                                  className={cn(
                                    'h-4 w-4 shrink-0 text-primary',
                                    isSelected ? 'opacity-100' : 'opacity-0',
                                  )}
                                />
                              </CommandItem>
                            );
                          })}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>

              {/* Date Picker */}
              <div className="space-y-2.5">
                <Label className="text-sm font-medium flex items-center gap-2">
                  <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                  {isRTL ? 'تاريخ المشاركة' : 'Participation Date'}{' '}
                  <span className="text-destructive">*</span>
                </Label>
                <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full justify-start text-start font-normal h-12 text-base px-4 border-2 hover:border-primary/50 transition-colors bg-background"
                    >
                      <CalendarIcon className="ltr:mr-2 rtl:ml-2 h-4 w-4 text-muted-foreground shrink-0" />
                      {participationDate ? (
                        formatDate(participationDate)
                      ) : (
                        <span className="text-muted-foreground">
                          {isRTL ? 'اختر التاريخ' : 'Pick a date'}
                        </span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={parseLocalDateString(participationDate)}
                      onSelect={(date) => {
                        if (date) {
                          const year = date.getFullYear();
                          const month = String(date.getMonth() + 1).padStart(2, '0');
                          const day = String(date.getDate()).padStart(2, '0');
                          setParticipationDate(`${year}-${month}-${day}`);
                          setIsCalendarOpen(false);
                        }
                      }}
                      disabled={(date) => isFutureDate(date) || date < new Date('1900-01-01')}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              {/* Details */}
              <div className="space-y-2.5">
                <Label htmlFor="emotional-balance-details" className="text-sm font-medium flex flex-wrap items-center gap-1.5">
                  <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span>
                    {isRTL ? 'تفاصيل عملت إيه' : 'Details of what you did'}
                  </span>
                  <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {isRTL ? '(عشان نسرق أفكارك الحلوة)' : '(so we can borrow your sweet ideas)'}
                  </span>
                  <span className="text-destructive">*</span>
                </Label>
                <Textarea
                  id="emotional-balance-details"
                  placeholder={
                    isRTL
                      ? 'مثال: اتصلت بيه أطمن عليه، بعتله رسالة لطيفة، جبتله شوكولاتة أو هدية بسيطة...'
                      : 'e.g., Called to check in, sent an encouraging message, brought a small gift...'
                  }
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  rows={4}
                  maxLength={1000}
                  className="resize-none text-sm p-4 min-h-[120px] border-2 hover:border-primary/50 focus:border-primary transition-colors"
                />
                <div className="flex items-center justify-end">
                  <p className="text-xs text-muted-foreground">{details.length}/1000</p>
                </div>
              </div>

              {/* Optional Proof Upload */}
              <div className="space-y-3">
                <Label className="text-sm font-medium">
                  {isRTL ? 'إثبات المشاركة (اختياري)' : 'Proof Image (Optional)'}
                </Label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={SAFE_IMAGE_ACCEPT}
                  onChange={handleFileSelect}
                  className="hidden"
                />

                {proofPreview ? (
                  <div className="relative group rounded-xl overflow-hidden border-2 border-primary/20">
                    <img
                      src={proofPreview}
                      alt={isRTL ? 'معاينة الإثبات' : 'Proof preview'}
                      className="w-full h-56 object-cover transition-transform group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        className="w-11 h-11 rounded-full"
                        onClick={removeProofFile}
                        aria-label={isRTL ? 'إزالة الصورة' : 'Remove image'}
                      >
                        <X className="h-5 w-5" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="w-full h-40 border-2 border-dashed rounded-xl flex flex-col items-center justify-center cursor-pointer hover:bg-accent/5 hover:border-primary/50 transition-all group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <div className="h-14 w-14 rounded-full bg-rose-500/10 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                      <Upload className="h-7 w-7 text-rose-500" />
                    </div>
                    <span className="text-sm font-medium text-foreground">
                      {isRTL ? 'اضغط لرفع صورة إثبات (اختياري)' : 'Click to upload proof image (optional)'}
                    </span>
                    <span className="text-xs text-muted-foreground mt-1">
                      {isRTL ? 'الحد الأقصى 5 ميجابايت' : 'Max size 5MB'}
                    </span>
                  </button>
                )}
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                className="w-full h-14 text-base font-semibold shadow-lg hover:shadow-xl transition-all bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white"
                disabled={isSubmitting || isUploading || tableUnavailable}
              >
                {isSubmitting || isUploading ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin ltr:mr-2 rtl:ml-2" />
                    {isUploading
                      ? isRTL
                        ? 'جاري رفع الصورة...'
                        : 'Uploading image...'
                      : isRTL
                        ? 'جاري التسجيل...'
                        : 'Submitting...'}
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-5 w-5 ltr:mr-2 rtl:ml-2" />
                    {isRTL ? 'تسجيل مشاركة رصيد عاطفي' : 'Log Emotional Balance'}
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Submission History Card */}
        <Card className="border-0 shadow-xl bg-gradient-to-b from-card to-card/95 overflow-hidden">
          <CardHeader className="pb-4 border-b border-border/50 bg-muted/30">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <History className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle className="text-xl">
                  {isRTL ? 'سجل مشاركات رصيد عاطفي' : 'Emotional Balance History'}
                </CardTitle>
                <CardDescription className="text-sm">
                  {isRTL
                    ? 'آخر مشاركات الرصيد العاطفي المسجلة'
                    : 'Your recently logged Emotional Balance participations'}
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-7 w-7 animate-spin text-primary" />
              </div>
            ) : submissions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center space-y-3">
                <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center">
                  <Heart className="h-8 w-8 text-muted-foreground/50" />
                </div>
                <div className="space-y-1">
                  <p className="font-medium text-muted-foreground">
                    {isRTL
                      ? 'لا توجد مشاركات رصيد عاطفي مسجلة بعد'
                      : 'No Emotional Balance participations logged yet'}
                  </p>
                  <p className="text-xs text-muted-foreground/70 max-w-[230px] mx-auto">
                    {isRTL
                      ? 'ابدأ النهاردة بزيارة أو رسالة حلوة لحد من فريقك وسجّلها هنا!'
                      : 'Start today by checking in on a teammate and logging it here!'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 p-4 sm:p-6 grid-cols-1">
                {submissions.map((item) => {
                  const recipientName = item.recipient
                    ? isRTL
                      ? item.recipient.full_name_ar || item.recipient.full_name || '-'
                      : item.recipient.full_name || item.recipient.full_name_ar || '-'
                    : '-';

                  return (
                    <div
                      key={item.id}
                      className="relative overflow-hidden rounded-xl border border-border bg-card hover:bg-muted/10 p-4 transition-all duration-300 hover:shadow-md hover:border-rose-500/20 flex flex-col gap-3 group"
                    >
                      <div className="absolute top-0 bottom-0 start-0 w-1.5 bg-rose-500" />

                      <div className="flex items-start justify-between gap-3 ps-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar className="h-10 w-10 shrink-0 border">
                            <AvatarImage src={item.recipient?.avatar_url || undefined} />
                            <AvatarFallback className="bg-rose-500/10 text-rose-600 font-bold text-xs">
                              {recipientName.charAt(0)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-foreground truncate">
                              {recipientName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {formatDate(item.submitted_at)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/10 shadow-none">
                            {isRTL ? 'مقبول' : 'Approved'}
                          </Badge>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            onClick={() => setDeleteTargetId(item.id)}
                            aria-label={isRTL ? 'حذف المشاركة' : 'Delete participation'}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      <p className="text-sm text-foreground/90 bg-muted/30 rounded-lg p-3 leading-relaxed ps-4 whitespace-pre-wrap">
                        {item.details}
                      </p>

                      {item.proof_url && (
                        <div className="ps-3">
                          <ProofImagePreview
                            proofUrl={item.proof_url}
                            alt={isRTL ? 'إثبات المشاركة' : 'Participation proof'}
                            className="relative h-24 w-24 overflow-hidden rounded-lg border border-border/50 shadow-sm"
                            imgClassName="h-full w-full object-cover"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog
        open={Boolean(deleteTargetId)}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setDeleteTargetId(null);
        }}
      >
        <AlertDialogContent dir={isRTL ? 'rtl' : 'ltr'}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isRTL ? 'حذف مشاركة الرصيد العاطفي؟' : 'Delete Emotional Balance participation?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isRTL
                ? 'سيتم حذف هذه المشاركة من سجل مشاركات الرصيد العاطفي ولن تُحتسب ضمن تارجت الشهر.'
                : 'This entry will be removed from your Emotional Balance history and monthly target count.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>
              {isRTL ? 'إلغاء' : 'Cancel'}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleConfirmDelete()}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isRTL ? (
                'حذف'
              ) : (
                'Delete'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
