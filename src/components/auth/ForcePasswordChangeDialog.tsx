import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, LogOut } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { toast } from 'sonner';

const MIN_PASSWORD_LENGTH = 8;

/**
 * Blocking modal shown after first login for accounts with `profiles.must_change_password = true`
 * (such as auto-created branch admins using the unified initial password).
 */
export function ForcePasswordChangeDialog() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const { isRTL } = useLanguage();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const open = Boolean(user && profile?.must_change_password === true);
  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPassword.trim();
    if (trimmed.length < MIN_PASSWORD_LENGTH) {
      toast.error(
        isRTL
          ? `كلمة المرور الجديدة لازم تكون ${MIN_PASSWORD_LENGTH} أحرف على الأقل`
          : `New password must be at least ${MIN_PASSWORD_LENGTH} characters`
      );
      return;
    }
    if (trimmed !== confirmPassword.trim()) {
      toast.error(isRTL ? 'كلمتا المرور غير متطابقتين' : 'Passwords do not match');
      return;
    }

    setSubmitting(true);
    try {
      const { error: authError } = await supabase.auth.updateUser({ password: trimmed });
      if (authError) throw authError;

      const { error: profileError } = await supabase
        .from('profiles')
        .update({ must_change_password: false })
        .eq('id', user!.id);

      if (profileError) throw profileError;

      await refreshProfile();
      setNewPassword('');
      setConfirmPassword('');
      toast.success(isRTL ? 'تم تحديث كلمة المرور بنجاح' : 'Password updated successfully');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      toast.error(msg || (isRTL ? 'تعذر تحديث كلمة المرور' : 'Failed to update password'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open}>
      <DialogContent
        className="sm:max-w-md [&>button]:hidden"
        dir={isRTL ? 'rtl' : 'ltr'}
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" />
            {isRTL ? 'تغيير كلمة المرور مطلوب' : 'Password Change Required'}
          </DialogTitle>
          <DialogDescription>
            {isRTL
              ? 'هذا أول تسجيل دخول لحساب أدمن الفرع. يرجى تعيين كلمة مرور جديدة خاصة بك للمتابعة.'
              : 'This is your first login as branch admin. Please set a new personal password to continue.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="force-new-password">
              {isRTL ? 'كلمة المرور الجديدة' : 'New Password'} *
            </Label>
            <div className="relative">
              <Input
                id="force-new-password"
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete="new-password"
                required
                className="ltr:pr-10 rtl:pl-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 -translate-y-1/2 ltr:right-3 rtl:left-3 text-muted-foreground"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              {isRTL
                ? `على الأقل ${MIN_PASSWORD_LENGTH} أحرف`
                : `At least ${MIN_PASSWORD_LENGTH} characters`}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="force-confirm-password">
              {isRTL ? 'تأكيد كلمة المرور الجديدة' : 'Confirm New Password'} *
            </Label>
            <Input
              id="force-confirm-password"
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password"
              required
            />
          </div>

          <DialogFooter className="flex-col-reverse sm:flex-row sm:justify-between gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void signOut()}
              disabled={submitting}
              className="gap-1.5 text-muted-foreground"
            >
              <LogOut className="h-4 w-4" />
              {isRTL ? 'تسجيل الخروج' : 'Sign Out'}
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 ltr:mr-2 rtl:ml-2 animate-spin" />}
              {isRTL ? 'حفظ كلمة المرور' : 'Save Password'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
