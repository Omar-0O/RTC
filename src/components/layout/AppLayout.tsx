import { Outlet, Link, Navigate, useLocation } from 'react-router-dom';
import { SidebarProvider, SidebarTrigger, SidebarInset } from '@/components/ui/sidebar';
import { AppSidebar } from './AppSidebar';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { isDeactivatedUser } from '@/services/auth.service';
import { isEligibleForEmotionalBalance } from '@/utils/emotionalBalance';
import { ForcePasswordChangeDialog } from '@/components/auth/ForcePasswordChangeDialog';
import { BranchFilterSelect } from '@/components/common/BranchFilterSelect';
import { UnrecordedCaravansBanner } from '@/components/caravans/UnrecordedCaravansBanner';
import logo from '@/assets/logo.webp';

export function AppLayout() {
  const { user, profile, primaryRole } = useAuth();
  const { isRTL } = useLanguage();
  const location = useLocation();

  const isKioskUser =
    user?.email?.toLowerCase() === 'medaniparticipations@rtc.org' ||
    profile?.full_name?.toLowerCase().includes('kiosk') ||
    profile?.full_name_ar?.toLowerCase().includes('كشك');

  if (isKioskUser) {
    return <Navigate to="/field-logging" replace />;
  }

  const isDismissed = isDeactivatedUser(profile, user?.email);
  const canAccessWhileDismissed =
    location.pathname === '/activity' ||
    (location.pathname === '/emotional-balance' && isEligibleForEmotionalBalance(profile?.level));
  if (isDismissed && !canAccessWhileDismissed) {
    return <Navigate to="/activity" replace />;
  }

  return (
    <SidebarProvider>
      <div className="flex min-h-[100dvh] w-full overflow-hidden">
        <AppSidebar />
        <SidebarInset className="flex flex-col flex-1 min-w-0">
          <header className="flex h-14 items-center gap-4 border-b bg-card px-4 lg:px-6">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="h-6" />
            <Link to="/" className="flex items-center gap-2 transition-transform hover:scale-105 motion-reduce:hover:scale-100 shrink-0">
              <img src={logo} alt="RTC Logo" fetchPriority="high" className="h-10 w-10 rounded-md object-cover" />
            </Link>
            <div className="flex-1 min-w-0">
              <p className="text-sm sm:text-base font-semibold truncate text-muted-foreground">
                {primaryRole === 'executive' && (isRTL ? 'المدير الفني • عرض ومتابعة كل الفروع' : 'Technical Director • All Branches')}
                {user?.role === 'admin' && 'Admin Dashboard'}
                {user?.role === 'supervisor' && 'Head of Branch Dashboard'}
                {user?.role === 'volunteer' && 'Volunteer Platform'}
              </p>
            </div>
            <BranchFilterSelect className="w-[150px] sm:w-[180px] shrink-0" />
          </header>
          <main className="flex-1 overflow-auto p-4 lg:p-6">
            <UnrecordedCaravansBanner />
            <Outlet />
          </main>
        </SidebarInset>
      </div>
      <ForcePasswordChangeDialog />
    </SidebarProvider>
  );
}
