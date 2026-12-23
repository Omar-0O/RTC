import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Building2,
  Bus,
  Calendar,
  Download,
  Eye,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  RefreshCw,
  Search,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useBranch } from '@/contexts/BranchContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { BranchFilterSelect } from '@/components/common/BranchFilterSelect';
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
  type ExecutivePeriodFilter,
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

  // Guard: Technical Director (executive) and Admin may view this dashboard
  useEffect(() => {
    if (primaryRole !== 'executive' && primaryRole !== 'admin') {
      navigate('/dashboard', { replace: true });
    }
  }, [primaryRole, navigate]);

  const [dataset, setDataset] = useState<ExecutiveRawDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<ExecutivePeriodFilter>('this_year');
  const [customMonth, setCustomMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('branches');

  // Tab-local search & filters
  const [courseSearch, setCourseSearch] = useState('');
  const [courseStatusFilter, setCourseStatusFilter] = useState<'all' | 'completed' | 'incomplete' | CourseCompletionStatus>('all');
  const [quranSearch, setQuranSearch] = useState('');
  const [caravanLifecycleFilter, setCaravanLifecycleFilter] = useState<CaravanLifecycleFilter>('all');
  const [volunteerLevelFilter, setVolunteerLevelFilter] = useState<VolunteerLevelFilter>('all');
  const [volunteerSearch, setVolunteerSearch] = useState('');

  const loadData = useCallback(async () => {
    if (branches.length === 0) return;
    setLoading(true);
    try {
      const raw = await fetchExecutiveRawDataset(branches, activeBranch?.id ?? null);
      setDataset(raw);
    } catch (error) {
      console.error('Error loading Technical Director dashboard:', error);
      toast.error(ar('فشل تحميل بيانات لوحة المدير الفني', 'Failed to load Technical Director data'));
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
    if (!q) return data.quranCircles;
    return data.quranCircles.filter((c) => {
      const bName = c.branchId ? (branchNameMap.get(c.branchId) ?? '') : '';
      return (
        c.name.toLowerCase().includes(q) ||
        c.teacherName.toLowerCase().includes(q) ||
        bName.toLowerCase().includes(q)
      );
    });
  }, [data, quranSearch, branchNameMap]);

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

  const unrecordedByBranch = useMemo(() => {
    if (!data) return [];
    return data.branchSummaries.filter((b) => b.caravans.unrecordedCaravans > 0);
  }, [data]);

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
      case 'eid_carnival':
        return ar('كرنفال العيد', 'Eid Carnival');
      case 'other':
        return ar('أخرى', 'Other');
      default:
        return ar('غير محدد', 'TBD');
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-7 pb-12" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Calm Header Section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {ar('لوحة المدير الفني', 'Technical Director')}
            </h1>
            <Badge variant="secondary" className="gap-1.5 font-normal text-xs px-2.5 py-0.5">
              <Eye className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
              {ar('متابعة وتصدير • عرض فقط', 'Read-Only Analytics')}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {ar(
              `ملخص هادئ لأداء الفروع في الكورسات والقرآن والقوافل والفعاليات والمسؤولين — النطاق: ${branchLabel}`,
              `Cross-branch performance overview for courses, Quran circles, caravans, events, and leadership — Scope: ${branchLabel}`,
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
            className="gap-2 rounded-xl"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{ar('تقرير شامل Excel', 'Full Excel Report')}</span>
          </Button>

          <Button type="button" variant="outline" asChild className="gap-2 rounded-xl">
            <Link to="/executive/exports">
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              <span>{ar('مركز الشيتات', 'Export Center')}</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Separated, Calm Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/60 bg-muted/20 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <BranchFilterSelect className="w-full sm:w-[190px] bg-background" />

          <Select
            value={period}
            onValueChange={(v) => setPeriod(v as ExecutivePeriodFilter)}
            dir={isRTL ? 'rtl' : 'ltr'}
          >
            <SelectTrigger className="w-full sm:w-[165px] bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="this_month">{ar('هذا الشهر', 'This Month')}</SelectItem>
              <SelectItem value="custom_month">{ar('شهر مخصص', 'Custom Month')}</SelectItem>
              <SelectItem value="last_3_months">{ar('آخر 3 شهور', 'Last 3 Months')}</SelectItem>
              <SelectItem value="this_year">{ar('السنة الحالية', 'This Year')}</SelectItem>
              <SelectItem value="all_time">{ar('كل الوقت', 'All Time')}</SelectItem>
            </SelectContent>
          </Select>

          {period === 'custom_month' && (
            <Input
              type="month"
              value={customMonth}
              onChange={(e) => setCustomMonth(e.target.value)}
              className="w-full sm:w-[160px] bg-background"
            />
          )}

          {activeBranch && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setActiveBranch(null)}
              className="h-9 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              {ar('عرض كل الفروع', 'Show all branches')}
            </Button>
          )}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void loadData()}
          disabled={loading}
          className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          aria-label={ar('تحديث البيانات', 'Refresh data')}
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          <span>{ar('تحديث', 'Refresh')}</span>
        </Button>
      </div>

      {loading || !data || !exportOpts ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {/* Subtle Notice Strip when Overdue Unrecorded Caravans Exist */}
          {unrecordedByBranch.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2.5 text-amber-900 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                <span className="font-medium text-xs sm:text-sm">
                  {ar('قوافل فات موعدها ولم تُسجَّل بعد:', 'Overdue unrecorded caravans:')}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {unrecordedByBranch.map((b) => (
                    <Badge
                      key={b.branchId}
                      variant="outline"
                      className="bg-background/80 border-amber-500/35 text-amber-900 dark:text-amber-200 text-xs"
                    >
                      {isRTL ? b.branchNameAr : b.branchName}: {b.caravans.unrecordedCaravans}
                    </Badge>
                  ))}
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setCaravanLifecycleFilter('unrecorded');
                  setActiveTab('caravans');
                }}
                className="h-8 text-xs text-amber-900 dark:text-amber-200 hover:bg-amber-500/15"
              >
                {ar('عرض القوافل', 'View Caravans')}
              </Button>
            </div>
          )}

          {/* Balanced, Breathable 5-Pillar Overview (3 + 2 Grid) */}
          <div className="space-y-4">
            {/* Row 1: Operational Core (Courses, Quran, Caravans) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* 1. Courses */}
              <Card
                role="button"
                tabIndex={0}
                onClick={() => setActiveTab('courses')}
                onKeyDown={(e) => e.key === 'Enter' && setActiveTab('courses')}
                className={cn(
                  'border-border/60 shadow-none transition-all cursor-pointer hover:border-blue-500/40 hover:bg-muted/15',
                  activeTab === 'courses' && 'border-blue-500/50 ring-1 ring-blue-500/20',
                )}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardDescription className="text-xs font-medium">
                        {ar('الكورسات', 'Courses')}
                      </CardDescription>
                      <CardTitle className="text-3xl font-bold tabular-nums mt-1">
                        {data.coursesKpis.totalCourses.toLocaleString(numLocale)}
                      </CardTitle>
                    </div>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
                      <GraduationCap className="h-5 w-5" aria-hidden="true" />
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/30 p-3 text-xs">
                    <div>
                      <span className="text-muted-foreground block">{ar('كمّل / مكمّلش', 'Done / Inc')}</span>
                      <span className="font-semibold tabular-nums text-foreground">
                        <span className="text-emerald-600 dark:text-emerald-400">{data.coursesKpis.completedCourses}</span>
                        {' / '}
                        <span>{data.coursesKpis.incompleteCourses}</span>
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{ar('المستفيدون', 'Beneficiaries')}</span>
                      <span className="font-semibold tabular-nums text-foreground">
                        {data.coursesKpis.totalRegistered.toLocaleString(numLocale)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{ar('نسبة الحضور', 'Attendance')}</span>
                      <span className="font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                        {data.coursesKpis.beneficiaryAttendanceRate}%
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{ar('إلغاء المحاضرات', 'Cancelled Lec')}</span>
                      <span className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                        {data.coursesKpis.cancelledLectures} ({data.coursesKpis.lectureCancellationRate}%)
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* 2. Quran Circles */}
              <Card
                role="button"
                tabIndex={0}
                onClick={() => setActiveTab('quran')}
                onKeyDown={(e) => e.key === 'Enter' && setActiveTab('quran')}
                className={cn(
                  'border-border/60 shadow-none transition-all cursor-pointer hover:border-emerald-500/40 hover:bg-muted/15',
                  activeTab === 'quran' && 'border-emerald-500/50 ring-1 ring-emerald-500/20',
                )}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardDescription className="text-xs font-medium">
                        {ar('حلقات القرآن', 'Quran Circles')}
                      </CardDescription>
                      <CardTitle className="text-3xl font-bold tabular-nums mt-1">
                        {data.quranKpis.totalCircles.toLocaleString(numLocale)}
                      </CardTitle>
                    </div>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
                      <BookOpen className="h-5 w-5" aria-hidden="true" />
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/30 p-3 text-xs">
                    <div>
                      <span className="text-muted-foreground block">{ar('الحلقات النشطة', 'Active')}</span>
                      <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {data.quranKpis.activeCircles}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{ar('المحفظون', 'Teachers')}</span>
                      <span className="font-semibold tabular-nums text-foreground">
                        {data.quranKpis.teachersCount}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{ar('المستفيدون', 'Enrolled')}</span>
                      <span className="font-semibold tabular-nums text-foreground">
                        {data.quranKpis.totalEnrolled.toLocaleString(numLocale)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{ar('الجلسات • الحضور', 'Sessions • Att')}</span>
                      <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {data.quranKpis.totalSessions} • {data.quranKpis.overallAttendanceRate}%
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* 3. Caravans */}
              <Card
                role="button"
                tabIndex={0}
                onClick={() => setActiveTab('caravans')}
                onKeyDown={(e) => e.key === 'Enter' && setActiveTab('caravans')}
                className={cn(
                  'border-border/60 shadow-none transition-all cursor-pointer hover:border-amber-500/40 hover:bg-muted/15',
                  activeTab === 'caravans' && 'border-amber-500/50 ring-1 ring-amber-500/20',
                )}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardDescription className="text-xs font-medium">
                        {ar('القوافل المكتملة', 'Completed Caravans')}
                      </CardDescription>
                      <CardTitle className="text-3xl font-bold tabular-nums mt-1">
                        {data.caravansKpis.completedCaravans.toLocaleString(numLocale)}
                        <span className="text-sm font-normal text-muted-foreground ms-1.5">
                          / {data.caravansKpis.totalCaravans}
                        </span>
                      </CardTitle>
                    </div>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 shrink-0">
                      <Bus className="h-5 w-5" aria-hidden="true" />
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/30 p-3 text-xs">
                    <div>
                      <span className="text-muted-foreground block">{ar('مجدولة / ملغاة', 'Upcoming / Canc')}</span>
                      <span className="font-semibold tabular-nums text-foreground">
                        {data.caravansKpis.upcomingCaravans} / {data.caravansKpis.cancelledCaravans}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{ar('لم تُسجّل', 'Unrecorded')}</span>
                      <span
                        className={cn(
                          'font-semibold tabular-nums',
                          data.caravansKpis.unrecordedCaravans > 0
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-emerald-600 dark:text-emerald-400',
                        )}
                      >
                        {data.caravansKpis.unrecordedCaravans}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{ar('المشاركون', 'Participants')}</span>
                      <span className="font-semibold tabular-nums text-foreground">
                        {data.caravansKpis.totalParticipants.toLocaleString(numLocale)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{ar('الوجبات الفعلية', 'Actual Meals')}</span>
                      <span className="font-semibold tabular-nums text-foreground">
                        {data.caravansKpis.totalActualMeals.toLocaleString(numLocale)}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Row 2: Events & Branch Leadership Levels */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 4. Events */}
              <Card
                role="button"
                tabIndex={0}
                onClick={() => setActiveTab('events')}
                onKeyDown={(e) => e.key === 'Enter' && setActiveTab('events')}
                className={cn(
                  'border-border/60 shadow-none transition-all cursor-pointer hover:border-purple-500/40 hover:bg-muted/15',
                  activeTab === 'events' && 'border-purple-500/50 ring-1 ring-purple-500/20',
                )}
              >
                <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 shrink-0">
                      <Calendar className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">{ar('الفعاليات (الإيفينتات)', 'Events')}</p>
                      <p className="text-2xl font-bold tabular-nums mt-0.5">
                        {data.eventsKpis.totalEvents.toLocaleString(numLocale)}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3 rounded-xl bg-muted/30 px-4 py-2.5 text-center text-xs">
                    <div>
                      <span className="text-muted-foreground block">{ar('متطوعون', 'Vol')}</span>
                      <span className="font-semibold tabular-nums">{data.eventsKpis.totalVolunteers}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{ar('ضيوف', 'Guests')}</span>
                      <span className="font-semibold tabular-nums">{data.eventsKpis.totalGuests}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{ar('مستفيدون', 'Ben')}</span>
                      <span className="font-semibold tabular-nums">{data.eventsKpis.totalBeneficiaries}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* 5. Branch Leadership Levels */}
              <Card
                role="button"
                tabIndex={0}
                onClick={() => setActiveTab('volunteers')}
                onKeyDown={(e) => e.key === 'Enter' && setActiveTab('volunteers')}
                className={cn(
                  'border-border/60 shadow-none transition-all cursor-pointer hover:border-indigo-500/40 hover:bg-muted/15',
                  activeTab === 'volunteers' && 'border-indigo-500/50 ring-1 ring-indigo-500/20',
                )}
              >
                <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
                      <Users className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">
                        {ar('المسؤولون والمشاريع', 'Branch Leadership')}
                      </p>
                      <p className="text-2xl font-bold tabular-nums mt-0.5">
                        {data.volunteersKpis.totalVolunteers.toLocaleString(numLocale)}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4 rounded-xl bg-muted/30 px-5 py-2.5 text-center text-xs">
                    <div>
                      <span className="text-muted-foreground block">{ar('مسؤول', 'Responsible')}</span>
                      <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {data.volunteersKpis.responsibleCount}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{ar('مشروع مسؤول', 'Project Resp')}</span>
                      <span className="font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                        {data.volunteersKpis.projectResponsibleCount}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Unified, Focused Single-Level Workspace Tabs */}
          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as WorkspaceTab)}
            className="space-y-5"
          >
            <TabsList className="w-full justify-start overflow-x-auto h-auto flex-nowrap sm:flex-wrap gap-1 rounded-2xl bg-muted/35 p-1.5 border border-border/50">
              <TabsTrigger value="branches" className="rounded-xl gap-1.5 px-3.5 py-2 text-xs sm:text-sm">
                <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {ar('مقارنة الفروع', 'Branches')}
              </TabsTrigger>
              <TabsTrigger value="trends" className="rounded-xl gap-1.5 px-3.5 py-2 text-xs sm:text-sm">
                <TrendingUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                {ar('التطور الشهري', 'Monthly Trends')}
              </TabsTrigger>
              <TabsTrigger value="courses" className="rounded-xl gap-1.5 px-3.5 py-2 text-xs sm:text-sm">
                <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
                {ar('الكورسات', 'Courses')}
                <span className="text-[11px] opacity-70 tabular-nums">({data.courses.length})</span>
              </TabsTrigger>
              <TabsTrigger value="quran" className="rounded-xl gap-1.5 px-3.5 py-2 text-xs sm:text-sm">
                <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                {ar('القرآن', 'Quran')}
                <span className="text-[11px] opacity-70 tabular-nums">({data.quranCircles.length})</span>
              </TabsTrigger>
              <TabsTrigger value="caravans" className="rounded-xl gap-1.5 px-3.5 py-2 text-xs sm:text-sm">
                <Bus className="h-4 w-4 shrink-0" aria-hidden="true" />
                {ar('القوافل', 'Caravans')}
                <span className="text-[11px] opacity-70 tabular-nums">({data.caravans.length})</span>
              </TabsTrigger>
              <TabsTrigger value="events" className="rounded-xl gap-1.5 px-3.5 py-2 text-xs sm:text-sm">
                <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                {ar('الفعاليات', 'Events')}
                <span className="text-[11px] opacity-70 tabular-nums">({data.events.length})</span>
              </TabsTrigger>
              <TabsTrigger value="volunteers" className="rounded-xl gap-1.5 px-3.5 py-2 text-xs sm:text-sm">
                <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                {ar('المسؤولون والمشاريع', 'Leadership')}
                <span className="text-[11px] opacity-70 tabular-nums">({data.volunteers.length})</span>
              </TabsTrigger>
            </TabsList>

            {/* View 1: Branches Comparison Matrix */}
            <TabsContent value="branches">
              <Card className="border-border/60 shadow-none">
                <CardHeader className="pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-lg font-semibold">
                      {ar('مقارنة أداء الفروع', 'Branches Comparison')}
                    </CardTitle>
                    <CardDescription className="text-xs sm:text-sm mt-0.5">
                      {ar(
                        'اضغط على أي فرع لتصفية اللوحة كلها على بياناته',
                        'Click any branch row to scope the entire dashboard to that branch',
                      )}
                    </CardDescription>
                  </div>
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
                    className="gap-1.5 rounded-xl shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    {ar('تصدير المقارنة', 'Export Comparison')}
                  </Button>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto border-t border-border/50">
                    <Table>
                      <TableHeader className="bg-muted/30">
                        <TableRow className="hover:bg-transparent">
                          <TableHead className="py-3.5">{ar('الفرع', 'Branch')}</TableHead>
                          <TableHead className="text-center py-3.5">{ar('الكورسات (كمّل/مكمّلش)', 'Courses')}</TableHead>
                          <TableHead className="text-center py-3.5">{ar('المستفيدون • حضور %', 'Ben • Att %')}</TableHead>
                          <TableHead className="text-center py-3.5">{ar('إلغاء محاضرات %', 'Cancel %')}</TableHead>
                          <TableHead className="text-center py-3.5">{ar('حلقات القرآن', 'Quran')}</TableHead>
                          <TableHead className="text-center py-3.5">{ar('حضور القرآن %', 'Quran Att')}</TableHead>
                          <TableHead className="text-center py-3.5">{ar('القوافل', 'Caravans')}</TableHead>
                          <TableHead className="text-center py-3.5">{ar('لم تُسجّل', 'Unrec')}</TableHead>
                          <TableHead className="text-center py-3.5">{ar('الفعاليات', 'Events')}</TableHead>
                          <TableHead className="text-center py-3.5">{ar('مسؤول / مشروع', 'Resp / Proj')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.branchSummaries.map((bs) => {
                          const branchObj = branches.find((b) => b.id === bs.branchId);
                          const isSelected = activeBranch?.id === bs.branchId;
                          return (
                            <TableRow
                              key={bs.branchId}
                              onClick={() => branchObj && setActiveBranch(isSelected ? null : branchObj)}
                              className={cn(
                                'cursor-pointer transition-colors hover:bg-muted/40',
                                isSelected && 'bg-primary/[0.04]',
                              )}
                            >
                              <TableCell className="py-3.5 font-semibold whitespace-nowrap">
                                {isRTL ? bs.branchNameAr || bs.branchName : bs.branchName || bs.branchNameAr}
                              </TableCell>
                              <TableCell className="py-3.5 text-center whitespace-nowrap tabular-nums">
                                <span className="font-semibold">{bs.courses.totalCourses}</span>
                                <span className="text-xs text-muted-foreground ms-1.5">
                                  ({bs.courses.completedCourses}/{bs.courses.incompleteCourses})
                                </span>
                              </TableCell>
                              <TableCell className="py-3.5 text-center whitespace-nowrap tabular-nums">
                                <span className="font-medium text-blue-600 dark:text-blue-400">
                                  {bs.courses.totalRegistered}
                                </span>
                                <span className="text-xs text-muted-foreground ms-1.5">
                                  • {bs.courses.beneficiaryAttendanceRate}%
                                </span>
                              </TableCell>
                              <TableCell className="py-3.5 text-center whitespace-nowrap tabular-nums text-xs">
                                <span className={cn(bs.courses.lectureCancellationRate > 15 && 'text-rose-600 font-semibold')}>
                                  {bs.courses.lectureCancellationRate}%
                                </span>
                                <span className="text-muted-foreground ms-1">({bs.courses.cancelledLectures})</span>
                              </TableCell>
                              <TableCell className="py-3.5 text-center whitespace-nowrap tabular-nums">
                                <span className="font-medium">{bs.quran.totalCircles}</span>
                                <span className="text-xs text-muted-foreground ms-1">
                                  ({bs.quran.totalEnrolled})
                                </span>
                              </TableCell>
                              <TableCell className="py-3.5 text-center tabular-nums font-medium text-emerald-600 dark:text-emerald-400">
                                {bs.quran.overallAttendanceRate}%
                              </TableCell>
                              <TableCell className="py-3.5 text-center whitespace-nowrap tabular-nums">
                                <span className="font-medium">{bs.caravans.completedCaravans}</span>
                                <span className="text-xs text-muted-foreground ms-1">/{bs.caravans.totalCaravans}</span>
                              </TableCell>
                              <TableCell className="py-3.5 text-center tabular-nums">
                                {bs.caravans.unrecordedCaravans > 0 ? (
                                  <Badge variant="outline" className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35">
                                    {bs.caravans.unrecordedCaravans}
                                  </Badge>
                                ) : (
                                  <span className="text-xs text-muted-foreground">0</span>
                                )}
                              </TableCell>
                              <TableCell className="py-3.5 text-center whitespace-nowrap tabular-nums">
                                <span className="font-medium">{bs.events.totalEvents}</span>
                                <span className="text-xs text-muted-foreground ms-1">({bs.events.totalParticipants})</span>
                              </TableCell>
                              <TableCell className="py-3.5 text-center whitespace-nowrap tabular-nums">
                                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                                  {bs.volunteers.responsibleCount}
                                </span>
                                <span className="text-muted-foreground mx-1">/</span>
                                <span className="font-medium text-blue-600 dark:text-blue-400">
                                  {bs.volunteers.projectResponsibleCount}
                                </span>
                              </TableCell>
                            </TableRow>
                          );
                        })}

                        {data.branchSummaries.length > 1 && (
                          <TableRow className="bg-muted/35 font-semibold border-t-2 hover:bg-muted/35">
                            <TableCell className="py-3.5">{ar('الإجمالي الكلي', 'Grand Total')}</TableCell>
                            <TableCell className="py-3.5 text-center tabular-nums">
                              {data.coursesKpis.totalCourses} ({data.coursesKpis.completedCourses}/{data.coursesKpis.incompleteCourses})
                            </TableCell>
                            <TableCell className="py-3.5 text-center tabular-nums">
                              {data.coursesKpis.totalRegistered} • {data.coursesKpis.beneficiaryAttendanceRate}%
                            </TableCell>
                            <TableCell className="py-3.5 text-center tabular-nums text-xs">
                              {data.coursesKpis.lectureCancellationRate}% ({data.coursesKpis.cancelledLectures})
                            </TableCell>
                            <TableCell className="py-3.5 text-center tabular-nums">
                              {data.quranKpis.totalCircles} ({data.quranKpis.totalEnrolled})
                            </TableCell>
                            <TableCell className="py-3.5 text-center tabular-nums">
                              {data.quranKpis.overallAttendanceRate}%
                            </TableCell>
                            <TableCell className="py-3.5 text-center tabular-nums">
                              {data.caravansKpis.completedCaravans}/{data.caravansKpis.totalCaravans}
                            </TableCell>
                            <TableCell className="py-3.5 text-center tabular-nums">
                              {data.caravansKpis.unrecordedCaravans}
                            </TableCell>
                            <TableCell className="py-3.5 text-center tabular-nums">
                              {data.eventsKpis.totalEvents} ({data.eventsKpis.totalParticipants})
                            </TableCell>
                            <TableCell className="py-3.5 text-center tabular-nums">
                              {data.volunteersKpis.responsibleCount} / {data.volunteersKpis.projectResponsibleCount}
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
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
              <Card className="border-border/60 shadow-none">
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
                    <div className="overflow-x-auto border-t border-border/50">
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
                                  <span>{c.completedLectures}/{c.totalLectures}</span>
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
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* View 4: Quran Circles */}
            <TabsContent value="quran">
              <Card className="border-border/60 shadow-none">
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
                    <div className="overflow-x-auto border-t border-border/50">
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
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* View 5: Caravans */}
            <TabsContent value="caravans">
              <Card className="border-border/60 shadow-none">
                <CardHeader className="pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                </CardHeader>
                <CardContent className="p-0">
                  {filteredCaravans.length === 0 ? (
                    <p className="text-center text-muted-foreground py-14 text-sm border-t border-border/50">
                      {ar('لا توجد قوافل في هذا النطاق', 'No caravans in this scope')}
                    </p>
                  ) : (
                    <div className="overflow-x-auto border-t border-border/50">
                      <Table>
                        <TableHeader className="bg-muted/30">
                          <TableRow className="hover:bg-transparent">
                            <TableHead className="py-3">{ar('الفرع', 'Branch')}</TableHead>
                            <TableHead className="py-3">{ar('التاريخ', 'Date')}</TableHead>
                            <TableHead className="py-3">{ar('القافلة', 'Caravan')}</TableHead>
                            <TableHead className="py-3">{ar('النوع / المكان', 'Type / Location')}</TableHead>
                            <TableHead className="py-3">{ar('الحالة', 'Status')}</TableHead>
                            <TableHead className="text-center py-3">{ar('المشاركون', 'Participants')}</TableHead>
                            <TableHead className="text-center py-3">{ar('الوجبات', 'Meals')}</TableHead>
                            <TableHead className="text-center py-3">{ar('الشنط', 'Bags')}</TableHead>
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
                                <div>{getCaravanTypeLabel(c.type)}</div>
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
                                {c.actualMeals ?? 0} / {c.targetMeals ?? 0}
                              </TableCell>
                              <TableCell className="py-3 text-center text-xs tabular-nums">{c.totalBags ?? 0}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* View 6: Events */}
            <TabsContent value="events">
              <Card className="border-border/60 shadow-none">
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
                    <div className="overflow-x-auto border-t border-border/50">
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
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* View 7: Branch Volunteers by Level (Zero Points / Zero Participations) */}
            <TabsContent value="volunteers">
              <Card className="border-border/60 shadow-none">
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
                    <div className="overflow-x-auto border-t border-border/50">
                      <Table>
                        <TableHeader className="bg-muted/30">
                          <TableRow className="hover:bg-transparent">
                            <TableHead className="py-3">{ar('الاسم', 'Name')}</TableHead>
                            <TableHead className="py-3">{ar('الفرع', 'Branch')}</TableHead>
                            <TableHead className="py-3">{ar('اللجنة', 'Committee')}</TableHead>
                            <TableHead className="py-3">{ar('المستوى', 'Level')}</TableHead>
                            <TableHead className="py-3">{ar('الدور', 'Role')}</TableHead>
                            <TableHead className="py-3">{ar('الهاتف', 'Phone')}</TableHead>
                            <TableHead className="py-3">{ar('الحالة', 'Status')}</TableHead>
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
                              <TableCell className="py-3 whitespace-nowrap">
                                {v.isActive ? (
                                  <Badge variant="outline" className="text-emerald-600 dark:text-emerald-400 border-emerald-500/25 text-[11px]">
                                    {ar('نشط', 'Active')}
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-muted-foreground border-border text-[11px]">
                                    {ar('مرفود', 'Dismissed')}
                                  </Badge>
                                )}
                              </TableCell>
                              <TableCell className="py-3 text-xs font-mono whitespace-nowrap text-muted-foreground" dir="ltr">
                                {v.joinDate || '—'}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
