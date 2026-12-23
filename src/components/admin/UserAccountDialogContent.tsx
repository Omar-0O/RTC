import type { ReactNode } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import { ar } from 'date-fns/locale';
import { Calendar as CalendarIcon, Eye, EyeOff, Pencil, UserPlus } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { Committee } from '@/hooks/useUsers';
import type { Branch } from '@/contexts/BranchContext';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/types';
import { isFutureDate } from '@/utils/dateUtils';
import {
  canManageUserRoles,
  canModifyTargetUserRole,
  getAssignableRoles,
  getRoleLabel,
} from '@/utils/roles';
import { CENTRAL_EMAIL_TAG, isBranchlessRole, usesCentralEmailTag } from '@/utils/branchEmail';
import { BranchEmailInput } from './BranchEmailInput';

export interface UserAccountForm {
  name: string; nameAr: string; email: string; phone: string; password: string; role: UserRole; level: string;
  committeeId: string; branchId: string; attendedMiniCamp: boolean; attendedCamp: boolean; isAshbal: boolean;
  autoDismissalEnabled: boolean; joinDate: string; birthDate: string;
}

interface UserAccountDialogContentProps {
  mode: 'add' | 'edit'; isRTL: boolean; primaryRole: UserRole; canViewAllBranches: boolean; canChangePassword?: boolean; form: UserAccountForm;
  committees: Committee[]; branches: Branch[]; avatarPreview: string | null; avatarInput: ReactNode; cropPanel: ReactNode;
  submitting: boolean; showPassword: boolean; onFormChange: (patch: Partial<UserAccountForm>) => void; onShowPasswordChange: (show: boolean) => void;
  onSubmit: (event: React.FormEvent) => void; onCancel: () => void;
}

const canManageLevel = (role: UserRole) => ['admin', 'head_hr', 'supervisor', 'branch_admin'].includes(role);
const canManageAutoDismissal = (role: UserRole) => ['admin', 'head_hr', 'supervisor', 'branch_admin'].includes(role);

interface UserDatePickerProps {
  label: string;
  value: string;
  isRTL: boolean;
  onChange: (value: string) => void;
}

function UserDatePicker({ label, value, isRTL, onChange }: UserDatePickerProps) {
  const parsedValue = value ? parseISO(value) : undefined;
  const selectedDate = parsedValue && isValid(parsedValue) ? parsedValue : undefined;
  const currentYear = new Date().getFullYear();

  return (
    <div className="grid gap-2" dir={isRTL ? 'rtl' : 'ltr'}>
      <Label>{label}</Label>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className={cn('w-full justify-start text-start font-normal', !selectedDate && 'text-muted-foreground')}
          >
            <CalendarIcon className="ltr:mr-2 rtl:ml-2 h-4 w-4" />
            {selectedDate
              ? format(selectedDate, 'PPP', { locale: isRTL ? ar : undefined })
              : isRTL ? 'اختر التاريخ' : 'Pick a date'}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={(date) => onChange(date ? format(date, 'yyyy-MM-dd') : '')}
            disabled={isFutureDate}
            initialFocus
            captionLayout="dropdown-buttons"
            fromYear={1900}
            toYear={currentYear}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function UserAccountDialogContent({ mode, isRTL, primaryRole, canViewAllBranches, canChangePassword = true, form, committees, branches, avatarPreview, avatarInput, cropPanel, submitting, showPassword, onFormChange, onShowPasswordChange, onSubmit, onCancel }: UserAccountDialogContentProps) {
  const add = mode === 'add';
  const label = (ar: string, en: string) => isRTL ? ar : en;
  const isCentralNoBranch = isBranchlessRole(form.role);
  const usesCentralTag = usesCentralEmailTag(form.role);
  const assignableRoles = getAssignableRoles(primaryRole);
  const roleSelectOptions = assignableRoles.includes(form.role)
    ? assignableRoles
    : [form.role, ...assignableRoles];
  const isRoleEditable = add
    ? canManageUserRoles(primaryRole)
    : canModifyTargetUserRole(primaryRole, form.role);
  const selectedBranch = branches.find((b) => b.id === form.branchId)
    ?? branches.find((b) => b.is_default)
    ?? branches[0];
  const resolvedEmailTag = usesCentralTag ? CENTRAL_EMAIL_TAG : selectedBranch?.email_tag;
  const branchCommittees = selectedBranch?.id
    ? committees.filter((committee) => !committee.branch_id || committee.branch_id === selectedBranch.id)
    : committees;

  const handleRoleChange = (nextRole: UserRole) => {
    if (isBranchlessRole(nextRole)) {
      onFormChange({
        role: nextRole,
        branchId: '',
        committeeId: '',
        level: 'responsible',
        isAshbal: false,
        attendedMiniCamp: false,
        attendedCamp: false,
        autoDismissalEnabled: false,
      });
      return;
    }
    onFormChange({
      role: nextRole,
      ...(nextRole === 'branch_admin' ? { autoDismissalEnabled: false } : {}),
      ...(isBranchlessRole(form.role) && !form.branchId && selectedBranch?.id
        ? { branchId: selectedBranch.id }
        : {}),
    });
  };

  return (
    <DialogContent
      className="w-[95vw] max-w-[95vw] sm:max-w-2xl lg:max-w-3xl max-h-[90vh] overflow-hidden flex flex-col p-0 rounded-2xl sm:rounded-3xl border border-border/40 shadow-2xl"
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      <DialogHeader className="px-4 sm:px-6 py-5 border-b-2 border-border/50 shrink-0 bg-muted/30 flex flex-col items-center text-center">
        <DialogTitle className="text-xl sm:text-2xl font-bold flex items-center justify-center gap-2">
          {add ? <UserPlus className="h-5 w-5 sm:h-6 sm:w-6 text-primary" /> : <Pencil className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />}
          {add ? label('إضافة مستخدم', 'Add User') : label('تعديل المستخدم', 'Edit User')}
        </DialogTitle>
        <DialogDescription>
          {form.role === 'admin'
            ? label('حساب أدمن عام مركزي لإدارة جميع الفروع والنظام', 'Central Global Admin account across all branches')
            : form.role === 'executive'
              ? label('حساب مركزي للمدير الفني لمتابعة وتصدير بيانات كل الفروع (عرض فقط)', 'Central Technical Director account across all branches (read-only)')
              : add
                ? label('أدخل تفاصيل الحساب لإنشاء مستخدم جديد', 'Enter account details to create a new account')
                : label('تعديل بيانات الحساب للمستخدم', 'Update account information')}
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={onSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        <div className="grid gap-4 py-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label>{label('الاسم بالإنجليزي', 'Full Name (English)')} *</Label>
              <Input value={form.name} onChange={(event) => onFormChange({ name: event.target.value })} required />
            </div>
            <div className="grid gap-2">
              <Label>{label('الاسم بالعربي', 'Full Name (Arabic)')}{add && ' *'}</Label>
              <Input value={form.nameAr} onChange={(event) => onFormChange({ nameAr: event.target.value })} required={add} dir="rtl" />
            </div>
          </div>

          <div className={cn('grid grid-cols-1 gap-4', !isCentralNoBranch && 'sm:grid-cols-2')}>
            <div className="grid gap-2">
              <Label>{label('الدور', 'Role')}</Label>
              <Select value={form.role} onValueChange={(role) => handleRoleChange(role as UserRole)} disabled={!isRoleEditable}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {roleSelectOptions.map((role) => (
                    <SelectItem key={role} value={role}>{getRoleLabel(role, isRTL)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {!isCentralNoBranch && (
              <div className="grid gap-2">
                <Label>{label('الدرجة', 'Level')}</Label>
                <Select value={form.level} onValueChange={(level) => onFormChange({ level })} disabled={!canManageLevel(primaryRole)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="under_follow_up">{label('تحت المتابعة', 'Under Follow Up')}</SelectItem>
                    <SelectItem value="project_responsible">{label('مشروع مسئول', 'Project Responsible')}</SelectItem>
                    <SelectItem value="responsible">{label('مسؤول', 'Responsible')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {isCentralNoBranch && (
            <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 px-4 py-3 text-xs sm:text-sm text-indigo-950 dark:text-indigo-200 leading-relaxed">
              {form.role === 'admin'
                ? label(
                    `حساب الأدمن العام مركزي لكل الفروع بنطاق @${CENTRAL_EMAIL_TAG} — غير مرتبط بفرع أو لجنة، ولا تنطبق عليه الدرجة التطوعية أو حضور الكامب أو الرفد.`,
                    `Global Admin is a central cross-branch account (@${CENTRAL_EMAIL_TAG}) — no branch, committee, volunteer level, camp attendance, or dismissal applies.`,
                  )
                : label(
                    `حساب المدير الفني مركزي لكل الفروع بنطاق @${CENTRAL_EMAIL_TAG} — غير مرتبط بفرع أو لجنة، ولا تنطبق عليه الدرجة التطوعية أو حضور الكامب أو الرفد.`,
                    `Technical Director is a central cross-branch account (@${CENTRAL_EMAIL_TAG}) — no branch, committee, volunteer level, camp attendance, or dismissal applies.`,
                  )}
            </div>
          )}

          {form.role === 'branch_admin' && (
            <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 px-4 py-3 text-xs sm:text-sm text-blue-950 dark:text-blue-200 leading-relaxed">
              {label(
                `حساب أدمن الفرع يستخدم الوسم @${CENTRAL_EMAIL_TAG} مع ربطه بالفرع المختار بالأسفل.`,
                `Branch Admin uses the @${CENTRAL_EMAIL_TAG} email tag while remaining scoped to the selected branch below.`,
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label>{label('البريد الإلكتروني', 'Email')} *</Label>
              {add ? (
                <BranchEmailInput
                  value={form.email}
                  emailTag={resolvedEmailTag}
                  isRTL={isRTL}
                  onChange={(email) => onFormChange({ email })}
                  required
                />
              ) : (
                <Input type="email" value={form.email} onChange={(event) => onFormChange({ email: event.target.value })} required dir="ltr" />
              )}
            </div>
            <div className="grid gap-2">
              <Label>{label('رقم الهاتف', 'Phone Number')}</Label>
              <Input type="tel" value={form.phone} onChange={(event) => onFormChange({ phone: event.target.value })} dir="ltr" />
            </div>
          </div>

          {add ? (
            <div className="grid gap-2">
              <Label>{label('كلمة المرور', 'Password')} *</Label>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={(event) => onFormChange({ password: event.target.value })}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  className="ltr:pr-10 rtl:pl-10"
                />
                <button
                  type="button"
                  onClick={() => onShowPasswordChange(!showPassword)}
                  className="absolute top-1/2 -translate-y-1/2 ltr:right-3 rtl:left-3 text-muted-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          ) : canChangePassword ? (
            <div className="grid gap-2 rounded-lg border p-3 bg-muted/20">
              <div className="flex items-center justify-between">
                <Label>{label('تغيير كلمة المرور؟', 'Change Password?')}</Label>
                <Switch checked={Boolean(form.password)} onCheckedChange={(checked) => onFormChange({ password: checked ? ' ' : '' })} />
              </div>
              {form.password !== '' && (
                <div className="grid gap-2 mt-2 pt-2 border-t">
                  <Label>{label('كلمة المرور الجديدة', 'New Password')} *</Label>
                  <div className="relative">
                    <Input
                      type={showPassword ? 'text' : 'password'}
                      value={form.password.trim()}
                      onChange={(event) => onFormChange({ password: event.target.value })}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      className="ltr:pr-10 rtl:pl-10"
                    />
                    <button
                      type="button"
                      onClick={() => onShowPasswordChange(!showPassword)}
                      className="absolute top-1/2 -translate-y-1/2 ltr:right-3 rtl:left-3 text-muted-foreground"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {!isCentralNoBranch && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label>{label('الفرع', 'Branch')}</Label>
                  <Select value={form.branchId || 'none'} onValueChange={(branchId) => onFormChange({ branchId: branchId === 'none' ? '' : branchId })} disabled={!canViewAllBranches}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {branches.map((branch) => (
                        <SelectItem key={branch.id} value={branch.id}>{isRTL ? branch.name_ar : branch.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-2">
                  <Label>{label('اللجنة', 'Committee')}</Label>
                  <Select value={form.committeeId || 'none'} onValueChange={(committeeId) => onFormChange({ committeeId: committeeId === 'none' ? '' : committeeId })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{label('بدون لجنة', 'No Committee')}</SelectItem>
                      {branchCommittees.map((committee) => (
                        <SelectItem key={committee.id} value={committee.id}>{isRTL ? committee.name_ar : committee.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </>
          )}

          <div className="grid gap-2">
            <Label>{label('الصورة الشخصية', 'Profile Picture')}</Label>
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16">
                <AvatarImage src={avatarPreview || undefined} />
                <AvatarFallback>{form.name.charAt(0).toUpperCase() || 'U'}</AvatarFallback>
              </Avatar>
              <div className="flex-1">
                {avatarInput}
                <p className="text-xs text-muted-foreground mt-1">{label('الحد الأقصى 5 ميجابايت', 'Max size 5MB')}</p>
              </div>
            </div>
            {cropPanel}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <UserDatePicker label={label('تاريخ الانضمام', 'Join Date')} value={form.joinDate} isRTL={isRTL} onChange={(joinDate) => onFormChange({ joinDate })} />
            <UserDatePicker label={label('تاريخ الميلاد', 'Date of Birth')} value={form.birthDate} isRTL={isRTL} onChange={(birthDate) => onFormChange({ birthDate })} />
          </div>

          {!isCentralNoBranch && (
            <>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <Label>{label('من الأشبال؟', 'Is Ashbal?')}</Label>
                <Switch checked={form.isAshbal} onCheckedChange={(isAshbal) => onFormChange({ isAshbal })} />
              </div>

              {canManageAutoDismissal(primaryRole) && (
                <div className="flex items-center justify-between gap-4 rounded-lg border p-3 bg-amber-500/5 border-amber-500/20">
                  <div className="space-y-0.5">
                    <Label>{label('الرفد التلقائي أول كل شهر', 'Monthly Automatic Dismissal')}</Label>
                    <p className="text-xs text-muted-foreground">
                      {label(
                        'رفد المتطوع تلقائياً إذا لم يحقق تارجت المشاركات أو عليه غرامة غير مدفوعة (يمكنك إلغاؤه لاستثناء المتطوع)',
                        'Automatically dismiss volunteer at month start if target is missed or fine is unpaid',
                      )}
                    </p>
                  </div>
                  <Switch checked={form.autoDismissalEnabled} onCheckedChange={(autoDismissalEnabled) => onFormChange({ autoDismissalEnabled })} />
                </div>
              )}

              {form.level === 'under_follow_up' && (
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <Label>{label('حضور الميني كامب', 'Mini Camp Attendance')}</Label>
                  <Switch checked={form.attendedMiniCamp} onCheckedChange={(attendedMiniCamp) => onFormChange({ attendedMiniCamp })} />
                </div>
              )}

              {form.level === 'project_responsible' && (
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <Label>{label('حضور الكامب', 'Camp Attendance')}</Label>
                  <Switch checked={form.attendedCamp} onCheckedChange={(attendedCamp) => onFormChange({ attendedCamp })} />
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 px-4 sm:px-6 py-4 border-t-2 border-border/50 bg-muted/10 shrink-0">
          <Button type="button" variant="outline" onClick={onCancel}>{label('إلغاء', 'Cancel')}</Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? label('جاري الحفظ...', 'Saving...') : add ? label('إضافة', 'Add') : label('حفظ', 'Save')}
          </Button>
        </div>
      </form>
    </DialogContent>
  );
}
