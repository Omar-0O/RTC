import { useState, useEffect, useCallback } from 'react';
import { Building2, Plus, Pencil, Trash2, Loader2, Sparkles, Copy, Check, ShieldCheck, UserPlus, KeyRound, Eye, EyeOff } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { useLanguage } from '@/contexts/LanguageContext';
import { useBranch } from '@/contexts/BranchContext';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { isValidEmailTag, suggestEmailTag } from '@/utils/branchEmail';

type BranchRow = Database['public']['Tables']['branches']['Row'];
type BranchInsert = Database['public']['Tables']['branches']['Insert'];
type BranchUpdate = Database['public']['Tables']['branches']['Update'];
type BranchSummary = Pick<
  BranchRow,
  'id' | 'name' | 'name_ar' | 'code' | 'email_tag' | 'is_default' | 'is_active' | 'auto_dismissal_enabled' | 'created_at' | 'updated_at'
>;
type ProfileBranchRef = Pick<Database['public']['Tables']['profiles']['Row'], 'branch_id'>;
type ProvisionBranchResult = {
  skipped?: boolean;
  committees_added?: number;
  activity_types_added?: number;
  links_added?: number;
  fine_types_added?: number;
  badges_added?: number;
};

type CreateBranchAdminResponse = {
  success?: boolean;
  error?: string;
  results?: Array<{
    branchId: string;
    branchName: string;
    email: string;
    created: boolean;
    error?: string;
  }>;
};

interface BranchAdminRef {
  id: string;
  email: string;
}

interface BranchStats extends BranchSummary {
  volunteer_count: number;
  committee_count: number;
  activity_type_count: number;
  admin_emails: string[];
  admins: BranchAdminRef[];
}

const getErrorMessage = (error: unknown, fallback: string): string => {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return fallback;
};

export default function BranchManagement() {
  const { language, isRTL } = useLanguage();
  const { refreshBranches, canViewAllBranches } = useBranch();

  const [branchStats, setBranchStats] = useState<BranchStats[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Dialog states
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState<BranchStats | null>(null);

  // Form states
  const [formName, setFormName] = useState('');
  const [formNameAr, setFormNameAr] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formEmailTag, setFormEmailTag] = useState('');
  const [emailTagTouched, setEmailTagTouched] = useState(false);
  const [formAutoProvision, setFormAutoProvision] = useState(true);
  const [formIsActive, setFormIsActive] = useState(true);
  const [formAutoDismissal, setFormAutoDismissal] = useState(false);
  const [provisioningBranchId, setProvisioningBranchId] = useState<string | null>(null);
  const [creatingAdminBranchId, setCreatingAdminBranchId] = useState<string | null>(null);
  const [copiedBranchId, setCopiedBranchId] = useState<string | null>(null);

  // Branch admin password reset dialog states
  const [isResetPwDialogOpen, setIsResetPwDialogOpen] = useState(false);
  const [resetPwTarget, setResetPwTarget] = useState<{ branchName: string; admin: BranchAdminRef } | null>(null);
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [forceChangeNextLogin, setForceChangeNextLogin] = useState(false);
  const [showNewAdminPw, setShowNewAdminPw] = useState(false);
  const [isResettingPw, setIsResettingPw] = useState(false);

  const ar = (ar: string, en: string) => language === 'ar' ? ar : en;

  const fetchBranchStats = useCallback(async () => {
    setIsLoading(true);
    try {
      const [branchResult, profileResult, committeeResult, activityTypeResult, branchAdminRolesResult] = await Promise.all([
        supabase
          .from('branches')
          .select('id, name, name_ar, code, email_tag, is_default, is_active, auto_dismissal_enabled, created_at, updated_at')
          .order('created_at', { ascending: true }),
        supabase
          .from('profiles')
          .select('id, email, branch_id, is_active')
          .not('branch_id', 'is', null),
        supabase
          .from('committees')
          .select('branch_id')
          .not('branch_id', 'is', null),
        supabase
          .from('activity_types')
          .select('branch_id')
          .not('branch_id', 'is', null),
        supabase
          .from('user_roles')
          .select('user_id')
          .eq('role', 'branch_admin'),
      ]);

      if (branchResult.error) throw branchResult.error;
      if (profileResult.error) throw profileResult.error;
      if (committeeResult.error) throw committeeResult.error;
      if (activityTypeResult.error) throw activityTypeResult.error;
      if (branchAdminRolesResult.error) throw branchAdminRolesResult.error;

      const countByBranch = (rows: ProfileBranchRef[] | null | undefined) => {
        const map = new Map<string, number>();
        (rows || []).forEach((row) => {
          if (row.branch_id) {
            map.set(row.branch_id, (map.get(row.branch_id) || 0) + 1);
          }
        });
        return map;
      };

      const allProfiles = (profileResult.data || []) as Array<{
        id: string;
        email: string;
        branch_id: string | null;
        is_active: boolean | null;
      }>;
      const activeProfiles = allProfiles.filter((p) => p.is_active !== false);
      const branchAdminIds = new Set(
        (branchAdminRolesResult.data || []).map((r: { user_id: string }) => r.user_id)
      );
      const adminsByBranch = new Map<string, BranchAdminRef[]>();
      allProfiles.forEach((p) => {
        if (p.branch_id && branchAdminIds.has(p.id) && p.email) {
          const list = adminsByBranch.get(p.branch_id) || [];
          list.push({ id: p.id, email: p.email });
          adminsByBranch.set(p.branch_id, list);
        }
      });

      const volunteerMap = countByBranch(activeProfiles);
      const committeeMap = countByBranch(committeeResult.data as ProfileBranchRef[]);
      const activityTypeMap = countByBranch(activityTypeResult.data as ProfileBranchRef[]);

      const stats: BranchStats[] = ((branchResult.data || []) as BranchSummary[]).map(b => {
        const admins = adminsByBranch.get(b.id) ?? [];
        return {
          ...b,
          volunteer_count: volunteerMap.get(b.id) ?? 0,
          committee_count: committeeMap.get(b.id) ?? 0,
          activity_type_count: activityTypeMap.get(b.id) ?? 0,
          admin_emails: admins.map((a) => a.email),
          admins,
        };
      });

      setBranchStats(stats);
    } catch (err) {
      console.error(err);
      toast.error(language === 'ar' ? 'فشل في تحميل الفروع' : 'Failed to load branches');
    } finally {
      setIsLoading(false);
    }
  }, [language]);

  useEffect(() => {
    fetchBranchStats();
  }, [fetchBranchStats]);

  const resetForm = () => {
    setFormName('');
    setFormNameAr('');
    setFormCode('');
    setFormEmailTag('');
    setEmailTagTouched(false);
    setFormAutoProvision(true);
    setFormIsActive(true);
    setFormAutoDismissal(false);
  };

  const openResetPwDialog = (branch: BranchStats) => {
    const admin = branch.admins[0];
    if (!admin) return;
    setResetPwTarget({
      branchName: language === 'ar' ? branch.name_ar : branch.name,
      admin,
    });
    setNewAdminPassword('');
    setConfirmAdminPassword('');
    setForceChangeNextLogin(false);
    setShowNewAdminPw(false);
    setIsResetPwDialogOpen(true);
  };

  const handleResetBranchAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPwTarget) return;

    const trimmed = newAdminPassword.trim();
    if (trimmed.length < 6) {
      toast.error(ar('كلمة المرور لازم تكون 6 أحرف على الأقل', 'Password must be at least 6 characters'));
      return;
    }
    if (trimmed !== confirmAdminPassword.trim()) {
      toast.error(ar('كلمتا المرور غير متطابقتين', 'Passwords do not match'));
      return;
    }

    setIsResettingPw(true);
    try {
      const { data, error } = await supabase.rpc('update_user_password', {
        target_user_id: resetPwTarget.admin.id,
        new_password: trimmed,
      });
      if (error) throw error;
      const result = data as { success?: boolean; error?: string } | null;
      if (result?.error) throw new Error(result.error);

      const { error: profileError } = await supabase
        .from('profiles')
        .update({ must_change_password: forceChangeNextLogin })
        .eq('id', resetPwTarget.admin.id);
      if (profileError) throw profileError;

      toast.success(ar(
        `تم تغيير باسورد أدمن الفرع (${resetPwTarget.admin.email}) بنجاح`,
        `Password updated for branch admin (${resetPwTarget.admin.email})`
      ));
      setIsResetPwDialogOpen(false);
      setResetPwTarget(null);
      setNewAdminPassword('');
      setConfirmAdminPassword('');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, ar('فشل في تغيير كلمة المرور', 'Failed to update password')));
    } finally {
      setIsResettingPw(false);
    }
  };

  const handleCreateBranchAdmin = async (branchId: string, silentIfExists = false) => {
    setCreatingAdminBranchId(branchId);
    try {
      const { data, error } = await supabase.functions.invoke<CreateBranchAdminResponse>('create-branch-admin', {
        body: { branchId },
      });
      if (error) throw error;
      const result = data?.results?.[0];
      if (!data?.success || result?.error) {
        throw new Error(result?.error || data?.error || 'Failed to create branch admin');
      }
      if (result?.created) {
        toast.success(
          ar(
            `تم إنشاء أدمن الفرع: ${result.email} (الباسورد الموحد — يُغيّر عند أول دخول)`,
            `Branch admin created: ${result.email} (unified password — must change on first login)`
          ),
          { duration: 8000 }
        );
      } else if (!silentIfExists) {
        toast.info(ar('الفرع لديه أدمن بالفعل', 'Branch already has an admin'));
      }
      await fetchBranchStats();
      return true;
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, ar('فشل في إنشاء أدمن الفرع تلقائياً', 'Failed to create branch admin')));
      return false;
    } finally {
      setCreatingAdminBranchId(null);
    }
  };

  const handleProvisionBranch = async (branchId: string, silentIfEmpty = false) => {
    setProvisioningBranchId(branchId);
    try {
      const { data, error } = await supabase.rpc('provision_branch_defaults', {
        p_target_branch_id: branchId,
      });
      if (error) throw error;

      const result = (data || {}) as ProvisionBranchResult;
      const totalAdded =
        (result.committees_added || 0) +
        (result.activity_types_added || 0) +
        (result.fine_types_added || 0) +
        (result.badges_added || 0);

      if (totalAdded > 0) {
        toast.success(ar(
          `تم تهيئة الفرع: ${result.committees_added || 0} لجنة، ${result.activity_types_added || 0} نوع مشاركة، ${result.fine_types_added || 0} غرامة، ${result.badges_added || 0} شارة`,
          `Branch provisioned: ${result.committees_added || 0} committees, ${result.activity_types_added || 0} activities, ${result.fine_types_added || 0} fine types, ${result.badges_added || 0} badges`
        ));
      } else if (!silentIfEmpty) {
        toast.info(ar('الفرع مهيّأ بالكامل بالفعل', 'Branch already has all default records'));
      }
      await fetchBranchStats();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, ar('فشل في تهيئة بيانات الفرع', 'Failed to provision branch defaults')));
    } finally {
      setProvisioningBranchId(null);
    }
  };

  const handleCopyKioskLink = async (branch: BranchStats) => {
    if (!branch.code) return;
    const url = `${window.location.origin}/field-logging?branch=${encodeURIComponent(branch.code.toLowerCase())}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedBranchId(branch.id);
      toast.success(ar('تم نسخ رابط تسجيل الحضور للفرع', 'Copied branch kiosk link'));
      setTimeout(() => setCopiedBranchId((prev) => (prev === branch.id ? null : prev)), 2000);
    } catch {
      toast.error(ar('تعذر نسخ الرابط', 'Failed to copy link'));
    }
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = formCode.trim().toLowerCase();
    const cleanTag = formEmailTag.trim().toLowerCase().replace(/^@/, '');

    if (!formName.trim() || !formNameAr.trim() || !cleanCode || !cleanTag) {
      toast.error(ar('يرجى ملء جميع الحقول المطلوبة (الاسم والكود ووسم الإيميل)', 'Please fill in all required fields (name, code, and email tag)'));
      return;
    }

    if (!isValidEmailTag(cleanTag)) {
      toast.error(ar('وسم الإيميل غير صالح — مثال: mohandseen.org', 'Invalid email tag — e.g. mohandseen.org'));
      return;
    }

    setIsSubmitting(true);
    try {
      const newBranch: BranchInsert = {
        name: formName.trim(),
        name_ar: formNameAr.trim(),
        code: cleanCode,
        email_tag: cleanTag,
        is_default: false,
        is_active: true,
        auto_dismissal_enabled: false,
      };
      const { data, error } = await supabase
        .from('branches')
        .insert(newBranch)
        .select('id')
        .single();

      if (error) throw error;
      if (!data) throw new Error('Branch was not created');

      if (formAutoProvision) {
        await handleProvisionBranch(data.id, true);
      }

      toast.success(ar('تم إضافة الفرع بنجاح', 'Branch added successfully'));
      await handleCreateBranchAdmin(data.id, true);

      setIsAddDialogOpen(false);
      resetForm();
      await refreshBranches();
      await fetchBranchStats();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, ar('فشل في إضافة الفرع', 'Failed to add branch')));
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEditDialog = (branch: BranchStats) => {
    setSelectedBranch(branch);
    setFormName(branch.name);
    setFormNameAr(branch.name_ar);
    setFormCode(branch.code || '');
    setFormEmailTag(branch.email_tag || '');
    setEmailTagTouched(true);
    setFormIsActive(branch.is_active ?? true);
    setFormAutoDismissal(branch.auto_dismissal_enabled ?? false);
    setIsEditDialogOpen(true);
  };

  const handleEditBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBranch) return;
    const cleanCode = formCode.trim().toLowerCase();
    const cleanTag = formEmailTag.trim().toLowerCase().replace(/^@/, '');

    if (!formName.trim() || !formNameAr.trim() || !cleanCode || !cleanTag) {
      toast.error(ar('يرجى ملء جميع الحقول المطلوبة', 'Please fill in all required fields'));
      return;
    }

    if (!isValidEmailTag(cleanTag)) {
      toast.error(ar('وسم الإيميل غير صالح — مثال: mohandseen.org', 'Invalid email tag — e.g. mohandseen.org'));
      return;
    }

    setIsSubmitting(true);
    try {
      const branchUpdates: BranchUpdate = {
        name: formName.trim(),
        name_ar: formNameAr.trim(),
        code: cleanCode,
        email_tag: cleanTag,
        is_active: formIsActive,
        auto_dismissal_enabled: formAutoDismissal,
      };
      const { data, error } = await supabase
        .from('branches')
        .update(branchUpdates)
        .eq('id', selectedBranch.id)
        .select('id')
        .single();

      if (error) throw error;
      if (!data) throw new Error('Branch was not updated');

      toast.success(ar('تم تحديث الفرع بنجاح', 'Branch updated successfully'));
      setIsEditDialogOpen(false);
      setSelectedBranch(null);
      resetForm();
      await refreshBranches();
      await fetchBranchStats();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, ar('فشل في تحديث الفرع', 'Failed to update branch')));
    } finally {
      setIsSubmitting(false);
    }
  };

  const openDeleteDialog = (branch: BranchStats) => {
    setSelectedBranch(branch);
    setIsDeleteDialogOpen(true);
  };

  const handleDeleteBranch = async () => {
    if (!selectedBranch) return;
    if (selectedBranch.is_default) {
      toast.error(ar('لا يمكن حذف الفرع الافتراضي', 'The default branch cannot be deleted'));
      return;
    }
    if (selectedBranch.volunteer_count > 0) {
      toast.error(ar(
        'انقل المتطوعين إلى فرع آخر قبل حذف هذا الفرع',
        'Move this branch\'s volunteers before deleting it'
      ));
      return;
    }

    setIsSubmitting(true);
    try {
      const { data, error } = await supabase
        .from('branches')
        .delete()
        .eq('id', selectedBranch.id)
        .select('id');

      if (error) throw error;
      if (!data?.length) throw new Error('Branch was not deleted');

      toast.success(ar('تم حذف الفرع بنجاح', 'Branch deleted successfully'));
      setIsDeleteDialogOpen(false);
      setSelectedBranch(null);
      await refreshBranches();
      await fetchBranchStats();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, ar('فشل في حذف الفرع', 'Failed to delete branch')));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Building2 className="h-6 w-6 text-primary" />
            {ar('إدارة الفروع', 'Branch Management')}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {ar('أضف وعدّل فروع الجمعية وتتبع أعداد المتطوعين في كل فرع', 'Add and manage organization branches and track volunteer counts')}
          </p>
        </div>
        <Button onClick={() => { resetForm(); setIsAddDialogOpen(true); }} className="shrink-0">
          <Plus className={cn('h-4 w-4', isRTL ? 'ml-2' : 'mr-2')} />
          {ar('إضافة فرع جديد', 'Add New Branch')}
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-3xl font-bold text-primary">{branchStats.length}</p>
              <p className="text-sm text-muted-foreground mt-1">{ar('إجمالي الفروع', 'Total Branches')}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-3xl font-bold text-green-600">
                {branchStats.reduce((sum, b) => sum + b.volunteer_count, 0)}
              </p>
              <p className="text-sm text-muted-foreground mt-1">{ar('إجمالي المتطوعين', 'Total Volunteers')}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Branches Grid */}
      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : branchStats.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center">
            <Building2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-muted-foreground">
              {ar('لا توجد فروع بعد. أضف أول فرع!', 'No branches yet. Add your first branch!')}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {branchStats.map(branch => (
            <Card key={branch.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-2">
                <div className="flex items-start gap-3">
                  <div className="rounded-full bg-primary/10 p-2 shrink-0">
                    <Building2 className="h-5 w-5 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <CardTitle className="text-lg leading-tight">
                      {language === 'ar' ? branch.name_ar : branch.name}
                    </CardTitle>
                    <CardDescription className="text-xs mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{branch.code ? `${ar('كود:', 'Code:')} ${branch.code}` : ar('لا يوجد كود', 'No code set')}</span>
                      {branch.email_tag && (
                        <span className="font-mono text-primary" dir="ltr">@{branch.email_tag}</span>
                      )}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-3 gap-2 mb-3 text-center">
                  <div className="rounded-md bg-muted/50 py-2 px-1">
                    <p className="text-lg font-bold">{branch.volunteer_count}</p>
                    <p className="text-[11px] text-muted-foreground">{ar('متطوع', 'volunteers')}</p>
                  </div>
                  <div className="rounded-md bg-muted/50 py-2 px-1">
                    <p className="text-lg font-bold">{branch.committee_count}</p>
                    <p className="text-[11px] text-muted-foreground">{ar('لجنة', 'committees')}</p>
                  </div>
                  <div className="rounded-md bg-muted/50 py-2 px-1">
                    <p className="text-lg font-bold">{branch.activity_type_count}</p>
                    <p className="text-[11px] text-muted-foreground">{ar('نشاط', 'activities')}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 mb-3 text-[11px]">
                  <span className={cn(
                    'rounded-full px-2 py-0.5 font-medium',
                    branch.is_active ? 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300' : 'bg-muted text-muted-foreground'
                  )}>
                    {branch.is_active ? ar('نشط', 'Active') : ar('موقوف', 'Inactive')}
                  </span>
                  <span className={cn(
                    'rounded-full px-2 py-0.5 font-medium',
                    branch.auto_dismissal_enabled ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' : 'bg-muted text-muted-foreground'
                  )}>
                    {branch.auto_dismissal_enabled ? ar('فصل تلقائي: مفعّل', 'Auto-dismiss: ON') : ar('فصل تلقائي: موقوف', 'Auto-dismiss: OFF')}
                  </span>
                  {branch.admin_emails.length > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300">
                      <ShieldCheck className="h-3 w-3 shrink-0" />
                      <span>{ar('أدمن الفرع:', 'Admin:')}</span>
                      <span className="font-mono" dir="ltr">{branch.admin_emails[0]}</span>
                    </span>
                  ) : (
                    <span className="rounded-full px-2 py-0.5 font-medium bg-destructive/10 text-destructive">
                      {ar('بدون أدمن فرع', 'No branch admin')}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => openEditDialog(branch)}
                  >
                    <Pencil className={cn('h-3.5 w-3.5', isRTL ? 'ml-1.5' : 'mr-1.5')} />
                    {ar('تعديل', 'Edit')}
                  </Button>
                  {canViewAllBranches && branch.admins.length > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openResetPwDialog(branch)}
                      title={ar('تغيير باسورد أدمن الفرع', 'Change branch admin password')}
                    >
                      <KeyRound className={cn('h-3.5 w-3.5', isRTL ? 'ml-1' : 'mr-1')} />
                      {ar('تغيير الباسورد', 'Password')}
                    </Button>
                  )}
                  {branch.admin_emails.length === 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCreateBranchAdmin(branch.id)}
                      disabled={creatingAdminBranchId === branch.id}
                      title={ar('إنشاء حساب أدمن لهذا الفرع', 'Create branch admin account')}
                    >
                      {creatingAdminBranchId === branch.id
                        ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        : <UserPlus className={cn('h-3.5 w-3.5', isRTL ? 'ml-1' : 'mr-1')} />}
                      {ar('إنشاء أدمن الفرع', 'Create Admin')}
                    </Button>
                  )}
                  {!branch.is_default && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleProvisionBranch(branch.id)}
                      disabled={provisioningBranchId === branch.id}
                      title={ar('نسخ اللجان والأنشطة والغرامات والشارات القياسية للفرع', 'Provision default committees, activities, fines, and badges')}
                    >
                      {provisioningBranchId === branch.id
                        ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        : <Sparkles className={cn('h-3.5 w-3.5', isRTL ? 'ml-1' : 'mr-1')} />}
                      {ar('تهيئة البيانات', 'Provision')}
                    </Button>
                  )}
                  {branch.code && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopyKioskLink(branch)}
                      title={ar('نسخ رابط تسجيل الحضور (Kiosk)', 'Copy Kiosk link')}
                    >
                      {copiedBranchId === branch.id
                        ? <Check className="h-3.5 w-3.5 text-green-600" />
                        : <Copy className="h-3.5 w-3.5" />}
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive hover:bg-destructive/10"
                    onClick={() => openDeleteDialog(branch)}
                    disabled={branch.is_default || branch.volunteer_count > 0}
                    title={branch.is_default
                      ? ar('لا يمكن حذف الفرع الافتراضي', 'The default branch cannot be deleted')
                      : branch.volunteer_count > 0
                        ? ar('انقل المتطوعين أولاً', 'Move volunteers first')
                        : ar('حذف الفرع', 'Delete branch')}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add Branch Dialog */}
      <Dialog open={isAddDialogOpen} onOpenChange={(open) => { setIsAddDialogOpen(open); if (!open) resetForm(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{ar('إضافة فرع جديد', 'Add New Branch')}</DialogTitle>
            <DialogDescription>
              {ar('أدخل بيانات الفرع الجديد', 'Enter the details for the new branch')}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddBranch}>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label>{ar('اسم الفرع (إنجليزي)', 'Branch Name (English)')} *</Label>
                <Input
                  value={formName}
                  onChange={e => {
                    const nextName = e.target.value;
                    setFormName(nextName);
                    if (!emailTagTouched) {
                      setFormEmailTag(suggestEmailTag(nextName));
                    }
                  }}
                  placeholder="Mohandeseen"
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label>{ar('اسم الفرع (عربي)', 'Branch Name (Arabic)')} *</Label>
                <Input
                  value={formNameAr}
                  onChange={e => setFormNameAr(e.target.value)}
                  placeholder="المهندسين"
                  dir="rtl"
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label>{ar('كود الفرع', 'Branch Code')} *</Label>
                  <Input
                    value={formCode}
                    onChange={e => setFormCode(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                    placeholder="e.g. ma"
                    dir="ltr"
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    {ar('يستخدم في إيميل أدمن الفرع ورابط الـ Kiosk', 'Used for branch admin email & kiosk URL')}
                  </p>
                </div>
                <div className="grid gap-2">
                  <Label>{ar('وسم الإيميل (بعد @)', 'Email Tag (after @)')} *</Label>
                  <div className="flex items-stretch rounded-md border border-input bg-background overflow-hidden" dir="ltr">
                    <span className="inline-flex items-center px-2.5 text-sm font-mono text-muted-foreground bg-muted/60 border-r border-input">@</span>
                    <Input
                      value={formEmailTag}
                      onChange={e => {
                        setEmailTagTouched(true);
                        setFormEmailTag(e.target.value.toLowerCase().replace(/^@/, '').replace(/\s+/g, ''));
                      }}
                      placeholder="mohandseen.org"
                      className="border-0 rounded-none focus-visible:ring-0 focus-visible:ring-offset-0"
                      required
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formCode && formEmailTag
                      ? ar(`إيميل أدمن الفرع التلقائي: ${formCode}@${formEmailTag}`, `Auto admin email: ${formCode}@${formEmailTag}`)
                      : ar('يتضاف تلقائياً لكل مستخدم جديد في الفرع', 'Appended automatically to every new user in this branch')}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div className="space-y-0.5">
                  <Label htmlFor="auto-provision-branch">
                    {ar('نسخ اللجان والإعدادات القياسية تلقائياً', 'Auto-provision standard defaults')}
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {ar('ينسخ اللجان وأنواع المشاركات والغرامات والشارات من الفرع الافتراضي', 'Copies committees, activities, fine types, and badges from default branch')}
                  </p>
                </div>
                <Switch
                  id="auto-provision-branch"
                  checked={formAutoProvision}
                  onCheckedChange={setFormAutoProvision}
                />
              </div>
            </div>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button type="button" variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                {ar('إلغاء', 'Cancel')}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : ar('إضافة', 'Add')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Branch Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={(open) => { setIsEditDialogOpen(open); if (!open) { setSelectedBranch(null); resetForm(); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{ar('تعديل الفرع', 'Edit Branch')}</DialogTitle>
            <DialogDescription>
              {ar('تعديل بيانات الفرع', 'Update branch details')}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditBranch}>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label>{ar('اسم الفرع (إنجليزي)', 'Branch Name (English)')} *</Label>
                <Input
                  value={formName}
                  onChange={e => setFormName(e.target.value)}
                  placeholder="Mohandeseen"
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label>{ar('اسم الفرع (عربي)', 'Branch Name (Arabic)')} *</Label>
                <Input
                  value={formNameAr}
                  onChange={e => setFormNameAr(e.target.value)}
                  placeholder="المهندسين"
                  dir="rtl"
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label>{ar('كود الفرع', 'Branch Code')} *</Label>
                  <Input
                    value={formCode}
                    onChange={e => setFormCode(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                    placeholder="e.g. ma"
                    dir="ltr"
                    required
                  />
                </div>
                <div className="grid gap-2">
                  <Label>{ar('وسم الإيميل (بعد @)', 'Email Tag (after @)')} *</Label>
                  <div className="flex items-stretch rounded-md border border-input bg-background overflow-hidden" dir="ltr">
                    <span className="inline-flex items-center px-2.5 text-sm font-mono text-muted-foreground bg-muted/60 border-r border-input">@</span>
                    <Input
                      value={formEmailTag}
                      onChange={e => setFormEmailTag(e.target.value.toLowerCase().replace(/^@/, '').replace(/\s+/g, ''))}
                      placeholder="mohandseen.org"
                      className="border-0 rounded-none focus-visible:ring-0 focus-visible:ring-offset-0"
                      required
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {ar('تعديل الوسم بيأثر على المستخدمين الجداد بس', 'Changing the tag applies to new users only')}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <Label htmlFor="edit-branch-active">{ar('الفرع نشط', 'Branch Active')}</Label>
                <Switch
                  id="edit-branch-active"
                  checked={formIsActive}
                  onCheckedChange={setFormIsActive}
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div className="space-y-0.5">
                  <Label htmlFor="edit-branch-autodismiss">{ar('تفعيل الفصل التلقائي الشهري', 'Monthly Auto-Dismissal')}</Label>
                  <p className="text-xs text-muted-foreground">
                    {ar('يُفضّل إيقافه خلال فترة تأسيس الفرع الجديد', 'Recommended off while onboarding a new branch')}
                  </p>
                </div>
                <Switch
                  id="edit-branch-autodismiss"
                  checked={formAutoDismissal}
                  onCheckedChange={setFormAutoDismissal}
                />
              </div>
            </div>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>
                {ar('إلغاء', 'Cancel')}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : ar('حفظ', 'Save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset Branch Admin Password Dialog */}
      <Dialog
        open={isResetPwDialogOpen}
        onOpenChange={(open) => {
          setIsResetPwDialogOpen(open);
          if (!open) {
            setResetPwTarget(null);
            setNewAdminPassword('');
            setConfirmAdminPassword('');
            setShowNewAdminPw(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-md" dir={isRTL ? 'rtl' : 'ltr'}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              {ar('تغيير باسورد أدمن الفرع', 'Change Branch Admin Password')}
            </DialogTitle>
            <DialogDescription>
              {resetPwTarget && (
                <>
                  {ar(`فرع ${resetPwTarget.branchName} — `, `${resetPwTarget.branchName} — `)}
                  <span className="font-mono font-medium text-foreground" dir="ltr">
                    {resetPwTarget.admin.email}
                  </span>
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetBranchAdminPassword} className="space-y-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="branch-admin-new-pw">{ar('كلمة المرور الجديدة', 'New Password')} *</Label>
              <div className="relative">
                <Input
                  id="branch-admin-new-pw"
                  type={showNewAdminPw ? 'text' : 'password'}
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  minLength={6}
                  autoComplete="new-password"
                  required
                  className="ltr:pr-10 rtl:pl-10"
                />
                <button
                  type="button"
                  onClick={() => setShowNewAdminPw((prev) => !prev)}
                  className="absolute top-1/2 -translate-y-1/2 ltr:right-3 rtl:left-3 text-muted-foreground"
                  aria-label={showNewAdminPw ? 'Hide password' : 'Show password'}
                >
                  {showNewAdminPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="branch-admin-confirm-pw">{ar('تأكيد كلمة المرور الجديدة', 'Confirm New Password')} *</Label>
              <Input
                id="branch-admin-confirm-pw"
                type={showNewAdminPw ? 'text' : 'password'}
                value={confirmAdminPassword}
                onChange={(e) => setConfirmAdminPassword(e.target.value)}
                minLength={6}
                autoComplete="new-password"
                required
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3 gap-3">
              <div className="space-y-0.5">
                <Label htmlFor="force-change-next-login">
                  {ar('إجبار تغيير الباسورد عند الدخول القادم', 'Require change on next login')}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {ar('لو الباسورد مؤقت، فعّل الخيار ده عشان يغيّره أول ما يدخل', 'Enable if this is a temporary password')}
                </p>
              </div>
              <Switch
                id="force-change-next-login"
                checked={forceChangeNextLogin}
                onCheckedChange={setForceChangeNextLogin}
              />
            </div>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button type="button" variant="outline" onClick={() => setIsResetPwDialogOpen(false)} disabled={isResettingPw}>
                {ar('إلغاء', 'Cancel')}
              </Button>
              <Button type="submit" disabled={isResettingPw}>
                {isResettingPw ? <Loader2 className="h-4 w-4 animate-spin" /> : ar('حفظ الباسورد', 'Save Password')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{ar('تأكيد الحذف', 'Confirm Deletion')}</AlertDialogTitle>
            <AlertDialogDescription>
              {ar(
                `هل أنت متأكد من حذف فرع "${selectedBranch?.name_ar}"؟ سيتم إلغاء ربط جميع المتطوعين والبيانات التابعة له. لا يمكن التراجع عن هذا الإجراء.`,
                `Are you sure you want to delete the "${selectedBranch?.name}" branch? All associated volunteers and data will be unlinked. This action cannot be undone.`
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{ar('إلغاء', 'Cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteBranch}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isSubmitting}
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : ar('حذف', 'Delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
