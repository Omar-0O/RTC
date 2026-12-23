import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Bus,
  Calendar,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  RefreshCw,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useBranch } from '@/contexts/BranchContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { BranchFilterSelect } from '@/components/common/BranchFilterSelect';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  buildExecutiveDashboardData,
  fetchExecutiveRawDataset,
  type ExecutivePeriodFilter,
  type ExecutiveRawDataset,
} from '@/services/executiveDashboard.service';
import {
  exportBranchesComparisonSheet,
  exportExecutiveCaravansSheet,
  exportExecutiveComprehensiveWorkbook,
  exportExecutiveCoursesSheet,
  exportExecutiveEventsSheet,
  exportExecutiveQuranSheet,
  exportExecutiveVolunteersSheet,
} from '@/utils/executiveExport';
import { cn } from '@/lib/utils';

export default function ExecutiveExports() {
  const { isRTL } = useLanguage();
  const { activeBranch, branches, setActiveBranch } = useBranch();
  const ar = useCallback((arabic: string, english: string) => (isRTL ? arabic : english), [isRTL]);

  const [dataset, setDataset] = useState<ExecutiveRawDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<ExecutivePeriodFilter>('this_year');
  const [customMonth, setCustomMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const loadData = useCallback(async () => {
    if (branches.length === 0) return;
    setLoading(true);
    try {
      const raw = await fetchExecutiveRawDataset(branches, activeBranch?.id ?? null);
      setDataset(raw);
    } catch (error) {
      console.error('Error loading executive export data:', error);
      toast.error(ar('فشل تحميل بيانات التصدير', 'Failed to load export data'));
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

  const branchLabel = activeBranch
    ? (isRTL ? activeBranch.name_ar || activeBranch.name : activeBranch.name)
    : ar('كل الفروع', 'All Branches');

  const runExport = (fn: () => void, successAr: string, successEn: string) => {
    try {
      fn();
      toast.success(ar(successAr, successEn));
    } catch (error) {
      console.error('Export failed:', error);
      toast.error(ar('حدث خطأ أثناء استخراج الشيت', 'Failed to export Excel sheet'));
    }
  };

  const exportOpts = data
    ? {
        data,
        branches,
        activeBranch,
        period,
        customMonth,
        isRTL,
      }
    : null;

  const BackIcon = isRTL ? ArrowRight : ArrowLeft;

  return (
    <div className="max-w-7xl mx-auto space-y-7 pb-12" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Calm Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>{ar('مركز استخراج الشيتات', 'Data Export Center')}</span>
          </h1>
          <p className="text-sm text-muted-foreground">
            {ar(
              `استخراج شيتات Excel منسّقة بالعربي لأي فرع أو لكل الفروع — النطاق الحالي: ${branchLabel}`,
              `Download styled Excel sheets for any branch or all branches — Scope: ${branchLabel}`,
            )}
          </p>
        </div>

        <Button type="button" variant="outline" asChild className="gap-2 rounded-xl self-start md:self-auto">
          <Link to="/executive">
            <BackIcon className="h-4 w-4" aria-hidden="true" />
            <span>{ar('العودة للوحة المدير الفني', 'Back to Dashboard')}</span>
          </Link>
        </Button>
      </div>

      {/* Separated, Calm Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/60 bg-muted/20 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <BranchFilterSelect className="w-full sm:w-[190px] bg-background" />

          <Select value={period} onValueChange={(v) => setPeriod(v as ExecutivePeriodFilter)} dir={isRTL ? 'rtl' : 'ltr'}>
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
          {/* Calm Hero Card: Comprehensive 6-Tab Workbook */}
          <Card className="border-primary/25 bg-primary/[0.03] shadow-none rounded-2xl">
            <CardContent className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-primary text-primary-foreground rounded-lg font-medium">
                    {ar('ملف شامل • 6 تابات', 'All-in-One • 6 Tabs')}
                  </Badge>
                  <Badge variant="outline" className="bg-background rounded-lg">
                    {branchLabel}
                  </Badge>
                </div>
                <div>
                  <h2 className="text-xl font-bold tracking-tight">
                    {ar('التقرير الشامل للمدير الفني (Excel)', 'Comprehensive Technical Director Workbook')}
                  </h2>
                  <p className="text-sm text-muted-foreground mt-1 max-w-2xl leading-relaxed">
                    {ar(
                      'ملف Excel واحد منسّق بالألوان والعربي RTL يضم مقارنة الفروع والتطور الشهري مع تفاصيل المحاور الخمسة (بدون مشاركات أو نقاط).',
                      'One styled RTL Arabic Excel workbook covering branch comparison, monthly trends, and all five pillars (zero participations or points).',
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[
                    ar('مقارنة الفروع', 'Branches'),
                    ar('الكورسات والحضور', 'Courses'),
                    ar('حلقات القرآن', 'Quran'),
                    ar('القوافل', 'Caravans'),
                    ar('الفعاليات', 'Events'),
                    ar('المسؤولون والمشاريع', 'Leadership'),
                  ].map((tabName) => (
                    <span
                      key={tabName}
                      className="rounded-lg bg-background/80 border border-border/60 px-2.5 py-1 text-xs text-muted-foreground"
                    >
                      {tabName}
                    </span>
                  ))}
                </div>
              </div>

              <Button
                type="button"
                size="lg"
                onClick={() =>
                  runExport(
                    () => exportExecutiveComprehensiveWorkbook(exportOpts),
                    'تم تحميل التقرير الشامل بنجاح',
                    'Comprehensive report downloaded',
                  )
                }
                className="h-12 px-6 font-semibold rounded-xl shrink-0 gap-2"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>{ar('تحميل التقرير الشامل', 'Download Full Workbook')}</span>
              </Button>
            </CardContent>
          </Card>

          {/* Individual Sheets Section */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-muted-foreground">
              {ar('أو حمّل كل شيت بشكل منفصل', 'Or download individual sheets')}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {/* 1. Branches Comparison */}
              <Card className="border-border/60 shadow-none rounded-2xl flex flex-col justify-between">
                <CardHeader className="pb-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Building2 className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <Badge variant="secondary" className="tabular-nums font-normal">
                      {data.branchSummaries.length} {ar('فرع', 'branches')}
                    </Badge>
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold">
                      {ar('مقارنة الفروع والتطور الشهري', 'Branches & Monthly Trend')}
                    </CardTitle>
                    <CardDescription className="text-xs mt-1 leading-relaxed">
                      {ar(
                        'مقارنة الفروع في المحاور الخمسة مع جدول التطور شهر بشهر.',
                        'Cross-branch comparison table plus month-by-month breakdown.',
                      )}
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 pt-0">
                  <div className="rounded-xl bg-muted/30 px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{ar('أشهر التطور', 'Trend months')}</span>
                    <span className="font-semibold tabular-nums">{data.monthlyTrends.length}</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full gap-2 rounded-xl"
                    onClick={() =>
                      runExport(
                        () => exportBranchesComparisonSheet(exportOpts),
                        'تم تحميل شيت مقارنة الفروع',
                        'Branches comparison sheet downloaded',
                      )
                    }
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {ar('تحميل شيت المقارنة', 'Download Summary')}
                  </Button>
                </CardContent>
              </Card>

              {/* 2. Courses */}
              <Card className="border-border/60 shadow-none rounded-2xl flex flex-col justify-between">
                <CardHeader className="pb-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                      <GraduationCap className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <Badge variant="secondary" className="tabular-nums font-normal">
                      {data.coursesKpis.totalCourses} {ar('كورس', 'courses')}
                    </Badge>
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold">
                      {ar('الكورسات والمحاضرات والحضور', 'Courses & Attendance')}
                    </CardTitle>
                    <CardDescription className="text-xs mt-1 leading-relaxed">
                      {ar(
                        'تفاصيل الكورسات والمستفيدين وحالات الاكتمال ونسب الحضور والإلغاء.',
                        'Courses, beneficiaries, completion status, attendance & cancellation rates.',
                      )}
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 pt-0">
                  <div className="rounded-xl bg-muted/30 px-3.5 py-2.5 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-muted-foreground block">{ar('كمّل / مكمّلش', 'Done / Inc')}</span>
                      <span className="font-semibold tabular-nums">
                        {data.coursesKpis.completedCourses} / {data.coursesKpis.incompleteCourses}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{ar('الحضور / الإلغاء', 'Att / Canc')}</span>
                      <span className="font-semibold tabular-nums">
                        {data.coursesKpis.beneficiaryAttendanceRate}% / {data.coursesKpis.lectureCancellationRate}%
                      </span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full gap-2 rounded-xl"
                    onClick={() =>
                      runExport(
                        () => exportExecutiveCoursesSheet(exportOpts),
                        'تم تحميل شيت الكورسات',
                        'Courses sheet downloaded',
                      )
                    }
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {ar('تحميل شيت الكورسات', 'Download Courses')}
                  </Button>
                </CardContent>
              </Card>

              {/* 3. Quran Circles */}
              <Card className="border-border/60 shadow-none rounded-2xl flex flex-col justify-between">
                <CardHeader className="pb-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <BookOpen className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <Badge variant="secondary" className="tabular-nums font-normal">
                      {data.quranKpis.totalCircles} {ar('حلقة', 'circles')}
                    </Badge>
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold">
                      {ar('حلقات القرآن والمحفظون', 'Quran Circles')}
                    </CardTitle>
                    <CardDescription className="text-xs mt-1 leading-relaxed">
                      {ar(
                        'بيانات الحلقات والمحفظين وأعداد المستفيدين والجلسات ونسبة الحضور.',
                        'Circles, teachers, enrolled beneficiaries, sessions & attendance rate.',
                      )}
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 pt-0">
                  <div className="rounded-xl bg-muted/30 px-3.5 py-2.5 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-muted-foreground block">{ar('المستفيدون', 'Enrolled')}</span>
                      <span className="font-semibold tabular-nums">{data.quranKpis.totalEnrolled}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{ar('الجلسات • الحضور', 'Sess • Att')}</span>
                      <span className="font-semibold tabular-nums">
                        {data.quranKpis.totalSessions} • {data.quranKpis.overallAttendanceRate}%
                      </span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full gap-2 rounded-xl"
                    onClick={() =>
                      runExport(
                        () => exportExecutiveQuranSheet(exportOpts),
                        'تم تحميل شيت حلقات القرآن',
                        'Quran circles sheet downloaded',
                      )
                    }
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {ar('تحميل شيت حلقات القرآن', 'Download Quran')}
                  </Button>
                </CardContent>
              </Card>

              {/* 4. Caravans */}
              <Card className="border-border/60 shadow-none rounded-2xl flex flex-col justify-between">
                <CardHeader className="pb-3 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                      <Bus className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      {data.caravansKpis.unrecordedCaravans > 0 && (
                        <Badge variant="outline" className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35 gap-1 font-normal">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          {data.caravansKpis.unrecordedCaravans}
                        </Badge>
                      )}
                      <Badge variant="secondary" className="tabular-nums font-normal">
                        {data.caravansKpis.totalCaravans} {ar('قافلة', 'caravans')}
                      </Badge>
                    </div>
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold">
                      {ar('القوافل والمشاركون والوجبات', 'Caravans & Meals')}
                    </CardTitle>
                    <CardDescription className="text-xs mt-1 leading-relaxed">
                      {ar(
                        'القوافل المكتملة والمجدولة وغير المسجلة والملغاة مع الوجبات والشنط.',
                        'Completed, scheduled, unrecorded & cancelled caravans with meals & bags.',
                      )}
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 pt-0">
                  <div className="rounded-xl bg-muted/30 px-3.5 py-2.5 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-muted-foreground block">{ar('مكتملة / مجدولة', 'Done / Sched')}</span>
                      <span className="font-semibold tabular-nums">
                        {data.caravansKpis.completedCaravans} / {data.caravansKpis.upcomingCaravans}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{ar('المشاركون', 'Participants')}</span>
                      <span className="font-semibold tabular-nums">{data.caravansKpis.totalParticipants}</span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full gap-2 rounded-xl"
                    onClick={() =>
                      runExport(
                        () => exportExecutiveCaravansSheet(exportOpts),
                        'تم تحميل شيت القوافل',
                        'Caravans sheet downloaded',
                      )
                    }
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {ar('تحميل شيت القوافل', 'Download Caravans')}
                  </Button>
                </CardContent>
              </Card>

              {/* 5. Events */}
              <Card className="border-border/60 shadow-none rounded-2xl flex flex-col justify-between">
                <CardHeader className="pb-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
                      <Calendar className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <Badge variant="secondary" className="tabular-nums font-normal">
                      {data.eventsKpis.totalEvents} {ar('فعالية', 'events')}
                    </Badge>
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold">
                      {ar('الفعاليات (الإيفينتات)', 'Events & Participants')}
                    </CardTitle>
                    <CardDescription className="text-xs mt-1 leading-relaxed">
                      {ar(
                        'سجل الفعاليات وتوزيع المتطوعين والضيوف والمستفيدين لكل فرع ولجنة.',
                        'Recorded events with volunteers, guests & beneficiaries per branch.',
                      )}
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 pt-0">
                  <div className="rounded-xl bg-muted/30 px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{ar('إجمالي المشاركين', 'Total participants')}</span>
                    <span className="font-semibold tabular-nums">{data.eventsKpis.totalParticipants}</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full gap-2 rounded-xl"
                    onClick={() =>
                      runExport(
                        () => exportExecutiveEventsSheet(exportOpts),
                        'تم تحميل شيت الفعاليات',
                        'Events sheet downloaded',
                      )
                    }
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {ar('تحميل شيت الفعاليات', 'Download Events')}
                  </Button>
                </CardContent>
              </Card>

              {/* 6. Volunteers by Level */}
              <Card className="border-border/60 shadow-none rounded-2xl flex flex-col justify-between">
                <CardHeader className="pb-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                      <Users className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <Badge variant="secondary" className="tabular-nums font-normal">
                      {data.volunteersKpis.totalVolunteers} {ar('مسؤول ومشروع', 'leaders')}
                    </Badge>
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold">
                      {ar('المسؤولون ومشاريع المسؤولين', 'Branch Leadership Levels')}
                    </CardTitle>
                    <CardDescription className="text-xs mt-1 leading-relaxed">
                      {ar(
                        'توزيع المسؤولين ومشاريع المسؤولين لكل فرع (النشطين والمرفودين بدون نقاط أو مشاركات).',
                        'Responsible & project responsible breakdown per branch (no points).',
                      )}
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 pt-0">
                  <div className="rounded-xl bg-muted/30 px-3.5 py-2.5 grid grid-cols-2 gap-2 text-center text-xs">
                    <div>
                      <span className="text-muted-foreground block">{ar('مسؤول', 'Responsible')}</span>
                      <span className="font-semibold tabular-nums">{data.volunteersKpis.responsibleCount}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">{ar('مشروع مسؤول', 'Project Resp')}</span>
                      <span className="font-semibold tabular-nums">{data.volunteersKpis.projectResponsibleCount}</span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full gap-2 rounded-xl"
                    onClick={() =>
                      runExport(
                        () => exportExecutiveVolunteersSheet(exportOpts),
                        'تم تحميل شيت المسؤولين والمشاريع',
                        'Volunteers sheet downloaded',
                      )
                    }
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {ar('تحميل شيت المسؤولين والمشاريع', 'Download Leadership')}
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
