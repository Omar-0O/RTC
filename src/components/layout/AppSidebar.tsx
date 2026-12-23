import {
  Home,
  Activity,
  Trophy,
  User,
  ClipboardCheck,
  Settings,
  Users,
  BarChart3,
  LogOut,
  ChevronDown,
  Languages,
  Building2,
  Bus,
  Calendar,
  GraduationCap,
  FileCheck,
  FileSpreadsheet,
  UserCheck,
  Award,
  PhoneCall,
  BookOpen,
  Sun,
  Moon,
  Laptop,
  Cake,
  Heart,
  AlertTriangle,
  GitFork,
} from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from 'next-themes';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useBranch } from '@/contexts/BranchContext';
import { getRoleLabel } from '@/utils/roles';
import logo from '@/assets/logo.webp';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  SidebarHeader,
  useSidebar,
} from '@/components/ui/sidebar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { isEligibleForEmotionalBalance } from '@/utils/emotionalBalance';
import { useUnrecordedCaravans } from '@/hooks/useUnrecordedCaravans';
import { useState, useEffect } from 'react';

export function AppSidebar() {
  const { user, profile, signOut, primaryRole, features = [] } = useAuth();
  const { count: unrecordedCaravansCount } = useUnrecordedCaravans();
  const { t, language, setLanguage, isRTL } = useLanguage();
  const { activeBranch, branches, setActiveBranch, canViewAllBranches } = useBranch();
  const resolvedBranch =
    activeBranch ??
    (!canViewAllBranches
      ? branches.find((b) => b.id === profile?.branch_id) ?? branches.find((b) => b.is_default)
      : null);
  const courseReportsTitle = resolvedBranch
    ? isRTL
      ? `تقارير كورسات ${resolvedBranch.name_ar}`
      : `${resolvedBranch.name} Courses Reports`
    : isRTL
      ? 'تقارير كورسات كل الفروع'
      : 'All Branches Courses Reports';
  const quranReportsTitle = resolvedBranch
    ? isRTL
      ? `تقارير حلقات ${resolvedBranch.name_ar}`
      : `${resolvedBranch.name} Quran Circles Reports`
    : isRTL
      ? 'تقارير حلقات كل الفروع'
      : 'All Branches Quran Circles Reports';
  const { setTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const { state, setOpenMobile, isMobile } = useSidebar();
  const collapsed = state === 'collapsed';

  // Close mobile sidebar when navigation item is clicked
  const handleNavClick = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };
  const [isCircleOrganizer, setIsCircleOrganizer] = useState(false);
  const [isEventOrganizer, setIsEventOrganizer] = useState(false);
  const [hasActiveFines, setHasActiveFines] = useState(false);
  const [leaderCommitteeScope, setLeaderCommitteeScope] = useState<'production_courses' | 'quran' | 'other'>('other');

  useEffect(() => {
    if (primaryRole !== 'committee_leader' || !profile?.committee_id) {
      setLeaderCommitteeScope('other');
      return;
    }
    let cancelled = false;
    const checkLeaderCommittee = async () => {
      const { data } = await supabase
        .from('committees')
        .select('committee_type, name, name_ar')
        .eq('id', profile.committee_id!)
        .maybeSingle();
      if (cancelled || !data) return;
      const combinedName = `${data.name ?? ''} ${data.name_ar ?? ''}`;
      if (/qur.?an|قرآن|قران/i.test(combinedName)) {
        setLeaderCommitteeScope('quran');
      } else if (data.committee_type === 'production') {
        setLeaderCommitteeScope('production_courses');
      } else {
        setLeaderCommitteeScope('other');
      }
    };
    void checkLeaderCommittee();
    return () => {
      cancelled = true;
    };
  }, [primaryRole, profile?.committee_id]);

  useEffect(() => {
    // Check if user is a circle organizer OR a circle marketer
    const checkCircleOrganizer = async () => {
      if (!user?.id) return;

      // Check if organizer
      const { data: organizerData } = await supabase
        .from('quran_circle_organizers')
        .select('id')
        .eq('volunteer_id', user.id)
        .limit(1);

      if (organizerData && organizerData.length > 0) {
        setIsCircleOrganizer(true);
        return;
      }

      // Check if assigned as circle marketer
      const { data: marketerData } = await supabase
        .from('quran_circle_marketers')
        .select('id')
        .eq('volunteer_id', user.id)
        .limit(1);

      if (marketerData && marketerData.length > 0) {
        setIsCircleOrganizer(true);
      }
    };

    checkCircleOrganizer();

    // Check if user is an event organizer
    const checkEventOrganizer = async () => {
      if (!user?.id) return;
      const { data } = await supabase
        .from('event_organizers')
        .select('id')
        .eq('volunteer_id', user.id)
        .limit(1);
      setIsEventOrganizer(data != null && data.length > 0);
    };
    checkEventOrganizer();

    // Check if volunteer has active unpaid fines
    const checkFines = async () => {
      if (!user?.id) return;
      const { data } = await supabase
        .from('volunteer_fines_view')
        .select('source_id')
        .eq('volunteer_id', user.id)
        .eq('source_type', 'manual')
        .eq('is_paid', false)
        .limit(1);

      setHasActiveFines(Boolean(data && data.length > 0));
    };
    checkFines();
  }, [user?.id]);

  // Base volunteer nav items — 'كورساتي' is visible for every branch volunteer
  const baseVolunteerNavItems = [
    { title: t('nav.dashboard'), url: '/dashboard', icon: Home },
    { title: t('nav.logActivity'), url: '/activity', icon: Activity },
    { title: t('nav.profile'), url: '/profile', icon: User },
    { title: isRTL ? 'كورساتي' : 'My Courses', url: '/my-courses', icon: GraduationCap },
  ];

  // volunteerNavItems starts from base (course item already included)
  let volunteerNavItems = [...baseVolunteerNavItems];

  // Add My Quran Circles if user is a circle organizer
  if (isCircleOrganizer) {
    volunteerNavItems = [...volunteerNavItems, { title: isRTL ? 'حلقاتي' : 'My Circles', url: '/my-quran-circles', icon: BookOpen }];
  }

  // Add My Fines if user has active unpaid fines
  if (hasActiveFines) {
    volunteerNavItems = [...volunteerNavItems, { title: isRTL ? 'غراماتك' : 'Your Fines', url: '/my-fines', icon: AlertTriangle }];
  }

  const supervisorNavItems = [
    { title: isRTL ? 'داشبورد' : 'My Dashboard', url: '/supervisor', icon: Home },
    { title: isRTL ? 'داشبورد الفرع' : 'Branch Dashboard', url: '/supervisor/dashboard', icon: BarChart3 },
    { title: t('nav.userManagement'), url: '/admin/users', icon: Users },
    { title: isRTL ? 'تحت المتابعة' : 'Under Follow-Up', url: '/supervisor/under-follow-up', icon: UserCheck },
    { title: isRTL ? 'أيام الميلاد' : 'Birthdays', url: '/birthdays', icon: Cake },
    { title: t('nav.committees'), url: '/admin/committees', icon: Settings },
    { title: t('nav.activityStructure'), url: '/admin/activity-structure', icon: GitFork },
    { title: t('nav.badges'), url: '/supervisor/badges', icon: Trophy },
    { title: t('nav.reports'), url: '/admin/reports', icon: BarChart3 },
    { title: t('nav.caravans'), url: '/caravans', icon: Bus },
    { title: isRTL ? 'الكورسات' : 'Courses', url: '/courses', icon: Activity },
    { title: courseReportsTitle, url: '/courses/reports', icon: GraduationCap },
    { title: isRTL ? 'المدربين' : 'Trainers', url: '/trainers', icon: UserCheck },
    { title: t('nav.logActivity'), url: '/supervisor/activity', icon: ClipboardCheck },
    { title: t('nav.profile'), url: '/supervisor/profile', icon: User },
    { title: t('nav.leaderboard'), url: '/leaderboard', icon: Trophy },
  ];

  // Base leader nav items — 'كورساتي' is always included
  const baseLeaderNavItems = [
    { title: isRTL ? 'داشبورد' : 'My Dashboard', url: '/leader', icon: Home },
    { title: t('leader.dashboard'), url: '/leader/committee', icon: Building2 },
    { title: t('leader.members'), url: '/leader/members', icon: Users },
    { title: isRTL ? 'تحت المتابعة' : 'Under Follow-Up', url: '/supervisor/under-follow-up', icon: UserCheck },
    { title: t('nav.badges'), url: '/leader/badges', icon: Trophy },
    { title: t('nav.logActivity'), url: '/leader/activity', icon: ClipboardCheck },
    { title: t('nav.profile'), url: '/leader/profile', icon: User },
    { title: t('nav.events'), url: '/events', icon: Calendar },
    { title: isRTL ? 'الكورسات' : 'Courses', url: '/courses', icon: Activity },
    ...(leaderCommitteeScope === 'production_courses'
      ? [{ title: courseReportsTitle, url: '/courses/reports', icon: GraduationCap }]
      : []),
    ...(leaderCommitteeScope === 'quran'
      ? [{ title: quranReportsTitle, url: '/admin/quran-reports', icon: BookOpen }]
      : []),
    { title: isRTL ? 'المدربين' : 'Trainers', url: '/trainers', icon: UserCheck },
    { title: isRTL ? 'كورساتي' : 'My Courses', url: '/my-courses', icon: GraduationCap },
  ];

  // leaderNavItems starts from base (course item already included)
  let leaderNavItems = [...baseLeaderNavItems];

  // Add My Quran Circles if user is a circle organizer
  if (isCircleOrganizer) {
    leaderNavItems = [...leaderNavItems, { title: isRTL ? 'حلقاتي' : 'My Circles', url: '/my-quran-circles', icon: BookOpen }];
  }

  const adminNavItems = [
    { title: t('nav.dashboard'), url: '/admin', icon: Home },
    { title: isRTL ? 'كشك المشاركات' : 'Field Kiosk', url: '/field-logging', icon: ClipboardCheck },
    { title: t('nav.userManagement'), url: '/admin/users', icon: Users },
    { title: t('nav.committees'), url: '/admin/committees', icon: Settings },
    { title: t('nav.activityStructure'), url: '/admin/activity-structure', icon: GitFork },
    { title: isRTL ? 'إدارة القاعات' : 'Manage Rooms', url: '/admin/rooms', icon: Building2 },
    { title: isRTL ? 'إدارة الفروع' : 'Branch Management', url: '/admin/branches', icon: Building2 },
    { title: t('nav.activities'), url: '/admin/activities', icon: Activity },
    { title: t('nav.badges'), url: '/admin/badges', icon: Trophy },
    { title: t('nav.reports'), url: '/admin/reports', icon: BarChart3 },
    { title: t('nav.caravans'), url: '/caravans', icon: Bus },
    { title: t('nav.courses'), url: '/courses', icon: Activity },
    { title: courseReportsTitle, url: '/courses/reports', icon: GraduationCap },
    { title: isRTL ? 'المدربين' : 'Trainers', url: '/trainers', icon: UserCheck },
    { title: t('nav.events'), url: '/events', icon: Calendar },
    { title: t('nav.recentSubmissions'), url: '/admin/submissions', icon: FileCheck },

    { title: isRTL ? 'حلقات القرآن' : 'Quran Circles', url: '/admin/quran-circles', icon: Users },
    { title: quranReportsTitle, url: '/admin/quran-reports', icon: BookOpen },
    { title: isRTL ? 'إدارة المحفظين' : 'Quran Teachers', url: '/admin/quran-teachers', icon: Users },
    { title: isRTL ? 'إدارة الغرامات' : 'Fines Management', url: '/admin/fines', icon: FileCheck },
    { title: isRTL ? 'المهتمين' : 'Interested', url: '/admin/interested', icon: Heart },
    { title: isRTL ? 'شيت المتابعة' : 'Follow-Up Sheet', url: '/admin/followup', icon: UserCheck },
  ];

  const hrNavItems = [
    { title: t('nav.dashboard'), url: '/dashboard', icon: Home },
    { title: isRTL ? 'داشبورد HR' : 'HR Dashboard', url: '/hr/dashboard', icon: BarChart3 },
    { title: isRTL ? 'إدارة المشاركات' : 'Submission Management', url: '/hr/submissions', icon: FileCheck },
    { title: isRTL ? 'مشاركات الرصيد العاطفي' : 'Emotional Balance Log', url: '/hr/emotional-balance', icon: Heart },
    { title: isRTL ? 'تحت المتابعة' : 'Under Follow-Up', url: '/supervisor/under-follow-up', icon: UserCheck },
    { title: t('nav.userManagement'), url: '/admin/users', icon: Users },
    { title: isRTL ? 'أيام الميلاد' : 'Birthdays', url: '/birthdays', icon: Cake },
    { title: t('nav.badges'), url: '/supervisor/badges', icon: Trophy },
    { title: t('nav.reports'), url: '/admin/reports', icon: BarChart3 },
    { title: t('nav.logActivity'), url: '/activity', icon: ClipboardCheck },
    { title: t('nav.profile'), url: '/profile', icon: User },
  ];

  const executiveNavItems = [
    { title: isRTL ? 'لوحة المدير الفني' : 'Technical Director', url: '/executive', icon: BarChart3 },
    { title: isRTL ? 'مركز استخراج الشيتات' : 'Data Export Center', url: '/executive/exports', icon: FileSpreadsheet },
    { title: courseReportsTitle, url: '/courses/reports', icon: GraduationCap },
    { title: quranReportsTitle, url: '/admin/quran-reports', icon: BookOpen },
  ];

  const getNavItems = () => {
    switch (primaryRole) {
      case 'admin':
        return adminNavItems;
      case 'executive':
        return executiveNavItems;
      case 'supervisor':
        return supervisorNavItems;
      case 'committee_leader':
        return leaderNavItems;
      case 'hr':
        return hrNavItems;
      case 'head_hr':
        return [
          { title: t('nav.dashboard'), url: '/dashboard', icon: Home },
          { title: isRTL ? 'داشبورد HR' : 'HR Dashboard', url: '/hr/dashboard', icon: BarChart3 },
          { title: isRTL ? 'إدارة المشاركات' : 'Submission Management', url: '/hr/submissions', icon: FileCheck },
          { title: isRTL ? 'مشاركات الرصيد العاطفي' : 'Emotional Balance Log', url: '/hr/emotional-balance', icon: Heart },
          { title: isRTL ? 'تحت المتابعة' : 'Under Follow-Up', url: '/supervisor/under-follow-up', icon: UserCheck },
          { title: isRTL ? 'شيت المتابعة' : 'Follow-Up Sheet', url: '/admin/followup', icon: UserCheck },
          { title: isRTL ? 'المدربين' : 'Trainers', url: '/trainers', icon: UserCheck },
          { title: t('nav.userManagement'), url: '/admin/users', icon: Users },
          { title: t('nav.activityStructure'), url: '/admin/activity-structure', icon: GitFork },
          { title: isRTL ? 'أيام الميلاد' : 'Birthdays', url: '/birthdays', icon: Cake },
          { title: t('nav.badges'), url: '/supervisor/badges', icon: Trophy },
          { title: t('nav.reports'), url: '/admin/reports', icon: BarChart3 },
          { title: t('nav.events'), url: '/events', icon: Calendar },
          { title: t('nav.logActivity'), url: '/activity', icon: ClipboardCheck },
          { title: t('nav.profile'), url: '/profile', icon: User },
        ];
      case 'head_caravans':
        return [
          { title: isRTL ? 'داشبورد' : 'My Dashboard', url: '/leader', icon: Home },
          { title: isRTL ? 'تحت المتابعة' : 'Under Follow-Up', url: '/supervisor/under-follow-up', icon: UserCheck },
          { title: t('nav.caravans'), url: '/caravans', icon: Bus },
          { title: t('nav.events'), url: '/events', icon: Calendar },
          { title: t('nav.logActivity'), url: '/leader/activity', icon: ClipboardCheck },
          { title: t('nav.profile'), url: '/leader/profile', icon: User },
        ];
      case 'head_events':
        return [
          { title: isRTL ? 'داشبورد' : 'My Dashboard', url: '/leader', icon: Home },
          { title: isRTL ? 'تحت المتابعة' : 'Under Follow-Up', url: '/supervisor/under-follow-up', icon: UserCheck },
          { title: t('nav.events'), url: '/events', icon: Calendar },
          { title: isRTL ? 'المدربين' : 'Trainers', url: '/trainers', icon: UserCheck },
          { title: t('nav.reports'), url: '/admin/reports', icon: BarChart3 },
          { title: t('nav.logActivity'), url: '/leader/activity', icon: ClipboardCheck },
          { title: t('nav.profile'), url: '/leader/profile', icon: User },
        ];
      case 'head_production':
      case 'head_fourth_year':
        return [
          { title: isRTL ? 'داشبورد' : 'My Dashboard', url: '/leader', icon: Home },
          { title: isRTL ? 'تحت المتابعة' : 'Under Follow-Up', url: '/supervisor/under-follow-up', icon: UserCheck },
          { title: t('leader.dashboard'), url: '/leader/committee', icon: Building2 },
          { title: t('leader.members'), url: '/leader/members', icon: Users },
          { title: t('nav.events'), url: '/events', icon: Calendar },
          { title: courseReportsTitle, url: '/courses/reports', icon: GraduationCap },
          { title: isRTL ? 'المدربين' : 'Trainers', url: '/trainers', icon: UserCheck },
          { title: t('nav.reports'), url: '/admin/reports', icon: BarChart3 },
          { title: t('nav.logActivity'), url: '/leader/activity', icon: ClipboardCheck },
          { title: t('nav.profile'), url: '/leader/profile', icon: User },
        ];
      case 'head_ethics':
        return [
          { title: isRTL ? 'داشبورد' : 'My Dashboard', url: '/dashboard', icon: Home },
          { title: isRTL ? 'تحت المتابعة' : 'Under Follow-Up', url: '/supervisor/under-follow-up', icon: UserCheck },
          { title: t('ethics.competition'), url: '/ethics/competition', icon: Award },
          { title: t('ethics.calls'), url: '/ethics/calls', icon: PhoneCall },
          { title: t('nav.events'), url: '/events', icon: Calendar },
          { title: t('nav.logActivity'), url: '/activity', icon: ClipboardCheck },
          { title: t('nav.profile'), url: '/profile', icon: User },
        ];
      case 'head_quran':
        return [
          { title: isRTL ? 'داشبورد' : 'My Dashboard', url: '/dashboard', icon: Home },
          { title: isRTL ? 'داشبورد اللجنة' : 'Committee Dashboard', url: '/admin/quran-dashboard', icon: Building2 },
          { title: isRTL ? 'تحت المتابعة' : 'Under Follow-Up', url: '/supervisor/under-follow-up', icon: UserCheck },

          { title: isRTL ? 'حلقات القرآن' : 'Quran Circles', url: '/admin/quran-circles', icon: Users },
          { title: quranReportsTitle, url: '/admin/quran-reports', icon: BookOpen },
          { title: isRTL ? 'إدارة المحفظين' : 'Quran Teachers', url: '/admin/quran-teachers', icon: Users },
          { title: t('leader.members'), url: '/admin/quran/members', icon: Users },
          { title: isRTL ? 'إدارة مشاركات اللجنة' : 'Committee Submissions', url: '/admin/quran/participations', icon: FileCheck },

          { title: isRTL ? 'الشارات' : 'Badges', url: '/admin/quran/badges', icon: Award },
          { title: t('nav.events'), url: '/events', icon: Calendar },
          { title: t('nav.logActivity'), url: '/activity', icon: ClipboardCheck },
          { title: t('nav.profile'), url: '/profile', icon: User },
        ];
      case 'head_ashbal':
        return [
          { title: isRTL ? 'داشبورد' : 'My Dashboard', url: '/dashboard', icon: Home },
          { title: isRTL ? 'تحت المتابعة' : 'Under Follow-Up', url: '/supervisor/under-follow-up', icon: UserCheck },
          { title: isRTL ? 'إدارة الأشبال' : 'Ashbal Management', url: '/ashbal/management', icon: Users },
          { title: t('nav.events'), url: '/events', icon: Calendar },
          { title: t('nav.logActivity'), url: '/activity', icon: ClipboardCheck },
          { title: t('nav.profile'), url: '/profile', icon: User },
        ];
      case 'head_marketing':
        return [
          { title: isRTL ? 'داشبورد' : 'My Dashboard', url: '/leader', icon: Home },
          { title: t('leader.dashboard'), url: '/leader/committee', icon: Building2 },
          { title: t('leader.members'), url: '/leader/members', icon: Users },
          { title: t('nav.events'), url: '/events', icon: Calendar },
          { title: t('nav.logActivity'), url: '/leader/activity', icon: ClipboardCheck },
          { title: t('nav.profile'), url: '/leader/profile', icon: User },
        ];
      case 'branch_admin':
        return [
          { title: t('nav.dashboard'), url: '/admin', icon: Home },
          { title: t('nav.userManagement'), url: '/admin/users', icon: Users },
          { title: t('nav.committees'), url: '/admin/committees', icon: Settings },
          { title: t('nav.activityStructure'), url: '/admin/activity-structure', icon: GitFork },
          { title: isRTL ? 'إدارة القاعات' : 'Manage Rooms', url: '/admin/rooms', icon: Building2 },
          { title: t('nav.reports'), url: '/admin/reports', icon: BarChart3 },
          { title: t('nav.caravans'), url: '/caravans', icon: Bus },
          { title: t('nav.courses'), url: '/courses', icon: Activity },
          { title: courseReportsTitle, url: '/courses/reports', icon: GraduationCap },
          { title: isRTL ? 'المدربين' : 'Trainers', url: '/trainers', icon: UserCheck },
          { title: t('nav.events'), url: '/events', icon: Calendar },
          { title: isRTL ? 'حلقات القرآن' : 'Quran Circles', url: '/admin/quran-circles', icon: Users },
          { title: quranReportsTitle, url: '/admin/quran-reports', icon: BookOpen },
          { title: isRTL ? 'إدارة المحفظين' : 'Quran Teachers', url: '/admin/quran-teachers', icon: Users },
          { title: isRTL ? 'إدارة الغرامات' : 'Fines Management', url: '/admin/fines', icon: FileCheck },
          { title: isRTL ? 'شيت المتابعة' : 'Follow-Up Sheet', url: '/admin/followup', icon: UserCheck },
          { title: isRTL ? 'تحت المتابعة' : 'Under Follow-Up', url: '/supervisor/under-follow-up', icon: UserCheck },
          { title: isRTL ? 'أعياد الميلاد' : 'Birthdays', url: '/birthdays', icon: Cake },
          { title: t('nav.logActivity'), url: '/activity', icon: ClipboardCheck },
          { title: t('nav.profile'), url: '/profile', icon: User },
        ];
      default:
        return volunteerNavItems;
    }
  };

  let navItems = getNavItems();

  // Dynamically add navigation items based on custom features (skipped for Technical Director's focused sidebar)
  if (primaryRole !== 'executive' && features && features.length > 0) {
    const featureItems = [
      {
        feature: 'courses_management',
        item: { title: isRTL ? 'الكورسات' : 'Courses', url: '/courses', icon: Activity }
      },
      {
        feature: 'courses_management',
        item: { title: isRTL ? 'المدربين' : 'Trainers', url: '/trainers', icon: UserCheck }
      },
      {
        feature: 'quran_circles_management',
        item: { title: isRTL ? 'حلقات القرآن' : 'Quran Circles', url: '/admin/quran-circles', icon: Users }
      },
      {
        feature: 'quran_circles_management',
        item: { title: quranReportsTitle, url: '/admin/quran-reports', icon: BookOpen }
      },
      {
        feature: 'quran_circles_management',
        item: { title: isRTL ? 'إدارة المحفظين' : 'Quran Teachers', url: '/admin/quran-teachers', icon: Users }
      },
      {
        feature: 'caravans_management',
        item: { title: t('nav.caravans'), url: '/caravans', icon: Bus }
      },
      {
        feature: 'events_management',
        item: { title: t('nav.events'), url: '/events', icon: Calendar }
      },
      {
        feature: 'ashbal_management',
        item: { title: isRTL ? 'إدارة الأشبال' : 'Ashbal Management', url: '/ashbal/management', icon: Users }
      },
      {
        feature: 'ethics_management',
        item: { title: t('ethics.competition'), url: '/ethics/competition', icon: Award }
      },
      {
        feature: 'ethics_management',
        item: { title: t('ethics.calls'), url: '/ethics/calls', icon: PhoneCall }
      },
      {
        feature: 'fines_management',
        item: { title: isRTL ? 'إدارة الغرامات' : 'Fines Management', url: '/admin/fines', icon: FileCheck }
      },
      {
        feature: 'hr_management',
        item: { title: isRTL ? 'إدارة المشاركات' : 'Submission Management', url: '/hr/submissions', icon: FileCheck }
      },
      {
        feature: 'hr_management',
        item: { title: isRTL ? 'مشاركات الرصيد العاطفي' : 'Emotional Balance Log', url: '/hr/emotional-balance', icon: Heart }
      },
      {
        feature: 'reports_view',
        item: { title: t('nav.reports'), url: '/admin/reports', icon: BarChart3 }
      },
      {
        feature: 'followup_management',
        item: { title: isRTL ? 'شيت المتابعة' : 'Follow-Up Sheet', url: '/admin/followup', icon: UserCheck }
      },
      {
        feature: 'rooms_management',
        item: { title: isRTL ? 'إدارة القاعات' : 'Manage Rooms', url: '/admin/rooms', icon: Building2 }
      },
      {
        feature: 'user_management',
        item: { title: t('nav.userManagement'), url: '/admin/users', icon: Users }
      }
    ];

    featureItems.forEach(({ feature, item }) => {
      if (
        primaryRole === 'head_marketing' &&
        (feature === 'courses_management' || feature === 'quran_circles_management')
      ) {
        return;
      }
      if (features.includes(feature) && !navItems.some(i => i.url === item.url)) {
        navItems = [...navItems, item];
      }
    });
  }

  // Ensure organizers always see their management pages regardless of role (skipped for Technical Director)
  if (primaryRole !== 'executive') {
    if (!navItems.some(i => i.url === '/my-courses')) {
      navItems = [...navItems, { title: isRTL ? 'كورساتي' : 'My Courses', url: '/my-courses', icon: GraduationCap }];
    }

    if (isCircleOrganizer && !navItems.some(i => i.url === '/my-quran-circles')) {
      navItems = [...navItems, { title: isRTL ? 'حلقاتي' : 'My Circles', url: '/my-quran-circles', icon: BookOpen }];
    }

    // Ensure event organizers always see My Events
    if (isEventOrganizer && !navItems.some(i => i.url === '/my-events')) {
      navItems = [...navItems, { title: isRTL ? 'إيفينتاتي' : 'My Events', url: '/my-events', icon: Calendar }];
    }

    // Ensure admin and branch_admin see Fines Management
    const isAdminOrBranchAdmin = ['admin', 'branch_admin'].includes(primaryRole) || features?.includes('fines_management');
    if (isAdminOrBranchAdmin && !navItems.some(i => i.url === '/admin/fines')) {
      navItems = [...navItems, { title: isRTL ? 'إدارة الغرامات' : 'Fines Management', url: '/admin/fines', icon: FileCheck }];
    }

    // Ensure ANY user with active unpaid fines sees "غراماتك" (/my-fines)
    if (hasActiveFines && !navItems.some(i => i.url === '/my-fines')) {
      navItems = [...navItems, { title: isRTL ? 'غراماتك' : 'Your Fines', url: '/my-fines', icon: AlertTriangle }];
    }
  }

  const showEmotionalBalance =
    isEligibleForEmotionalBalance(profile?.level) &&
    !['admin', 'executive'].includes(primaryRole);

  if (showEmotionalBalance && !navItems.some(i => i.url === '/emotional-balance')) {
    const emotionalBalanceItem = {
      title: t('nav.emotionalBalance'),
      url: '/emotional-balance',
      icon: Heart,
    };
    const activityIdx = navItems.findIndex(i => i.url.endsWith('/activity'));
    if (activityIdx !== -1) {
      navItems = [
        ...navItems.slice(0, activityIdx + 1),
        emotionalBalanceItem,
        ...navItems.slice(activityIdx + 1),
      ];
    } else {
      navItems = [...navItems, emotionalBalanceItem];
    }
  }

  // Push "غراماتك" (/my-fines) to the very bottom of the nav list if present so it stands out
  const myFinesIdx = navItems.findIndex(i => i.url === '/my-fines');
  if (myFinesIdx !== -1 && myFinesIdx !== navItems.length - 1) {
    const myFinesItem = navItems[myFinesIdx];
    navItems = [...navItems.slice(0, myFinesIdx), ...navItems.slice(myFinesIdx + 1), myFinesItem];
  }

  const isDismissed = profile?.is_active === false;
  if (isDismissed) {
    navItems = [{ title: t('nav.logActivity'), url: '/activity', icon: Activity }];
    if (showEmotionalBalance) {
      navItems.push({ title: t('nav.emotionalBalance'), url: '/emotional-balance', icon: Heart });
    }
  }

  const displayName = (isRTL
    ? (profile?.full_name_ar || profile?.full_name)
    : (profile?.full_name || profile?.full_name_ar))
    || user?.email
    || (isRTL ? 'مستخدم' : 'User');
  const userInitials = displayName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || (isRTL ? 'م' : 'U');

  const toggleLanguage = () => {
    setLanguage(language === 'en' ? 'ar' : 'en');
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/auth');
  };

  return (
    <Sidebar collapsible="icon" side={isRTL ? 'right' : 'left'}>
      <SidebarHeader className="border-b border-sidebar-border p-4">
        <div className="flex items-center gap-3">
          <img
            src={logo}
            alt="RTC Logo"
            className="h-10 w-10 shrink-0 rounded-lg object-cover"
          />
          {!collapsed && (
            <div className="flex flex-col">
              <span className="font-semibold text-sidebar-foreground">
                RTC {activeBranch ? (language === 'ar' ? activeBranch.name_ar : activeBranch.name) : (language === 'ar' ? 'كل الفروع' : 'All Branches')}
              </span>
              <span className="text-xs text-muted-foreground">{t('app.tagline')}</span>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>{t('nav.navigation')}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => {
                const isRed = item.url === '/my-fines';
                const showCaravanAlertBadge = item.url === '/caravans' && unrecordedCaravansCount > 0;
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={location.pathname === item.url}
                      tooltip={item.title}
                      className={cn(
                        isRed && "text-red-600 dark:text-red-400 font-bold hover:text-red-700 dark:hover:text-red-300 hover:bg-red-500/10",
                        showCaravanAlertBadge && "text-amber-700 dark:text-amber-300 font-semibold hover:bg-amber-500/10"
                      )}
                    >
                      <NavLink
                        to={item.url}
                        onClick={handleNavClick}
                        className={cn(
                          "flex items-center gap-2",
                          isRed && "text-red-600 dark:text-red-400 font-bold"
                        )}
                      >
                        <item.icon className={cn("h-4 w-4 shrink-0", isRed && "text-red-600 dark:text-red-400", showCaravanAlertBadge && "text-amber-600 dark:text-amber-400")} />
                        <span className={cn("truncate", isRed && "text-red-600 dark:text-red-400 font-bold")}>{item.title}</span>
                        {showCaravanAlertBadge && (
                          <span
                            className="ms-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-600 px-1.5 text-[11px] font-bold text-white"
                            aria-label={
                              isRTL
                                ? `${unrecordedCaravansCount} قافلة لم يتم تسجيلها`
                                : `${unrecordedCaravansCount} unrecorded caravans`
                            }
                          >
                            {unrecordedCaravansCount}
                          </span>
                        )}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {canViewAllBranches && (
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <SidebarMenuButton tooltip={language === 'ar' ? 'اختر الفرع' : 'Select Branch'}>
                        <Building2 className="h-4 w-4" />
                        <span>{activeBranch ? (language === 'ar' ? activeBranch.name_ar : activeBranch.name) : (language === 'ar' ? 'كل الفروع' : 'All Branches')}</span>
                        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground ml-auto rtl:mr-auto rtl:ml-0" />
                      </SidebarMenuButton>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <DropdownMenuItem onClick={() => setActiveBranch(null)}>
                        <span className={!activeBranch ? 'font-bold' : ''}>
                          {language === 'ar' ? 'كل الفروع' : 'All Branches'}
                        </span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      {branches.map(branch => (
                        <DropdownMenuItem key={branch.id} onClick={() => setActiveBranch(branch)}>
                          <span className={activeBranch?.id === branch.id ? 'font-bold' : ''}>
                            {language === 'ar' ? branch.name_ar : branch.name}
                          </span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {/* Language Toggle & Theme Toggle */}
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={toggleLanguage}
                  tooltip={t('app.language')}
                >
                  <Languages className="h-4 w-4" />
                  <span>{language === 'en' ? 'العربية' : 'English'}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>

              <SidebarMenuItem>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <SidebarMenuButton tooltip={t('theme.toggle')}>
                      <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
                      <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
                      <span>{t('theme.toggle')}</span>
                    </SidebarMenuButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onClick={() => setTheme("light")}>
                      <Sun className={cn("h-4 w-4", isRTL ? "ml-2" : "mr-2")} />
                      {t('theme.light')}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setTheme("dark")}>
                      <Moon className={cn("h-4 w-4", isRTL ? "ml-2" : "mr-2")} />
                      {t('theme.dark')}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setTheme("system")}>
                      <Laptop className={cn("h-4 w-4", isRTL ? "ml-2" : "mr-2")} />
                      {t('theme.system')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className={cn(
                "w-full justify-between gap-2 px-2 h-auto py-1.5 min-w-0 text-sidebar-foreground hover:bg-sidebar-accent",
                collapsed && "justify-center px-0"
              )}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <Avatar
                  className={cn("h-8 w-8 shrink-0 transition-opacity", !isDismissed && "cursor-pointer hover:opacity-80")}
                  onClick={(e) => {
                    if (isDismissed) return;
                    e.stopPropagation();
                    const profileItem = navItems.find(item => item.url.endsWith('/profile'));
                    navigate(profileItem?.url || '/profile');
                    handleNavClick();
                  }}
                  title={isDismissed ? undefined : t('nav.profile')}
                >
                  <AvatarImage src={profile?.avatar_url || undefined} alt={displayName} />
                  <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                    {userInitials}
                  </AvatarFallback>
                </Avatar>
                {!collapsed && (
                  <div className="flex flex-col items-start text-start flex-1 min-w-0">
                    <span className="text-sm font-medium truncate w-full">{displayName}</span>
                    <span className={cn("text-xs", isDismissed ? "text-red-600 dark:text-red-400 font-semibold" : "text-muted-foreground")}>
                      {isDismissed ? (isRTL ? 'مرفود مؤقتاً' : 'Dismissed') : getRoleLabel(primaryRole, isRTL)}
                    </span>
                  </div>
                )}
              </div>
              {!collapsed && (
                <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align={isRTL ? 'start' : 'end'} side="top" className="w-56" dir={isRTL ? 'rtl' : 'ltr'}>
            <div className="px-2 py-1.5 text-start">
              <p className="text-sm font-medium truncate">{displayName}</p>
              <p className="text-xs text-muted-foreground truncate" dir="ltr">{user?.email}</p>
            </div>
            {!isDismissed && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => {
                  const profileItem = navItems.find(item => item.url.endsWith('/profile'));
                  navigate(profileItem?.url || '/profile');
                  handleNavClick();
                }}>
                  <User className={cn("h-4 w-4", isRTL ? "ml-2" : "mr-2")} />
                  {t('nav.profile')}
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleLogout} className="text-destructive">
              <LogOut className={cn("h-4 w-4", isRTL ? "ml-2" : "mr-2")} />
              {t('common.logout')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
