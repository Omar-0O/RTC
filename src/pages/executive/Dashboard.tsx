import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Building2,
  Bus,
  Calendar,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  Search,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useBranch } from '@/contexts/BranchContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useExecutivePeriod } from '@/hooks/useExecutivePeriod';
import { ExecutiveFilterBar } from '@/components/executive/ExecutiveFilterBar';
import { ExecutiveTrendsSection } from '@/components/executive/ExecutiveTrendsSection';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  buildExecutiveDashboardData,
  fetchExecutiveRawDataset,
  type ExecutiveRawDataset,
} from '@/services/executiveDashboard.service';
import type { CourseCompletionStatus } from '@/services/courseReports.service';
import {
  exportBranchesComparisonSheet,
  exportExecutiveCaravansSheet,
  exportExecutiveComprehensiveWorkbook,
  exportExecutiveCoursesSheet,
  exportExecutiveEventsSheet,
  exportExecutiveQuranSheet,
  exportExecutiveVolunteersSheet,
} from '@/utils/executiveExport';
import { getCaravanDisplayName, type CaravanLifecycleState } from '@/utils/caravanSchedule';
import { getRoleLabel } from '@/utils/roles';
import { cn } from '@/lib/utils';

type WorkspaceTab = 'branches' | 'trends' | 'courses' | 'quran' | 'caravans' | 'events' | 'volunteers';
type VolunteerLevelFilter = 'all' | 'responsible' | 'project_responsible';
type CaravanLifecycleFilter = 'all' | CaravanLifecycleState;

export default function ExecutiveDashboard() {
  const { primaryRole } = useAuth();
  const { activeBranch, branches, setActiveBranch } = useBranch();
  const { isRTL, language } = useLanguage();
  const navigate = useNavigate();

  const ar = useCallback((arabic: string, english: string) => (isRTL ? arabic : english), [isRTL]);
  const numLocale = language === 'ar' ? 'ar-EG' : 'en-US';

  // Guard: Technical Director (executive) and Admin may view this page
  useEffect(() => {
    if (primaryRole !== 'executive' && primaryRole !== 'admin') {
      navigate('/dashboard', { replace: true });
    }
  }, [primaryRole, navigate]);

  const [dataset, setDataset] = useState<ExecutiveRawDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const { period, setPeriod, customMonth, setCustomMonth } = useExecutivePeriod();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('branches');
  const tabsSectionRef = useRef<HTMLDivElement | null>(null);

  // Tab-local search & filters
  const [courseSearch, setCourseSearch] = useState('');
  const [courseStatusFilter, setCourseStatusFilter] = useState<'all' | 'completed' | 'incomplete' | CourseCompletionStatus>('all');
  const [quranSearch, setQuranSearch] = useState('');
  const [quranHealthFilter, setQuranHealthFilter] = useState<'all' | 'no_sessions'>('all');
  const [caravanLifecycleFilter, setCaravanLifecycleFilter] = useState<CaravanLifecycleFilter>('all');
  const [volunteerLevelFilter, setVolunteerLevelFilter] = useState<VolunteerLevelFilter>('all');
  const [volunteerSearch, setVolunteerSearch] = useState('');

  const jumpToTab = useCallback((tab: WorkspaceTab) => {
    setActiveTab(tab);
    requestAnimationFrame(() => {
      const el = tabsSectionRef.current;
      if (!el) return;
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    });
  }, []);

  const loadData = useCallback(async () => {
    if (branches.length === 0) return;
    setLoading(true);
    try {
      const raw = await fetchExecutiveRawDataset(branches, activeBranch?.id ?? null);
      setDataset(raw);
    } catch (error) {
      console.error('Error loading Technical Director data:', error);
      toast.error(ar('فشل تحميل بيانات الفروع', 'Failed to load branch data'));
    } finally {
      setLoading(false);
    }
  }, [activeBranch?.id, branches, ar]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const data = useMemo(() => {
    if (!dataset) return null;
    return buildExecutiveDashboardData(dataset, period, customMonth);
  }, [dataset, period, customMonth]);

  const branchNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of branches) {
      map.set(b.id, isRTL ? b.name_ar || b.name : b.name || b.name_ar);
    }
    return map;
  }, [branches, isRTL]);

  const branchLabel = activeBranch
    ? (isRTL ? activeBranch.name_ar || activeBranch.name : activeBranch.name)
    : ar('كل الفروع', 'All Branches');

  const exportOpts = useMemo(
    () =>
      data
        ? {
            data,
            branches,
            activeBranch,
            period,
            customMonth,
            isRTL,
          }
        : null,
    [data, branches, activeBranch, period, customMonth, isRTL],
  );

  const runExport = (fn: () => void, successAr: string, successEn: string) => {
    try {
      fn();
      toast.success(ar(successAr, successEn));
    } catch (error) {
      console.error('Executive export failed:', error);
      toast.error(ar('حدث خطأ أثناء تصدير الشيت', 'Failed to export Excel file'));
    }
  };

  // Filtered tab datasets
  const filteredCourses = useMemo(() => {
    if (!data) return [];
    const q = courseSearch.trim().toLowerCase();
    return data.courses.filter((c) => {
      if (courseStatusFilter === 'completed' && c.status !== 'completed') return false;
      if (courseStatusFilter === 'incomplete' && c.status === 'completed') return false;
      if (
        courseStatusFilter !== 'all' &&
        courseStatusFilter !== 'completed' &&
        courseStatusFilter !== 'incomplete' &&
        c.status !== courseStatusFilter
      ) {
        return false;
      }
      if (!q) return true;
      const bName = c.branchId ? (branchNameMap.get(c.branchId) ?? '') : '';
      return (
        c.name.toLowerCase().includes(q) ||
        c.committeeName.toLowerCase().includes(q) ||
        c.committeeNameAr.toLowerCase().includes(q) ||
        c.trainerName.toLowerCase().includes(q) ||
        bName.toLowerCase().includes(q)
      );
    });
  }, [data, courseSearch, courseStatusFilter, branchNameMap]);

  const filteredQuran = useMemo(() => {
    if (!data) return [];
    const q = quranSearch.trim().toLowerCase();
    return data.quranCircles.filter((c) => {
      if (quranHealthFilter === 'no_sessions' && c.healthStatus !== 'no_sessions') return false;
      if (!q) return true;
      const bName = c.branchId ? (branchNameMap.get(c.branchId) ?? '') : '';
      return (
        c.name.toLowerCase().includes(q) ||
        c.teacherName.toLowerCase().includes(q) ||
        bName.toLowerCase().includes(q)
      );
    });
  }, [data, quranSearch, quranHealthFilter, branchNameMap]);

  const filteredCaravans = useMemo(() => {
    if (!data) return [];
    if (caravanLifecycleFilter === 'all') return data.caravans;
    return data.caravans.filter((c) => c.lifecycle === caravanLifecycleFilter);
  }, [data, caravanLifecycleFilter]);

  const filteredVolunteers = useMemo(() => {
    if (!data) return [];
    const q = volunteerSearch.trim().toLowerCase();
    return data.volunteers.filter((v) => {
      if (volunteerLevelFilter !== 'all' && v.level !== volunteerLevelFilter) return false;
      if (!q) return true;
      return (
        v.fullName.toLowerCase().includes(q) ||
        v.fullNameAr.toLowerCase().includes(q) ||
        v.branchName.toLowerCase().includes(q) ||
        v.branchNameAr.toLowerCase().includes(q) ||
        v.committeeName.toLowerCase().includes(q) ||
        v.committeeNameAr.toLowerCase().includes(q) ||
        (v.phone ?? '').toLowerCase().includes(q)
      );
    });
  }, [data, volunteerLevelFilter, volunteerSearch]);

  const attentionSummary = useMemo(() => {
    if (!data) {
      return { unrecordedCaravans: 0, stoppedCourses: 0, quranNoSessions: 0, hasAny: false };
    }
    const unrecordedCaravans = data.caravansKpis.unrecordedCaravans;
    const stoppedCourses = data.coursesKpis.stoppedCourses;
    const quranNoSessions = data.quranCircles.filter((c) => c.healthStatus === 'no_sessions').length;
    return {
      unrecordedCaravans,
      stoppedCourses,
      quranNoSessions,
      hasAny: unrecordedCaravans > 0 || stoppedCourses > 0 || quranNoSessions > 0,
    };
  }, [data]);

  const getAttendanceToneClass = (rate: number) => {
    if (rate >= 75) return 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';
    if (rate >= 50) return 'bg-amber-500/12 text-amber-800 dark:text-amber-300';
    return 'bg-rose-500/12 text-rose-700 dark:text-rose-300';
  };

  const getCancellationToneClass = (rate: number) => {
    if (rate <= 10) return 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';
    if (rate <= 25) return 'bg-amber-500/12 text-amber-800 dark:text-amber-300';
    return 'bg-rose-500/12 text-rose-700 dark:text-rose-300';
  };

  const renderCourseStatusBadge = (status: CourseCompletionStatus) => {
    if (status === 'completed') {
      return (
        <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25 font-medium">
          {ar('كمّل', 'Completed')}
        </Badge>
      );
    }
    if (status === 'in_progress') {
      return (
        <Badge variant="outline" className="bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25 font-medium">
          {ar('جاري حالياً', 'In Progress')}
        </Badge>
      );
    }
    if (status === 'stopped') {
      return (
        <Badge variant="outline" className="bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25 font-medium">
          {ar('متوقف / مكمّلش', 'Stopped')}
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="text-muted-foreground font-medium">
        {ar('لم يبدأ', 'Not Started')}
      </Badge>
    );
  };

  const renderCaravanLifecycleBadge = (lifecycle: CaravanLifecycleState) => {
    if (lifecycle === 'completed') {
      return (
        <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25 font-medium">
          {ar('مكتملة', 'Completed')}
        </Badge>
      );
    }
    if (lifecycle === 'unrecorded') {
      return (
        <Badge variant="outline" className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35 gap-1 font-medium">
          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          {ar('لم يتم تسجيلها', 'Unrecorded')}
        </Badge>
      );
    }
    if (lifecycle === 'upcoming') {
      return (
        <Badge variant="outline" className="bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25 font-medium">
          {ar('مجدولة مسبقاً', 'Scheduled')}
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25 font-medium">
        {ar('ملغاة', 'Cancelled')}
      </Badge>
    );
  };

  const renderVolunteerLevelBadge = (level: 'responsible' | 'project_responsible') => {
    if (level === 'responsible') {
      return (
        <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25 font-medium">
          {ar('مسؤول', 'Responsible')}
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25 font-medium">
        {ar('مشروع مسؤول', 'Project Responsible')}
      </Badge>
    );
  };

  const getCaravanTypeLabel = (type: string | null) => {
    switch (type) {
      case 'food_distribution':
        return ar('إطعام', 'Food Distribution');
      case 'charity_market':
        return ar('سوق خيري', 'Charity Market');
      case 'food_and_charity_market':
        return ar('إطعام وسوق خيري', 'Food & Charity Market');
      case 'eid_carnival':
        return ar('كرنفال العيد', 'Eid Carnival');
      case 'other':
        return ar('أخرى', 'Other');
      default:
        return ar('غير محدد', 'TBD');
    }
  };

  const buildCaravanSubtitle = (kpis: typeof data extends null ? never : NonNullable<typeof data>['caravansKpis']) => {
    const parts: string[] = [];
    if (kpis.foodCaravans > 0) parts.push(ar(`${kpis.foodCaravans} إطعام`, `${kpis.foodCaravans} food`));
    if (kpis.charityMarketCaravans > 0) parts.push(ar(`${kpis.charityMarketCaravans} سوق خيري`, `${kpis.charityMarketCaravans} market`));
    if (kpis.combinedCaravans > 0) parts.push(ar(`${kpis.combinedCaravans} إطعام وسوق خيري`, `${kpis.combinedCaravans} food & market`));
    if (kpis.otherCaravans > 0) parts.push(ar(`${kpis.otherCaravans} أخرى`, `${kpis.otherCaravans} other`));
    if (parts.length === 0) return ar(`${kpis.totalParticipants} مشارك`, `${kpis.totalParticipants} participants`);
    return `${parts.join(' • ')}`;
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6 pb-12 min-w-0" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Clean Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
        <div className="space-y-1 min-w-0">
          <h1 className="text-xl sm:text-3xl font-bold tracking-tight [text-wrap:balance]">
            {ar('ملخص الفروع', 'Branches Overview')}
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            {ar(`النطاق الحالي: ${branchLabel}`, `Current scope: ${branchLabel}`)}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full md:w-auto">
          <Button
            type="button"
            disabled={loading || !exportOpts}
            onClick={() =>
              exportOpts &&
              runExport(
                () => exportExecutiveComprehensiveWorkbook(exportOpts),
                'تم تحميل التقرير الشامل بنجاح (6 شيتات)',
                'Comprehensive 6-sheet Excel report downloaded',
              )
            }
            className="gap-1.5 sm:gap-2 rounded-xl min-h-11 sm:min-h-10 px-3 sm:px-4 text-xs sm:text-sm"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{ar('تقرير شامل Excel', 'Full Excel Report')}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            asChild
            className="gap-1.5 sm:gap-2 rounded-xl min-h-11 sm:min-h-10 px-3 sm:px-4 text-xs sm:text-sm"
          >
            <Link to="/executive/exports">
              <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{ar('الشيتات', 'Sheets')}</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* 1-Tap Branch Pills + Synced Period Bar */}
      <ExecutiveFilterBar
        branches={branches}
        activeBranch={activeBranch}
        onSelectBranch={setActiveBranch}
        period={period}
        onChangePeriod={setPeriod}
        customMonth={customMonth}
        onChangeCustomMonth={setCustomMonth}
        onRefresh={() => void loadData()}
        loading={loading}
        isRTL={isRTL}
      />

      {loading || !data || !exportOpts ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {/* Smart "Needs Attention" Strip */}
          {attentionSummary.hasAny && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] px-3.5 py-3 text-xs sm:text-sm">
              <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-medium shrink-0">
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                <span>{ar('يحتاج متابعة:', 'Needs attention:')}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {attentionSummary.unrecordedCaravans > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCaravanLifecycleFilter('unrecorded');
                      jumpToTab('caravans');
                    }}
                    className="h-8 rounded-xl bg-background/85 border-amber-500/35 text-amber-900 dark:text-amber-200 hover:bg-amber-500/15 text-xs gap-1.5"
                  >
                    <Bus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {ar(
                        `${attentionSummary.unrecordedCaravans} قافلة لم تُسجّل`,
                        `${attentionSummary.unrecordedCaravans} unrecorded caravans`,
                      )}
                    </span>
                  </Button>
                )}
                {attentionSummary.stoppedCourses > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCourseStatusFilter('stopped');
                      jumpToTab('courses');
                    }}
                    className="h-8 rounded-xl bg-background/85 border-rose-500/35 text-rose-800 dark:text-rose-200 hover:bg-rose-500/10 text-xs gap-1.5"
                  >
                    <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {ar(
                        `${attentionSummary.stoppedCourses} كورس متوقف`,
                        `${attentionSummary.stoppedCourses} stopped courses`,
                      )}
                    </span>
                  </Button>
                )}
                {attentionSummary.quranNoSessions > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setQuranHealthFilter('no_sessions');
                      jumpToTab('quran');
                    }}
                    className="h-8 rounded-xl bg-background/85 border-amber-500/35 text-amber-900 dark:text-amber-200 hover:bg-amber-500/15 text-xs gap-1.5"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {ar(
                        `${attentionSummary.quranNoSessions} حلقة قرآن بدون جلسات`,
                        `${attentionSummary.quranNoSessions} Quran circles with no sessions`,
                      )}
                    </span>
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Clean, Instant-Read 5 Quick Summary Cards (Compact 2-Col Mobile Grid) */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
            <Card
              role="button"
              tabIndex={0}
              onClick={() => jumpToTab('courses')}
              onKeyDown={(e) => e.key === 'Enter' && jumpToTab('courses')}
              className={cn(
                'border-border/60 shadow-none transition-all cursor-pointer hover:border-blue-500/40 hover:bg-muted/15 rounded-2xl',
                activeTab === 'courses' && 'border-blue-500/50 bg-blue-500/[0.03]',
              )}
            >
              <CardContent className="p-3 sm:p-4 space-y-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">{ar('الكورسات', 'Courses')}</span>
                  <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
                    <GraduationCap className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <div className="text-xl sm:text-2xl font-bold tabular-nums">
                  {data.coursesKpis.totalCourses.toLocaleString(numLocale)}
                </div>
                <p className="text-[11px] sm:text-xs text-muted-foreground leading-relaxed">
                  {ar(
                    `${data.coursesKpis.completedCourses} كمّل • ${data.coursesKpis.incompleteCourses} مكمّلش • حضور ${data.coursesKpis.beneficiaryAttendanceRate}%`,
                    `${data.coursesKpis.completedCourses} done • ${data.coursesKpis.incompleteCourses} inc • ${data.coursesKpis.beneficiaryAttendanceRate}% att`,
                  )}
                </p>
              </CardContent>
            </Card>

            <Card
              role="button"
              tabIndex={0}
              onClick={() => jumpToTab('quran')}
              onKeyDown={(e) => e.key === 'Enter' && jumpToTab('quran')}
              className={cn(
                'border-border/60 shadow-none transition-all cursor-pointer hover:border-emerald-500/40 hover:bg-muted/15 rounded-2xl',
                activeTab === 'quran' && 'border-emerald-500/50 bg-emerald-500/[0.03]',
              )}
            >
              <CardContent className="p-3 sm:p-4 space-y-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">{ar('حلقات القرآن', 'Quran Circles')}</span>
                  <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <div className="text-xl sm:text-2xl font-bold tabular-nums">
                  {data.quranKpis.totalCircles.toLocaleString(numLocale)}
                </div>
                <p className="text-[11px] sm:text-xs text-muted-foreground leading-relaxed">
                  {ar(
                    `${data.quranKpis.totalEnrolled} مستفيد • حضور ${data.quranKpis.overallAttendanceRate}%`,
                    `${data.quranKpis.totalEnrolled} enrolled • ${data.quranKpis.overallAttendanceRate}% att`,
                  )}
                </p>
              </CardContent>
            </Card>

            <Card
              role="button"
              tabIndex={0}
              onClick={() => jumpToTab('caravans')}
              onKeyDown={(e) => e.key === 'Enter' && jumpToTab('caravans')}
              className={cn(
                'border-border/60 shadow-none transition-all cursor-pointer hover:border-amber-500/40 hover:bg-muted/15 rounded-2xl',
                activeTab === 'caravans' && 'border-amber-500/50 bg-amber-500/[0.03]',
              )}
            >
              <CardContent className="p-3 sm:p-4 space-y-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">{ar('القوافل', 'Caravans')}</span>
                  <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 shrink-0">
                    <Bus className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <div className="text-xl sm:text-2xl font-bold tabular-nums">
                  {data.caravansKpis.totalCaravans.toLocaleString(numLocale)}
                </div>
                <p className="text-[11px] sm:text-xs text-muted-foreground leading-relaxed">
                  {buildCaravanSubtitle(data.caravansKpis)}
                </p>
              </CardContent>
            </Card>

            <Card
              role="button"
              tabIndex={0}
              onClick={() => jumpToTab('events')}
              onKeyDown={(e) => e.key === 'Enter' && jumpToTab('events')}
              className={cn(
                'border-border/60 shadow-none transition-all cursor-pointer hover:border-purple-500/40 hover:bg-muted/15 rounded-2xl',
                activeTab === 'events' && 'border-purple-500/50 bg-purple-500/[0.03]',
              )}
            >
              <CardContent className="p-3 sm:p-4 space-y-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">{ar('الفعاليات', 'Events')}</span>
                  <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 shrink-0">
                    <Calendar className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <div className="text-xl sm:text-2xl font-bold tabular-nums">
                  {data.eventsKpis.totalEvents.toLocaleString(numLocale)}
                </div>
                <p className="text-[11px] sm:text-xs text-muted-foreground leading-relaxed">
                  {ar(
                    `${data.eventsKpis.totalParticipants} مشارك ومستفيد`,
                    `${data.eventsKpis.totalParticipants} participants`,
                  )}
                </p>
              </CardContent>
            </Card>

            <Card
              role="button"
              tabIndex={0}
              onClick={() => jumpToTab('volunteers')}
              onKeyDown={(e) => e.key === 'Enter' && jumpToTab('volunteers')}
              className={cn(
                'col-span-2 lg:col-span-1 border-border/60 shadow-none transition-all cursor-pointer hover:border-indigo-500/40 hover:bg-muted/15 rounded-2xl',
                activeTab === 'volunteers' && 'border-indigo-500/50 bg-indigo-500/[0.03]',
              )}
            >
              <CardContent className="p-3 sm:p-4 space-y-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">{ar('المسؤولون والمشاريع', 'Leadership')}</span>
                  <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
                    <Users className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <div className="text-xl sm:text-2xl font-bold tabular-nums">
                  {data.volunteersKpis.totalVolunteers.toLocaleString(numLocale)}
                </div>
                <p className="text-[11px] sm:text-xs text-muted-foreground leading-relaxed">
                  {ar(
                    `${data.volunteersKpis.responsibleCount} مسؤول • ${data.volunteersKpis.projectResponsibleCount} مشروع`,
                    `${data.volunteersKpis.responsibleCount} resp • ${data.volunteersKpis.projectResponsibleCount} proj`,
                  )}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Single-Row Horizontally Scrollable Navigation Tabs */}
          <div ref={tabsSectionRef} className="scroll-mt-4">
          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as WorkspaceTab)}
            className="space-y-4 sm:space-y-5"
          >
            <TabsList className="w-full justify-start overflow-x-auto h-auto flex-nowrap snap-x snap-proximity gap-1 rounded-2xl bg-muted/35 p-1.5 border border-border/50">
              <TabsTrigger value="branches" className="shrink-0 whitespace-nowrap snap-start rounded-xl gap-1.5 px-3.5 min-h-10 sm:min-h-9 text-xs sm:text-sm data-[state=active]:border data-[state=active]:border-border/70">
                <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {ar('الفروع', 'Branches')}
              </TabsTrigger>
              <TabsTrigger value="trends" className="shrink-0 whitespace-nowrap snap-start rounded-xl gap-1.5 px-3.5 min-h-10 sm:min-h-9 text-xs sm:text-sm data-[state=active]:border data-[state=active]:border-border/70">
                <TrendingUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                {ar('التطور الشهري', 'Monthly Trends')}
              </TabsTrigger>
              <TabsTrigger value="courses" className="shrink-0 whitespace-nowrap snap-start rounded-xl gap-1.5 px-3.5 min-h-10 sm:min-h-9 text-xs sm:text-sm data-[state=active]:border data-[state=active]:border-border/70">
                <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
                {ar('الكورسات', 'Courses')}
                <span className="text-[11px] opacity-70 tabular-nums">({data.courses.length})</span>
              </TabsTrigger>
              <TabsTrigger value="quran" className="shrink-0 whitespace-nowrap snap-start rounded-xl gap-1.5 px-3.5 min-h-10 sm:min-h-9 text-xs sm:text-sm data-[state=active]:border data-[state=active]:border-border/70">
                <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                {ar('القرآن', 'Quran')}
                <span className="text-[11px] opacity-70 tabular-nums">({data.quranCircles.length})</span>
              </TabsTrigger>
              <TabsTrigger value="caravans" className="shrink-0 whitespace-nowrap snap-start rounded-xl gap-1.5 px-3.5 min-h-10 sm:min-h-9 text-xs sm:text-sm data-[state=active]:border data-[state=active]:border-border/70">
                <Bus className="h-4 w-4 shrink-0" aria-hidden="true" />
                {ar('القوافل', 'Caravans')}
                <span className="text-[11px] opacity-70 tabular-nums">({data.caravans.length})</span>
              </TabsTrigger>
              <TabsTrigger value="events" className="shrink-0 whitespace-nowrap snap-start rounded-xl gap-1.5 px-3.5 min-h-10 sm:min-h-9 text-xs sm:text-sm data-[state=active]:border data-[state=active]:border-border/70">
                <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                {ar('الفعاليات', 'Events')}
                <span className="text-[11px] opacity-70 tabular-nums">({data.events.length})</span>
              </TabsTrigger>
              <TabsTrigger value="volunteers" className="shrink-0 whitespace-nowrap snap-start rounded-xl gap-1.5 px-3.5 min-h-10 sm:min-h-9 text-xs sm:text-sm data-[state=active]:border data-[state=active]:border-border/70">
                <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                {ar('المسؤولون والمشاريع', 'Leadership')}
                <span className="text-[11px] opacity-70 tabular-nums">({data.volunteers.length})</span>
              </TabsTrigger>
            </TabsList>

            {/* View 1: Easy-to-Read Side-by-Side Branch Cards */}
            <TabsContent value="branches" className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">
                  {ar('مقارنة مبسطة لأرقام كل فرع على حدة', 'Side-by-side summary of each branch')}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    runExport(
                      () => exportBranchesComparisonSheet(exportOpts),
                      'تم تحميل شيت مقارنة الفروع',
                      'Branches summary downloaded',
                    )
                  }
                  className="gap-1.5 rounded-xl self-start sm:self-auto"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {ar('تصدير مقارنة الفروع', 'Export Branches')}
                </Button>
              </div>

              <div className={cn(
                'grid grid-cols-1 gap-4',
                data.branchSummaries.length === 2 ? 'lg:grid-cols-2' : data.branchSummaries.length >= 3 ? 'lg:grid-cols-3' : '',
              )}>
                {data.branchSummaries.map((bs) => {
                  const branchObj = branches.find((b) => b.id === bs.branchId);
                  const isSelected = activeBranch?.id === bs.branchId;
                  const bName = isRTL ? bs.branchNameAr || bs.branchName : bs.branchName || bs.branchNameAr;
                  return (
                    <Card
                      key={bs.branchId}
                      className={cn(
                        'border-border/60 shadow-none rounded-2xl flex flex-col justify-between transition-colors',
                        isSelected && 'border-primary/50 bg-primary/[0.02]',
                      )}
                    >
                      <CardHeader className="pb-3">
                        <div className="flex items-center justify-between gap-2">
                          <CardTitle className="text-lg font-bold flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                              <Building2 className="h-4 w-4" aria-hidden="true" />
                            </span>
                            {bName}
                          </CardTitle>
                          {bs.caravans.unrecordedCaravans > 0 && (
                            <Badge variant="outline" className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35 gap-1 text-xs">
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              {bs.caravans.unrecordedCaravans} {ar('قافلة لم تُسجّل', 'unrecorded')}
                            </Badge>
                          )}
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-3 pt-0">
                        {/* Courses Row */}
                        <div className="rounded-xl bg-muted/25 px-3.5 py-2.5 space-y-1.5">
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium flex items-center gap-1.5">
                              <GraduationCap className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                              {ar('الكورسات', 'Courses')}
                            </span>
                            <span className="font-bold tabular-nums">{bs.courses.totalCourses}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <span>
                              {ar(
                                `كمّل ${bs.courses.completedCourses} • مكمّلش ${bs.courses.incompleteCourses} • ${bs.courses.totalRegistered} مستفيد`,
                                `${bs.courses.completedCourses} done • ${bs.courses.incompleteCourses} inc • ${bs.courses.totalRegistered} ben`,
                              )}
                            </span>
                            {bs.courses.totalCourses > 0 && (
                              <>
                                <span
                                  className={cn(
                                    'rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums',
                                    getAttendanceToneClass(bs.courses.beneficiaryAttendanceRate),
                                  )}
                                >
                                  {ar(`حضور ${bs.courses.beneficiaryAttendanceRate}%`, `Att ${bs.courses.beneficiaryAttendanceRate}%`)}
                                </span>
                                <span
                                  className={cn(
                                    'rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums',
                                    getCancellationToneClass(bs.courses.lectureCancellationRate),
                                  )}
                                >
                                  {ar(`إلغاء ${bs.courses.lectureCancellationRate}%`, `Canc ${bs.courses.lectureCancellationRate}%`)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Quran Row */}
                        <div className="rounded-xl bg-muted/25 px-3.5 py-2.5 space-y-1.5">
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium flex items-center gap-1.5">
                              <BookOpen className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                              {ar('حلقات القرآن', 'Quran Circles')}
                            </span>
                            <span className="font-bold tabular-nums">{bs.quran.totalCircles}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <span>
                              {ar(
                                `${bs.quran.totalEnrolled} مستفيد • ${bs.quran.totalSessions} جلسة`,
                                `${bs.quran.totalEnrolled} enrolled • ${bs.quran.totalSessions} sessions`,
                              )}
                            </span>
                            {bs.quran.totalCircles > 0 && (
                              <span
                                className={cn(
                                  'rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums',
                                  getAttendanceToneClass(bs.quran.overallAttendanceRate),
                                )}
                              >
                                {ar(`حضور ${bs.quran.overallAttendanceRate}%`, `Att ${bs.quran.overallAttendanceRate}%`)}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Caravans Row */}
                        <div className="rounded-xl bg-muted/25 px-3.5 py-2.5 space-y-1">
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium flex items-center gap-1.5">
                              <Bus className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                              {ar('القوافل', 'Caravans')}
                            </span>
                            <span className="font-bold tabular-nums">{bs.caravans.totalCaravans}</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {bs.caravans.totalCaravans === 0
                              ? ar('لا توجد قوافل مسجلة', 'No caravans recorded')
                              : `${buildCaravanSubtitle(bs.caravans)} • ${bs.caravans.totalParticipants} ${ar('مشارك', 'participants')}`}
                          </p>
                        </div>

                        {/* Events Row */}
                        <div className="rounded-xl bg-muted/25 px-3.5 py-2.5 flex items-center justify-between text-sm">
                          <span className="font-medium flex items-center gap-1.5">
                            <Calendar className="h-4 w-4 text-purple-600 dark:text-purple-400" aria-hidden="true" />
                            {ar('الفعاليات', 'Events')}
                          </span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            <strong className="text-sm text-foreground">{bs.events.totalEvents}</strong>
                            {bs.events.totalParticipants > 0 && ` (${bs.events.totalParticipants} ${ar('مشارك', 'part')})`}
                          </span>
                        </div>

                        {/* Leadership Row */}
                        <div className="rounded-xl bg-muted/25 px-3.5 py-2.5 space-y-1">
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium flex items-center gap-1.5">
                              <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                              {ar('المسؤولون والمشاريع', 'Leadership')}
                            </span>
                            <span className="font-bold tabular-nums">{bs.volunteers.totalVolunteers}</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {ar(
                              `${bs.volunteers.responsibleCount} مسؤول • ${bs.volunteers.projectResponsibleCount} مشروع مسؤول`,
                              `${bs.volunteers.responsibleCount} responsible • ${bs.volunteers.projectResponsibleCount} project resp`,
                            )}
                          </p>
                        </div>

                        {branchObj && (
                          <Button
                            type="button"
                            variant={isSelected ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setActiveBranch(isSelected ? null : branchObj)}
                            className="w-full min-h-11 sm:min-h-9 rounded-xl mt-1"
                          >
                            {isSelected
                              ? ar('عرض كل الفروع', 'Show All Branches')
                              : ar(`التركيز على فرع ${bName}`, `Focus on ${bName}`)}
                          </Button>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </TabsContent>

            {/* View 2: Month-by-Month Trends */}
            <TabsContent value="trends">
              <ExecutiveTrendsSection
                monthlyTrends={data.monthlyTrends}
                branchMonthlyTrends={data.branchMonthlyTrends}
                branches={branches}
                activeBranch={activeBranch}
                isRTL={isRTL}
              />
            </TabsContent>

            {/* View 3: Courses */}
            <TabsContent value="courses">
              <Card className="border-border/60 shadow-none rounded-2xl">
                <CardHeader className="pb-4 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25">
                        {ar(`كمّل: ${data.coursesKpis.completedCourses}`, `Done: ${data.coursesKpis.completedCourses}`)}
                      </Badge>
                      <Badge variant="outline" className="bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25">
                        {ar(`جاري: ${data.coursesKpis.inProgressCourses}`, `Active: ${data.coursesKpis.inProgressCourses}`)}
                      </Badge>
                      <Badge variant="outline" className="bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25">
                        {ar(`متوقف: ${data.coursesKpis.stoppedCourses}`, `Stopped: ${data.coursesKpis.stoppedCourses}`)}
                      </Badge>
                      <Badge variant="outline" className="text-muted-foreground">
                        {ar(`لم يبدأ: ${data.coursesKpis.notStartedCourses}`, `Not Started: ${data.coursesKpis.notStartedCourses}`)}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          runExport(
                            () => exportExecutiveCoursesSheet(exportOpts),
                            'تم تحميل شيت الكورسات',
                            'Courses Excel downloaded',
                          )
                        }
                        className="gap-1.5 rounded-xl"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        {ar('شيت الكورسات', 'Export Courses')}
                      </Button>
                      <Button type="button" variant="ghost" size="sm" asChild className="gap-1 rounded-xl">
                        <Link to="/courses/reports">
                          {ar('التقرير التفصيلي', 'Full Report')}
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative flex-1 min-w-[220px]">
                      <Search className="absolute top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground ltr:left-3 rtl:right-3" />
                      <Input
                        value={courseSearch}
                        onChange={(e) => setCourseSearch(e.target.value)}
                        placeholder={ar('بحث باسم الكورس، الفرع، اللجنة، المدرب...', 'Search course, branch, committee, trainer...')}
                        className="ltr:pl-9 rtl:pr-9 rounded-xl"
                      />
                    </div>
                    <Select
                      value={courseStatusFilter}
                      onValueChange={(v) =>
                        setCourseStatusFilter(v as 'all' | 'completed' | 'incomplete' | CourseCompletionStatus)
                      }
                      dir={isRTL ? 'rtl' : 'ltr'}
                    >
                      <SelectTrigger className="w-full sm:w-[190px] rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{ar('كل الحالات', 'All Statuses')}</SelectItem>
                        <SelectItem value="completed">{ar('كمّل فقط', 'Completed')}</SelectItem>
                        <SelectItem value="incomplete">{ar('مكمّلش (الكل)', 'Incomplete (All)')}</SelectItem>
                        <SelectItem value="in_progress">{ar('جاري حالياً', 'In Progress')}</SelectItem>
                        <SelectItem value="stopped">{ar('متوقف / مكمّلش', 'Stopped')}</SelectItem>
                        <SelectItem value="not_started">{ar('لم يبدأ', 'Not Started')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {filteredCourses.length === 0 ? (
                    <p className="text-center text-muted-foreground py-14 text-sm border-t border-border/50">
                      {ar('لا توجد كورسات مطابقة', 'No matching courses')}
                    </p>
                  ) : (
                    <>
                      {/* Mobile Courses Cards */}
                      <div className="divide-y divide-border/50 border-t border-border/50 md:hidden">
                        {filteredCourses.map((c) => (
                          <div key={c.id} className="p-3.5 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-semibold text-sm leading-snug break-words">{c.name}</div>
                                <div className="text-xs text-muted-foreground mt-0.5">
                                  {(c.branchId && branchNameMap.get(c.branchId)) || '—'} •{' '}
                                  {isRTL ? c.committeeNameAr || c.committeeName : c.committeeName || c.committeeNameAr}
                                  {c.trainerName ? ` • ${c.trainerName}` : ''}
                                </div>
                              </div>
                              <div className="shrink-0">{renderCourseStatusBadge(c.status)}</div>
                            </div>

                            <div className="space-y-1">
                              <div className="flex justify-between text-xs tabular-nums">
                                <span className="text-muted-foreground">{ar('المحاضرات', 'Lectures')}</span>
                                <span>
                                  {c.completedLectures} / {c.totalLectures} ({c.completionRate}%)
                                </span>
                              </div>
                              <Progress value={c.completionRate} className="h-1.5" />
                            </div>

                            <div className="grid grid-cols-3 gap-2 text-center text-xs">
                              <div className="rounded-lg bg-muted/25 px-2 py-1.5">
                                <span className="text-[11px] text-muted-foreground block">{ar('المستفيدون', 'Benef.')}</span>
                                <span className="font-semibold tabular-nums">{c.registeredCount}</span>
                              </div>
                              <div className="rounded-lg bg-muted/25 px-2 py-1.5">
                                <span className="text-[11px] text-muted-foreground block">{ar('الحضور', 'Att.')}</span>
                                <span className="font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                                  {c.attendanceRate}%
                                </span>
                              </div>
                              <div className="rounded-lg bg-muted/25 px-2 py-1.5">
                                <span className="text-[11px] text-muted-foreground block">{ar('الإلغاء', 'Canc.')}</span>
                                <span
                                  className={cn(
                                    'font-semibold tabular-nums',
                                    c.cancelledLectures > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-muted-foreground',
                                  )}
                                >
                                  {c.cancelledLectures > 0 ? `${c.cancellationRate}%` : '0%'}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Courses Table */}
                      <div
                        tabIndex={0}
                        role="region"
                        aria-label={ar('جدول الكورسات', 'Courses Table')}
                        className="hidden md:block overflow-x-auto border-t border-border/50"
                      >
                      <Table>
                        <TableHeader className="bg-muted/30">
                          <TableRow className="hover:bg-transparent">
                            <TableHead className="py-3">{ar('الفرع', 'Branch')}</TableHead>
                            <TableHead className="py-3">{ar('الكورس', 'Course')}</TableHead>
                            <TableHead className="py-3">{ar('اللجنة / المدرب', 'Committee / Trainer')}</TableHead>
                            <TableHead className="py-3">{ar('الحالة', 'Status')}</TableHead>
                            <TableHead className="py-3">{ar('المحاضرات', 'Lectures')}</TableHead>
                            <TableHead className="text-center py-3">{ar('المستفيدون', 'Beneficiaries')}</TableHead>
                            <TableHead className="text-center py-3">{ar('الحضور %', 'Attendance')}</TableHead>
                            <TableHead className="text-center py-3">{ar('الإلغاء %', 'Cancelled')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredCourses.map((c) => (
                            <TableRow key={c.id} className="hover:bg-muted/30">
                              <TableCell className="py-3 text-xs whitespace-nowrap font-medium text-muted-foreground">
                                {(c.branchId && branchNameMap.get(c.branchId)) || '—'}
                              </TableCell>
                              <TableCell className="py-3 font-medium min-w-[180px]">{c.name}</TableCell>
                              <TableCell className="py-3 text-xs">
                                <div>{isRTL ? c.committeeNameAr || c.committeeName : c.committeeName || c.committeeNameAr}</div>
                                <div className="text-muted-foreground mt-0.5">{c.trainerName || '—'}</div>
                              </TableCell>
                              <TableCell className="py-3 whitespace-nowrap">
                                {renderCourseStatusBadge(c.status)}
                              </TableCell>
                              <TableCell className="py-3 min-w-[140px]">
                                <div className="flex justify-between text-xs tabular-nums mb-1.5">
                                  <span>{c.completedLectures} / {c.totalLectures}</span>
                                  <span className="text-muted-foreground">{c.completionRate}%</span>
                                </div>
                                <Progress value={c.completionRate} className="h-1.5" />
                              </TableCell>
                              <TableCell className="py-3 text-center font-semibold tabular-nums">
                                {c.registeredCount}
                              </TableCell>
                              <TableCell className="py-3 text-center text-xs tabular-nums font-medium text-blue-600 dark:text-blue-400">
                                {c.attendanceRate}% ({c.presentCount})
                              </TableCell>
                              <TableCell className="py-3 text-center text-xs tabular-nums">
                                {c.cancelledLectures > 0 ? (
                                  <span className="text-rose-600 dark:text-rose-400 font-medium">
                                    {c.cancellationRate}% ({c.cancelledLectures})
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">0%</span>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* View 4: Quran Circles */}
            <TabsContent value="quran">
              <Card className="border-border/60 shadow-none rounded-2xl">
                <CardHeader className="pb-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                      <Search className="absolute top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground ltr:left-3 rtl:right-3" />
                      <Input
                        value={quranSearch}
                        onChange={(e) => setQuranSearch(e.target.value)}
                        placeholder={ar('بحث باسم الحلقة، المحفظ، الفرع...', 'Search circle, teacher, branch...')}
                        className="ltr:pl-9 rtl:pr-9 rounded-xl"
                      />
                    </div>
                    {quranHealthFilter === 'no_sessions' && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setQuranHealthFilter('all')}
                        className="gap-1.5 rounded-xl border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-200 text-xs self-start sm:self-auto"
                      >
                        <span>{ar('بدون جلسات فقط', 'No sessions only')}</span>
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          runExport(
                            () => exportExecutiveQuranSheet(exportOpts),
                            'تم تحميل شيت حلقات القرآن',
                            'Quran Excel downloaded',
                          )
                        }
                        className="gap-1.5 rounded-xl"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        {ar('شيت الحلقات', 'Export Quran')}
                      </Button>
                      <Button type="button" variant="ghost" size="sm" asChild className="gap-1 rounded-xl">
                        <Link to="/admin/quran-reports">
                          {ar('التقرير التفصيلي', 'Full Report')}
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {filteredQuran.length === 0 ? (
                    <p className="text-center text-muted-foreground py-14 text-sm border-t border-border/50">
                      {ar('لا توجد حلقات مطابقة', 'No matching Quran circles')}
                    </p>
                  ) : (
                    <>
                      {/* Mobile Quran Cards */}
                      <div className="divide-y divide-border/50 border-t border-border/50 md:hidden">
                        {filteredQuran.map((q) => (
                          <div key={q.id} className="p-3.5 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-semibold text-sm leading-snug break-words">{q.name}</div>
                                <div className="text-xs text-muted-foreground mt-0.5">
                                  {(q.branchId && branchNameMap.get(q.branchId)) || '—'}
                                  {q.teacherName ? ` • ${q.teacherName}` : ''}
                                </div>
                              </div>
                              <div className="shrink-0">
                                {q.healthStatus === 'active' ? (
                                  <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25">
                                    {ar('نشطة', 'Active')}
                                  </Badge>
                                ) : q.healthStatus === 'no_sessions' ? (
                                  <Badge variant="outline" className="bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30">
                                    {ar('بدون جلسات', 'No Sessions')}
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-muted-foreground">
                                    {q.healthStatus === 'no_beneficiaries'
                                      ? ar('بدون مستفيدين', 'No Beneficiaries')
                                      : ar('متوقفة', 'Inactive')}
                                  </Badge>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-3 gap-2 text-center text-xs">
                              <div className="rounded-lg bg-muted/25 px-2 py-1.5">
                                <span className="text-[11px] text-muted-foreground block">{ar('المستفيدون', 'Enrolled')}</span>
                                <span className="font-semibold tabular-nums">
                                  {q.totalEnrolled} <span className="text-[10px] text-muted-foreground">({q.activeEnrolled})</span>
                                </span>
                              </div>
                              <div className="rounded-lg bg-muted/25 px-2 py-1.5">
                                <span className="text-[11px] text-muted-foreground block">{ar('الجلسات', 'Sessions')}</span>
                                <span className="font-semibold tabular-nums">{q.sessionsInPeriod}</span>
                              </div>
                              <div className="rounded-lg bg-muted/25 px-2 py-1.5">
                                <span className="text-[11px] text-muted-foreground block">{ar('الحضور', 'Att.')}</span>
                                <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                                  {q.attendanceRate}%
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Quran Table */}
                      <div
                        tabIndex={0}
                        role="region"
                        aria-label={ar('جدول حلقات القرآن', 'Quran Circles Table')}
                        className="hidden md:block overflow-x-auto border-t border-border/50"
                      >
                      <Table>
                        <TableHeader className="bg-muted/30">
                          <TableRow className="hover:bg-transparent">
                            <TableHead className="py-3">{ar('الفرع', 'Branch')}</TableHead>
                            <TableHead className="py-3">{ar('الحلقة', 'Circle')}</TableHead>
                            <TableHead className="py-3">{ar('المحفظ', 'Teacher')}</TableHead>
                            <TableHead className="text-center py-3">{ar('المستفيدون (نشط)', 'Enrolled (Active)')}</TableHead>
                            <TableHead className="text-center py-3">{ar('الجلسات', 'Sessions')}</TableHead>
                            <TableHead className="text-center py-3">{ar('الحضور الفعلي', 'Attendances')}</TableHead>
                            <TableHead className="text-center py-3">{ar('نسبة الحضور %', 'Attendance %')}</TableHead>
                            <TableHead className="py-3">{ar('الحالة', 'Status')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredQuran.map((q) => (
                            <TableRow key={q.id} className="hover:bg-muted/30">
                              <TableCell className="py-3 text-xs whitespace-nowrap font-medium text-muted-foreground">
                                {(q.branchId && branchNameMap.get(q.branchId)) || '—'}
                              </TableCell>
                              <TableCell className="py-3 font-medium">{q.name}</TableCell>
                              <TableCell className="py-3 text-xs">{q.teacherName || '—'}</TableCell>
                              <TableCell className="py-3 text-center tabular-nums font-medium">
                                {q.totalEnrolled}{' '}
                                <span className="text-xs text-muted-foreground font-normal">({q.activeEnrolled})</span>
                              </TableCell>
                              <TableCell className="py-3 text-center tabular-nums">{q.sessionsInPeriod}</TableCell>
                              <TableCell className="py-3 text-center tabular-nums">{q.actualAttendances}</TableCell>
                              <TableCell className="py-3 text-center tabular-nums font-medium text-emerald-600 dark:text-emerald-400">
                                {q.attendanceRate}%
                              </TableCell>
                              <TableCell className="py-3">
                                {q.healthStatus === 'active' ? (
                                  <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25">
                                    {ar('نشطة', 'Active')}
                                  </Badge>
                                ) : q.healthStatus === 'no_sessions' ? (
                                  <Badge variant="outline" className="bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30">
                                    {ar('بدون جلسات', 'No Sessions')}
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-muted-foreground">
                                    {q.healthStatus === 'no_beneficiaries'
                                      ? ar('بدون مستفيدين', 'No Beneficiaries')
                                      : ar('متوقفة', 'Inactive')}
                                  </Badge>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* View 5: Caravans (Food Distribution + Charity Market + Other) */}
            <TabsContent value="caravans">
              <Card className="border-border/60 shadow-none rounded-2xl">
                <CardHeader className="pb-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30">
                      {ar(`إطعام: ${data.caravansKpis.foodCaravans} (${data.caravansKpis.totalActualMeals} وجبة)`, `Food: ${data.caravansKpis.foodCaravans} (${data.caravansKpis.totalActualMeals} meals)`)}
                    </Badge>
                    <Badge variant="outline" className="bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25">
                      {ar(`سوق خيري: ${data.caravansKpis.charityMarketCaravans} (${data.caravansKpis.totalBags} شنطة)`, `Charity Market: ${data.caravansKpis.charityMarketCaravans} (${data.caravansKpis.totalBags} bags)`)}
                    </Badge>
                    {data.caravansKpis.combinedCaravans > 0 && (
                      <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25">
                        {ar(`إطعام وسوق خيري: ${data.caravansKpis.combinedCaravans}`, `Food & Market: ${data.caravansKpis.combinedCaravans}`)}
                      </Badge>
                    )}
                    {data.caravansKpis.otherCaravans > 0 && (
                      <Badge variant="outline" className="text-muted-foreground">
                        {ar(`أخرى: ${data.caravansKpis.otherCaravans}`, `Other: ${data.caravansKpis.otherCaravans}`)}
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <Select
                      value={caravanLifecycleFilter}
                      onValueChange={(v) => setCaravanLifecycleFilter(v as CaravanLifecycleFilter)}
                      dir={isRTL ? 'rtl' : 'ltr'}
                    >
                      <SelectTrigger className="w-full sm:w-[210px] rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{ar('كل القوافل', 'All Caravans')}</SelectItem>
                        <SelectItem value="completed">{ar('المكتملة فقط', 'Completed')}</SelectItem>
                        <SelectItem value="unrecorded">{ar('لم يتم تسجيلها', 'Unrecorded Overdue')}</SelectItem>
                        <SelectItem value="upcoming">{ar('مجدولة مسبقاً', 'Upcoming Scheduled')}</SelectItem>
                        <SelectItem value="cancelled">{ar('الملغاة فقط', 'Cancelled')}</SelectItem>
                      </SelectContent>
                    </Select>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        runExport(
                          () => exportExecutiveCaravansSheet(exportOpts),
                          'تم تحميل شيت القوافل',
                          'Caravans Excel downloaded',
                        )
                      }
                      className="gap-1.5 rounded-xl"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {ar('شيت القوافل', 'Export Caravans')}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {filteredCaravans.length === 0 ? (
                    <p className="text-center text-muted-foreground py-14 text-sm border-t border-border/50">
                      {ar('لا توجد قوافل في هذا النطاق', 'No caravans in this scope')}
                    </p>
                  ) : (
                    <>
                      {/* Mobile Caravans Cards */}
                      <div className="divide-y divide-border/50 border-t border-border/50 md:hidden">
                        {filteredCaravans.map((c) => (
                          <div key={c.id} className="p-3.5 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-semibold text-sm leading-snug break-words">
                                  {getCaravanDisplayName({ name: c.name, date: c.date }, isRTL)}
                                </div>
                                <div className="text-xs text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                  <span className="font-mono" dir="ltr">{c.date}</span>
                                  <span>•</span>
                                  <span>{isRTL ? c.branchNameAr || c.branchName : c.branchName || c.branchNameAr}</span>
                                  <span>•</span>
                                  <span className="font-medium text-foreground/80">{getCaravanTypeLabel(c.type)}</span>
                                  {c.location && (
                                    <>
                                      <span>•</span>
                                      <span>{c.location}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                              <div className="shrink-0">{renderCaravanLifecycleBadge(c.lifecycle)}</div>
                            </div>

                            {c.cancellationReason && (
                              <div className="rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-700 dark:text-rose-300">
                                {ar('سبب الإلغاء:', 'Reason:')} {c.cancellationReason}
                              </div>
                            )}

                            <div className={cn('grid gap-2 text-xs', c.type === 'food_and_charity_market' ? 'grid-cols-3' : 'grid-cols-2')}>
                              <div className="rounded-lg bg-muted/25 px-2.5 py-1.5">
                                <span className="text-[11px] text-muted-foreground block">{ar('المشاركون', 'Participants')}</span>
                                <span className="font-semibold tabular-nums">
                                  {c.totalParticipants}{' '}
                                  <span className="text-[10px] font-normal text-muted-foreground">
                                    ({c.volunteersCount} {ar('متطوع', 'vol')} • {c.guestsCount} {ar('ضيف', 'gst')})
                                  </span>
                                </span>
                              </div>
                              {c.type === 'food_and_charity_market' ? (
                                <>
                                  <div className="rounded-lg bg-muted/25 px-2.5 py-1.5">
                                    <span className="text-[11px] text-muted-foreground block">{ar('الوجبات', 'Meals')}</span>
                                    <span className="font-semibold tabular-nums">
                                      {c.actualMeals != null || c.targetMeals != null
                                        ? `${c.actualMeals ?? 0} / ${c.targetMeals ?? 0}`
                                        : ar('غير مسجّل', 'N/A')}
                                    </span>
                                  </div>
                                  <div className="rounded-lg bg-muted/25 px-2.5 py-1.5">
                                    <span className="text-[11px] text-muted-foreground block">{ar('الشنط', 'Bags')}</span>
                                    <span className="font-semibold tabular-nums">
                                      {c.totalBags != null ? c.totalBags : ar('غير مسجّل', 'N/A')}
                                    </span>
                                  </div>
                                </>
                              ) : (
                                <div className="rounded-lg bg-muted/25 px-2.5 py-1.5">
                                  {c.type === 'charity_market' ? (
                                    <>
                                      <span className="text-[11px] text-muted-foreground block">{ar('الشنط (سوق خيري)', 'Bags')}</span>
                                      <span className="font-semibold tabular-nums">
                                        {c.totalBags != null ? c.totalBags : ar('غير مسجّل', 'Not recorded')}
                                      </span>
                                    </>
                                  ) : c.type === 'food_distribution' ? (
                                    <>
                                      <span className="text-[11px] text-muted-foreground block">{ar('الوجبات (فعلي / مستهدف)', 'Meals')}</span>
                                      <span className="font-semibold tabular-nums">
                                        {c.actualMeals != null || c.targetMeals != null
                                          ? `${c.actualMeals ?? 0} / ${c.targetMeals ?? 0}`
                                          : ar('غير مسجّل', 'Not recorded')}
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <span className="text-[11px] text-muted-foreground block">{ar('النوع', 'Type')}</span>
                                      <span className="font-semibold">{getCaravanTypeLabel(c.type)}</span>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Caravans Table */}
                      <div
                        tabIndex={0}
                        role="region"
                        aria-label={ar('جدول القوافل', 'Caravans Table')}
                        className="hidden md:block overflow-x-auto border-t border-border/50"
                      >
                      <Table>
                        <TableHeader className="bg-muted/30">
                          <TableRow className="hover:bg-transparent">
                            <TableHead className="py-3">{ar('الفرع', 'Branch')}</TableHead>
                            <TableHead className="py-3">{ar('التاريخ', 'Date')}</TableHead>
                            <TableHead className="py-3">{ar('القافلة', 'Caravan')}</TableHead>
                            <TableHead className="py-3">{ar('النوع / المكان', 'Type / Location')}</TableHead>
                            <TableHead className="py-3">{ar('الحالة', 'Status')}</TableHead>
                            <TableHead className="text-center py-3">{ar('المشاركون', 'Participants')}</TableHead>
                            <TableHead className="text-center py-3">{ar('الوجبات (إطعام)', 'Meals')}</TableHead>
                            <TableHead className="text-center py-3">{ar('الشنط (سوق خيري)', 'Bags')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredCaravans.map((c) => (
                            <TableRow key={c.id} className="hover:bg-muted/30">
                              <TableCell className="py-3 text-xs whitespace-nowrap font-medium text-muted-foreground">
                                {isRTL ? c.branchNameAr || c.branchName : c.branchName || c.branchNameAr}
                              </TableCell>
                              <TableCell className="py-3 text-xs font-mono whitespace-nowrap" dir="ltr">
                                {c.date}
                              </TableCell>
                              <TableCell className="py-3 font-medium">
                                {getCaravanDisplayName({ name: c.name, date: c.date }, isRTL)}
                                {c.cancellationReason && (
                                  <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                                    {ar('سبب الإلغاء:', 'Reason:')} {c.cancellationReason}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="py-3 text-xs">
                                <div className="font-medium">{getCaravanTypeLabel(c.type)}</div>
                                <div className="text-muted-foreground mt-0.5">{c.location || '—'}</div>
                              </TableCell>
                              <TableCell className="py-3 whitespace-nowrap">
                                {renderCaravanLifecycleBadge(c.lifecycle)}
                              </TableCell>
                              <TableCell className="py-3 text-center tabular-nums font-medium">
                                {c.totalParticipants}
                                <span className="text-[11px] text-muted-foreground font-normal block">
                                  {c.volunteersCount} {ar('متطوع', 'vol')} • {c.guestsCount} {ar('ضيف', 'gst')}
                                </span>
                              </TableCell>
                              <TableCell className="py-3 text-center text-xs tabular-nums">
                                {c.type === 'food_distribution' || c.type === 'food_and_charity_market' ? (
                                  c.actualMeals != null || c.targetMeals != null ? (
                                    <span>{c.actualMeals ?? 0} / {c.targetMeals ?? 0}</span>
                                  ) : (
                                    <span className="text-muted-foreground">{ar('غير مسجّل', 'Not recorded')}</span>
                                  )
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </TableCell>
                              <TableCell className="py-3 text-center text-xs tabular-nums">
                                {c.type === 'charity_market' || c.type === 'food_and_charity_market' ? (
                                  c.totalBags != null ? (
                                    <span>{c.totalBags}</span>
                                  ) : (
                                    <span className="text-muted-foreground">{ar('غير مسجّل', 'Not recorded')}</span>
                                  )
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* View 6: Events */}
            <TabsContent value="events">
              <Card className="border-border/60 shadow-none rounded-2xl">
                <CardHeader className="pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base font-semibold">{ar('سجل الفعاليات', 'Events Log')}</CardTitle>
                    <CardDescription className="text-xs sm:text-sm">
                      {ar('الفعاليات المسجلة وأعداد المشاركين والمستفيدين في كل فرع', 'Recorded events and participants across branches')}
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      runExport(
                        () => exportExecutiveEventsSheet(exportOpts),
                        'تم تحميل شيت الفعاليات',
                        'Events Excel downloaded',
                      )
                    }
                    className="gap-1.5 rounded-xl"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    {ar('شيت الفعاليات', 'Export Events')}
                  </Button>
                </CardHeader>
                <CardContent className="p-0">
                  {data.events.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-center border-t border-border/50">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted/60 text-muted-foreground mb-3">
                        <Calendar className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <p className="text-sm font-medium text-foreground">
                        {ar('لا توجد فعاليات مسجلة في هذه الفترة', 'No events recorded in this period')}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {ar('جرّب تغيير الفترة الزمنية أو الفروع لعرض نتائج أخرى', 'Try selecting a different period or branch')}
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Mobile Events Cards */}
                      <div className="divide-y divide-border/50 border-t border-border/50 md:hidden">
                        {data.events.map((e) => (
                          <div key={e.id} className="p-3.5 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-semibold text-sm leading-snug break-words">{e.name}</div>
                                <div className="text-xs text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                  <span className="font-mono" dir="ltr">{e.date}</span>
                                  <span>•</span>
                                  <span>{isRTL ? e.branchNameAr || e.branchName : e.branchName || e.branchNameAr}</span>
                                  {(e.committeeNameAr || e.committeeName) && (
                                    <>
                                      <span>•</span>
                                      <span>{isRTL ? e.committeeNameAr || e.committeeName : e.committeeName || e.committeeNameAr}</span>
                                    </>
                                  )}
                                  {e.location && (
                                    <>
                                      <span>•</span>
                                      <span>{e.location}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                              <Badge variant="secondary" className="shrink-0 tabular-nums">
                                {e.totalParticipants} {ar('مشارك', 'total')}
                              </Badge>
                            </div>

                            <div className="grid grid-cols-3 gap-2 text-center text-xs">
                              <div className="rounded-lg bg-muted/25 px-2 py-1.5">
                                <span className="text-[11px] text-muted-foreground block">{ar('متطوعون', 'Vol.')}</span>
                                <span className="font-semibold tabular-nums">{e.volunteersCount}</span>
                              </div>
                              <div className="rounded-lg bg-muted/25 px-2 py-1.5">
                                <span className="text-[11px] text-muted-foreground block">{ar('ضيوف', 'Guests')}</span>
                                <span className="font-semibold tabular-nums">{e.guestsCount}</span>
                              </div>
                              <div className="rounded-lg bg-muted/25 px-2 py-1.5">
                                <span className="text-[11px] text-muted-foreground block">{ar('مستفيدون', 'Benef.')}</span>
                                <span className="font-semibold tabular-nums">{e.beneficiariesCount}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Events Table */}
                      <div
                        tabIndex={0}
                        role="region"
                        aria-label={ar('جدول الفعاليات', 'Events Table')}
                        className="hidden md:block overflow-x-auto border-t border-border/50"
                      >
                      <Table>
                        <TableHeader className="bg-muted/30">
                          <TableRow className="hover:bg-transparent">
                            <TableHead className="py-3">{ar('الفرع', 'Branch')}</TableHead>
                            <TableHead className="py-3">{ar('التاريخ', 'Date')}</TableHead>
                            <TableHead className="py-3">{ar('الفعالية', 'Event')}</TableHead>
                            <TableHead className="py-3">{ar('اللجنة / النوع', 'Committee / Type')}</TableHead>
                            <TableHead className="py-3">{ar('المكان', 'Location')}</TableHead>
                            <TableHead className="text-center py-3">{ar('متطوعون', 'Volunteers')}</TableHead>
                            <TableHead className="text-center py-3">{ar('ضيوف', 'Guests')}</TableHead>
                            <TableHead className="text-center py-3">{ar('مستفيدون', 'Beneficiaries')}</TableHead>
                            <TableHead className="text-center py-3">{ar('الإجمالي', 'Total')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {data.events.map((e) => (
                            <TableRow key={e.id} className="hover:bg-muted/30">
                              <TableCell className="py-3 text-xs whitespace-nowrap font-medium text-muted-foreground">
                                {isRTL ? e.branchNameAr || e.branchName : e.branchName || e.branchNameAr}
                              </TableCell>
                              <TableCell className="py-3 text-xs font-mono whitespace-nowrap" dir="ltr">
                                {e.date}
                              </TableCell>
                              <TableCell className="py-3 font-medium">{e.name}</TableCell>
                              <TableCell className="py-3 text-xs">
                                <div>{isRTL ? e.committeeNameAr || e.committeeName : e.committeeName || e.committeeNameAr || '—'}</div>
                                <div className="text-muted-foreground mt-0.5">{e.type}</div>
                              </TableCell>
                              <TableCell className="py-3 text-xs">{e.location}</TableCell>
                              <TableCell className="py-3 text-center tabular-nums">{e.volunteersCount}</TableCell>
                              <TableCell className="py-3 text-center tabular-nums">{e.guestsCount}</TableCell>
                              <TableCell className="py-3 text-center tabular-nums">{e.beneficiariesCount}</TableCell>
                              <TableCell className="py-3 text-center tabular-nums font-semibold text-primary">
                                {e.totalParticipants}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* View 7: Branch Leadership (Responsible & Project Responsible) */}
            <TabsContent value="volunteers">
              <Card className="border-border/60 shadow-none rounded-2xl">
                <CardHeader className="pb-4 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25">
                        {ar(`مسؤول: ${data.volunteersKpis.responsibleCount}`, `Responsible: ${data.volunteersKpis.responsibleCount}`)}
                      </Badge>
                      <Badge variant="outline" className="bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25">
                        {ar(`مشروع مسؤول: ${data.volunteersKpis.projectResponsibleCount}`, `Project Resp: ${data.volunteersKpis.projectResponsibleCount}`)}
                      </Badge>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        runExport(
                          () => exportExecutiveVolunteersSheet(exportOpts),
                          'تم تحميل شيت المسؤولين والمشاريع',
                          'Volunteers levels Excel downloaded',
                        )
                      }
                      className="gap-1.5 rounded-xl"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {ar('شيت المسؤولين والمشاريع', 'Export Leadership')}
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative flex-1 min-w-[220px]">
                      <Search className="absolute top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground ltr:left-3 rtl:right-3" />
                      <Input
                        value={volunteerSearch}
                        onChange={(e) => setVolunteerSearch(e.target.value)}
                        placeholder={ar('بحث بالاسم، الفرع، اللجنة، الهاتف...', 'Search name, branch, committee, phone...')}
                        className="ltr:pl-9 rtl:pr-9 rounded-xl"
                      />
                    </div>
                    <Select
                      value={volunteerLevelFilter}
                      onValueChange={(v) => setVolunteerLevelFilter(v as VolunteerLevelFilter)}
                      dir={isRTL ? 'rtl' : 'ltr'}
                    >
                      <SelectTrigger className="w-full sm:w-[195px] rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{ar('الكل (مسؤول ومشروع)', 'All Leadership')}</SelectItem>
                        <SelectItem value="responsible">{ar('مسؤول فقط', 'Responsible')}</SelectItem>
                        <SelectItem value="project_responsible">{ar('مشروع مسؤول فقط', 'Project Responsible')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {filteredVolunteers.length === 0 ? (
                    <p className="text-center text-muted-foreground py-14 text-sm border-t border-border/50">
                      {ar('لا يوجد متطوعون مطابقون للبحث', 'No matching volunteers')}
                    </p>
                  ) : (
                    <>
                      {/* Mobile Leadership Cards */}
                      <div className="divide-y divide-border/50 border-t border-border/50 md:hidden">
                        {filteredVolunteers.map((v) => (
                          <div key={v.id} className="p-3.5 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-semibold text-sm leading-snug break-words">
                                  {isRTL ? v.fullNameAr || v.fullName : v.fullName || v.fullNameAr}
                                </div>
                                <div className="text-xs text-muted-foreground mt-0.5">
                                  {isRTL ? v.branchNameAr || v.branchName : v.branchName || v.branchNameAr || '—'} •{' '}
                                  {isRTL ? v.committeeNameAr || v.committeeName : v.committeeName || v.committeeNameAr || '—'} •{' '}
                                  {getRoleLabel(v.role, isRTL)}
                                </div>
                              </div>
                              <div className="shrink-0">
                                {renderVolunteerLevelBadge(v.level)}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
                              {v.phone ? (
                                <a
                                  href={`tel:${v.phone}`}
                                  dir="ltr"
                                  className="font-mono text-foreground underline underline-offset-4 py-1"
                                >
                                  {v.phone}
                                </a>
                              ) : (
                                <span>—</span>
                              )}
                              {v.joinDate && (
                                <span className="font-mono text-[11px]" dir="ltr">
                                  {ar('انضم:', 'Joined:')} {v.joinDate}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Leadership Table */}
                      <div
                        tabIndex={0}
                        role="region"
                        aria-label={ar('جدول المسؤولين والمشاريع', 'Leadership Table')}
                        className="hidden md:block overflow-x-auto border-t border-border/50"
                      >
                      <Table>
                        <TableHeader className="bg-muted/30">
                          <TableRow className="hover:bg-transparent">
                            <TableHead className="py-3">{ar('الاسم', 'Name')}</TableHead>
                            <TableHead className="py-3">{ar('الفرع', 'Branch')}</TableHead>
                            <TableHead className="py-3">{ar('اللجنة', 'Committee')}</TableHead>
                            <TableHead className="py-3">{ar('المستوى', 'Level')}</TableHead>
                            <TableHead className="py-3">{ar('الدور', 'Role')}</TableHead>
                            <TableHead className="py-3">{ar('الهاتف', 'Phone')}</TableHead>
                            <TableHead className="py-3">{ar('تاريخ الانضمام', 'Join Date')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredVolunteers.map((v) => (
                            <TableRow key={v.id} className="hover:bg-muted/30">
                              <TableCell className="py-3 font-medium whitespace-nowrap">
                                {isRTL ? v.fullNameAr || v.fullName : v.fullName || v.fullNameAr}
                              </TableCell>
                              <TableCell className="py-3 text-xs whitespace-nowrap text-muted-foreground">
                                {isRTL ? v.branchNameAr || v.branchName : v.branchName || v.branchNameAr || '—'}
                              </TableCell>
                              <TableCell className="py-3 text-xs whitespace-nowrap">
                                {isRTL ? v.committeeNameAr || v.committeeName : v.committeeName || v.committeeNameAr || '—'}
                              </TableCell>
                              <TableCell className="py-3 whitespace-nowrap">
                                {renderVolunteerLevelBadge(v.level)}
                              </TableCell>
                              <TableCell className="py-3 text-xs whitespace-nowrap">
                                {getRoleLabel(v.role, isRTL)}
                              </TableCell>
                              <TableCell className="py-3 text-xs font-mono whitespace-nowrap text-muted-foreground" dir="ltr">
                                {v.phone || '—'}
                              </TableCell>
                              <TableCell className="py-3 text-xs font-mono whitespace-nowrap text-muted-foreground" dir="ltr">
                                {v.joinDate || '—'}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
          </div>
        </>
      )}
    </div>
  );
}
