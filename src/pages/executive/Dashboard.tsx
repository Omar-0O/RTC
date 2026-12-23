import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Building2,
  Bus,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  RefreshCw,
  Search,
  Users,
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

type VolunteerLevelFilter = 'all' | 'responsible' | 'project_responsible' | 'under_follow_up';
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
        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
          {ar('كمّل', 'Completed')}
        </Badge>
      );
    }
    if (status === 'in_progress') {
      return (
        <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30">
          {ar('جاري حالياً', 'In Progress')}
        </Badge>
      );
    }
    if (status === 'stopped') {
      return (
        <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30">
          {ar('متوقف / مكمّلش', 'Stopped')}
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="text-muted-foreground">
        {ar('لم يبدأ', 'Not Started')}
      </Badge>
    );
  };

  const renderCaravanLifecycleBadge = (lifecycle: CaravanLifecycleState) => {
    if (lifecycle === 'completed') {
      return (
        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
          {ar('مكتملة', 'Completed')}
        </Badge>
      );
    }
    if (lifecycle === 'unrecorded') {
      return (
        <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 gap-1">
          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          {ar('لم يتم تسجيلها', 'Unrecorded')}
        </Badge>
      );
    }
    if (lifecycle === 'upcoming') {
      return (
        <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30">
          {ar('مجدولة مسبقاً', 'Scheduled')}
        </Badge>
      );
    }
    return (
      <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30">
        {ar('ملغاة', 'Cancelled')}
      </Badge>
    );
  };

  const renderVolunteerLevelBadge = (level: 'responsible' | 'project_responsible' | 'under_follow_up') => {
    if (level === 'responsible') {
      return (
        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
          {ar('مسؤول', 'Responsible')}
        </Badge>
      );
    }
    if (level === 'project_responsible') {
      return (
        <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30">
          {ar('مشروع مسؤول', 'Project Responsible')}
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="text-muted-foreground">
        {ar('تحت المتابعة', 'Under Follow-Up')}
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
    <div className="space-y-6 pb-10" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Header & Global Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {ar('لوحة المدير الفني', 'Technical Director Dashboard')}
            </h1>
            <Badge variant="secondary" className="gap-1 text-xs">
              <Eye className="h-3 w-3" aria-hidden="true" />
              {ar('متابعة وتصدير • عرض فقط', 'Read-Only Analytics')}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {ar(
              `متابعة شاملة للكورسات، حلقات القرآن، القوافل، الفعاليات، والمسؤولين — النطاق الحالي: ${branchLabel}`,
              `Cross-branch overview of courses, Quran circles, caravans, events, and volunteer leadership — Scope: ${branchLabel}`,
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <BranchFilterSelect className="w-full sm:w-[175px]" />

          <Select
            value={period}
            onValueChange={(v) => setPeriod(v as ExecutivePeriodFilter)}
            dir={isRTL ? 'rtl' : 'ltr'}
          >
            <SelectTrigger className="w-full sm:w-[155px]">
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
              className="w-full sm:w-[155px]"
            />
          )}

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => void loadData()}
            disabled={loading}
            aria-label={ar('تحديث البيانات', 'Refresh data')}
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </Button>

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
            className="gap-1.5"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{ar('تقرير شامل Excel', 'Full Excel Report')}</span>
          </Button>

          <Button type="button" variant="outline" asChild className="gap-1.5">
            <Link to="/executive/exports">
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              <span>{ar('مركز الشيتات', 'Export Center')}</span>
            </Link>
          </Button>
        </div>
      </div>

      {loading || !data || !exportOpts ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {/* 5-Pillar Executive KPI Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            {/* 1. Courses */}
            <Card className="border-t-4 border-t-blue-600">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">{ar('الكورسات', 'Courses')}</span>
                  <GraduationCap className="h-4 w-4 text-blue-600" aria-hidden="true" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold">
                  {data.coursesKpis.totalCourses.toLocaleString(numLocale)}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[11px]">
                    {data.coursesKpis.completedCourses} {ar('كمّل', 'done')}
                  </Badge>
                  <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 text-[11px]">
                    {data.coursesKpis.incompleteCourses} {ar('مكمّلش', 'incomplete')}
                  </Badge>
                </div>
                <div className="text-muted-foreground pt-1 space-y-0.5">
                  <div>
                    {ar('المستفيدين:', 'Beneficiaries:')}{' '}
                    <strong className="text-foreground">
                      {data.coursesKpis.totalRegistered.toLocaleString(numLocale)}
                    </strong>{' '}
                    • {ar('حضور', 'Att')} <strong className="text-blue-600 dark:text-blue-400">{data.coursesKpis.beneficiaryAttendanceRate}%</strong>
                  </div>
                  <div>
                    {ar('محاضرات:', 'Lectures:')}{' '}
                    <strong className="text-foreground">
                      {data.coursesKpis.completedLectures}/{data.coursesKpis.totalLectures}
                    </strong>{' '}
                    • {ar('ملغاة', 'Canc')}{' '}
                    <strong className="text-rose-600 dark:text-rose-400">
                      {data.coursesKpis.cancelledLectures} ({data.coursesKpis.lectureCancellationRate}%)
                    </strong>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 2. Quran Circles */}
            <Card className="border-t-4 border-t-emerald-600">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">{ar('حلقات القرآن', 'Quran Circles')}</span>
                  <BookOpen className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold">
                  {data.quranKpis.totalCircles.toLocaleString(numLocale)}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[11px]">
                    {data.quranKpis.activeCircles} {ar('نشطة', 'active')}
                  </Badge>
                  <Badge variant="outline" className="text-[11px]">
                    {data.quranKpis.teachersCount} {ar('محفظ', 'teachers')}
                  </Badge>
                </div>
                <div className="text-muted-foreground pt-1 space-y-0.5">
                  <div>
                    {ar('المستفيدين:', 'Enrolled:')}{' '}
                    <strong className="text-foreground">
                      {data.quranKpis.totalEnrolled.toLocaleString(numLocale)}
                    </strong>{' '}
                    ({data.quranKpis.activeEnrolled} {ar('نشط', 'active')})
                  </div>
                  <div>
                    {ar('الجلسات:', 'Sessions:')}{' '}
                    <strong className="text-foreground">{data.quranKpis.totalSessions}</strong> •{' '}
                    {ar('حضور', 'Att')}{' '}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      {data.quranKpis.overallAttendanceRate}%
                    </strong>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 3. Caravans */}
            <Card className="border-t-4 border-t-amber-500">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">{ar('القوافل', 'Caravans')}</span>
                  <Bus className="h-4 w-4 text-amber-600" aria-hidden="true" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold">
                  {data.caravansKpis.completedCaravans.toLocaleString(numLocale)}
                  <span className="text-sm font-normal text-muted-foreground ms-1.5">
                    / {data.caravansKpis.totalCaravans}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {data.caravansKpis.unrecordedCaravans > 0 ? (
                    <Badge className="bg-amber-500/20 text-amber-900 dark:text-amber-200 border-amber-500/40 gap-1 text-[11px]">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      {data.caravansKpis.unrecordedCaravans} {ar('لم تُسجل', 'unrecorded')}
                    </Badge>
                  ) : (
                    <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 gap-1 text-[11px]">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      {ar('لا توجد قوافل متأخرة', 'All recorded')}
                    </Badge>
                  )}
                </div>
                <div className="text-muted-foreground pt-1 space-y-0.5">
                  <div>
                    {ar('مجدولة:', 'Upcoming:')}{' '}
                    <strong className="text-foreground">{data.caravansKpis.upcomingCaravans}</strong> •{' '}
                    {ar('ملغاة:', 'Canc:')}{' '}
                    <strong className="text-foreground">{data.caravansKpis.cancelledCaravans}</strong>
                  </div>
                  <div>
                    {ar('المشاركون:', 'Participants:')}{' '}
                    <strong className="text-foreground">
                      {data.caravansKpis.totalParticipants.toLocaleString(numLocale)}
                    </strong>{' '}
                    • {ar('وجبات:', 'Meals:')}{' '}
                    <strong className="text-foreground">
                      {data.caravansKpis.totalActualMeals.toLocaleString(numLocale)}
                    </strong>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 4. Events */}
            <Card className="border-t-4 border-t-purple-600">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">{ar('الفعاليات', 'Events')}</span>
                  <Calendar className="h-4 w-4 text-purple-600" aria-hidden="true" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold">
                  {data.eventsKpis.totalEvents.toLocaleString(numLocale)}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                <div className="text-muted-foreground pt-1 space-y-0.5">
                  <div>
                    {ar('إجمالي المشاركين:', 'Total Participants:')}{' '}
                    <strong className="text-foreground">
                      {data.eventsKpis.totalParticipants.toLocaleString(numLocale)}
                    </strong>
                  </div>
                  <div>
                    {ar('متطوعين:', 'Vol:')}{' '}
                    <strong className="text-foreground">{data.eventsKpis.totalVolunteers}</strong> •{' '}
                    {ar('ضيوف:', 'Guests:')}{' '}
                    <strong className="text-foreground">{data.eventsKpis.totalGuests}</strong> •{' '}
                    {ar('مستفيدين:', 'Ben:')}{' '}
                    <strong className="text-foreground">{data.eventsKpis.totalBeneficiaries}</strong>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 5. Branch Volunteers (Levels) */}
            <Card className="border-t-4 border-t-indigo-600">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">
                    {ar('المسؤولين والمشاريع', 'Leadership Levels')}
                  </span>
                  <Users className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold">
                  {data.volunteersKpis.totalVolunteers.toLocaleString(numLocale)}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[11px]">
                    {data.volunteersKpis.responsibleCount} {ar('مسؤول', 'Resp')}
                  </Badge>
                  <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30 text-[11px]">
                    {data.volunteersKpis.projectResponsibleCount} {ar('مشروع', 'Proj')}
                  </Badge>
                </div>
                <div className="text-muted-foreground pt-1">
                  {ar('تحت المتابعة:', 'Under Follow-Up:')}{' '}
                  <strong className="text-foreground">
                    {data.volunteersKpis.underFollowUpCount.toLocaleString(numLocale)}
                  </strong>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Branches Comparison Matrix */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-primary shrink-0" aria-hidden="true" />
                    <span>{ar('مقارنة أداء الفروع', 'Branches Comparison Matrix')}</span>
                  </CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    {ar(
                      'اضغط على أي فرع لتصفية اللوحة كلها على بياناته، أو اختر "كل الفروع" للمقارنة الشاملة',
                      'Click any branch row to scope the dashboard to that branch, or switch back to All Branches',
                    )}
                  </CardDescription>
                </div>
                {activeBranch && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setActiveBranch(null)}
                  >
                    {ar('عرض كل الفروع', 'Show All Branches')}
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{ar('الفرع', 'Branch')}</TableHead>
                      <TableHead className="text-center">{ar('الكورسات (كمّل/مكمّلش)', 'Courses (Done/Inc)')}</TableHead>
                      <TableHead className="text-center">{ar('مستفيدين • حضور %', 'Ben • Att %')}</TableHead>
                      <TableHead className="text-center">{ar('إلغاء محاضرات %', 'Lec Cancel %')}</TableHead>
                      <TableHead className="text-center">{ar('حلقات القرآن', 'Quran Circles')}</TableHead>
                      <TableHead className="text-center">{ar('حضور القرآن %', 'Quran Att %')}</TableHead>
                      <TableHead className="text-center">{ar('القوافل', 'Caravans')}</TableHead>
                      <TableHead className="text-center">{ar('قوافل لم تُسجل', 'Unrecorded')}</TableHead>
                      <TableHead className="text-center">{ar('الفعاليات', 'Events')}</TableHead>
                      <TableHead className="text-center">{ar('مسؤول / مشروع', 'Resp / Proj')}</TableHead>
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
                            'cursor-pointer transition-colors hover:bg-muted/60',
                            isSelected && 'bg-primary/5',
                          )}
                        >
                          <TableCell className="font-semibold whitespace-nowrap">
                            {isRTL ? bs.branchNameAr || bs.branchName : bs.branchName || bs.branchNameAr}
                          </TableCell>
                          <TableCell className="text-center whitespace-nowrap">
                            <span className="font-bold">{bs.courses.totalCourses}</span>
                            <span className="text-xs text-muted-foreground ms-1">
                              ({bs.courses.completedCourses} / {bs.courses.incompleteCourses})
                            </span>
                          </TableCell>
                          <TableCell className="text-center whitespace-nowrap">
                            <span className="font-semibold text-blue-600 dark:text-blue-400">
                              {bs.courses.totalRegistered}
                            </span>
                            <span className="text-xs text-muted-foreground ms-1">
                              • {bs.courses.beneficiaryAttendanceRate}%
                            </span>
                          </TableCell>
                          <TableCell className="text-center whitespace-nowrap text-xs">
                            <span className={cn(bs.courses.lectureCancellationRate > 15 && 'text-rose-600 font-semibold')}>
                              {bs.courses.lectureCancellationRate}%
                            </span>
                            <span className="text-muted-foreground ms-1">
                              ({bs.courses.cancelledLectures})
                            </span>
                          </TableCell>
                          <TableCell className="text-center whitespace-nowrap">
                            <span className="font-semibold">{bs.quran.totalCircles}</span>
                            <span className="text-xs text-muted-foreground ms-1">
                              ({bs.quran.totalEnrolled} {ar('مستفيد', 'ben')})
                            </span>
                          </TableCell>
                          <TableCell className="text-center font-medium text-emerald-600 dark:text-emerald-400">
                            {bs.quran.overallAttendanceRate}%
                          </TableCell>
                          <TableCell className="text-center whitespace-nowrap">
                            <span className="font-semibold">{bs.caravans.completedCaravans}</span>
                            <span className="text-xs text-muted-foreground ms-1">
                              / {bs.caravans.totalCaravans}
                            </span>
                          </TableCell>
                          <TableCell className="text-center">
                            {bs.caravans.unrecordedCaravans > 0 ? (
                              <Badge className="bg-amber-500/20 text-amber-900 dark:text-amber-200 border-amber-500/40">
                                {bs.caravans.unrecordedCaravans}
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">0</span>
                            )}
                          </TableCell>
                          <TableCell className="text-center whitespace-nowrap">
                            <span className="font-semibold">{bs.events.totalEvents}</span>
                            <span className="text-xs text-muted-foreground ms-1">
                              ({bs.events.totalParticipants})
                            </span>
                          </TableCell>
                          <TableCell className="text-center whitespace-nowrap">
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              {bs.volunteers.responsibleCount}
                            </span>
                            <span className="text-muted-foreground mx-1">/</span>
                            <span className="font-semibold text-blue-600 dark:text-blue-400">
                              {bs.volunteers.projectResponsibleCount}
                            </span>
                          </TableCell>
                        </TableRow>
                      );
                    })}

                    {data.branchSummaries.length > 1 && (
                      <TableRow className="bg-muted/50 font-bold border-t-2">
                        <TableCell>{ar('الإجمالي الكلي', 'Grand Total')}</TableCell>
                        <TableCell className="text-center">
                          {data.coursesKpis.totalCourses} ({data.coursesKpis.completedCourses} / {data.coursesKpis.incompleteCourses})
                        </TableCell>
                        <TableCell className="text-center">
                          {data.coursesKpis.totalRegistered} • {data.coursesKpis.beneficiaryAttendanceRate}%
                        </TableCell>
                        <TableCell className="text-center">
                          {data.coursesKpis.lectureCancellationRate}% ({data.coursesKpis.cancelledLectures})
                        </TableCell>
                        <TableCell className="text-center">
                          {data.quranKpis.totalCircles} ({data.quranKpis.totalEnrolled})
                        </TableCell>
                        <TableCell className="text-center">
                          {data.quranKpis.overallAttendanceRate}%
                        </TableCell>
                        <TableCell className="text-center">
                          {data.caravansKpis.completedCaravans} / {data.caravansKpis.totalCaravans}
                        </TableCell>
                        <TableCell className="text-center">
                          {data.caravansKpis.unrecordedCaravans}
                        </TableCell>
                        <TableCell className="text-center">
                          {data.eventsKpis.totalEvents} ({data.eventsKpis.totalParticipants})
                        </TableCell>
                        <TableCell className="text-center">
                          {data.volunteersKpis.responsibleCount} / {data.volunteersKpis.projectResponsibleCount}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          {/* Month-by-Month Trends Section */}
          <ExecutiveTrendsSection
            monthlyTrends={data.monthlyTrends}
            branchMonthlyTrends={data.branchMonthlyTrends}
            branches={branches}
            activeBranch={activeBranch}
            isRTL={isRTL}
          />

          {/* Detailed Read-Only 5-Pillar Tabs */}
          <Tabs defaultValue="courses" className="space-y-4">
            <TabsList className="flex flex-wrap h-auto gap-1">
              <TabsTrigger value="courses" className="gap-1.5">
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
                {ar(`الكورسات (${data.courses.length})`, `Courses (${data.courses.length})`)}
              </TabsTrigger>
              <TabsTrigger value="quran" className="gap-1.5">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                {ar(`حلقات القرآن (${data.quranCircles.length})`, `Quran (${data.quranCircles.length})`)}
              </TabsTrigger>
              <TabsTrigger value="caravans" className="gap-1.5">
                <Bus className="h-4 w-4" aria-hidden="true" />
                {ar(`القوافل (${data.caravans.length})`, `Caravans (${data.caravans.length})`)}
                {data.caravansKpis.unrecordedCaravans > 0 && (
                  <span className="ms-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-600 px-1 text-[10px] font-bold text-white">
                    {data.caravansKpis.unrecordedCaravans}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="events" className="gap-1.5">
                <Calendar className="h-4 w-4" aria-hidden="true" />
                {ar(`الفعاليات (${data.events.length})`, `Events (${data.events.length})`)}
              </TabsTrigger>
              <TabsTrigger value="volunteers" className="gap-1.5">
                <Users className="h-4 w-4" aria-hidden="true" />
                {ar(`المسؤولين والمشاريع (${data.volunteers.length})`, `Volunteers (${data.volunteers.length})`)}
              </TabsTrigger>
            </TabsList>

            {/* Tab 1: Courses */}
            <TabsContent value="courses">
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
                        {ar(`كمّل: ${data.coursesKpis.completedCourses}`, `Done: ${data.coursesKpis.completedCourses}`)}
                      </Badge>
                      <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30">
                        {ar(`جاري: ${data.coursesKpis.inProgressCourses}`, `In Progress: ${data.coursesKpis.inProgressCourses}`)}
                      </Badge>
                      <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30">
                        {ar(`متوقف: ${data.coursesKpis.stoppedCourses}`, `Stopped: ${data.coursesKpis.stoppedCourses}`)}
                      </Badge>
                      <Badge variant="outline">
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
                        className="gap-1.5"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        {ar('شيت الكورسات', 'Export Courses')}
                      </Button>
                      <Button type="button" variant="ghost" size="sm" asChild className="gap-1">
                        <Link to="/courses/reports">
                          {ar('التقرير التفصيلي', 'Full Report')}
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-3">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="absolute top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground ltr:left-3 rtl:right-3" />
                      <Input
                        value={courseSearch}
                        onChange={(e) => setCourseSearch(e.target.value)}
                        placeholder={ar('بحث باسم الكورس، الفرع، اللجنة، المدرب...', 'Search course, branch, committee, trainer...')}
                        className="ltr:pl-9 rtl:pr-9"
                      />
                    </div>
                    <Select
                      value={courseStatusFilter}
                      onValueChange={(v) =>
                        setCourseStatusFilter(v as 'all' | 'completed' | 'incomplete' | CourseCompletionStatus)
                      }
                      dir={isRTL ? 'rtl' : 'ltr'}
                    >
                      <SelectTrigger className="w-[180px]">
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
                    <p className="text-center text-muted-foreground py-12 text-sm">
                      {ar('لا توجد كورسات مطابقة', 'No matching courses')}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>{ar('الفرع', 'Branch')}</TableHead>
                            <TableHead>{ar('الكورس', 'Course')}</TableHead>
                            <TableHead>{ar('اللجنة / المدرب', 'Committee / Trainer')}</TableHead>
                            <TableHead>{ar('الحالة', 'Status')}</TableHead>
                            <TableHead>{ar('المحاضرات', 'Lectures')}</TableHead>
                            <TableHead className="text-center">{ar('المستفيدين', 'Beneficiaries')}</TableHead>
                            <TableHead className="text-center">{ar('نسبة الحضور', 'Attendance %')}</TableHead>
                            <TableHead className="text-center">{ar('إلغاء المحاضرات', 'Cancel %')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredCourses.map((c) => (
                            <TableRow key={c.id}>
                              <TableCell className="text-xs whitespace-nowrap font-medium">
                                {(c.branchId && branchNameMap.get(c.branchId)) || '—'}
                              </TableCell>
                              <TableCell className="font-medium min-w-[170px]">{c.name}</TableCell>
                              <TableCell className="text-xs">
                                <div>{isRTL ? c.committeeNameAr || c.committeeName : c.committeeName || c.committeeNameAr}</div>
                                <div className="text-muted-foreground">{c.trainerName || '—'}</div>
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                                {renderCourseStatusBadge(c.status)}
                              </TableCell>
                              <TableCell className="min-w-[140px]">
                                <div className="flex justify-between text-xs mb-1">
                                  <span>{c.completedLectures}/{c.totalLectures}</span>
                                  <span className="text-muted-foreground">{c.completionRate}%</span>
                                </div>
                                <Progress value={c.completionRate} className="h-1.5" />
                              </TableCell>
                              <TableCell className="text-center font-semibold">
                                {c.registeredCount}
                              </TableCell>
                              <TableCell className="text-center text-xs font-semibold text-blue-600 dark:text-blue-400">
                                {c.attendanceRate}% ({c.presentCount})
                              </TableCell>
                              <TableCell className="text-center text-xs">
                                {c.cancelledLectures > 0 ? (
                                  <span className="text-rose-600 dark:text-rose-400 font-semibold">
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

            {/* Tab 2: Quran Circles */}
            <TabsContent value="quran">
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                      <Search className="absolute top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground ltr:left-3 rtl:right-3" />
                      <Input
                        value={quranSearch}
                        onChange={(e) => setQuranSearch(e.target.value)}
                        placeholder={ar('بحث باسم الحلقة، المحفظ، الفرع...', 'Search circle, teacher, branch...')}
                        className="ltr:pl-9 rtl:pr-9"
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
                        className="gap-1.5"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        {ar('شيت الحلقات', 'Export Quran')}
                      </Button>
                      <Button type="button" variant="ghost" size="sm" asChild className="gap-1">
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
                    <p className="text-center text-muted-foreground py-12 text-sm">
                      {ar('لا توجد حلقات مطابقة', 'No matching Quran circles')}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>{ar('الفرع', 'Branch')}</TableHead>
                            <TableHead>{ar('الحلقة', 'Circle')}</TableHead>
                            <TableHead>{ar('المحفظ', 'Teacher')}</TableHead>
                            <TableHead className="text-center">{ar('المستفيدين (نشط)', 'Enrolled (Active)')}</TableHead>
                            <TableHead className="text-center">{ar('الجلسات', 'Sessions')}</TableHead>
                            <TableHead className="text-center">{ar('الحضور الفعلي', 'Attendances')}</TableHead>
                            <TableHead className="text-center">{ar('نسبة الحضور %', 'Attendance %')}</TableHead>
                            <TableHead>{ar('الحالة', 'Status')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredQuran.map((q) => (
                            <TableRow key={q.id}>
                              <TableCell className="text-xs whitespace-nowrap font-medium">
                                {(q.branchId && branchNameMap.get(q.branchId)) || '—'}
                              </TableCell>
                              <TableCell className="font-medium">{q.name}</TableCell>
                              <TableCell className="text-xs">{q.teacherName || '—'}</TableCell>
                              <TableCell className="text-center font-semibold">
                                {q.totalEnrolled}{' '}
                                <span className="text-xs text-muted-foreground font-normal">
                                  ({q.activeEnrolled})
                                </span>
                              </TableCell>
                              <TableCell className="text-center">{q.sessionsInPeriod}</TableCell>
                              <TableCell className="text-center">{q.actualAttendances}</TableCell>
                              <TableCell className="text-center font-semibold text-emerald-600 dark:text-emerald-400">
                                {q.attendanceRate}%
                              </TableCell>
                              <TableCell>
                                {q.healthStatus === 'active' ? (
                                  <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
                                    {ar('نشطة', 'Active')}
                                  </Badge>
                                ) : q.healthStatus === 'no_sessions' ? (
                                  <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30">
                                    {ar('بدون جلسات', 'No Sessions')}
                                  </Badge>
                                ) : (
                                  <Badge variant="outline">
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

            {/* Tab 3: Caravans */}
            <TabsContent value="caravans">
              <Card>
                <CardHeader className="pb-3 space-y-3">
                  {unrecordedByBranch.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-950 dark:text-amber-200">
                      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                      <span className="font-semibold">
                        {ar('مؤشر القوافل المتأخرة عن التسجيل:', 'Overdue unrecorded caravans by branch:')}
                      </span>
                      {unrecordedByBranch.map((b) => (
                        <Badge
                          key={b.branchId}
                          className="bg-amber-600 text-white hover:bg-amber-700"
                        >
                          {isRTL ? b.branchNameAr : b.branchName}: {b.caravans.unrecordedCaravans}
                        </Badge>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <Select
                      value={caravanLifecycleFilter}
                      onValueChange={(v) => setCaravanLifecycleFilter(v as CaravanLifecycleFilter)}
                      dir={isRTL ? 'rtl' : 'ltr'}
                    >
                      <SelectTrigger className="w-full sm:w-[200px]">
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
                      className="gap-1.5"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {ar('شيت القوافل', 'Export Caravans')}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {filteredCaravans.length === 0 ? (
                    <p className="text-center text-muted-foreground py-12 text-sm">
                      {ar('لا توجد قوافل في هذا النطاق', 'No caravans in this scope')}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>{ar('الفرع', 'Branch')}</TableHead>
                            <TableHead>{ar('التاريخ', 'Date')}</TableHead>
                            <TableHead>{ar('القافلة', 'Caravan')}</TableHead>
                            <TableHead>{ar('النوع / المكان', 'Type / Location')}</TableHead>
                            <TableHead>{ar('الحالة', 'Status')}</TableHead>
                            <TableHead className="text-center">{ar('المشاركون', 'Participants')}</TableHead>
                            <TableHead className="text-center">{ar('الوجبات (فعلي/مستهدف)', 'Meals (Act/Tgt)')}</TableHead>
                            <TableHead className="text-center">{ar('الشنط', 'Bags')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredCaravans.map((c) => (
                            <TableRow key={c.id}>
                              <TableCell className="text-xs whitespace-nowrap font-medium">
                                {isRTL ? c.branchNameAr || c.branchName : c.branchName || c.branchNameAr}
                              </TableCell>
                              <TableCell className="text-xs font-mono whitespace-nowrap" dir="ltr">
                                {c.date}
                              </TableCell>
                              <TableCell className="font-medium">
                                {getCaravanDisplayName({ name: c.name, date: c.date }, isRTL)}
                                {c.cancellationReason && (
                                  <div className="text-[11px] text-rose-600 dark:text-rose-400">
                                    {ar('سبب الإلغاء:', 'Reason:')} {c.cancellationReason}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="text-xs">
                                <div>{getCaravanTypeLabel(c.type)}</div>
                                <div className="text-muted-foreground">{c.location || '—'}</div>
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                                {renderCaravanLifecycleBadge(c.lifecycle)}
                              </TableCell>
                              <TableCell className="text-center font-semibold">
                                {c.totalParticipants}
                                <span className="text-[11px] text-muted-foreground font-normal block">
                                  {c.volunteersCount} {ar('متطوع', 'vol')} • {c.guestsCount} {ar('ضيف', 'gst')}
                                </span>
                              </TableCell>
                              <TableCell className="text-center text-xs">
                                {c.actualMeals ?? 0} / {c.targetMeals ?? 0}
                              </TableCell>
                              <TableCell className="text-center text-xs">{c.totalBags ?? 0}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab 4: Events */}
            <TabsContent value="events">
              <Card>
                <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{ar('سجل الفعاليات', 'Events Log')}</CardTitle>
                    <CardDescription className="text-xs">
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
                    className="gap-1.5"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    {ar('شيت الفعاليات', 'Export Events')}
                  </Button>
                </CardHeader>
                <CardContent className="p-0">
                  {data.events.length === 0 ? (
                    <p className="text-center text-muted-foreground py-12 text-sm">
                      {ar('لا توجد فعاليات مسجلة في الفترة المختارة', 'No events recorded in the selected period')}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>{ar('الفرع', 'Branch')}</TableHead>
                            <TableHead>{ar('التاريخ', 'Date')}</TableHead>
                            <TableHead>{ar('الفعالية', 'Event')}</TableHead>
                            <TableHead>{ar('اللجنة / النوع', 'Committee / Type')}</TableHead>
                            <TableHead>{ar('المكان', 'Location')}</TableHead>
                            <TableHead className="text-center">{ar('المتطوعين', 'Volunteers')}</TableHead>
                            <TableHead className="text-center">{ar('الضيوف', 'Guests')}</TableHead>
                            <TableHead className="text-center">{ar('المستفيدين', 'Beneficiaries')}</TableHead>
                            <TableHead className="text-center">{ar('الإجمالي', 'Total')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {data.events.map((e) => (
                            <TableRow key={e.id}>
                              <TableCell className="text-xs whitespace-nowrap font-medium">
                                {isRTL ? e.branchNameAr || e.branchName : e.branchName || e.branchNameAr}
                              </TableCell>
                              <TableCell className="text-xs font-mono whitespace-nowrap" dir="ltr">
                                {e.date}
                              </TableCell>
                              <TableCell className="font-medium">{e.name}</TableCell>
                              <TableCell className="text-xs">
                                <div>{isRTL ? e.committeeNameAr || e.committeeName : e.committeeName || e.committeeNameAr || '—'}</div>
                                <div className="text-muted-foreground">{e.type}</div>
                              </TableCell>
                              <TableCell className="text-xs">{e.location}</TableCell>
                              <TableCell className="text-center">{e.volunteersCount}</TableCell>
                              <TableCell className="text-center">{e.guestsCount}</TableCell>
                              <TableCell className="text-center">{e.beneficiariesCount}</TableCell>
                              <TableCell className="text-center font-bold text-primary">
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

            {/* Tab 5: Branch Volunteers by Level (Zero Points / Zero Participations) */}
            <TabsContent value="volunteers">
              <Card>
                <CardHeader className="pb-3 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
                        {ar(`مسؤول: ${data.volunteersKpis.responsibleCount}`, `Responsible: ${data.volunteersKpis.responsibleCount}`)}
                      </Badge>
                      <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30">
                        {ar(`مشروع مسؤول: ${data.volunteersKpis.projectResponsibleCount}`, `Project Resp: ${data.volunteersKpis.projectResponsibleCount}`)}
                      </Badge>
                      <Badge variant="outline">
                        {ar(`تحت المتابعة: ${data.volunteersKpis.underFollowUpCount}`, `Under Follow-Up: ${data.volunteersKpis.underFollowUpCount}`)}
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
                      className="gap-1.5"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {ar('شيت المسؤولين والمشاريع', 'Export Volunteers')}
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="absolute top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground ltr:left-3 rtl:right-3" />
                      <Input
                        value={volunteerSearch}
                        onChange={(e) => setVolunteerSearch(e.target.value)}
                        placeholder={ar('بحث بالاسم، الفرع، اللجنة، الهاتف...', 'Search name, branch, committee, phone...')}
                        className="ltr:pl-9 rtl:pr-9"
                      />
                    </div>
                    <Select
                      value={volunteerLevelFilter}
                      onValueChange={(v) => setVolunteerLevelFilter(v as VolunteerLevelFilter)}
                      dir={isRTL ? 'rtl' : 'ltr'}
                    >
                      <SelectTrigger className="w-[190px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{ar('كل المستويات', 'All Levels')}</SelectItem>
                        <SelectItem value="responsible">{ar('مسؤول فقط', 'Responsible')}</SelectItem>
                        <SelectItem value="project_responsible">{ar('مشروع مسؤول فقط', 'Project Responsible')}</SelectItem>
                        <SelectItem value="under_follow_up">{ar('تحت المتابعة فقط', 'Under Follow-Up')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {filteredVolunteers.length === 0 ? (
                    <p className="text-center text-muted-foreground py-12 text-sm">
                      {ar('لا يوجد متطوعون مطابقون للبحث', 'No matching volunteers')}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>{ar('الاسم', 'Name')}</TableHead>
                            <TableHead>{ar('الفرع', 'Branch')}</TableHead>
                            <TableHead>{ar('اللجنة', 'Committee')}</TableHead>
                            <TableHead>{ar('المستوى', 'Level')}</TableHead>
                            <TableHead>{ar('الدور', 'Role')}</TableHead>
                            <TableHead>{ar('الهاتف', 'Phone')}</TableHead>
                            <TableHead>{ar('الحالة', 'Status')}</TableHead>
                            <TableHead>{ar('تاريخ الانضمام', 'Join Date')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredVolunteers.map((v) => (
                            <TableRow key={v.id}>
                              <TableCell className="font-medium whitespace-nowrap">
                                {isRTL ? v.fullNameAr || v.fullName : v.fullName || v.fullNameAr}
                              </TableCell>
                              <TableCell className="text-xs whitespace-nowrap">
                                {isRTL ? v.branchNameAr || v.branchName : v.branchName || v.branchNameAr || '—'}
                              </TableCell>
                              <TableCell className="text-xs whitespace-nowrap">
                                {isRTL ? v.committeeNameAr || v.committeeName : v.committeeName || v.committeeNameAr || '—'}
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                                {renderVolunteerLevelBadge(v.level)}
                              </TableCell>
                              <TableCell className="text-xs whitespace-nowrap">
                                {getRoleLabel(v.role, isRTL)}
                              </TableCell>
                              <TableCell className="text-xs font-mono whitespace-nowrap" dir="ltr">
                                {v.phone || '—'}
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                                {v.isActive ? (
                                  <Badge variant="outline" className="text-emerald-600 border-emerald-500/30 text-[11px]">
                                    {ar('نشط', 'Active')}
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-rose-600 border-rose-500/30 text-[11px]">
                                    {ar('مرفود', 'Dismissed')}
                                  </Badge>
                                )}
                              </TableCell>
                              <TableCell className="text-xs font-mono whitespace-nowrap" dir="ltr">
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
