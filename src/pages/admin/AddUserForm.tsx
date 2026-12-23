import { useEffect, useState, useRef } from 'react';
import { format } from 'date-fns';
import { ar } from 'date-fns/locale';
import { Eye, EyeOff, Calendar as CalendarIcon, UserPlus } from 'lucide-react';
import Cropper, { type Area } from 'react-easy-crop';
import { DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

import { Input } from '@/components/ui/input';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { toFunctionApiError } from '@/services/api';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { useBranch } from '@/contexts/BranchContext';
import { toast } from 'sonner';
import { Slider } from '@/components/ui/slider';
import type { Database } from '@/integrations/supabase/types';
import { getSafeImageExtension, isSafeImageFile, SAFE_IMAGE_ACCEPT } from '@/utils/safeImages';
import { isFutureDate } from '@/utils/dateUtils';
import { getCroppedImg } from '@/utils/imageCrop';
import { canManageUserRoles, getAssignableRoles, getRoleLabel } from '@/utils/roles';
import { BranchEmailError, CENTRAL_EMAIL_TAG, buildBranchEmail, isBranchlessRole, usesCentralEmailTag } from '@/utils/branchEmail';
import { BranchEmailInput } from '@/components/admin/BranchEmailInput';

type CommitteeOption = Pick<Database['public']['Tables']['committees']['Row'], 'id' | 'name' | 'name_ar' | 'branch_id'>;
type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];
type UserRole = Database['public']['Enums']['app_role'];
type VolunteerLevel = Database['public']['Enums']['volunteer_level'];

type CreateUserResponse = {
  user?: {
    id: string;
  };
  error?: string;
};

const getErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null) {
    const possibleError = error as { message?: unknown; error?: unknown };
    if (typeof possibleError.message === 'string') return possibleError.message;
    if (typeof possibleError.error === 'string') return possibleError.error;
  }
  return fallback;
};


interface AddUserFormProps {
  onSuccess: () => void;
  defaultIsAshbal?: boolean;
}

export function AddUserForm({ onSuccess, defaultIsAshbal = false }: AddUserFormProps) {
  const { t, language, isRTL } = useLanguage();
  const { primaryRole } = useAuth();
  const { activeBranch, branches, canViewAllBranches, userBranchId } = useBranch();

  const [formName, setFormName] = useState('');
  const [formNameAr, setFormNameAr] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('volunteer');
  const [formLevel, setFormLevel] = useState<VolunteerLevel>('under_follow_up');
  const [formBranchId, setFormBranchId] = useState<string>(
    () => (canViewAllBranches
      ? (activeBranch?.id || branches.find((b) => b.is_default)?.id || branches[0]?.id || '')
      : (userBranchId || ''))
  );
  const [formCommitteeId, setFormCommitteeId] = useState<string>('');
  const [formAvatarFile, setFormAvatarFile] = useState<File | null>(null);
  const [formAvatarPreview, setFormAvatarPreview] = useState<string | null>(null);
  const [formAttendedMiniCamp, setFormAttendedMiniCamp] = useState(false);
  const [formAttendedCamp, setFormAttendedCamp] = useState(false);
  const [formIsAshbal, setFormIsAshbal] = useState(defaultIsAshbal);
  const [formJoinDate, setFormJoinDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [formBirthDate, setFormBirthDate] = useState<string>('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [committees, setCommittees] = useState<CommitteeOption[]>([]);

  // Crop state
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null)
  const [isCropping, setIsCropping] = useState(false)
  const [tempImageSrc, setTempImageSrc] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!formBranchId && branches.length > 0) {
      setFormBranchId(
        canViewAllBranches
          ? (activeBranch?.id || branches.find((b) => b.is_default)?.id || branches[0]?.id || '')
          : (userBranchId || branches[0]?.id || '')
      );
    }
  }, [activeBranch?.id, branches, canViewAllBranches, formBranchId, userBranchId]);

  useEffect(() => {
    const fetchCommittees = async () => {
      let query = supabase
        .from('committees')
        .select('id, name, name_ar, branch_id')
        .order('name');
      if (formBranchId) {
        query = query.eq('branch_id', formBranchId);
      }
      const { data } = await query;
      const list = (data || []) as CommitteeOption[];
      setCommittees(list);
      setFormCommitteeId((prev) => (prev && !list.some((c) => c.id === prev) ? '' : prev));
    };
    fetchCommittees();
  }, [formBranchId]);

  const handleAvatarSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!isSafeImageFile(file)) {
      toast.error(language === 'ar' ? 'يرجى اختيار صورة JPG أو PNG أو WebP' : 'Please select a JPG, PNG, or WebP image');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setTempImageSrc(reader.result as string);
      setIsCropping(true);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const onCropComplete = (_croppedArea: Area, croppedAreaPixels: Area) => {
    setCroppedAreaPixels(croppedAreaPixels)
  }

  const showCroppedImage = async () => {
    try {
      if (!tempImageSrc || !croppedAreaPixels) return

      const croppedFile = await getCroppedImg(tempImageSrc, croppedAreaPixels)

      if (croppedFile) {
        setFormAvatarFile(croppedFile);
        const reader = new FileReader();
        reader.onloadend = () => {
          setFormAvatarPreview(reader.result as string);
        };
        reader.readAsDataURL(croppedFile);
        setIsCropping(false);
        setTempImageSrc(null);
      }
    } catch (e) {
      console.error(e)
      toast.error(isRTL ? 'فشل في قص الصورة' : 'Failed to crop image')
    }
  }

  const uploadAvatar = async (userId: string): Promise<string | null> => {
    if (!formAvatarFile) return null;

    try {
      const fileExt = getSafeImageExtension(formAvatarFile);
      const fileName = `${userId}/avatar.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, formAvatarFile, {
          upsert: true,
          contentType: formAvatarFile.type || 'image/webp',
          cacheControl: '3600',
        });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from('avatars').getPublicUrl(fileName);
      return data.publicUrl;
    } catch (error) {
      console.error('Error uploading avatar:', error);
      return null;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formName.trim() || !formEmail.trim() || !formPassword.trim()) {
      toast.error(isRTL ? 'يرجى ملء جميع الحقول المطلوبة' : 'Please fill in all required fields');
      return;
    }

    if (formPassword.length < 6) {
      toast.error(isRTL ? 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل' : 'Password must be at least 6 characters');
      return;
    }

    const isBranchless = isBranchlessRole(formRole);
    const useCentralTag = usesCentralEmailTag(formRole);
    const selectedBranch = isBranchless
      ? undefined
      : (branches.find((b) => b.id === formBranchId)
        ?? branches.find((b) => b.is_default)
        ?? branches[0]);

    let finalEmail: string;
    try {
      finalEmail = buildBranchEmail(formEmail, useCentralTag ? CENTRAL_EMAIL_TAG : selectedBranch?.email_tag);
    } catch (err) {
      const msg = err instanceof BranchEmailError
        ? (isRTL
          ? (useCentralTag ? `اسم البريد الإلكتروني غير صالح أو لا يطابق الوسم @${CENTRAL_EMAIL_TAG}` : 'اسم البريد الإلكتروني غير صالح أو لا يطابق وسم الفرع')
          : err.message)
        : (isRTL ? 'بريد إلكتروني غير صالح' : 'Invalid email');
      toast.error(msg);
      return;
    }

    setIsSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast.error(isRTL ? 'انتهت الجلسة. يرجى تسجيل الدخول مرة أخرى.' : 'Session expired. Please log in again.');
        return;
      }

      const { data, error } = await supabase.functions.invoke<CreateUserResponse>('create-user', {
        body: {
          email: finalEmail,
          password: formPassword,
          fullName: formName.trim(),
          fullNameAr: formNameAr.trim(),
          role: formRole,
          committeeId: isBranchless ? null : (formCommitteeId || null),
          branchId: isBranchless ? null : (selectedBranch?.id || formBranchId || null),
          phone: formPhone.trim() || null,
          level: isBranchless ? 'responsible' : formLevel,
          joinDate: formJoinDate,
        },
      });

      if (error) {
        console.error('Edge function invocation error:', error);
        throw await toFunctionApiError(error, 'Failed to create user');
      }

      if (!data?.user) {
        const errorMsg = data?.error || 'Failed to create user - no user returned';
        console.error('Create user failed:', errorMsg);
        throw new Error(errorMsg);
      }

      // Upload avatar
      if (formAvatarFile && data.user) {
        try {
          const avatarUrl = await uploadAvatar(data.user.id);
          if (avatarUrl) {
            await supabase
              .from('profiles')
              .update({ avatar_url: avatarUrl })
              .eq('id', data.user.id);
          }
        } catch (avatarError) {
          console.error('Avatar upload failed:', avatarError);
        }
      }

      // Update attendance & ashbal status (skipped for branchless central roles)
      if (data.user && !isBranchless) {
        const updates: ProfileUpdate = {};
        if (formLevel === 'under_follow_up') updates.attended_mini_camp = formAttendedMiniCamp;
        if (formLevel === 'project_responsible') updates.attended_camp = formAttendedCamp;
        if (formIsAshbal) {
          updates.is_ashbal = true;
          updates.ashbal_status = 'active';
        }
        if (formBirthDate) updates.birth_date = formBirthDate;

        if (Object.keys(updates).length > 0) {
          updates.level = formLevel;
          await supabase.from('profiles').update(updates).eq('id', data.user.id);
        }
      } else if (data.user && isBranchless && formBirthDate) {
        await supabase.from('profiles').update({ birth_date: formBirthDate }).eq('id', data.user.id);
      }

      toast.success(language === 'ar' ? 'تم إضافة المستخدم بنجاح' : 'User added successfully');
      onSuccess();
    } catch (error) {
      console.error('Error adding user:', error);
      const message = getErrorMessage(error, language === 'ar' ? 'فشل في إضافة المستخدم' : 'Failed to add user');
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden" dir={isRTL ? 'rtl' : 'ltr'}>
      <DialogHeader className="px-4 sm:px-6 py-5 border-b-2 border-border/50 dark:border-border/80 shrink-0 bg-muted/30 flex flex-col items-center text-center">
        <DialogTitle className="text-xl sm:text-2xl font-bold flex items-center justify-center gap-2">
          <UserPlus className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
          {defaultIsAshbal
            ? (language === 'ar' ? 'إضافة شبل جديد' : 'Add New Ashbal')
            : (language === 'ar' ? 'إضافة متطوع جديد' : 'Add New Volunteer')}
        </DialogTitle>
        <DialogDescription className="text-center mt-1.5">
          {defaultIsAshbal
            ? (language === 'ar' ? 'أدخل تفاصيل الحساب لإنشاء شبل جديد' : 'Enter account details to create a new Ashbal')
            : (language === 'ar' ? 'أدخل تفاصيل الحساب لإنشاء متطوع جديد' : 'Enter account details to create a new volunteer')}
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        <div className="grid gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="grid gap-2">
            <Label htmlFor="name">{language === 'ar' ? 'الاسم بالإنجليزي' : 'Full Name (English)'} *</Label>
            <Input
              id="name"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder={language === 'ar' ? 'Omar Mohamed' : 'Full Name'}
              required
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="name-ar">{language === 'ar' ? 'الاسم بالعربي' : 'Full Name (Arabic)'} *</Label>
            <Input
              id="name-ar"
              value={formNameAr}
              onChange={(e) => setFormNameAr(e.target.value)}
              placeholder={language === 'ar' ? 'عمر محمد' : 'Arabic Name'}
              required
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="grid gap-2">
            <Label htmlFor="email">{t('auth.email')} *</Label>
            <BranchEmailInput
              id="email"
              value={formEmail}
              emailTag={
                usesCentralEmailTag(formRole)
                  ? CENTRAL_EMAIL_TAG
                  : (branches.find((b) => b.id === formBranchId) ?? branches.find((b) => b.is_default) ?? branches[0])?.email_tag
              }
              isRTL={isRTL}
              onChange={setFormEmail}
              required
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="phone">{t('users.phoneNumber')}</Label>
            <Input
              id="phone"
              type="tel"
              value={formPhone}
              onChange={(e) => setFormPhone(e.target.value)}
              placeholder="+20 123 456 7890"
            />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="password">{t('password')} *</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              value={formPassword}
              onChange={(e) => setFormPassword(e.target.value)}
              placeholder="••••••••"
              minLength={6}
              required
              className="ltr:pr-10 rtl:pl-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute top-1/2 -translate-y-1/2 ltr:right-3 rtl:left-3 text-muted-foreground hover:text-foreground"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="grid gap-2">
            <Label htmlFor="role">{t('users.role')}</Label>
            <Select
              value={formRole}
              onValueChange={(value) => setFormRole(value as UserRole)}
              disabled={!canManageUserRoles(primaryRole)}
            >
              <SelectTrigger>
                <SelectValue placeholder={t('users.role')} />
              </SelectTrigger>
              <SelectContent>
                {getAssignableRoles(primaryRole).map((role) => (
                  <SelectItem key={role} value={role}>
                    {getRoleLabel(role, isRTL)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {!isBranchlessRole(formRole) && (
            <div className="grid gap-2">
              <Label htmlFor="level">{t('users.level')}</Label>
              <Select value={formLevel} onValueChange={(value) => setFormLevel(value as VolunteerLevel)} disabled={!['admin', 'head_hr'].includes(primaryRole)}>
                <SelectTrigger>
                  <SelectValue placeholder={t('users.level')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="under_follow_up">{t('level.under_follow_up')}</SelectItem>
                  <SelectItem value="project_responsible">{t('level.project_responsible')}</SelectItem>
                  <SelectItem value="responsible">{t('level.responsible')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
        {!isBranchlessRole(formRole) && canViewAllBranches && branches.length > 0 && (
          <div className="grid gap-2">
            <Label htmlFor="branch">{language === 'ar' ? 'الفرع' : 'Branch'}</Label>
            <Select
              value={formBranchId}
              onValueChange={(val) => {
                setFormBranchId(val);
                setFormCommitteeId('');
              }}
            >
              <SelectTrigger id="branch">
                <SelectValue placeholder={language === 'ar' ? 'اختر الفرع' : 'Select Branch'} />
              </SelectTrigger>
              <SelectContent>
                {branches.map((branch) => (
                  <SelectItem key={branch.id} value={branch.id}>
                    {language === 'ar' ? branch.name_ar : branch.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {!isBranchlessRole(formRole) && (
          <div className="grid gap-2">
            <Label htmlFor="committee">{t('users.committee')}</Label>
            <Select
              value={formCommitteeId || 'none'}
              onValueChange={(val) => setFormCommitteeId(val === 'none' ? '' : val)}
              disabled={!['admin', 'head_hr', 'hr'].includes(primaryRole)}
            >
              <SelectTrigger>
                <SelectValue placeholder={t('users.committee')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{language === 'ar' ? 'بدون لجنة' : 'No Committee'}</SelectItem>
                {committees.map((committee) => (
                  <SelectItem key={committee.id} value={committee.id}>
                    {language === 'ar' ? committee.name_ar : committee.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {/* Avatar Upload */}
        <div className="grid gap-2">
          <Label>{language === 'ar' ? 'الصورة الشخصية' : 'Profile Picture'}</Label>
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16">
              <AvatarImage src={formAvatarPreview || undefined} />
              <AvatarFallback>{formName ? formName.charAt(0).toUpperCase() : 'U'}</AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <Input
                type="file"
                accept={SAFE_IMAGE_ACCEPT}
                ref={fileInputRef}
                onChange={handleAvatarSelect}
                className="cursor-pointer"
              />
              <p className="text-xs text-muted-foreground mt-1">
                {language === 'ar' ? 'الحد الأقصى 2 ميجابايت' : 'Max size 2MB'}
              </p>
            </div>
          </div>

          {/* Crop UI */}
          {isCropping && tempImageSrc && (
            <div className="mt-4 border rounded-lg p-4 space-y-4">
              <div className="relative h-64 w-full bg-black rounded-lg overflow-hidden">
                <Cropper
                  image={tempImageSrc}
                  crop={crop}
                  zoom={zoom}
                  aspect={1}
                  onCropChange={setCrop}
                  onCropComplete={onCropComplete}
                  onZoomChange={setZoom}
                />
              </div>
              <div className="flex items-center gap-4">
                <span className="text-sm min-w-[3rem]">{t('Zoom')}</span>
                <Slider
                  value={[zoom]}
                  min={1}
                  max={3}
                  step={0.1}
                  onValueChange={(vals) => setZoom(vals[0])}
                  className="flex-1"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsCropping(false);
                    setTempImageSrc(null);
                    setFormAvatarFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                >
                  {t('common.cancel')}
                </Button>
                <Button type="button" onClick={showCroppedImage}>
                  {language === 'ar' ? 'قص وحفظ' : 'Crop & Save'}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {!isBranchlessRole(formRole) && (formLevel === 'under_follow_up' || formLevel === 'project_responsible') && (
        <div className="border-t pt-4 mt-4 pb-4">
          <h4 className="text-sm font-medium mb-4">
            {formLevel === 'under_follow_up'
              ? (language === 'ar' ? 'حضور الميني كامب' : 'Mini Camp Attendance')
              : (language === 'ar' ? 'حضور الكامب' : 'Camp Attendance')}
          </h4>
          <div className="grid gap-4">
            {formLevel === 'under_follow_up' && (
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div className="space-y-0.5">
                  <Label htmlFor="mini-camp-attendance">{language === 'ar' ? 'حضور الميني كامب' : 'Mini Camp Attendance'}</Label>
                </div>
                <Switch
                  id="mini-camp-attendance"
                  checked={formAttendedMiniCamp}
                  onCheckedChange={setFormAttendedMiniCamp}
                />
              </div>
            )}
            {formLevel === 'project_responsible' && (
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div className="space-y-0.5">
                  <Label htmlFor="camp-attendance">{language === 'ar' ? 'حضور الكامب' : 'Camp Attendance'}</Label>
                </div>
                <Switch
                  id="camp-attendance"
                  checked={formAttendedCamp}
                  onCheckedChange={setFormAttendedCamp}
                />
              </div>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2" dir={isRTL ? "rtl" : "ltr"}>
          <Label>{language === 'ar' ? 'تاريخ الانضمام لعائلة RTC 😊' : 'Join Date to RTC Family 😊'}</Label>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="w-full justify-start text-start font-normal">
                <CalendarIcon className="ltr:mr-2 rtl:ml-2 h-4 w-4" />
                {format(new Date(formJoinDate), 'PPP', { locale: language === 'ar' ? ar : undefined })}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={new Date(formJoinDate)}
                onSelect={(date) => date && setFormJoinDate(format(date, 'yyyy-MM-dd'))}
                disabled={isFutureDate}
                initialFocus
                captionLayout="dropdown-buttons"
                fromYear={1900}
                toYear={new Date().getFullYear()}
              />
            </PopoverContent>
          </Popover>
        </div>
        <div className="space-y-2" dir={isRTL ? "rtl" : "ltr"}>
          <Label>{language === 'ar' ? 'تاريخ الميلاد' : 'Date of Birth'}</Label>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant={"outline"}
                className={cn(
                  "w-full justify-start text-start font-normal",
                  !formBirthDate && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="ltr:mr-2 rtl:ml-2 h-4 w-4" />
                {formBirthDate ? (
                  format(new Date(formBirthDate), "PPP", { locale: language === 'ar' ? ar : undefined })
                ) : (
                  <span>{language === 'ar' ? 'اختر التاريخ' : 'Pick a date'}</span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={formBirthDate ? new Date(formBirthDate) : undefined}
                onSelect={(date) => setFormBirthDate(date ? format(date, 'yyyy-MM-dd') : '')}
                initialFocus
                captionLayout="dropdown-buttons"
                fromYear={1960}
                toYear={new Date().getFullYear() + 5}
              />
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {!defaultIsAshbal && (
        <div className="flex items-center space-x-2 mt-4">
          <Switch
            id="is-ashbal"
            checked={formIsAshbal}
            onCheckedChange={setFormIsAshbal}
          />
          <Label htmlFor="is-ashbal">
            {language === 'ar' ? 'من الأشبال؟' : 'Is Ashbal?'}
          </Label>
        </div>
      )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 px-4 sm:px-6 py-4 border-t-2 border-border/50 dark:border-border/80 bg-muted/10 shrink-0 -mx-4 sm:-mx-6 -mb-4 sm:-mb-6 mt-6">
          <Button type="button" variant="outline" onClick={() => onSuccess()} className="w-full sm:w-auto h-11 px-6 text-sm font-medium">
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto h-11 px-6 text-sm font-semibold shadow-sm">
            {isSubmitting ? (language === 'ar' ? 'جاري الإضافة...' : 'Adding...') : t('common.add')}
          </Button>
        </div>
      </form>
    </div>
  );
}
