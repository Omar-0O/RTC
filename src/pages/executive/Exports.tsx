import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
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

export default function ExecutiveExports() {
  const { isRTL } = useLanguage();
  const { activeBranch, branches } = useBranch();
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

  return (
    <div className="space-y-6" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <FileSpreadsheet className="h-7 w-7 text-primary shrink-0" aria-hidden="true" />
            <span>{ar('مركز استخراج الشيتات', 'Data Export Center')}</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {ar(
              `استخراج شيتات Excel منسّقة بالعربي لأي فرع أو لكل الفروع — النطاق الحالي: ${branchLabel}`,
              `Download styled Excel sheets for any branch or all branches — Current scope: ${branchLabel}`,
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <BranchFilterSelect className="w-full sm:w-[190px]" />

          <Select value={period} onValueChange={(v) => setPeriod(v as ExecutivePeriodFilter)} dir={isRTL ? 'rtl' : 'ltr'}>
            <SelectTrigger className="w-full sm:w-[165px]">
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
              className="w-full sm:w-[160px]"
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
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {loading || !data || !exportOpts ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {/* Hero: All-in-One Comprehensive Workbook */}
          <Card className="border-primary/35 bg-gradient-to-br from-primary/5 via-background to-emerald-500/5 shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Badge className="bg-primary text-primary-foreground">
                      {ar('6 شيتات في ملف واحد', '6 Sheets in 1 Workbook')}
                    </Badge>
                    <Badge variant="outline">{branchLabel}</Badge>
                  </div>
                  <CardTitle className="text-xl sm:text-2xl">
                    {ar('التقرير الشامل للمدير الفني (Excel)', 'Comprehensive Technical Director Report (Excel)')}
                  </CardTitle>
                  <CardDescription className="text-sm">
                    {ar(
                      'ملف Excel واحد منسّق بالألوان والعربي RTL يضم: مقارنة الفروع وتطورها شهرياً + الكورسات والحضور + حلقات القرآن + القوافل + الفعاليات + المسؤولين والمشاريع (بدون مشاركات أو نقاط).',
                      'One styled RTL Arabic Excel workbook with Branches Comparison & Monthly Trends, Courses & Attendance, Quran Circles, Caravans, Events, and Volunteer Levels (excluding participations/points).',
                    )}
                  </CardDescription>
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
                  className="h-12 px-6 font-bold shrink-0 gap-2"
                >
                  <Download className="h-5 w-5" aria-hidden="true" />
                  <span>{ar('تحميل التقرير الشامل', 'Download Full Report')}</span>
                </Button>
              </div>
            </CardHeader>
          </Card>

          {/* Individual Sheets Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* 1. Branches Comparison */}
            <Card className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Building2 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <Badge variant="secondary">
                    {data.branchSummaries.length} {ar('فرع', 'branches')}
                  </Badge>
                </div>
                <CardTitle className="text-base pt-2">
                  {ar('ملخص مقارنة الفروع وتطورها الشهري', 'Branches Comparison & Monthly Trend')}
                </CardTitle>
                <CardDescription className="text-xs">
                  {ar(
                    'جدول مقارنة كل الفروع جنباً إلى جنب في المحاور الخمسة مع جدول التطور شهر بشهر.',
                    'Side-by-side comparison across all 5 pillars plus month-by-month trend table.',
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full gap-2"
                  onClick={() =>
                    runExport(
                      () => exportBranchesComparisonSheet(exportOpts),
                      'تم تحميل شيت مقارنة الفروع',
                      'Branches comparison sheet downloaded',
                    )
                  }
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {ar('تحميل شيت المقارنة', 'Download Summary Sheet')}
                </Button>
              </CardContent>
            </Card>

            {/* 2. Courses */}
            <Card className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <GraduationCap className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <Badge variant="secondary">
                    {data.coursesKpis.totalCourses} {ar('كورس', 'courses')}
                  </Badge>
                </div>
                <CardTitle className="text-base pt-2">
                  {ar('الكورسات والمحاضرات والحضور', 'Courses, Lectures & Attendance')}
                </CardTitle>
                <CardDescription className="text-xs">
                  {ar(
                    `${data.coursesKpis.completedCourses} كمّل • ${data.coursesKpis.incompleteCourses} مكمّلش • حضور ${data.coursesKpis.beneficiaryAttendanceRate}% • إلغاء محاضرات ${data.coursesKpis.lectureCancellationRate}%`,
                    `${data.coursesKpis.completedCourses} done • ${data.coursesKpis.incompleteCourses} incomplete • Attendance ${data.coursesKpis.beneficiaryAttendanceRate}% • Cancel ${data.coursesKpis.lectureCancellationRate}%`,
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full gap-2"
                  onClick={() =>
                    runExport(
                      () => exportExecutiveCoursesSheet(exportOpts),
                      'تم تحميل شيت الكورسات',
                      'Courses sheet downloaded',
                    )
                  }
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {ar('تحميل شيت الكورسات', 'Download Courses Sheet')}
                </Button>
              </CardContent>
            </Card>

            {/* 3. Quran Circles */}
            <Card className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <BookOpen className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <Badge variant="secondary">
                    {data.quranKpis.totalCircles} {ar('حلقة', 'circles')}
                  </Badge>
                </div>
                <CardTitle className="text-base pt-2">
                  {ar('حلقات القرآن والمحفظين', 'Quran Circles & Teachers')}
                </CardTitle>
                <CardDescription className="text-xs">
                  {ar(
                    `${data.quranKpis.totalEnrolled} مستفيد • ${data.quranKpis.totalSessions} جلسة • نسبة الحضور ${data.quranKpis.overallAttendanceRate}%`,
                    `${data.quranKpis.totalEnrolled} enrolled • ${data.quranKpis.totalSessions} sessions • Attendance ${data.quranKpis.overallAttendanceRate}%`,
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full gap-2"
                  onClick={() =>
                    runExport(
                      () => exportExecutiveQuranSheet(exportOpts),
                      'تم تحميل شيت حلقات القرآن',
                      'Quran circles sheet downloaded',
                    )
                  }
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {ar('تحميل شيت حلقات القرآن', 'Download Quran Sheet')}
                </Button>
              </CardContent>
            </Card>

            {/* 4. Caravans */}
            <Card className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <Bus className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    {data.caravansKpis.unrecordedCaravans > 0 && (
                      <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 gap-1">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        {data.caravansKpis.unrecordedCaravans} {ar('غير مسجلة', 'unrecorded')}
                      </Badge>
                    )}
                    <Badge variant="secondary">
                      {data.caravansKpis.totalCaravans} {ar('قافلة', 'caravans')}
                    </Badge>
                  </div>
                </div>
                <CardTitle className="text-base pt-2">
                  {ar('القوافل والمشاركون والوجبات', 'Caravans, Participants & Meals')}
                </CardTitle>
                <CardDescription className="text-xs">
                  {ar(
                    `${data.caravansKpis.completedCaravans} مكتملة • ${data.caravansKpis.upcomingCaravans} مجدولة • ${data.caravansKpis.totalParticipants} مشارك`,
                    `${data.caravansKpis.completedCaravans} done • ${data.caravansKpis.upcomingCaravans} scheduled • ${data.caravansKpis.totalParticipants} participants`,
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full gap-2"
                  onClick={() =>
                    runExport(
                      () => exportExecutiveCaravansSheet(exportOpts),
                      'تم تحميل شيت القوافل',
                      'Caravans sheet downloaded',
                    )
                  }
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {ar('تحميل شيت القوافل', 'Download Caravans Sheet')}
                </Button>
              </CardContent>
            </Card>

            {/* 5. Events */}
            <Card className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
                    <Calendar className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <Badge variant="secondary">
                    {data.eventsKpis.totalEvents} {ar('فعالية', 'events')}
                  </Badge>
                </div>
                <CardTitle className="text-base pt-2">
                  {ar('الفعاليات (الإيفينتات)', 'Events & Participants')}
                </CardTitle>
                <CardDescription className="text-xs">
                  {ar(
                    `${data.eventsKpis.totalParticipants} إجمالي المشاركين (${data.eventsKpis.totalVolunteers} متطوع • ${data.eventsKpis.totalGuests} ضيف • ${data.eventsKpis.totalBeneficiaries} مستفيد)`,
                    `${data.eventsKpis.totalParticipants} total participants (${data.eventsKpis.totalVolunteers} volunteers • ${data.eventsKpis.totalGuests} guests • ${data.eventsKpis.totalBeneficiaries} beneficiaries)`,
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full gap-2"
                  onClick={() =>
                    runExport(
                      () => exportExecutiveEventsSheet(exportOpts),
                      'تم تحميل شيت الفعاليات',
                      'Events sheet downloaded',
                    )
                  }
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {ar('تحميل شيت الفعاليات', 'Download Events Sheet')}
                </Button>
              </CardContent>
            </Card>

            {/* 6. Volunteers by Level */}
            <Card className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                    <Users className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <Badge variant="secondary">
                    {data.volunteersKpis.totalVolunteers} {ar('متطوع', 'volunteers')}
                  </Badge>
                </div>
                <CardTitle className="text-base pt-2">
                  {ar('المسؤولون ومشاريع المسؤولين', 'Responsibles & Project Responsibles')}
                </CardTitle>
                <CardDescription className="text-xs">
                  {ar(
                    `${data.volunteersKpis.responsibleCount} مسؤول • ${data.volunteersKpis.projectResponsibleCount} مشروع مسؤول • ${data.volunteersKpis.underFollowUpCount} تحت المتابعة (بدون نقاط أو مشاركات)`,
                    `${data.volunteersKpis.responsibleCount} responsible • ${data.volunteersKpis.projectResponsibleCount} project resp. • ${data.volunteersKpis.underFollowUpCount} follow-up`,
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full gap-2"
                  onClick={() =>
                    runExport(
                      () => exportExecutiveVolunteersSheet(exportOpts),
                      'تم تحميل شيت المسؤولين والمشاريع',
                      'Volunteers & levels sheet downloaded',
                    )
                  }
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {ar('تحميل شيت المسؤولين والمشاريع', 'Download Volunteers Sheet')}
                </Button>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
