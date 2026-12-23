import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  GraduationCap,
  Loader2,
  RefreshCw,
  Search,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { useLanguage } from '@/contexts/LanguageContext';
import { useBranch } from '@/contexts/BranchContext';
import { useAuth } from '@/contexts/AuthContext';
import { BranchFilterSelect } from '@/components/common/BranchFilterSelect';
import { deduplicateCommitteesByName } from '@/services/committees.service';
import {
  buildCourseReportsKPIs,
  fetchCourseReportsData,
  groupByCommittee,
  groupByMonth,
  groupByRoom,
  groupByTrainer,
  type CourseCompletionStatus,
  type CourseReportItem,
} from '@/services/courseReports.service';
import { StyledWorkbook, XlsxStyle, colLetter, downloadStyledXlsx } from '@/utils/styledXlsx';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

type PeriodFilter = 'this_year' | 'all_time' | 'this_month' | 'last_3_months' | 'custom_month';
type StatusFilter = 'all' | CourseCompletionStatus | 'incomplete';
type BeneficiariesFilter = 'all' | 'with' | 'without';
type QualityAlertFilter = 'none' | 'no_beneficiaries' | 'overdue' | 'no_organizers';

export default function CourseReports() {
  const { isRTL, language } = useLanguage();
  const { activeBranch, branches, canViewAllBranches } = useBranch();
  const { profile, hasRole } = useAuth();
  const ar = (arabic: string, english: string) => (isRTL ? arabic : english);

  const canViewAllCommittees =
    hasRole('admin') ||
    hasRole('executive') ||
    hasRole('branch_admin') ||
    hasRole('supervisor') ||
    hasRole('head_production') ||
    hasRole('head_fourth_year');
  const isCommitteeScoped = !canViewAllCommittees && hasRole('committee_leader');
  const scopedCommitteeId = isCommitteeScoped ? (profile?.committee_id ?? null) : null;

  const [courses, setCourses] = useState<CourseReportItem[]>([]);
  const [committees, setCommittees] = useState<Array<{ id: string; name: string; name_ar: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  // Filters
  const [period, setPeriod] = useState<PeriodFilter>('this_year');
  const [customMonth, setCustomMonth] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [committeeFilter, setCommitteeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [beneficiariesFilter, setBeneficiariesFilter] = useState<BeneficiariesFilter>('all');
  const [alertFilter, setAlertFilter] = useState<QualityAlertFilter>('none');
  const [searchQuery, setSearchQuery] = useState('');

  const effectiveBranchId = activeBranch?.id ?? null;

  const scopedCommitteeName = useMemo(() => {
    if (!isCommitteeScoped || committees.length === 0) return null;
    const cm = committees[0];
    return isRTL ? cm.name_ar || cm.name : cm.name || cm.name_ar;
  }, [isCommitteeScoped, committees, isRTL]);

  const pageTitle = useMemo(() => {
    if (!activeBranch && canViewAllBranches) {
      return isRTL ? 'تقارير كورسات كل الفروع' : 'All Branches Courses Reports';
    }
    const defaultBranch = branches.find((b) => b.is_default);
    const branchLabelAr = activeBranch?.name_ar || defaultBranch?.name_ar || 'الفرع';
    const branchLabelEn = activeBranch?.name || defaultBranch?.name || 'Branch';
    const base = isRTL ? `تقارير كورسات ${branchLabelAr}` : `${branchLabelEn} Courses Reports`;
    if (scopedCommitteeName) {
      return isRTL ? `${base} — لجنة ${scopedCommitteeName}` : `${base} — ${scopedCommitteeName}`;
    }
    return base;
  }, [activeBranch, branches, canViewAllBranches, isRTL, scopedCommitteeName]);

  const loadData = useCallback(async () => {
    if (isCommitteeScoped && !scopedCommitteeId) {
      setCourses([]);
      setCommittees([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetchCourseReportsData(effectiveBranchId, scopedCommitteeId);
      setCourses(res.courses);
      setCommittees(effectiveBranchId || scopedCommitteeId ? res.committees : deduplicateCommitteesByName(res.committees));
    } catch (error) {
      console.error('Error loading course reports:', error);
      toast.error(isRTL ? 'فشل تحميل تقارير الكورسات' : 'Failed to load course reports');
    } finally {
      setLoading(false);
    }
  }, [effectiveBranchId, isCommitteeScoped, scopedCommitteeId, isRTL]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Period-filtered courses (baseline for alert counters & charts)
  const periodCourses = useMemo(() => {
    const now = new Date();
    const currentYear = String(now.getFullYear());
    const currentMonth = now.toISOString().slice(0, 7);
    const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString().slice(0, 10);

    return courses.filter((c) => {
      const refDate = c.startDate || c.createdAt.slice(0, 10);
      if (period === 'all_time') return true;
      if (period === 'this_year') return refDate.startsWith(currentYear);
      if (period === 'this_month') return refDate.startsWith(currentMonth);
      if (period === 'last_3_months') return refDate >= threeMonthsAgo;
      if (period === 'custom_month') return customMonth ? refDate.startsWith(customMonth) : true;
      return true;
    });
  }, [courses, period, customMonth]);

  // Fully filtered courses
  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return periodCourses.filter((c) => {
      if (committeeFilter !== 'all') {
        const selectedComm = committees.find((cm) => cm.id === committeeFilter);
        const matchesId = c.committeeId === committeeFilter;
        const matchesName =
          selectedComm &&
          c.committeeName.trim().toLowerCase() === selectedComm.name.trim().toLowerCase();
        if (!matchesId && !matchesName) return false;
      }

      if (statusFilter === 'incomplete' && c.status === 'completed') return false;
      if (statusFilter !== 'all' && statusFilter !== 'incomplete' && c.status !== statusFilter) {
        return false;
      }

      if (beneficiariesFilter === 'with' && !c.hasBeneficiaries) return false;
      if (beneficiariesFilter === 'without' && c.hasBeneficiaries) return false;

      if (alertFilter === 'no_beneficiaries' && c.hasBeneficiaries) return false;
      if (alertFilter === 'overdue' && c.overdueLectures === 0) return false;
      if (alertFilter === 'no_organizers' && c.organizersCount > 0) return false;

      if (q) {
        const haystack = [
          c.name,
          c.trainerName,
          c.room,
          c.committeeName,
          c.committeeNameAr,
          ...c.organizersNames,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [periodCourses, committeeFilter, committees, statusFilter, beneficiariesFilter, alertFilter, searchQuery]);

  const kpis = useMemo(() => buildCourseReportsKPIs(filteredCourses), [filteredCourses]);
  const committeeSummaries = useMemo(() => groupByCommittee(filteredCourses), [filteredCourses]);
  const trainerSummaries = useMemo(() => groupByTrainer(filteredCourses), [filteredCourses]);
  const roomSummaries = useMemo(() => groupByRoom(filteredCourses), [filteredCourses]);
  const monthlySummaries = useMemo(() => groupByMonth(filteredCourses), [filteredCourses]);

  const committeeChartData = useMemo(
    () =>
      committeeSummaries.slice(0, 10).map((row) => ({
        name: isRTL ? row.committeeNameAr : row.committeeName,
        courses: row.coursesCount,
        registered: row.registeredTotal,
        beneficiaryLectures: row.beneficiaryLecturesTotal,
      })),
    [committeeSummaries, isRTL],
  );

  const trainerChartData = useMemo(
    () =>
      trainerSummaries.slice(0, 10).map((row) => ({
        name: row.trainerName,
        courses: row.coursesCount,
        registered: row.registeredTotal,
        beneficiaryLectures: row.beneficiaryLecturesTotal,
      })),
    [trainerSummaries],
  );

  const monthlyChartData = useMemo(
    () =>
      monthlySummaries.map((row) => ({
        month: row.monthKey,
        courses: row.coursesCount,
        registered: row.registeredTotal,
        beneficiaryLectures: row.beneficiaryLecturesTotal,
      })),
    [monthlySummaries],
  );

  const getStatusBadge = (status: CourseCompletionStatus) => {
    if (status === 'completed') {
      return (
        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20">
          {ar('مكتمل', 'Completed')}
        </Badge>
      );
    }
    if (status === 'stopped') {
      return (
        <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30 hover:bg-rose-500/20">
          {ar('متوقف / مكمّلش', 'Stopped / Incomplete')}
        </Badge>
      );
    }
    if (status === 'in_progress') {
      return (
        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20">
          {ar('جاري حالياً', 'In Progress')}
        </Badge>
      );
    }
    return (
      <Badge variant="secondary" className="text-muted-foreground">
        {ar('لم يبدأ بعد', 'Not Started')}
      </Badge>
    );
  };

  const resetFilters = () => {
    setCommitteeFilter('all');
    setStatusFilter('all');
    setBeneficiariesFilter('all');
    setAlertFilter('none');
    setSearchQuery('');
  };

  const hasActiveFilters =
    committeeFilter !== 'all' ||
    statusFilter !== 'all' ||
    beneficiariesFilter !== 'all' ||
    alertFilter !== 'none' ||
    searchQuery.trim().length > 0;

  const handleExportExcel = async () => {
    if (filteredCourses.length === 0) {
      toast.error(ar('لا توجد بيانات للتصدير', 'No data to export'));
      return;
    }

    setExporting(true);
    try {
      const wb = new StyledWorkbook();
      const dateStamp = new Date().toISOString().slice(0, 10);
      const subtitle = ar(
        `تاريخ التصدير: ${dateStamp}  •  عدد الكورسات المشمولة: ${filteredCourses.length}`,
        `Export Date: ${dateStamp}  •  Included Courses: ${filteredCourses.length}`
      );

      // ================================================================
      // Sheet 1: Executive Summary (الملخص التنفيذي)
      // ================================================================
      const summarySheet = wb.addSheet(ar('الملخص التنفيذي', 'Executive Summary'), {
        colWidths: [52, 24],
        freezeRow: 3,
        rtl: isRTL,
      });

      summarySheet.addBanner(1, 2, pageTitle, XlsxStyle.NavyBannerTitle, 34);
      summarySheet.addBanner(2, 2, subtitle, XlsxStyle.SubtitleBanner, 22);

      summarySheet.setRowHeight(4, 24);
      summarySheet.setText(4, 1, ar('المؤشر', 'Metric'), XlsxStyle.NavyHeader);
      summarySheet.setText(4, 2, ar('القيمة', 'Value'), XlsxStyle.NavyHeader);

      let sRow = 5;
      const addSection = (title: string) => {
        summarySheet.addBanner(sRow, 2, title, XlsxStyle.SectionHeader, 24);
        sRow += 1;
      };
      const addKpiRow = (
        label: string,
        value: number | string,
        labelStyle: (typeof XlsxStyle)[keyof typeof XlsxStyle],
        valueStyle: (typeof XlsxStyle)[keyof typeof XlsxStyle],
        height = 22
      ) => {
        summarySheet.setRowHeight(sRow, height);
        summarySheet.setText(sRow, 1, label, labelStyle);
        if (typeof value === 'number') {
          summarySheet.setNumber(sRow, 2, value, valueStyle);
        } else {
          summarySheet.setText(sRow, 2, value, valueStyle);
        }
        sRow += 1;
      };

      addSection(ar('أولاً: ملخص الكورسات وحالة الإكمال', '1. Courses & Completion Overview'));
      addKpiRow(ar('إجمالي الكورسات', 'Total Courses'), kpis.totalCourses, XlsxStyle.BoldTextRight, XlsxStyle.BoldIntCenter);
      addKpiRow(ar('الكورسات المكتملة (كل المحاضرات تمت)', 'Completed Courses'), kpis.completedCourses, XlsxStyle.TextRight, XlsxStyle.EmeraldHighlightInt);
      addKpiRow(ar('الكورسات التي لم تكتمل بعد', 'Incomplete Courses'), kpis.incompleteCourses, XlsxStyle.AmberTextRight, XlsxStyle.AmberIntCenter);
      addKpiRow(ar('— منها جارية حالياً', '— In Progress'), kpis.inProgressCourses, XlsxStyle.TextRightZebra, XlsxStyle.IntCenterZebra);
      addKpiRow(ar('— منها متوقفة / مكمّلتش بعد موعدها', '— Stopped / Overdue'), kpis.stoppedCourses, XlsxStyle.AmberTextRight, XlsxStyle.RoseStatusCenter);
      addKpiRow(ar('— منها لم تبدأ بعد', '— Not Started'), kpis.notStartedCourses, XlsxStyle.TextRight, XlsxStyle.IntCenter);
      addKpiRow(ar('كورسات مسجل بها مستفيدون', 'Courses With Beneficiaries'), kpis.coursesWithBeneficiaries, XlsxStyle.TextRightZebra, XlsxStyle.EmeraldHighlightInt);
      addKpiRow(ar('كورسات بدون مستفيدين (0 مستفيد)', 'Courses Without Beneficiaries'), kpis.coursesWithoutBeneficiaries, XlsxStyle.AmberTextRight, XlsxStyle.AmberIntCenter);

      sRow += 1;
      addSection(ar('ثانياً: ملخص المستفيدين والمحاضرات', '2. Beneficiaries & Lectures Impact'));
      addKpiRow(ar('إجمالي المستفيدين', 'Total Beneficiaries'), kpis.totalRegistered, XlsxStyle.BoldTextRight, XlsxStyle.CourseHighlightInt);
      addKpiRow(
        ar('إجمالي مستفيدي المحاضرات (مستفيدين × إجمالي المحاضرات)', 'Total Beneficiary-Lectures (Ben × Total)'),
        kpis.totalBeneficiaryLectures,
        XlsxStyle.GrandTotalLabel,
        XlsxStyle.GrandTotalInt,
        28
      );
      addKpiRow(
        ar('مستفيدي المحاضرات المنفذة فقط (مستفيدين × المكتملة)', 'Completed Beneficiary-Lectures (Ben × Done)'),
        kpis.totalBeneficiaryLecturesCompleted,
        XlsxStyle.TextRight,
        XlsxStyle.EmeraldHighlightInt
      );
      addKpiRow(ar('إجمالي الحضور الفعلي المسجل', 'Recorded Present Attendance'), kpis.totalPresentAttendance, XlsxStyle.TextRightZebra, XlsxStyle.IntCenterZebra);
      addKpiRow(ar('نسبة حضور المستفيدين %', 'Beneficiary Attendance Rate %'), `${kpis.beneficiaryAttendanceRate}%`, XlsxStyle.BoldTextRight, XlsxStyle.EmeraldStatusCenter);
      addKpiRow(ar('إجمالي المحاضرات', 'Total Lectures'), kpis.totalLectures, XlsxStyle.TextRight, XlsxStyle.IntCenter);
      addKpiRow(ar('المحاضرات المكتملة', 'Completed Lectures'), kpis.completedLectures, XlsxStyle.TextRightZebra, XlsxStyle.EmeraldHighlightInt);
      addKpiRow(ar('المحاضرات المتبقية (مجدولة)', 'Scheduled Lectures'), kpis.scheduledLectures, XlsxStyle.TextRight, XlsxStyle.IntCenter);
      addKpiRow(ar('المحاضرات الملغاة', 'Cancelled Lectures'), kpis.cancelledLectures, XlsxStyle.TextRightZebra, XlsxStyle.MutedIntCenter);
      addKpiRow(ar('نسبة إلغاء المحاضرات %', 'Lecture Cancellation Rate %'), `${kpis.lectureCancellationRate}%`, XlsxStyle.AmberTextRight, XlsxStyle.AmberStatusCenter);
      addKpiRow(
        ar('المحاضرات المتأخرة (فات موعدها ولم تُغلق)', 'Overdue Unclosed Lectures'),
        kpis.overdueLectures,
        kpis.overdueLectures > 0 ? XlsxStyle.AmberTextRight : XlsxStyle.TextRight,
        kpis.overdueLectures > 0 ? XlsxStyle.AmberIntCenter : XlsxStyle.IntCenter
      );
      addKpiRow(
        ar('نسبة إتمام المحاضرات %', 'Lecture Completion Rate %'),
        `${kpis.lectureCompletionRate}%`,
        XlsxStyle.CourseTotalLabel,
        XlsxStyle.BlueStatusCenter,
        24
      );

      // ================================================================
      // Sheet 2: Detailed Courses (تفاصيل الكورسات)
      // ================================================================
      const detailHeader = [
        ar('اسم الكورس', 'Course Name'),
        ar('اللجنة', 'Committee'),
        ar('المدرب', 'Trainer'),
        ar('القاعة', 'Room'),
        ar('تاريخ البداية', 'Start Date'),
        ar('تاريخ النهاية', 'End Date'),
        ar('الحالة', 'Status'),
        ar('إجمالي المحاضرات', 'Total Lectures'),
        ar('المحاضرات المكتملة', 'Completed'),
        ar('المتبقية', 'Scheduled'),
        ar('الملغاة', 'Cancelled'),
        ar('المتأخرة', 'Overdue'),
        ar('نسبة الإتمام %', 'Completion %'),
        ar('عدد المستفيدين', 'Beneficiaries'),
        ar('مستفيدين × إجمالي المحاضرات', 'Ben × Total Lectures'),
        ar('مستفيدين × المحاضرات المكتملة', 'Ben × Done Lectures'),
        ar('الحضور الفعلي', 'Present Attendance'),
        ar('عدد المنظمين', 'Organizers'),
        ar('شهادات؟', 'Certificates'),
        ar('مؤهلين للشهادة', 'Cert Eligible'),
      ];

      const detailColCount = detailHeader.length;
      const detailLastCol = colLetter(detailColCount);
      const detailLastDataRow = 4 + filteredCourses.length;

      const detailSheet = wb.addSheet(ar('تفاصيل الكورسات', 'Courses Details'), {
        colWidths: [
          28, 18, 20, 14, 13, 13,
          16, 14, 14, 12, 10, 10,
          13, 14, 24, 24, 14, 12,
          10, 14,
        ],
        freezeRow: 4,
        autofilter: `A4:${detailLastCol}${detailLastDataRow}`,
        rtl: isRTL,
      });

      detailSheet.addBanner(1, detailColCount, `${pageTitle} — ${ar('تفاصيل الكورسات', 'Courses Details')}`, XlsxStyle.NavyBannerTitle, 34);
      detailSheet.addBanner(2, detailColCount, subtitle, XlsxStyle.SubtitleBanner, 22);

      detailSheet.setRowHeight(4, 30);
      detailHeader.forEach((h, idx) => {
        detailSheet.setText(4, idx + 1, h, XlsxStyle.NavyHeader);
      });

      const statusLabel = (s: CourseCompletionStatus) =>
        s === 'completed'
          ? ar('مكتمل', 'Completed')
          : s === 'in_progress'
            ? ar('جاري (لم يكتمل)', 'In Progress')
            : s === 'stopped'
              ? ar('متوقف / مكمّلش', 'Stopped')
              : ar('لم يبدأ بعد', 'Not Started');

      const statusStyle = (s: CourseCompletionStatus) =>
        s === 'completed'
          ? XlsxStyle.EmeraldStatusCenter
          : s === 'in_progress'
            ? XlsxStyle.AmberStatusCenter
            : s === 'stopped'
              ? XlsxStyle.RoseStatusCenter
              : XlsxStyle.MutedTextCenter;

      filteredCourses.forEach((c, idx) => {
        const r = 5 + idx;
        const isEmpty = c.registeredCount === 0;
        const zebra = idx % 2 === 1;
        const txtR = isEmpty ? XlsxStyle.MutedTextRight : zebra ? XlsxStyle.TextRightZebra : XlsxStyle.TextRight;
        const txtC = isEmpty ? XlsxStyle.MutedTextCenter : zebra ? XlsxStyle.TextCenterZebra : XlsxStyle.TextCenter;
        const intC = isEmpty ? XlsxStyle.MutedIntCenter : zebra ? XlsxStyle.IntCenterZebra : XlsxStyle.IntCenter;

        detailSheet.setRowHeight(r, 22);
        detailSheet.setText(r, 1, c.name, txtR);
        detailSheet.setText(r, 2, isRTL ? c.committeeNameAr || c.committeeName : c.committeeName || c.committeeNameAr, txtC);
        detailSheet.setText(r, 3, c.trainerName || '—', txtR);
        detailSheet.setText(r, 4, c.room || '—', txtC);
        detailSheet.setText(r, 5, c.startDate || '—', txtC);
        detailSheet.setText(r, 6, c.endDate || '—', txtC);
        detailSheet.setText(r, 7, statusLabel(c.status), statusStyle(c.status));
        detailSheet.setNumber(r, 8, c.totalLectures, intC);
        detailSheet.setNumber(r, 9, c.completedLectures, intC);
        detailSheet.setNumber(r, 10, c.scheduledLectures, intC);
        detailSheet.setNumber(r, 11, c.cancelledLectures, intC);
        detailSheet.setNumber(r, 12, c.overdueLectures, c.overdueLectures > 0 ? XlsxStyle.AmberIntCenter : intC);
        detailSheet.setText(r, 13, `${c.completionRate}%`, txtC);
        detailSheet.setNumber(r, 14, c.registeredCount, isEmpty ? XlsxStyle.MutedIntCenter : XlsxStyle.BoldIntCenter);
        detailSheet.setNumber(r, 15, c.beneficiaryLecturesTotal, isEmpty ? XlsxStyle.MutedIntCenter : XlsxStyle.CourseHighlightInt);
        detailSheet.setNumber(r, 16, c.beneficiaryLecturesCompleted, isEmpty ? XlsxStyle.MutedIntCenter : XlsxStyle.EmeraldHighlightInt);
        detailSheet.setNumber(r, 17, c.presentCount, intC);
        detailSheet.setNumber(r, 18, c.organizersCount, intC);
        detailSheet.setText(r, 19, c.hasCertificates ? ar('نعم', 'Yes') : ar('لا', 'No'), txtC);
        detailSheet.setNumber(r, 20, c.certificateEligibleCount, intC);
      });

      // Grand Total Row on Sheet 2
      const dTotalRow = detailLastDataRow + 1;
      detailSheet.setRowHeight(dTotalRow, 28);
      detailSheet.setText(dTotalRow, 1, ar(`الإجمالي (${filteredCourses.length} كورس)`, `Total (${filteredCourses.length} courses)`), XlsxStyle.GrandTotalLabel);
      for (let col = 2; col <= 7; col++) {
        detailSheet.setEmpty(dTotalRow, col, XlsxStyle.GrandTotalLabel);
      }
      detailSheet.setNumber(dTotalRow, 8, kpis.totalLectures, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 9, kpis.completedLectures, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 10, kpis.scheduledLectures, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 11, kpis.cancelledLectures, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 12, kpis.overdueLectures, XlsxStyle.GrandTotalInt);
      detailSheet.setText(dTotalRow, 13, `${kpis.lectureCompletionRate}%`, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 14, kpis.totalRegistered, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 15, kpis.totalBeneficiaryLectures, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 16, kpis.totalBeneficiaryLecturesCompleted, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 17, kpis.totalPresentAttendance, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(
        dTotalRow,
        18,
        filteredCourses.reduce((sum, c) => sum + c.organizersCount, 0),
        XlsxStyle.GrandTotalInt
      );
      detailSheet.setEmpty(dTotalRow, 19, XlsxStyle.GrandTotalLabel);
      detailSheet.setNumber(
        dTotalRow,
        20,
        filteredCourses.reduce((sum, c) => sum + c.certificateEligibleCount, 0),
        XlsxStyle.GrandTotalInt
      );

      // ================================================================
      // Sheet 3: Committees Summary (ملخص اللجان) — only when viewing multiple committees
      // ================================================================
      if (!isCommitteeScoped) {
        const commHeader = [
          ar('اللجنة', 'Committee'),
          ar('إجمالي الكورسات', 'Total Courses'),
          ar('المكتملة', 'Completed'),
          ar('غير المكتملة', 'Incomplete'),
          ar('بدون مستفيدين', 'No Beneficiaries'),
          ar('المستفيدين', 'Beneficiaries'),
          ar('مستفيدين × المحاضرات', 'Ben × Lectures'),
          ar('المحاضرات المكتملة / الإجمالي', 'Done / Total Lectures'),
          ar('نسبة الإتمام %', 'Completion %'),
        ];

        const commColCount = commHeader.length;
        const commLastDataRow = 4 + committeeSummaries.length;

        const commSheet = wb.addSheet(ar('ملخص اللجان', 'By Committee'), {
          colWidths: [26, 16, 14, 15, 16, 15, 22, 22, 15],
          freezeRow: 4,
          autofilter: `A4:${colLetter(commColCount)}${commLastDataRow}`,
          rtl: isRTL,
        });

        commSheet.addBanner(1, commColCount, `${pageTitle} — ${ar('ملخص اللجان', 'Committees Breakdown')}`, XlsxStyle.EmeraldBannerTitle, 34);
        commSheet.addBanner(2, commColCount, subtitle, XlsxStyle.SubtitleBanner, 22);

        commSheet.setRowHeight(4, 30);
        commHeader.forEach((h, idx) => {
          commSheet.setText(4, idx + 1, h, XlsxStyle.EmeraldHeader);
        });

        committeeSummaries.forEach((row, idx) => {
          const r = 5 + idx;
          const zebra = idx % 2 === 1;
          const txtR = zebra ? XlsxStyle.TextRightZebra : XlsxStyle.TextRight;
          const txtC = zebra ? XlsxStyle.TextCenterZebra : XlsxStyle.TextCenter;
          const intC = zebra ? XlsxStyle.IntCenterZebra : XlsxStyle.IntCenter;

          commSheet.setRowHeight(r, 22);
          commSheet.setText(r, 1, isRTL ? row.committeeNameAr : row.committeeName, txtR);
          commSheet.setNumber(r, 2, row.coursesCount, intC);
          commSheet.setNumber(r, 3, row.completedCourses, row.completedCourses > 0 ? XlsxStyle.EmeraldHighlightInt : intC);
          commSheet.setNumber(r, 4, row.incompleteCourses, row.incompleteCourses > 0 ? XlsxStyle.AmberIntCenter : intC);
          commSheet.setNumber(r, 5, row.withoutBeneficiaries, row.withoutBeneficiaries > 0 ? XlsxStyle.AmberIntCenter : intC);
          commSheet.setNumber(r, 6, row.registeredTotal, XlsxStyle.BoldIntCenter);
          commSheet.setNumber(r, 7, row.beneficiaryLecturesTotal, XlsxStyle.CourseHighlightInt);
          commSheet.setText(r, 8, `${row.completedLectures} / ${row.totalLectures}`, txtC);
          commSheet.setText(r, 9, `${row.completionRate}%`, txtC);
        });

        const cTotalRow = commLastDataRow + 1;
        commSheet.setRowHeight(cTotalRow, 28);
        commSheet.setText(cTotalRow, 1, ar('الإجمالي الكلي', 'Grand Total'), XlsxStyle.GrandTotalLabel);
        commSheet.setNumber(cTotalRow, 2, kpis.totalCourses, XlsxStyle.GrandTotalInt);
        commSheet.setNumber(cTotalRow, 3, kpis.completedCourses, XlsxStyle.GrandTotalInt);
        commSheet.setNumber(cTotalRow, 4, kpis.incompleteCourses, XlsxStyle.GrandTotalInt);
        commSheet.setNumber(cTotalRow, 5, kpis.coursesWithoutBeneficiaries, XlsxStyle.GrandTotalInt);
        commSheet.setNumber(cTotalRow, 6, kpis.totalRegistered, XlsxStyle.GrandTotalInt);
        commSheet.setNumber(cTotalRow, 7, kpis.totalBeneficiaryLectures, XlsxStyle.GrandTotalInt);
        commSheet.setText(cTotalRow, 8, `${kpis.completedLectures} / ${kpis.totalLectures}`, XlsxStyle.GrandTotalInt);
        commSheet.setText(cTotalRow, 9, `${kpis.lectureCompletionRate}%`, XlsxStyle.GrandTotalInt);
      }

      downloadStyledXlsx(wb, `Courses_Report_${dateStamp}.xlsx`);
      toast.success(ar('تم تصدير تقرير الكورسات المنسّق بنجاح', 'Styled courses report exported successfully'));
    } catch (error) {
      console.error('Export error:', error);
      toast.error(ar('فشل تصدير ملف الإكسل', 'Failed to export Excel file'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 pb-10" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <GraduationCap className="h-7 w-7 text-primary shrink-0" />
            <span>{pageTitle}</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {ar(
              'تحليل شامل للكورسات والمستفيدين، ونسب إتمام المحاضرات، والكورسات الناقص تسجيل بياناتها',
              'Comprehensive analytics for courses, beneficiaries, lecture completion, and data quality alerts',
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadData()} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4', isRTL ? 'ml-1.5' : 'mr-1.5', loading && 'animate-spin')} />
            {ar('تحديث', 'Refresh')}
          </Button>
          <Button size="sm" onClick={handleExportExcel} disabled={loading || exporting || filteredCourses.length === 0}>
            {exporting ? (
              <Loader2 className={cn('h-4 w-4 animate-spin', isRTL ? 'ml-1.5' : 'mr-1.5')} />
            ) : (
              <Download className={cn('h-4 w-4', isRTL ? 'ml-1.5' : 'mr-1.5')} />
            )}
            {ar('تصدير Excel', 'Export Excel')}
          </Button>
        </div>
      </div>

      {/* Filters Card */}
      <Card>
        <CardContent className="pt-5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground ltr:left-3 rtl:right-3" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={ar('بحث باسم الكورس، المدرب، القاعة، المنظم...', 'Search course, trainer, room, organizer...')}
                className="ltr:pl-9 rtl:pr-9"
              />
            </div>

            <BranchFilterSelect className="w-full sm:w-[170px]" />

            <Select value={period} onValueChange={(v) => setPeriod(v as PeriodFilter)}>
              <SelectTrigger className="w-full sm:w-[170px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="this_year">{ar('من أول السنة', 'Year to Date')}</SelectItem>
                <SelectItem value="all_time">{ar('كل الوقت', 'All Time')}</SelectItem>
                <SelectItem value="this_month">{ar('هذا الشهر', 'This Month')}</SelectItem>
                <SelectItem value="last_3_months">{ar('آخر 3 شهور', 'Last 3 Months')}</SelectItem>
                <SelectItem value="custom_month">{ar('شهر محدد', 'Specific Month')}</SelectItem>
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

            {!isCommitteeScoped && (
              <Select value={committeeFilter} onValueChange={setCommitteeFilter}>
                <SelectTrigger className="w-full sm:w-[170px]">
                  <SelectValue placeholder={ar('كل اللجان', 'All Committees')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{ar('كل اللجان', 'All Committees')}</SelectItem>
                  {committees.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {isRTL ? c.name_ar : c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
              <SelectTrigger className="w-full sm:w-[175px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{ar('كل حالات الإتمام', 'All Statuses')}</SelectItem>
                <SelectItem value="completed">{ar('مكتمل فقط', 'Completed')}</SelectItem>
                <SelectItem value="incomplete">{ar('لسه مكملش (الكل)', 'Incomplete (All)')}</SelectItem>
                <SelectItem value="in_progress">{ar('جاري حالياً', 'In Progress')}</SelectItem>
                <SelectItem value="stopped">{ar('متوقف / مكمّلش', 'Stopped / Overdue')}</SelectItem>
                <SelectItem value="not_started">{ar('لم يبدأ بعد', 'Not Started')}</SelectItem>
              </SelectContent>
            </Select>

            <Select value={beneficiariesFilter} onValueChange={(v) => setBeneficiariesFilter(v as BeneficiariesFilter)}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{ar('الكل (المستفيدين)', 'All (Beneficiaries)')}</SelectItem>
                <SelectItem value="with">{ar('بها مستفيدين فقط', 'With Beneficiaries')}</SelectItem>
                <SelectItem value="without">{ar('بدون مستفيدين فقط', 'Without Beneficiaries')}</SelectItem>
              </SelectContent>
            </Select>

            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                {ar('مسح الفلاتر', 'Reset')}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {/* Primary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>{ar('إجمالي الكورسات', 'Total Courses')}</span>
                  <BookOpen className="h-4 w-4 text-primary" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold">{kpis.totalCourses}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {ar(
                  `${kpis.completedCourses} مكتمل • ${kpis.incompleteCourses} لم يكتمل`,
                  `${kpis.completedCourses} done • ${kpis.incompleteCourses} incomplete`,
                )}
              </CardContent>
            </Card>

            <Card
              className={cn(
                'cursor-pointer transition-colors hover:border-amber-500/60',
                statusFilter === 'incomplete' && 'border-amber-500 ring-1 ring-amber-500/40',
              )}
              onClick={() => setStatusFilter(statusFilter === 'incomplete' ? 'all' : 'incomplete')}
            >
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>{ar('كورسات لسه مكملتش', 'Incomplete Courses')}</span>
                  <Clock className="h-4 w-4 text-amber-500" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-amber-600 dark:text-amber-400">
                  {kpis.incompleteCourses}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {ar(
                  `${kpis.inProgressCourses} جاري • ${kpis.stoppedCourses} متوقف • ${kpis.notStartedCourses} لم يبدأ`,
                  `${kpis.inProgressCourses} active • ${kpis.stoppedCourses} stopped • ${kpis.notStartedCourses} not started`,
                )}
              </CardContent>
            </Card>

            <Card
              className={cn(
                'cursor-pointer transition-colors hover:border-destructive/60',
                beneficiariesFilter === 'without' && 'border-destructive ring-1 ring-destructive/40',
              )}
              onClick={() => setBeneficiariesFilter(beneficiariesFilter === 'without' ? 'all' : 'without')}
            >
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>{ar('بدون مستفيدين', 'No Beneficiaries')}</span>
                  <UserX className="h-4 w-4 text-destructive" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-destructive">
                  {kpis.coursesWithoutBeneficiaries}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {ar(
                  `${kpis.coursesWithBeneficiaries} كورس متسجل فيه مستفيدين`,
                  `${kpis.coursesWithBeneficiaries} courses have beneficiaries`,
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>{ar('إجمالي المستفيدين', 'Beneficiaries')}</span>
                  <Users className="h-4 w-4 text-blue-500" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                  {kpis.totalRegistered.toLocaleString(language === 'ar' ? 'ar-EG' : 'en-US')}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {ar(
                  `حضور فعلي: ${kpis.totalPresentAttendance.toLocaleString('ar-EG')} (${kpis.beneficiaryAttendanceRate}%)`,
                  `Present check-ins: ${kpis.totalPresentAttendance.toLocaleString('en-US')} (${kpis.beneficiaryAttendanceRate}%)`,
                )}
              </CardContent>
            </Card>

            <Card className="border-primary/30 bg-primary/5">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>{ar('مستفيدين × المحاضرات', 'Ben × Lectures')}</span>
                  <BarChart3 className="h-4 w-4 text-primary" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-primary">
                  {kpis.totalBeneficiaryLectures.toLocaleString(language === 'ar' ? 'ar-EG' : 'en-US')}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {ar(
                  `المنفّذ فقط: ${kpis.totalBeneficiaryLecturesCompleted.toLocaleString('ar-EG')}`,
                  `Completed only: ${kpis.totalBeneficiaryLecturesCompleted.toLocaleString('en-US')}`,
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>{ar('تتميم المحاضرات', 'Lecture Progress')}</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">
                  {kpis.lectureCompletionRate}%
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {ar(
                  `${kpis.completedLectures} تمت / ${kpis.totalLectures} • ملغاة: ${kpis.cancelledLectures} (${kpis.lectureCancellationRate}%)`,
                  `${kpis.completedLectures} / ${kpis.totalLectures} • Cancelled: ${kpis.cancelledLectures} (${kpis.lectureCancellationRate}%)`,
                )}
              </CardContent>
            </Card>
          </div>

          {/* Data Quality & Follow-Up Alerts Strip */}
          {(kpis.coursesWithoutBeneficiaries > 0 ||
            kpis.coursesWithOverdueLectures > 0 ||
            kpis.coursesWithoutOrganizers > 0 ||
            kpis.coursesWithCertificates > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              {kpis.coursesWithoutBeneficiaries > 0 && (
                <Button
                  variant={alertFilter === 'no_beneficiaries' ? 'destructive' : 'outline'}
                  size="sm"
                  className="gap-1.5 text-xs"
                  onClick={() =>
                    setAlertFilter(alertFilter === 'no_beneficiaries' ? 'none' : 'no_beneficiaries')
                  }
                >
                  <UserX className="h-3.5 w-3.5" />
                  {ar(
                    `${kpis.coursesWithoutBeneficiaries} كورس بدون مستفيدين`,
                    `${kpis.coursesWithoutBeneficiaries} without beneficiaries`,
                  )}
                </Button>
              )}

              {kpis.coursesWithOverdueLectures > 0 && (
                <Button
                  variant={alertFilter === 'overdue' ? 'default' : 'outline'}
                  size="sm"
                  className="gap-1.5 text-xs border-amber-500/40"
                  onClick={() => setAlertFilter(alertFilter === 'overdue' ? 'none' : 'overdue')}
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                  {ar(
                    `${kpis.coursesWithOverdueLectures} كورس فيه محاضرات متأخرة (${kpis.overdueLectures} محاضرة)`,
                    `${kpis.coursesWithOverdueLectures} with overdue lectures (${kpis.overdueLectures})`,
                  )}
                </Button>
              )}

              {kpis.coursesWithoutOrganizers > 0 && (
                <Button
                  variant={alertFilter === 'no_organizers' ? 'default' : 'outline'}
                  size="sm"
                  className="gap-1.5 text-xs"
                  onClick={() =>
                    setAlertFilter(alertFilter === 'no_organizers' ? 'none' : 'no_organizers')
                  }
                >
                  <UserCheck className="h-3.5 w-3.5 text-muted-foreground" />
                  {ar(
                    `${kpis.coursesWithoutOrganizers} كورس بدون منظمين`,
                    `${kpis.coursesWithoutOrganizers} without organizers`,
                  )}
                </Button>
              )}

              {kpis.coursesWithCertificates > 0 && (
                <Badge variant="outline" className="gap-1.5 py-1.5 px-2.5 text-xs">
                  <Award className="h-3.5 w-3.5 text-primary" />
                  {ar(
                    `${kpis.coursesWithCertificates} كورس بشهادات (${kpis.totalCertificateEligible} مؤهل للشهادة)`,
                    `${kpis.coursesWithCertificates} with certificates (${kpis.totalCertificateEligible} eligible)`,
                  )}
                </Badge>
              )}
            </div>
          )}

          {/* Charts */}
          {filteredCourses.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">
                    {isCommitteeScoped
                      ? ar('أداء المدربين في اللجنة', 'Committee Trainers Performance')
                      : ar('مستفيدي المحاضرات حسب اللجنة', 'Beneficiary-Lectures by Committee')}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {isCommitteeScoped
                      ? ar('مقارنة عدد المستفيدين ومستفيدي المحاضرات لكل مدرب', 'Beneficiaries vs beneficiary-lectures per trainer')
                      : ar('مقارنة عدد المستفيدين ومستفيدي المحاضرات لكل لجنة', 'Beneficiaries vs beneficiary-lectures per committee')}
                  </CardDescription>
                </CardHeader>
                <CardContent className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={isCommitteeScoped ? trainerChartData : committeeChartData}
                      margin={{ top: 8, right: 12, left: 0, bottom: 24 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-15} textAnchor="end" />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar
                        dataKey="beneficiaryLectures"
                        name={ar('مستفيدين × المحاضرات', 'Ben × Lectures')}
                        fill="hsl(var(--primary))"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="registered"
                        name={ar('المستفيدين', 'Beneficiaries')}
                        fill="#3b82f6"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">
                    {ar('توزيع الكورسات والمستفيدين شهرياً', 'Monthly Courses & Beneficiaries Trend')}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {ar('حسب تاريخ بداية كل كورس', 'Grouped by course start month')}
                  </CardDescription>
                </CardHeader>
                <CardContent className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyChartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar
                        dataKey="courses"
                        name={ar('عدد الكورسات', 'Courses')}
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="registered"
                        name={ar('المستفيدين', 'Beneficiaries')}
                        fill="#6366f1"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Detailed Tabs */}
          <Tabs defaultValue="courses" className="space-y-4">
            <TabsList className="flex flex-wrap h-auto">
              <TabsTrigger value="courses">
                {ar(`تفاصيل الكورسات (${filteredCourses.length})`, `Courses (${filteredCourses.length})`)}
              </TabsTrigger>
              {!isCommitteeScoped && (
                <TabsTrigger value="committees">
                  {ar(`حسب اللجنة (${committeeSummaries.length})`, `By Committee (${committeeSummaries.length})`)}
                </TabsTrigger>
              )}
              <TabsTrigger value="trainers">
                {ar(`المدربين والقاعات (${trainerSummaries.length})`, `Trainers & Rooms (${trainerSummaries.length})`)}
              </TabsTrigger>
            </TabsList>

            {/* Tab 1: All Courses Table */}
            <TabsContent value="courses">
              <Card>
                <CardContent className="p-0">
                  {filteredCourses.length === 0 ? (
                    <p className="text-center text-muted-foreground py-12">
                      {ar('لا توجد كورسات مطابقة للفلاتر المختارة', 'No courses match the selected filters')}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>{ar('الكورس', 'Course')}</TableHead>
                            <TableHead>{ar('اللجنة', 'Committee')}</TableHead>
                            <TableHead>{ar('المدرب / القاعة', 'Trainer / Room')}</TableHead>
                            <TableHead>{ar('البداية', 'Start')}</TableHead>
                            <TableHead>{ar('تتميم المحاضرات', 'Lectures')}</TableHead>
                            <TableHead>{ar('الحالة', 'Status')}</TableHead>
                            <TableHead className="text-center">{ar('المستفيدين', 'Beneficiaries')}</TableHead>
                            <TableHead className="text-center">{ar('مستفيدين × محاضرات', 'Ben × Lec')}</TableHead>
                            <TableHead className="text-center">{ar('الحضور الفعلي', 'Present')}</TableHead>
                            <TableHead>{ar('تنبيهات', 'Alerts')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredCourses.map((course) => (
                            <TableRow key={course.id}>
                              <TableCell className="font-medium min-w-[180px]">
                                <div>{course.name}</div>
                                {course.organizersNames.length > 0 && (
                                  <div className="text-[11px] text-muted-foreground truncate max-w-[220px]">
                                    {ar('منظمين:', 'Org:')} {course.organizersNames.join('، ')}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="whitespace-nowrap text-xs">
                                {isRTL
                                  ? course.committeeNameAr || course.committeeName || '—'
                                  : course.committeeName || course.committeeNameAr || '—'}
                              </TableCell>
                              <TableCell className="text-xs">
                                <div className="font-medium">{course.trainerName || '—'}</div>
                                <div className="text-muted-foreground">{course.room || '—'}</div>
                              </TableCell>
                              <TableCell className="text-xs whitespace-nowrap font-mono" dir="ltr">
                                {course.startDate || '—'}
                              </TableCell>
                              <TableCell className="min-w-[150px]">
                                <div className="flex items-center justify-between text-xs mb-1">
                                  <span className="font-semibold">
                                    {course.completedLectures} / {course.totalLectures}
                                  </span>
                                  <span className="text-muted-foreground">{course.completionRate}%</span>
                                </div>
                                <Progress value={course.completionRate} className="h-1.5" />
                                <div className="text-[10px] text-muted-foreground mt-1 flex flex-wrap gap-1.5">
                                  {course.scheduledLectures > 0 && (
                                    <span>{ar(`متبقي ${course.scheduledLectures}`, `${course.scheduledLectures} left`)}</span>
                                  )}
                                  {course.cancelledLectures > 0 && (
                                    <span className="text-rose-500">
                                      {ar(`ملغي ${course.cancelledLectures}`, `${course.cancelledLectures} canc`)}
                                    </span>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                                {getStatusBadge(course.status)}
                              </TableCell>
                              <TableCell className="text-center font-semibold">
                                {course.registeredCount > 0 ? (
                                  course.registeredCount
                                ) : (
                                  <Badge variant="destructive" className="text-[10px]">
                                    0
                                  </Badge>
                                )}
                              </TableCell>
                              <TableCell className="text-center font-bold text-primary">
                                {course.beneficiaryLecturesTotal.toLocaleString(
                                  language === 'ar' ? 'ar-EG' : 'en-US',
                                )}
                              </TableCell>
                              <TableCell className="text-center text-xs">
                                {course.presentCount}
                              </TableCell>
                              <TableCell className="min-w-[150px]">
                                <div className="flex flex-wrap gap-1">
                                  {!course.hasBeneficiaries && (
                                    <Badge variant="destructive" className="text-[10px]">
                                      {ar('بدون مستفيدين', 'No beneficiaries')}
                                    </Badge>
                                  )}
                                  {course.overdueLectures > 0 && (
                                    <Badge className="text-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30">
                                      {ar(`${course.overdueLectures} متأخرة`, `${course.overdueLectures} overdue`)}
                                    </Badge>
                                  )}
                                  {course.organizersCount === 0 && (
                                    <Badge variant="outline" className="text-[10px]">
                                      {ar('بدون منظم', 'No organizer')}
                                    </Badge>
                                  )}
                                  {course.hasBeneficiaries && course.overdueLectures === 0 && course.organizersCount > 0 && (
                                    <span className="text-xs text-emerald-600 dark:text-emerald-400">
                                      {ar('مكتمل البيانات', 'OK')}
                                    </span>
                                  )}
                                </div>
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

            {/* Tab 2: By Committee */}
            <TabsContent value="committees">
              <Card>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{ar('اللجنة', 'Committee')}</TableHead>
                          <TableHead className="text-center">{ar('إجمالي الكورسات', 'Total')}</TableHead>
                          <TableHead className="text-center">{ar('المكتملة', 'Completed')}</TableHead>
                          <TableHead className="text-center">{ar('لم تكتمل', 'Incomplete')}</TableHead>
                          <TableHead className="text-center">{ar('بدون مستفيدين', 'No Benef.')}</TableHead>
                          <TableHead className="text-center">{ar('المستفيدين', 'Beneficiaries')}</TableHead>
                          <TableHead className="text-center">{ar('مستفيدين × المحاضرات', 'Ben × Lectures')}</TableHead>
                          <TableHead className="text-center">{ar('تتميم المحاضرات', 'Lectures')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {committeeSummaries.map((row) => (
                          <TableRow key={row.committeeKey}>
                            <TableCell className="font-semibold">
                              {isRTL ? row.committeeNameAr : row.committeeName}
                            </TableCell>
                            <TableCell className="text-center font-medium">{row.coursesCount}</TableCell>
                            <TableCell className="text-center text-emerald-600 dark:text-emerald-400 font-medium">
                              {row.completedCourses}
                            </TableCell>
                            <TableCell className="text-center text-amber-600 dark:text-amber-400 font-medium">
                              {row.incompleteCourses}
                            </TableCell>
                            <TableCell className="text-center">
                              {row.withoutBeneficiaries > 0 ? (
                                <Badge variant="destructive" className="text-[11px]">
                                  {row.withoutBeneficiaries}
                                </Badge>
                              ) : (
                                '0'
                              )}
                            </TableCell>
                            <TableCell className="text-center font-medium">
                              {row.registeredTotal.toLocaleString(language === 'ar' ? 'ar-EG' : 'en-US')}
                            </TableCell>
                            <TableCell className="text-center font-bold text-primary">
                              {row.beneficiaryLecturesTotal.toLocaleString(language === 'ar' ? 'ar-EG' : 'en-US')}
                            </TableCell>
                            <TableCell className="text-center text-xs">
                              {row.completedLectures} / {row.totalLectures} ({row.completionRate}%)
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab 3: Trainers & Rooms */}
            <TabsContent value="trainers">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <UserCheck className="h-4 w-4 text-primary" />
                      {ar('المدربين حسب عدد الكورسات والمستفيدين', 'Trainers Performance')}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>{ar('المدرب', 'Trainer')}</TableHead>
                            <TableHead className="text-center">{ar('الكورسات', 'Courses')}</TableHead>
                            <TableHead className="text-center">{ar('المحاضرات', 'Lectures')}</TableHead>
                            <TableHead className="text-center">{ar('المستفيدين', 'Ben')}</TableHead>
                            <TableHead className="text-center">{ar('مستفيدين × محاضرات', 'Ben × Lec')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {trainerSummaries.map((t) => (
                            <TableRow key={t.trainerName}>
                              <TableCell className="font-medium">{t.trainerName}</TableCell>
                              <TableCell className="text-center">
                                {t.coursesCount} ({t.completedCourses} {ar('مكتمل', 'done')})
                              </TableCell>
                              <TableCell className="text-center text-xs">
                                {t.completedLectures} / {t.totalLectures}
                              </TableCell>
                              <TableCell className="text-center">{t.registeredTotal}</TableCell>
                              <TableCell className="text-center font-bold text-primary">
                                {t.beneficiaryLecturesTotal.toLocaleString(language === 'ar' ? 'ar-EG' : 'en-US')}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-primary" />
                      {ar('استخدام القاعات', 'Rooms Utilization')}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>{ar('القاعة', 'Room')}</TableHead>
                            <TableHead className="text-center">{ar('الكورسات', 'Courses')}</TableHead>
                            <TableHead className="text-center">{ar('المحاضرات', 'Lectures')}</TableHead>
                            <TableHead className="text-center">{ar('المستفيدين', 'Beneficiaries')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {roomSummaries.map((r) => (
                            <TableRow key={r.room}>
                              <TableCell className="font-medium">{r.room}</TableCell>
                              <TableCell className="text-center font-semibold">{r.coursesCount}</TableCell>
                              <TableCell className="text-center text-xs">
                                {r.completedLectures} / {r.totalLectures}
                              </TableCell>
                              <TableCell className="text-center">{r.registeredTotal}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
