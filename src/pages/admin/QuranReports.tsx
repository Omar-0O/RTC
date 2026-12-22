import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  RefreshCw,
  Search,
  UserCheck,
  UserMinus,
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
import { BranchFilterSelect } from '@/components/common/BranchFilterSelect';
import {
  buildQuranCircleReportItems,
  buildQuranReportsKPIs,
  fetchQuranReportsRawData,
  groupQuranBySegment,
  groupQuranByTeacher,
  type QuranCircleHealthStatus,
  type QuranPeriodFilter,
  type QuranReportsRawDataset,
} from '@/services/quranReports.service';
import { StyledWorkbook, XlsxStyle, colLetter, downloadStyledXlsx } from '@/utils/styledXlsx';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

type HealthFilter = 'all' | QuranCircleHealthStatus;
type TargetFilter = 'all' | 'adults' | 'children';
type GenderFilter = 'all' | 'female' | 'male';
type AlertFilter = 'none' | 'no_beneficiaries' | 'no_sessions' | 'no_organizers' | 'has_inactive';

export default function QuranReports() {
  const { isRTL, language } = useLanguage();
  const { activeBranch, branches, canViewAllBranches } = useBranch();
  const ar = useCallback((arabic: string, english: string) => (isRTL ? arabic : english), [isRTL]);

  const [dataset, setDataset] = useState<QuranReportsRawDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  // Filters
  const [period, setPeriod] = useState<QuranPeriodFilter>('this_year');
  const [customMonth, setCustomMonth] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [teacherFilter, setTeacherFilter] = useState<string>('all');
  const [targetFilter, setTargetFilter] = useState<TargetFilter>('all');
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('all');
  const [healthFilter, setHealthFilter] = useState<HealthFilter>('all');
  const [alertFilter, setAlertFilter] = useState<AlertFilter>('none');
  const [searchQuery, setSearchQuery] = useState('');

  const effectiveBranchId = activeBranch?.id ?? null;

  const pageTitle = useMemo(() => {
    if (!activeBranch && canViewAllBranches) {
      return isRTL ? 'تقارير حلقات كل الفروع' : 'All Branches Quran Circles Reports';
    }
    const defaultBranch = branches.find((b) => b.is_default);
    const branchLabelAr = activeBranch?.name_ar || defaultBranch?.name_ar || 'الفرع';
    const branchLabelEn = activeBranch?.name || defaultBranch?.name || 'Branch';
    return isRTL ? `تقارير حلقات ${branchLabelAr}` : `${branchLabelEn} Quran Circles Reports`;
  }, [activeBranch, branches, canViewAllBranches, isRTL]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchQuranReportsRawData(effectiveBranchId);
      setDataset(data);
    } catch (error) {
      console.error('Error loading Quran reports:', error);
      toast.error(isRTL ? 'فشل تحميل تقارير حلقات القرآن' : 'Failed to load Quran circles reports');
    } finally {
      setLoading(false);
    }
  }, [effectiveBranchId, isRTL]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const { items: periodCircles, monthly: monthlySummaries } = useMemo(() => {
    if (!dataset) return { items: [], monthly: [] };
    return buildQuranCircleReportItems(dataset, period, customMonth);
  }, [dataset, period, customMonth]);

  const teachersList = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of periodCircles) {
      if (c.teacherId && c.teacherName) map.set(c.teacherId, c.teacherName);
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  }, [periodCircles]);

  const filteredCircles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return periodCircles.filter((c) => {
      if (teacherFilter !== 'all' && c.teacherId !== teacherFilter) return false;
      if (targetFilter !== 'all' && c.targetGroup !== targetFilter) return false;
      if (genderFilter !== 'all' && c.gender !== genderFilter) return false;
      if (healthFilter !== 'all' && c.healthStatus !== healthFilter) return false;

      if (alertFilter === 'no_beneficiaries' && c.totalEnrolled > 0) return false;
      if (alertFilter === 'no_sessions' && c.sessionsInPeriod > 0) return false;
      if (alertFilter === 'no_organizers' && c.organizersCount > 0) return false;
      if (alertFilter === 'has_inactive' && c.inactiveEnrolled === 0) return false;

      if (q) {
        const haystack = [c.name, c.description, c.teacherName, ...c.organizersNames]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [periodCircles, teacherFilter, targetFilter, genderFilter, healthFilter, alertFilter, searchQuery]);

  const kpis = useMemo(() => buildQuranReportsKPIs(filteredCircles), [filteredCircles]);
  const teacherSummaries = useMemo(() => groupQuranByTeacher(filteredCircles), [filteredCircles]);
  const segmentSummaries = useMemo(() => groupQuranBySegment(filteredCircles), [filteredCircles]);

  const teacherChartData = useMemo(
    () =>
      teacherSummaries.slice(0, 10).map((row) => ({
        name: row.teacherName,
        beneficiaries: row.totalEnrolled,
        beneficiarySessions: row.beneficiarySessionsTotal,
        actualAttendances: row.actualAttendances,
      })),
    [teacherSummaries],
  );

  const monthlyChartData = useMemo(
    () =>
      monthlySummaries.map((row) => ({
        month: row.monthKey,
        sessions: row.sessionsCount,
        attendances: row.actualAttendances,
      })),
    [monthlySummaries],
  );

  const targetLabel = (t: 'adults' | 'children' | 'other') =>
    t === 'adults' ? ar('كبار', 'Adults') : t === 'children' ? ar('أطفال', 'Children') : ar('غير محدد', 'Other');

  const genderLabel = (g: 'male' | 'female' | 'other') =>
    g === 'female' ? ar('إناث', 'Female') : g === 'male' ? ar('ذكور', 'Male') : ar('مختلط / غير محدد', 'Other');

  const getHealthBadge = (status: QuranCircleHealthStatus) => {
    if (status === 'active') {
      return (
        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20">
          {ar('نشطة ومنتظمة', 'Active')}
        </Badge>
      );
    }
    if (status === 'no_sessions') {
      return (
        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20">
          {ar('بدون جلسات', 'No Sessions')}
        </Badge>
      );
    }
    if (status === 'no_beneficiaries') {
      return (
        <Badge variant="destructive" className="text-[11px]">
          {ar('بدون مستفيدين', 'No Beneficiaries')}
        </Badge>
      );
    }
    return (
      <Badge variant="secondary" className="text-muted-foreground">
        {ar('متوقفة', 'Inactive')}
      </Badge>
    );
  };

  const resetFilters = () => {
    setTeacherFilter('all');
    setTargetFilter('all');
    setGenderFilter('all');
    setHealthFilter('all');
    setAlertFilter('none');
    setSearchQuery('');
  };

  const hasActiveFilters =
    teacherFilter !== 'all' ||
    targetFilter !== 'all' ||
    genderFilter !== 'all' ||
    healthFilter !== 'all' ||
    alertFilter !== 'none' ||
    searchQuery.trim().length > 0;

  const numFmt = (n: number) => n.toLocaleString(language === 'ar' ? 'ar-EG' : 'en-US');

  const handleExportExcel = () => {
    if (filteredCircles.length === 0) {
      toast.error(ar('لا توجد بيانات للتصدير', 'No data to export'));
      return;
    }

    setExporting(true);
    try {
      const wb = new StyledWorkbook();
      const dateStamp = new Date().toISOString().slice(0, 10);
      const subtitle = ar(
        `تاريخ التصدير: ${dateStamp}  •  عدد الحلقات المشمولة: ${filteredCircles.length}`,
        `Export Date: ${dateStamp}  •  Included Circles: ${filteredCircles.length}`,
      );

      // ================================================================
      // Sheet 1: Executive Summary (الملخص التنفيذي)
      // ================================================================
      const summarySheet = wb.addSheet(ar('الملخص التنفيذي', 'Executive Summary'), {
        colWidths: [52, 24],
        freezeRow: 3,
        rtl: isRTL,
      });

      summarySheet.addBanner(1, 2, pageTitle, XlsxStyle.EmeraldBannerTitle, 34);
      summarySheet.addBanner(2, 2, subtitle, XlsxStyle.SubtitleBanner, 22);

      summarySheet.setRowHeight(4, 24);
      summarySheet.setText(4, 1, ar('المؤشر', 'Metric'), XlsxStyle.EmeraldHeader);
      summarySheet.setText(4, 2, ar('القيمة', 'Value'), XlsxStyle.EmeraldHeader);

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
        height = 22,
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

      addSection(ar('أولاً: ملخص الحلقات وحالتها', '1. Circles Overview'));
      addKpiRow(ar('إجمالي الحلقات', 'Total Circles'), kpis.totalCircles, XlsxStyle.BoldTextRight, XlsxStyle.BoldIntCenter);
      addKpiRow(ar('الحلقات النشطة', 'Active Circles'), kpis.activeCircles, XlsxStyle.TextRight, XlsxStyle.EmeraldHighlightInt);
      addKpiRow(ar('حلقات بها مستفيدون', 'Circles With Beneficiaries'), kpis.circlesWithBeneficiaries, XlsxStyle.TextRightZebra, XlsxStyle.EmeraldHighlightInt);
      addKpiRow(ar('حلقات بدون مستفيدين (0 مستفيد)', 'Circles Without Beneficiaries'), kpis.circlesWithoutBeneficiaries, XlsxStyle.AmberTextRight, XlsxStyle.AmberIntCenter);
      addKpiRow(ar('حلقات بدون جلسات في الفترة', 'Circles Without Sessions'), kpis.circlesWithoutSessions, XlsxStyle.AmberTextRight, XlsxStyle.AmberIntCenter);
      addKpiRow(ar('حلقات بدون منظمين', 'Circles Without Organizers'), kpis.circlesWithoutOrganizers, XlsxStyle.TextRight, XlsxStyle.IntCenter);
      addKpiRow(ar('عدد المحفظين', 'Teachers Count'), kpis.teachersCount, XlsxStyle.TextRightZebra, XlsxStyle.IntCenterZebra);

      sRow += 1;
      addSection(ar('ثانياً: ملخص المستفيدين والجلسات والحضور', '2. Beneficiaries, Sessions & Attendance'));
      addKpiRow(ar('إجمالي المستفيدين', 'Total Beneficiaries'), kpis.totalEnrolled, XlsxStyle.BoldTextRight, XlsxStyle.EmeraldHighlightInt);
      addKpiRow(ar('— المستفيدون النشطون', '— Active Beneficiaries'), kpis.activeEnrolled, XlsxStyle.TextRight, XlsxStyle.EmeraldHighlightInt);
      addKpiRow(ar('— المستفيدون غير النشطين', '— Inactive Beneficiaries'), kpis.inactiveEnrolled, XlsxStyle.AmberTextRight, XlsxStyle.AmberIntCenter);
      addKpiRow(
        ar('إجمالي مستفيدي الجلسات (المستفيدين × عدد الجلسات)', 'Total Beneficiary-Sessions (Ben × Sessions)'),
        kpis.totalBeneficiarySessions,
        XlsxStyle.GrandTotalLabel,
        XlsxStyle.GrandTotalInt,
        28,
      );
      addKpiRow(
        ar('مستفيدي الجلسات للنشطين فقط (النشطين × الجلسات)', 'Active Beneficiary-Sessions'),
        kpis.activeBeneficiarySessions,
        XlsxStyle.TextRight,
        XlsxStyle.CourseHighlightInt,
      );
      addKpiRow(ar('إجمالي الجلسات المنعقدة', 'Total Sessions Held'), kpis.totalSessions, XlsxStyle.TextRightZebra, XlsxStyle.BoldIntCenter);
      addKpiRow(ar('إجمالي الحضور الفعلي المسجل', 'Actual Recorded Attendance'), kpis.totalActualAttendances, XlsxStyle.BoldTextRight, XlsxStyle.EmeraldHighlightInt);
      addKpiRow(ar('— حضور تسميع وحفظ', '— Memorization'), kpis.memorizationAttendances, XlsxStyle.TextRightZebra, XlsxStyle.IntCenterZebra);
      addKpiRow(ar('— حضور مراجعة', '— Revision'), kpis.revisionAttendances, XlsxStyle.TextRight, XlsxStyle.IntCenter);
      addKpiRow(
        ar('متوسط نسبة الحضور %', 'Overall Attendance Rate %'),
        `${kpis.overallAttendanceRate}%`,
        XlsxStyle.EmeraldTotalLabel,
        XlsxStyle.EmeraldStatusCenter,
        24,
      );

      // ================================================================
      // Sheet 2: Detailed Circles (تفاصيل الحلقات)
      // ================================================================
      const detailHeader = [
        ar('اسم الحلقة', 'Circle Name'),
        ar('المحفظ / المحفظة', 'Teacher'),
        ar('الفئة', 'Target Group'),
        ar('النوع', 'Gender'),
        ar('الحالة', 'Status'),
        ar('إجمالي المستفيدين', 'Total Beneficiaries'),
        ar('النشطين', 'Active'),
        ar('غير النشطين', 'Inactive'),
        ar('عدد الجلسات', 'Sessions'),
        ar('مستفيدين × الجلسات', 'Ben × Sessions'),
        ar('النشطين × الجلسات', 'Active × Sessions'),
        ar('الحضور الفعلي', 'Actual Attendance'),
        ar('حفظ', 'Memorization'),
        ar('مراجعة', 'Revision'),
        ar('نسبة الحضور %', 'Attendance %'),
        ar('أول جلسة', 'First Session'),
        ar('آخر جلسة', 'Last Session'),
        ar('المنظمين', 'Organizers'),
        ar('المسوّقين', 'Marketers'),
      ];

      const detailColCount = detailHeader.length;
      const detailLastCol = colLetter(detailColCount);
      const detailLastDataRow = 4 + filteredCircles.length;

      const detailSheet = wb.addSheet(ar('تفاصيل الحلقات', 'Circles Details'), {
        colWidths: [
          30, 22, 12, 12, 16,
          15, 12, 13, 13, 20, 20, 15,
          11, 11, 14, 13, 13, 12, 12,
        ],
        freezeRow: 4,
        autofilter: `A4:${detailLastCol}${detailLastDataRow}`,
        rtl: isRTL,
      });

      detailSheet.addBanner(1, detailColCount, `${pageTitle} — ${ar('تفاصيل الحلقات', 'Circles Details')}`, XlsxStyle.EmeraldBannerTitle, 34);
      detailSheet.addBanner(2, detailColCount, subtitle, XlsxStyle.SubtitleBanner, 22);

      detailSheet.setRowHeight(4, 30);
      detailHeader.forEach((h, idx) => {
        detailSheet.setText(4, idx + 1, h, XlsxStyle.EmeraldHeader);
      });

      const healthText = (s: QuranCircleHealthStatus) =>
        s === 'active'
          ? ar('نشطة ومنتظمة', 'Active')
          : s === 'no_sessions'
            ? ar('بدون جلسات', 'No Sessions')
            : s === 'no_beneficiaries'
              ? ar('بدون مستفيدين', 'No Beneficiaries')
              : ar('متوقفة', 'Inactive');

      const healthStyle = (s: QuranCircleHealthStatus) =>
        s === 'active'
          ? XlsxStyle.EmeraldStatusCenter
          : s === 'no_sessions'
            ? XlsxStyle.AmberStatusCenter
            : s === 'no_beneficiaries'
              ? XlsxStyle.RoseStatusCenter
              : XlsxStyle.MutedTextCenter;

      filteredCircles.forEach((c, idx) => {
        const r = 5 + idx;
        const isEmpty = c.totalEnrolled === 0;
        const zebra = idx % 2 === 1;
        const txtR = isEmpty ? XlsxStyle.MutedTextRight : zebra ? XlsxStyle.TextRightZebra : XlsxStyle.TextRight;
        const txtC = isEmpty ? XlsxStyle.MutedTextCenter : zebra ? XlsxStyle.TextCenterZebra : XlsxStyle.TextCenter;
        const intC = isEmpty ? XlsxStyle.MutedIntCenter : zebra ? XlsxStyle.IntCenterZebra : XlsxStyle.IntCenter;

        detailSheet.setRowHeight(r, 22);
        detailSheet.setText(r, 1, c.name, txtR);
        detailSheet.setText(r, 2, c.teacherName || '—', txtR);
        detailSheet.setText(r, 3, targetLabel(c.targetGroup), txtC);
        detailSheet.setText(r, 4, genderLabel(c.gender), txtC);
        detailSheet.setText(r, 5, healthText(c.healthStatus), healthStyle(c.healthStatus));
        detailSheet.setNumber(r, 6, c.totalEnrolled, isEmpty ? XlsxStyle.MutedIntCenter : XlsxStyle.BoldIntCenter);
        detailSheet.setNumber(r, 7, c.activeEnrolled, intC);
        detailSheet.setNumber(r, 8, c.inactiveEnrolled, c.inactiveEnrolled > 0 ? XlsxStyle.AmberIntCenter : intC);
        detailSheet.setNumber(r, 9, c.sessionsInPeriod, intC);
        detailSheet.setNumber(r, 10, c.beneficiarySessionsTotal, isEmpty ? XlsxStyle.MutedIntCenter : XlsxStyle.EmeraldHighlightInt);
        detailSheet.setNumber(r, 11, c.activeBeneficiarySessions, isEmpty ? XlsxStyle.MutedIntCenter : XlsxStyle.CourseHighlightInt);
        detailSheet.setNumber(r, 12, c.actualAttendances, intC);
        detailSheet.setNumber(r, 13, c.memorizationCount, intC);
        detailSheet.setNumber(r, 14, c.revisionCount, intC);
        detailSheet.setText(r, 15, `${c.attendanceRate}%`, txtC);
        detailSheet.setText(r, 16, c.firstSessionDate || '—', txtC);
        detailSheet.setText(r, 17, c.lastSessionDate || '—', txtC);
        detailSheet.setNumber(r, 18, c.organizersCount, intC);
        detailSheet.setNumber(r, 19, c.marketersCount, intC);
      });

      const dTotalRow = detailLastDataRow + 1;
      detailSheet.setRowHeight(dTotalRow, 28);
      detailSheet.setText(dTotalRow, 1, ar(`الإجمالي (${filteredCircles.length} حلقة)`, `Total (${filteredCircles.length} circles)`), XlsxStyle.GrandTotalLabel);
      for (let col = 2; col <= 5; col++) {
        detailSheet.setEmpty(dTotalRow, col, XlsxStyle.GrandTotalLabel);
      }
      detailSheet.setNumber(dTotalRow, 6, kpis.totalEnrolled, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 7, kpis.activeEnrolled, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 8, kpis.inactiveEnrolled, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 9, kpis.totalSessions, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 10, kpis.totalBeneficiarySessions, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 11, kpis.activeBeneficiarySessions, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 12, kpis.totalActualAttendances, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 13, kpis.memorizationAttendances, XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 14, kpis.revisionAttendances, XlsxStyle.GrandTotalInt);
      detailSheet.setText(dTotalRow, 15, `${kpis.overallAttendanceRate}%`, XlsxStyle.GrandTotalInt);
      detailSheet.setEmpty(dTotalRow, 16, XlsxStyle.GrandTotalLabel);
      detailSheet.setEmpty(dTotalRow, 17, XlsxStyle.GrandTotalLabel);
      detailSheet.setNumber(dTotalRow, 18, filteredCircles.reduce((sum, c) => sum + c.organizersCount, 0), XlsxStyle.GrandTotalInt);
      detailSheet.setNumber(dTotalRow, 19, filteredCircles.reduce((sum, c) => sum + c.marketersCount, 0), XlsxStyle.GrandTotalInt);

      // ================================================================
      // Sheet 3: Teachers Summary (ملخص المحفظين)
      // ================================================================
      const teacherHeader = [
        ar('المحفظ / المحفظة', 'Teacher'),
        ar('عدد الحلقات', 'Circles'),
        ar('الحلقات النشطة', 'Active Circles'),
        ar('إجمالي المستفيدين', 'Beneficiaries'),
        ar('المستفيدين النشطين', 'Active Ben'),
        ar('عدد الجلسات', 'Sessions'),
        ar('مستفيدين × الجلسات', 'Ben × Sessions'),
        ar('الحضور الفعلي', 'Actual Attendance'),
        ar('نسبة الحضور %', 'Attendance %'),
      ];

      const tColCount = teacherHeader.length;
      const tLastDataRow = 4 + teacherSummaries.length;

      const teacherSheet = wb.addSheet(ar('ملخص المحفظين', 'By Teacher'), {
        colWidths: [26, 14, 15, 16, 16, 14, 22, 16, 15],
        freezeRow: 4,
        autofilter: `A4:${colLetter(tColCount)}${tLastDataRow}`,
        rtl: isRTL,
      });

      teacherSheet.addBanner(1, tColCount, `${pageTitle} — ${ar('ملخص المحفظين', 'Teachers Summary')}`, XlsxStyle.NavyBannerTitle, 34);
      teacherSheet.addBanner(2, tColCount, subtitle, XlsxStyle.SubtitleBanner, 22);

      teacherSheet.setRowHeight(4, 30);
      teacherHeader.forEach((h, idx) => {
        teacherSheet.setText(4, idx + 1, h, XlsxStyle.NavyHeader);
      });

      teacherSummaries.forEach((row, idx) => {
        const r = 5 + idx;
        const zebra = idx % 2 === 1;
        const txtR = zebra ? XlsxStyle.TextRightZebra : XlsxStyle.TextRight;
        const txtC = zebra ? XlsxStyle.TextCenterZebra : XlsxStyle.TextCenter;
        const intC = zebra ? XlsxStyle.IntCenterZebra : XlsxStyle.IntCenter;

        teacherSheet.setRowHeight(r, 22);
        teacherSheet.setText(r, 1, row.teacherName, txtR);
        teacherSheet.setNumber(r, 2, row.circlesCount, intC);
        teacherSheet.setNumber(r, 3, row.activeCirclesCount, row.activeCirclesCount > 0 ? XlsxStyle.EmeraldHighlightInt : intC);
        teacherSheet.setNumber(r, 4, row.totalEnrolled, XlsxStyle.BoldIntCenter);
        teacherSheet.setNumber(r, 5, row.activeEnrolled, intC);
        teacherSheet.setNumber(r, 6, row.totalSessions, intC);
        teacherSheet.setNumber(r, 7, row.beneficiarySessionsTotal, XlsxStyle.EmeraldHighlightInt);
        teacherSheet.setNumber(r, 8, row.actualAttendances, intC);
        teacherSheet.setText(r, 9, `${row.attendanceRate}%`, txtC);
      });

      const tTotalRow = tLastDataRow + 1;
      teacherSheet.setRowHeight(tTotalRow, 28);
      teacherSheet.setText(tTotalRow, 1, ar('الإجمالي الكلي', 'Grand Total'), XlsxStyle.GrandTotalLabel);
      teacherSheet.setNumber(tTotalRow, 2, kpis.totalCircles, XlsxStyle.GrandTotalInt);
      teacherSheet.setNumber(tTotalRow, 3, kpis.activeCircles, XlsxStyle.GrandTotalInt);
      teacherSheet.setNumber(tTotalRow, 4, kpis.totalEnrolled, XlsxStyle.GrandTotalInt);
      teacherSheet.setNumber(tTotalRow, 5, kpis.activeEnrolled, XlsxStyle.GrandTotalInt);
      teacherSheet.setNumber(tTotalRow, 6, kpis.totalSessions, XlsxStyle.GrandTotalInt);
      teacherSheet.setNumber(tTotalRow, 7, kpis.totalBeneficiarySessions, XlsxStyle.GrandTotalInt);
      teacherSheet.setNumber(tTotalRow, 8, kpis.totalActualAttendances, XlsxStyle.GrandTotalInt);
      teacherSheet.setText(tTotalRow, 9, `${kpis.overallAttendanceRate}%`, XlsxStyle.GrandTotalInt);

      downloadStyledXlsx(wb, `Quran_Circles_Report_${dateStamp}.xlsx`);
      toast.success(ar('تم تصدير تقرير حلقات القرآن المنسّق بنجاح', 'Styled Quran report exported successfully'));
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
            <BookOpen className="h-7 w-7 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{pageTitle}</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {ar(
              'تحليل شامل لحلقات القرآن والمستفيدين، الجلسات المنعقدة، الحضور الفعلي، وأداء المحفظين',
              'Comprehensive analytics for Quran circles, beneficiaries, sessions, attendance, and teachers',
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadData()} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4', isRTL ? 'ml-1.5' : 'mr-1.5', loading && 'animate-spin')} />
            {ar('تحديث', 'Refresh')}
          </Button>
          <Button
            size="sm"
            className="bg-emerald-700 hover:bg-emerald-800 text-white"
            onClick={handleExportExcel}
            disabled={loading || exporting || filteredCircles.length === 0}
          >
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
                placeholder={ar('بحث باسم الحلقة، المحفظ، المنظم...', 'Search circle, teacher, organizer...')}
                className="ltr:pl-9 rtl:pr-9"
              />
            </div>

            <BranchFilterSelect className="w-full sm:w-[170px]" />

            <Select value={period} onValueChange={(v) => setPeriod(v as QuranPeriodFilter)}>
              <SelectTrigger className="w-full sm:w-[165px]">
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

            <Select value={teacherFilter} onValueChange={setTeacherFilter}>
              <SelectTrigger className="w-full sm:w-[170px]">
                <SelectValue placeholder={ar('كل المحفظين', 'All Teachers')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{ar('كل المحفظين', 'All Teachers')}</SelectItem>
                {teachersList.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={targetFilter} onValueChange={(v) => setTargetFilter(v as TargetFilter)}>
              <SelectTrigger className="w-full sm:w-[130px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{ar('كل الفئات', 'All Groups')}</SelectItem>
                <SelectItem value="adults">{ar('كبار', 'Adults')}</SelectItem>
                <SelectItem value="children">{ar('أطفال', 'Children')}</SelectItem>
              </SelectContent>
            </Select>

            <Select value={genderFilter} onValueChange={(v) => setGenderFilter(v as GenderFilter)}>
              <SelectTrigger className="w-full sm:w-[130px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{ar('الكل (النوع)', 'All Genders')}</SelectItem>
                <SelectItem value="female">{ar('إناث', 'Female')}</SelectItem>
                <SelectItem value="male">{ar('ذكور', 'Male')}</SelectItem>
              </SelectContent>
            </Select>

            <Select value={healthFilter} onValueChange={(v) => setHealthFilter(v as HealthFilter)}>
              <SelectTrigger className="w-full sm:w-[165px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{ar('كل الحالات', 'All Statuses')}</SelectItem>
                <SelectItem value="active">{ar('نشطة ومنتظمة', 'Active')}</SelectItem>
                <SelectItem value="no_sessions">{ar('بدون جلسات', 'No Sessions')}</SelectItem>
                <SelectItem value="no_beneficiaries">{ar('بدون مستفيدين', 'No Beneficiaries')}</SelectItem>
                <SelectItem value="inactive">{ar('متوقفة', 'Inactive')}</SelectItem>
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
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
        </div>
      ) : (
        <>
          {/* Primary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>{ar('إجمالي الحلقات', 'Total Circles')}</span>
                  <BookOpen className="h-4 w-4 text-emerald-600" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold">{kpis.totalCircles}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {ar(
                  `${kpis.circlesWithSessions} لها جلسات • ${kpis.teachersCount} محفظ`,
                  `${kpis.circlesWithSessions} active • ${kpis.teachersCount} teachers`,
                )}
              </CardContent>
            </Card>

            <Card
              className={cn(
                'cursor-pointer transition-colors hover:border-destructive/60',
                alertFilter === 'no_beneficiaries' && 'border-destructive ring-1 ring-destructive/40',
              )}
              onClick={() =>
                setAlertFilter(alertFilter === 'no_beneficiaries' ? 'none' : 'no_beneficiaries')
              }
            >
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>{ar('حلقات بدون مستفيدين', 'Empty Circles')}</span>
                  <UserX className="h-4 w-4 text-destructive" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-destructive">
                  {kpis.circlesWithoutBeneficiaries}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {ar(
                  `${kpis.circlesWithBeneficiaries} حلقة بها مستفيدين`,
                  `${kpis.circlesWithBeneficiaries} circles with beneficiaries`,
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
                  {numFmt(kpis.totalEnrolled)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {ar(
                  `${kpis.activeEnrolled} نشط • ${kpis.inactiveEnrolled} غير نشط`,
                  `${kpis.activeEnrolled} active • ${kpis.inactiveEnrolled} inactive`,
                )}
              </CardContent>
            </Card>

            <Card className="border-emerald-500/30 bg-emerald-500/5">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>{ar('مستفيدين × الجلسات', 'Ben × Sessions')}</span>
                  <BarChart3 className="h-4 w-4 text-emerald-600" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-emerald-700 dark:text-emerald-400">
                  {numFmt(kpis.totalBeneficiarySessions)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {ar(
                  `للنشطين فقط: ${numFmt(kpis.activeBeneficiarySessions)}`,
                  `Active only: ${numFmt(kpis.activeBeneficiarySessions)}`,
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>{ar('إجمالي الجلسات', 'Sessions Held')}</span>
                  <Calendar className="h-4 w-4 text-primary" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold">{numFmt(kpis.totalSessions)}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {ar(
                  `متوسط ${kpis.avgSessionsPerCircle} جلسة / حلقة`,
                  `Avg ${kpis.avgSessionsPerCircle} / circle`,
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>{ar('الحضور الفعلي', 'Actual Attendance')}</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">
                  {numFmt(kpis.totalActualAttendances)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {ar(
                  `حفظ ${numFmt(kpis.memorizationAttendances)} • مراجعة ${numFmt(kpis.revisionAttendances)}`,
                  `Mem ${numFmt(kpis.memorizationAttendances)} • Rev ${numFmt(kpis.revisionAttendances)}`,
                )}
              </CardContent>
            </Card>
          </div>

          {/* Data Quality Alerts Strip */}
          {(kpis.circlesWithoutBeneficiaries > 0 ||
            kpis.circlesWithoutSessions > 0 ||
            kpis.circlesWithoutOrganizers > 0 ||
            kpis.inactiveEnrolled > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              {kpis.circlesWithoutBeneficiaries > 0 && (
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
                    `${kpis.circlesWithoutBeneficiaries} حلقة بدون مستفيدين`,
                    `${kpis.circlesWithoutBeneficiaries} empty circles`,
                  )}
                </Button>
              )}

              {kpis.circlesWithoutSessions > 0 && (
                <Button
                  variant={alertFilter === 'no_sessions' ? 'default' : 'outline'}
                  size="sm"
                  className="gap-1.5 text-xs border-amber-500/40"
                  onClick={() =>
                    setAlertFilter(alertFilter === 'no_sessions' ? 'none' : 'no_sessions')
                  }
                >
                  <Clock className="h-3.5 w-3.5 text-amber-500" />
                  {ar(
                    `${kpis.circlesWithoutSessions} حلقة لم تُعقد لها جلسات`,
                    `${kpis.circlesWithoutSessions} without sessions`,
                  )}
                </Button>
              )}

              {kpis.circlesWithoutOrganizers > 0 && (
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
                    `${kpis.circlesWithoutOrganizers} حلقة بدون منظمين`,
                    `${kpis.circlesWithoutOrganizers} without organizers`,
                  )}
                </Button>
              )}

              {kpis.inactiveEnrolled > 0 && (
                <Button
                  variant={alertFilter === 'has_inactive' ? 'default' : 'outline'}
                  size="sm"
                  className="gap-1.5 text-xs border-amber-500/40"
                  onClick={() =>
                    setAlertFilter(alertFilter === 'has_inactive' ? 'none' : 'has_inactive')
                  }
                >
                  <UserMinus className="h-3.5 w-3.5 text-amber-600" />
                  {ar(
                    `${kpis.inactiveEnrolled} مستفيد غير نشط (متابعة)`,
                    `${kpis.inactiveEnrolled} inactive beneficiaries`,
                  )}
                </Button>
              )}
            </div>
          )}

          {/* Charts */}
          {filteredCircles.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">
                    {ar('أثر الحلقات حسب المحفظ', 'Circle Impact by Teacher')}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {ar('مقارنة مستفيدين × الجلسات مقابل الحضور الفعلي لكل محفظ', 'Beneficiary-sessions vs actual attendance per teacher')}
                  </CardDescription>
                </CardHeader>
                <CardContent className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={teacherChartData} margin={{ top: 8, right: 12, left: 0, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-15} textAnchor="end" />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar
                        dataKey="beneficiarySessions"
                        name={ar('مستفيدين × الجلسات', 'Ben × Sessions')}
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="actualAttendances"
                        name={ar('الحضور الفعلي', 'Actual Attendance')}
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
                    {ar('توزيع الجلسات والحضور شهرياً', 'Monthly Sessions & Attendance Trend')}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {ar('إجمالي الجلسات المنعقدة ومرات الحضور الفعلي في كل شهر', 'Total sessions held and actual attendance per month')}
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
                        dataKey="attendances"
                        name={ar('الحضور الفعلي', 'Actual Attendance')}
                        fill="#059669"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="sessions"
                        name={ar('عدد الجلسات', 'Sessions')}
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
          <Tabs defaultValue="circles" className="space-y-4">
            <TabsList className="flex flex-wrap h-auto">
              <TabsTrigger value="circles">
                {ar(`تفاصيل الحلقات (${filteredCircles.length})`, `Circles (${filteredCircles.length})`)}
              </TabsTrigger>
              <TabsTrigger value="teachers">
                {ar(`حسب المحفظ (${teacherSummaries.length})`, `By Teacher (${teacherSummaries.length})`)}
              </TabsTrigger>
              <TabsTrigger value="segments">
                {ar(`الفئات والنوع (${segmentSummaries.length})`, `Demographics (${segmentSummaries.length})`)}
              </TabsTrigger>
            </TabsList>

            {/* Tab 1: Circles Table */}
            <TabsContent value="circles">
              <Card>
                <CardContent className="p-0">
                  {filteredCircles.length === 0 ? (
                    <p className="text-center text-muted-foreground py-12">
                      {ar('لا توجد حلقات مطابقة للفلاتر المختارة', 'No circles match the selected filters')}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>{ar('الحلقة', 'Circle')}</TableHead>
                            <TableHead>{ar('المحفظ', 'Teacher')}</TableHead>
                            <TableHead>{ar('الفئة / النوع', 'Group / Gender')}</TableHead>
                            <TableHead>{ar('الحالة', 'Status')}</TableHead>
                            <TableHead className="text-center">{ar('المستفيدين', 'Beneficiaries')}</TableHead>
                            <TableHead className="text-center">{ar('الجلسات', 'Sessions')}</TableHead>
                            <TableHead className="text-center">{ar('مستفيدين × جلسات', 'Ben × Sessions')}</TableHead>
                            <TableHead className="text-center">{ar('الحضور الفعلي', 'Attendance')}</TableHead>
                            <TableHead>{ar('نسبة الانتظام', 'Attendance Rate')}</TableHead>
                            <TableHead>{ar('آخر جلسة', 'Last Session')}</TableHead>
                            <TableHead>{ar('تنبيهات', 'Alerts')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredCircles.map((circle) => (
                            <TableRow key={circle.id}>
                              <TableCell className="font-medium min-w-[190px]">
                                <div>{circle.name}</div>
                                {circle.organizersNames.length > 0 && (
                                  <div className="text-[11px] text-muted-foreground truncate max-w-[230px]">
                                    {ar('منظمين:', 'Org:')} {circle.organizersNames.join('، ')}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="text-xs whitespace-nowrap">
                                {circle.teacherName || '—'}
                              </TableCell>
                              <TableCell className="text-xs whitespace-nowrap">
                                <div className="flex items-center gap-1">
                                  <Badge variant="outline" className="text-[10px]">
                                    {targetLabel(circle.targetGroup)}
                                  </Badge>
                                  <Badge variant="secondary" className="text-[10px]">
                                    {genderLabel(circle.gender)}
                                  </Badge>
                                </div>
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                                {getHealthBadge(circle.healthStatus)}
                              </TableCell>
                              <TableCell className="text-center">
                                {circle.totalEnrolled > 0 ? (
                                  <div>
                                    <div className="font-semibold">{circle.totalEnrolled}</div>
                                    <div className="text-[10px] text-muted-foreground">
                                      {ar(`${circle.activeEnrolled} نشط`, `${circle.activeEnrolled} act`)}
                                    </div>
                                  </div>
                                ) : (
                                  <Badge variant="destructive" className="text-[10px]">
                                    0
                                  </Badge>
                                )}
                              </TableCell>
                              <TableCell className="text-center font-semibold">
                                {circle.sessionsInPeriod}
                              </TableCell>
                              <TableCell className="text-center font-bold text-emerald-700 dark:text-emerald-400">
                                {numFmt(circle.beneficiarySessionsTotal)}
                              </TableCell>
                              <TableCell className="text-center text-xs">
                                <div className="font-medium">{numFmt(circle.actualAttendances)}</div>
                                {circle.actualAttendances > 0 && (
                                  <div className="text-[10px] text-muted-foreground">
                                    {ar(
                                      `حفظ ${circle.memorizationCount} / مراجعة ${circle.revisionCount}`,
                                      `M ${circle.memorizationCount} / R ${circle.revisionCount}`,
                                    )}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="min-w-[120px]">
                                <div className="flex items-center justify-between text-xs mb-1">
                                  <span className="font-semibold">{circle.attendanceRate}%</span>
                                </div>
                                <Progress value={circle.attendanceRate} className="h-1.5" />
                              </TableCell>
                              <TableCell className="text-xs whitespace-nowrap font-mono" dir="ltr">
                                {circle.lastSessionDate || '—'}
                              </TableCell>
                              <TableCell className="min-w-[140px]">
                                <div className="flex flex-wrap gap-1">
                                  {circle.totalEnrolled === 0 && (
                                    <Badge variant="destructive" className="text-[10px]">
                                      {ar('بدون مستفيدين', 'Empty')}
                                    </Badge>
                                  )}
                                  {circle.totalEnrolled > 0 && circle.sessionsInPeriod === 0 && (
                                    <Badge className="text-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30">
                                      <AlertTriangle className="h-3 w-3 ltr:mr-1 rtl:ml-1" />
                                      {ar('لا توجد جلسات', 'No sessions')}
                                    </Badge>
                                  )}
                                  {circle.organizersCount === 0 && (
                                    <Badge variant="outline" className="text-[10px]">
                                      {ar('بدون منظم', 'No organizer')}
                                    </Badge>
                                  )}
                                  {circle.totalEnrolled > 0 &&
                                    circle.sessionsInPeriod > 0 &&
                                    circle.organizersCount > 0 && (
                                      <span className="text-xs text-emerald-600 dark:text-emerald-400">
                                        {ar('منتظمة', 'OK')}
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

            {/* Tab 2: Teachers Summary */}
            <TabsContent value="teachers">
              <Card>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{ar('المحفظ / المحفظة', 'Teacher')}</TableHead>
                          <TableHead className="text-center">{ar('الحلقات', 'Circles')}</TableHead>
                          <TableHead className="text-center">{ar('النشطة', 'Active')}</TableHead>
                          <TableHead className="text-center">{ar('المستفيدين', 'Beneficiaries')}</TableHead>
                          <TableHead className="text-center">{ar('النشطين', 'Active Ben')}</TableHead>
                          <TableHead className="text-center">{ar('الجلسات', 'Sessions')}</TableHead>
                          <TableHead className="text-center">{ar('مستفيدين × الجلسات', 'Ben × Sessions')}</TableHead>
                          <TableHead className="text-center">{ar('الحضور الفعلي', 'Actual Attendance')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {teacherSummaries.map((row) => (
                          <TableRow key={row.teacherKey}>
                            <TableCell className="font-medium">{row.teacherName}</TableCell>
                            <TableCell className="text-center">{row.circlesCount}</TableCell>
                            <TableCell className="text-center text-emerald-600 dark:text-emerald-400 font-medium">
                              {row.activeCirclesCount}
                            </TableCell>
                            <TableCell className="text-center font-semibold">{numFmt(row.totalEnrolled)}</TableCell>
                            <TableCell className="text-center">{numFmt(row.activeEnrolled)}</TableCell>
                            <TableCell className="text-center">{numFmt(row.totalSessions)}</TableCell>
                            <TableCell className="text-center font-bold text-emerald-700 dark:text-emerald-400">
                              {numFmt(row.beneficiarySessionsTotal)}
                            </TableCell>
                            <TableCell className="text-center">{numFmt(row.actualAttendances)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab 3: Target Groups & Gender */}
            <TabsContent value="segments">
              <Card>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{ar('الفئة العمرية', 'Target Group')}</TableHead>
                          <TableHead>{ar('النوع', 'Gender')}</TableHead>
                          <TableHead className="text-center">{ar('عدد الحلقات', 'Circles')}</TableHead>
                          <TableHead className="text-center">{ar('إجمالي المستفيدين', 'Beneficiaries')}</TableHead>
                          <TableHead className="text-center">{ar('المستفيدين النشطين', 'Active')}</TableHead>
                          <TableHead className="text-center">{ar('إجمالي الجلسات', 'Sessions')}</TableHead>
                          <TableHead className="text-center">{ar('مستفيدين × الجلسات', 'Ben × Sessions')}</TableHead>
                          <TableHead className="text-center">{ar('الحضور الفعلي', 'Actual Attendance')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {segmentSummaries.map((row) => (
                          <TableRow key={row.segmentKey}>
                            <TableCell className="font-medium">{targetLabel(row.targetGroup)}</TableCell>
                            <TableCell>{genderLabel(row.gender)}</TableCell>
                            <TableCell className="text-center">{row.circlesCount}</TableCell>
                            <TableCell className="text-center font-semibold">{numFmt(row.totalEnrolled)}</TableCell>
                            <TableCell className="text-center">{numFmt(row.activeEnrolled)}</TableCell>
                            <TableCell className="text-center">{numFmt(row.totalSessions)}</TableCell>
                            <TableCell className="text-center font-bold text-emerald-700 dark:text-emerald-400">
                              {numFmt(row.beneficiarySessionsTotal)}
                            </TableCell>
                            <TableCell className="text-center">{numFmt(row.actualAttendances)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
