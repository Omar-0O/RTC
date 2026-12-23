import { StyledWorkbook, XlsxStyle, downloadStyledXlsx, type StyledSheet } from './styledXlsx';
import { getLocalIsoDate, getCaravanDisplayName } from './caravanSchedule';
import { getRoleLabel } from './roles';
import type { Branch } from '@/contexts/BranchContext';
import type { CourseCompletionStatus } from '@/services/courseReports.service';
import type {
  ExecutiveDashboardData,
  ExecutivePeriodFilter,
} from '@/services/executiveDashboard.service';

export interface ExecutiveExportOptions {
  data: ExecutiveDashboardData;
  branches: Branch[];
  activeBranch: Branch | null;
  period: ExecutivePeriodFilter;
  customMonth?: string;
  isRTL: boolean;
}

const getPeriodLabel = (
  period: ExecutivePeriodFilter,
  isRTL: boolean,
  customMonth?: string,
): string => {
  switch (period) {
    case 'this_month':
      return isRTL ? 'هذا الشهر' : 'This Month';
    case 'custom_month':
      return customMonth || (isRTL ? 'شهر مخصص' : 'Custom Month');
    case 'last_3_months':
      return isRTL ? 'آخر 3 شهور' : 'Last 3 Months';
    case 'this_year':
      return isRTL ? 'السنة الحالية' : 'This Year';
    default:
      return isRTL ? 'كل الوقت' : 'All Time';
  }
};

const getBranchScopeLabel = (activeBranch: Branch | null, isRTL: boolean): string => {
  if (!activeBranch) return isRTL ? 'كل الفروع' : 'All Branches';
  return isRTL ? activeBranch.name_ar || activeBranch.name : activeBranch.name || activeBranch.name_ar;
};

const getCourseStatusLabel = (status: CourseCompletionStatus, isRTL: boolean): string => {
  switch (status) {
    case 'completed':
      return isRTL ? 'مكتمل (كمّل)' : 'Completed';
    case 'in_progress':
      return isRTL ? 'جاري حالياً' : 'In Progress';
    case 'stopped':
      return isRTL ? 'متوقف / مكمّلش' : 'Stopped / Incomplete';
    default:
      return isRTL ? 'لم يبدأ بعد' : 'Not Started';
  }
};

const getCaravanLifecycleLabel = (lifecycle: string, isRTL: boolean): string => {
  switch (lifecycle) {
    case 'completed':
      return isRTL ? 'مكتملة' : 'Completed';
    case 'unrecorded':
      return isRTL ? 'لم يتم تسجيلها' : 'Not Recorded';
    case 'upcoming':
      return isRTL ? 'مجدولة مسبقاً' : 'Scheduled';
    default:
      return isRTL ? 'ملغاة' : 'Cancelled';
  }
};

const getCaravanTypeLabel = (type: string | null, isRTL: boolean): string => {
  switch (type) {
    case 'food_distribution':
      return isRTL ? 'إطعام' : 'Food Distribution';
    case 'charity_market':
      return isRTL ? 'سوق خيري' : 'Charity Market';
    case 'eid_carnival':
      return isRTL ? 'كرنفال العيد' : 'Eid Carnival';
    case 'other':
      return isRTL ? 'أخرى' : 'Other';
    default:
      return isRTL ? 'غير محدد' : 'TBD';
  }
};

const getLevelLabel = (level: string, isRTL: boolean): string => {
  switch (level) {
    case 'responsible':
      return isRTL ? 'مسؤول' : 'Responsible';
    case 'project_responsible':
      return isRTL ? 'مشروع مسؤول' : 'Project Responsible';
    default:
      return isRTL ? 'تحت المتابعة' : 'Under Follow Up';
  }
};

const getQuranHealthLabel = (status: string, isRTL: boolean): string => {
  switch (status) {
    case 'active':
      return isRTL ? 'نشطة' : 'Active';
    case 'no_beneficiaries':
      return isRTL ? 'بدون مستفيدين' : 'No Beneficiaries';
    case 'no_sessions':
      return isRTL ? 'بدون جلسات' : 'No Sessions';
    default:
      return isRTL ? 'متوقفة' : 'Inactive';
  }
};

type XlsxStyleCode = (typeof XlsxStyle)[keyof typeof XlsxStyle];

function writeHeaderRow(sheet: StyledSheet, row: number, headers: string[], style: XlsxStyleCode = XlsxStyle.NavyHeader) {
  sheet.setRowHeight(row, 26);
  headers.forEach((h, idx) => sheet.setText(row, idx + 1, h, style));
}

function appendBranchSummarySheet(wb: StyledWorkbook, opts: ExecutiveExportOptions) {
  const { data, activeBranch, period, customMonth, isRTL } = opts;
  const ar = (a: string, e: string) => (isRTL ? a : e);
  const scopeLabel = getBranchScopeLabel(activeBranch, isRTL);
  const periodLabel = getPeriodLabel(period, isRTL, customMonth);
  const todayIso = getLocalIsoDate();

  const headers = [
    ar('الفرع', 'Branch'),
    ar('إجمالي الكورسات', 'Courses'),
    ar('كورسات كمّلت', 'Completed'),
    ar('كورسات مكمّلتش', 'Incomplete'),
    ar('كورسات متوقفة', 'Stopped'),
    ar('مستفيدو الكورسات', 'Course Beneficiaries'),
    ar('المحاضرات المنفذة', 'Done Lectures'),
    ar('المحاضرات الملغاة', 'Cancelled Lectures'),
    ar('نسبة الإلغاء %', 'Cancel %'),
    ar('نسبة حضور الكورسات %', 'Course Attend %'),
    ar('حلقات القرآن', 'Quran Circles'),
    ar('مستفيدو القرآن', 'Quran Beneficiaries'),
    ar('جلسات القرآن', 'Quran Sessions'),
    ar('حضور القرآن %', 'Quran Attend %'),
    ar('القوافل المكتملة', 'Caravans Done'),
    ar('قوافل غير مسجلة', 'Caravans Unrecorded'),
    ar('مشاركو القوافل', 'Caravan Participants'),
    ar('الفعاليات', 'Events'),
    ar('مشاركو الفعاليات', 'Event Participants'),
    ar('المسؤولون', 'Responsibles'),
    ar('مشاريع المسؤولين', 'Project Responsibles'),
    ar('تحت المتابعة', 'Under Follow Up'),
    ar('إجمالي المتطوعين', 'Total Volunteers'),
  ];

  const sheet = wb.addSheet(ar('ملخص مقارنة الفروع', 'Branches Summary'), {
    colWidths: [
      22, 14, 13, 14, 13, 16, 15, 15, 13, 16, 13, 15, 13, 14, 14, 15, 15, 12, 15, 13, 16, 14, 15,
    ],
    freezeRow: 4,
    rtl: isRTL,
  });

  sheet.addBanner(
    1,
    headers.length,
    ar(`تقرير المدير الفني — مقارنة الفروع (${scopeLabel})`, `Technical Director Report — Branches Comparison (${scopeLabel})`),
    XlsxStyle.NavyBannerTitle,
    34,
  );
  sheet.addBanner(
    2,
    headers.length,
    ar(`الفترة: ${periodLabel}  •  تاريخ التصدير: ${todayIso}`, `Period: ${periodLabel}  •  Export Date: ${todayIso}`),
    XlsxStyle.SubtitleBanner,
    22,
  );

  writeHeaderRow(sheet, 4, headers);

  let rowIdx = 5;
  data.branchSummaries.forEach((b, i) => {
    const zebra = i % 2 === 1;
    const txt = zebra ? XlsxStyle.TextRightZebra : XlsxStyle.TextRight;
    const num = zebra ? XlsxStyle.IntCenterZebra : XlsxStyle.IntCenter;
    sheet.setRowHeight(rowIdx, 22);

    sheet.setText(rowIdx, 1, isRTL ? b.branchNameAr || b.branchName : b.branchName || b.branchNameAr, XlsxStyle.BoldTextRight);
    sheet.setNumber(rowIdx, 2, b.courses.totalCourses, num);
    sheet.setNumber(rowIdx, 3, b.courses.completedCourses, XlsxStyle.EmeraldHighlightInt);
    sheet.setNumber(rowIdx, 4, b.courses.incompleteCourses, b.courses.incompleteCourses > 0 ? XlsxStyle.AmberIntCenter : num);
    sheet.setNumber(rowIdx, 5, b.courses.stoppedCourses, b.courses.stoppedCourses > 0 ? XlsxStyle.RoseStatusCenter : num);
    sheet.setNumber(rowIdx, 6, b.courses.totalRegistered, XlsxStyle.CourseHighlightInt);
    sheet.setNumber(rowIdx, 7, b.courses.completedLectures, num);
    sheet.setNumber(rowIdx, 8, b.courses.cancelledLectures, b.courses.cancelledLectures > 0 ? XlsxStyle.AmberIntCenter : num);
    sheet.setText(rowIdx, 9, `${b.courses.lectureCancellationRate}%`, txt);
    sheet.setText(rowIdx, 10, `${b.courses.beneficiaryAttendanceRate}%`, XlsxStyle.EmeraldStatusCenter);
    sheet.setNumber(rowIdx, 11, b.quran.totalCircles, num);
    sheet.setNumber(rowIdx, 12, b.quran.totalEnrolled, num);
    sheet.setNumber(rowIdx, 13, b.quran.totalSessions, num);
    sheet.setText(rowIdx, 14, `${b.quran.overallAttendanceRate}%`, txt);
    sheet.setNumber(rowIdx, 15, b.caravans.completedCaravans, num);
    sheet.setNumber(rowIdx, 16, b.caravans.unrecordedCaravans, b.caravans.unrecordedCaravans > 0 ? XlsxStyle.AmberIntCenter : num);
    sheet.setNumber(rowIdx, 17, b.caravans.totalParticipants, num);
    sheet.setNumber(rowIdx, 18, b.events.totalEvents, num);
    sheet.setNumber(rowIdx, 19, b.events.totalParticipants, num);
    sheet.setNumber(rowIdx, 20, b.volunteers.responsibleCount, XlsxStyle.CourseHighlightInt);
    sheet.setNumber(rowIdx, 21, b.volunteers.projectResponsibleCount, XlsxStyle.EmeraldHighlightInt);
    sheet.setNumber(rowIdx, 22, b.volunteers.underFollowUpCount, num);
    sheet.setNumber(rowIdx, 23, b.volunteers.totalVolunteers, XlsxStyle.BoldIntCenter);
    rowIdx += 1;
  });

  // Grand Totals Row
  sheet.setRowHeight(rowIdx, 26);
  sheet.setText(rowIdx, 1, ar('الإجمالي العام', 'Grand Total'), XlsxStyle.GrandTotalLabel);
  sheet.setNumber(rowIdx, 2, data.coursesKpis.totalCourses, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 3, data.coursesKpis.completedCourses, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 4, data.coursesKpis.incompleteCourses, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 5, data.coursesKpis.stoppedCourses, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 6, data.coursesKpis.totalRegistered, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 7, data.coursesKpis.completedLectures, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 8, data.coursesKpis.cancelledLectures, XlsxStyle.GrandTotalInt);
  sheet.setText(rowIdx, 9, `${data.coursesKpis.lectureCancellationRate}%`, XlsxStyle.GrandTotalInt);
  sheet.setText(rowIdx, 10, `${data.coursesKpis.beneficiaryAttendanceRate}%`, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 11, data.quranKpis.totalCircles, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 12, data.quranKpis.totalEnrolled, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 13, data.quranKpis.totalSessions, XlsxStyle.GrandTotalInt);
  sheet.setText(rowIdx, 14, `${data.quranKpis.overallAttendanceRate}%`, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 15, data.caravansKpis.completedCaravans, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 16, data.caravansKpis.unrecordedCaravans, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 17, data.caravansKpis.totalParticipants, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 18, data.eventsKpis.totalEvents, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 19, data.eventsKpis.totalParticipants, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 20, data.volunteersKpis.responsibleCount, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 21, data.volunteersKpis.projectResponsibleCount, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 22, data.volunteersKpis.underFollowUpCount, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 23, data.volunteersKpis.totalVolunteers, XlsxStyle.GrandTotalInt);

  // Append Monthly Trend Section below branch summary
  if (data.monthlyTrends.length > 0) {
    rowIdx += 2;
    const trendCols = 11;
    sheet.addBanner(
      rowIdx,
      trendCols,
      ar('تطور الأداء شهر بشهر (Monthly Trend)', 'Month-by-Month Performance Trend'),
      XlsxStyle.SectionHeader,
      24,
    );
    rowIdx += 1;
    writeHeaderRow(
      sheet,
      rowIdx,
      [
        ar('الشهر', 'Month'),
        ar('الكورسات', 'Courses'),
        ar('مستفيدو الكورسات', 'Course Beneficiaries'),
        ar('محاضرات منفذة', 'Done Lectures'),
        ar('محاضرات ملغاة', 'Cancelled Lectures'),
        ar('جلسات القرآن', 'Quran Sessions'),
        ar('حضور القرآن', 'Quran Attendances'),
        ar('القوافل', 'Caravans'),
        ar('مشاركو القوافل', 'Caravan Participants'),
        ar('الفعاليات', 'Events'),
        ar('مشاركو الفعاليات', 'Event Participants'),
      ],
      XlsxStyle.EmeraldHeader,
    );
    rowIdx += 1;

    data.monthlyTrends.forEach((m, i) => {
      const zebra = i % 2 === 1;
      const num = zebra ? XlsxStyle.IntCenterZebra : XlsxStyle.IntCenter;
      sheet.setRowHeight(rowIdx, 20);
      sheet.setText(rowIdx, 1, m.monthKey, XlsxStyle.BoldTextRight);
      sheet.setNumber(rowIdx, 2, m.coursesCount, num);
      sheet.setNumber(rowIdx, 3, m.courseBeneficiaries, num);
      sheet.setNumber(rowIdx, 4, m.completedLectures, num);
      sheet.setNumber(rowIdx, 5, m.cancelledLectures, m.cancelledLectures > 0 ? XlsxStyle.AmberIntCenter : num);
      sheet.setNumber(rowIdx, 6, m.quranSessions, num);
      sheet.setNumber(rowIdx, 7, m.quranAttendances, num);
      sheet.setNumber(rowIdx, 8, m.caravansCount, num);
      sheet.setNumber(rowIdx, 9, m.caravanParticipants, num);
      sheet.setNumber(rowIdx, 10, m.eventsCount, num);
      sheet.setNumber(rowIdx, 11, m.eventParticipants, num);
      rowIdx += 1;
    });
  }
}

function appendCoursesSheet(wb: StyledWorkbook, opts: ExecutiveExportOptions) {
  const { data, branches, activeBranch, period, customMonth, isRTL } = opts;
  const ar = (a: string, e: string) => (isRTL ? a : e);
  const branchMap = new Map(branches.map((b) => [b.id, b]));
  const scopeLabel = getBranchScopeLabel(activeBranch, isRTL);
  const periodLabel = getPeriodLabel(period, isRTL, customMonth);

  const headers = [
    ar('الفرع', 'Branch'),
    ar('اسم الكورس', 'Course Name'),
    ar('اللجنة', 'Committee'),
    ar('المدرب', 'Trainer'),
    ar('القاعة', 'Room'),
    ar('تاريخ البداية', 'Start Date'),
    ar('تاريخ النهاية', 'End Date'),
    ar('حالة الاكتمال', 'Completion Status'),
    ar('المستفيدون', 'Beneficiaries'),
    ar('إجمالي المحاضرات', 'Total Lectures'),
    ar('المنفذة', 'Completed'),
    ar('المجدولة', 'Scheduled'),
    ar('الملغاة', 'Cancelled'),
    ar('نسبة الإلغاء %', 'Cancel %'),
    ar('الحضور الفعلي', 'Actual Attendance'),
    ar('نسبة الحضور %', 'Attendance %'),
    ar('نسبة الإتمام %', 'Completion %'),
    ar('مؤهلون للشهادة', 'Cert Eligible'),
  ];

  const sheet = wb.addSheet(ar('الكورسات والحضور', 'Courses & Attendance'), {
    colWidths: [18, 28, 18, 20, 14, 13, 13, 18, 13, 14, 11, 11, 11, 13, 14, 13, 13, 14],
    freezeRow: 4,
    rtl: isRTL,
  });

  sheet.addBanner(
    1,
    headers.length,
    ar(`شيت الكورسات والمحاضرات والحضور — ${scopeLabel}`, `Courses, Lectures & Attendance — ${scopeLabel}`),
    XlsxStyle.NavyBannerTitle,
    32,
  );
  sheet.addBanner(
    2,
    headers.length,
    ar(
      `الفترة: ${periodLabel}  •  كمّل: ${data.coursesKpis.completedCourses}  •  مكمّلش: ${data.coursesKpis.incompleteCourses}  •  نسبة الحضور: ${data.coursesKpis.beneficiaryAttendanceRate}%  •  نسبة إلغاء المحاضرات: ${data.coursesKpis.lectureCancellationRate}%`,
      `Period: ${periodLabel}  •  Completed: ${data.coursesKpis.completedCourses}  •  Incomplete: ${data.coursesKpis.incompleteCourses}  •  Attendance: ${data.coursesKpis.beneficiaryAttendanceRate}%  •  Cancel Rate: ${data.coursesKpis.lectureCancellationRate}%`,
    ),
    XlsxStyle.SubtitleBanner,
    22,
  );

  writeHeaderRow(sheet, 4, headers);

  let rowIdx = 5;
  data.courses.forEach((c, i) => {
    const zebra = i % 2 === 1;
    const txt = zebra ? XlsxStyle.TextRightZebra : XlsxStyle.TextRight;
    const ctr = zebra ? XlsxStyle.TextCenterZebra : XlsxStyle.TextCenter;
    const num = zebra ? XlsxStyle.IntCenterZebra : XlsxStyle.IntCenter;
    const branch = c.branchId ? branchMap.get(c.branchId) : undefined;
    const branchLabel = branch ? (isRTL ? branch.name_ar || branch.name : branch.name) : '-';
    const statusStyle =
      c.status === 'completed'
        ? XlsxStyle.EmeraldStatusCenter
        : c.status === 'stopped'
          ? XlsxStyle.RoseStatusCenter
          : c.status === 'in_progress'
            ? XlsxStyle.AmberStatusCenter
            : XlsxStyle.MutedTextCenter;

    sheet.setRowHeight(rowIdx, 21);
    sheet.setText(rowIdx, 1, branchLabel, txt);
    sheet.setText(rowIdx, 2, c.name, XlsxStyle.BoldTextRight);
    sheet.setText(rowIdx, 3, (isRTL ? c.committeeNameAr || c.committeeName : c.committeeName) || '-', txt);
    sheet.setText(rowIdx, 4, c.trainerName || '-', txt);
    sheet.setText(rowIdx, 5, c.room || '-', ctr);
    sheet.setText(rowIdx, 6, c.startDate || '-', ctr);
    sheet.setText(rowIdx, 7, c.endDate || '-', ctr);
    sheet.setText(rowIdx, 8, getCourseStatusLabel(c.status, isRTL), statusStyle);
    sheet.setNumber(rowIdx, 9, c.registeredCount, num);
    sheet.setNumber(rowIdx, 10, c.totalLectures, num);
    sheet.setNumber(rowIdx, 11, c.completedLectures, num);
    sheet.setNumber(rowIdx, 12, c.scheduledLectures, num);
    sheet.setNumber(rowIdx, 13, c.cancelledLectures, c.cancelledLectures > 0 ? XlsxStyle.AmberIntCenter : num);
    sheet.setText(rowIdx, 14, `${c.cancellationRate}%`, ctr);
    sheet.setNumber(rowIdx, 15, c.presentCount, num);
    sheet.setText(rowIdx, 16, `${c.attendanceRate}%`, XlsxStyle.EmeraldStatusCenter);
    sheet.setText(rowIdx, 17, `${c.completionRate}%`, ctr);
    sheet.setNumber(rowIdx, 18, c.certificateEligibleCount, num);
    rowIdx += 1;
  });

  sheet.setRowHeight(rowIdx, 25);
  sheet.setText(rowIdx, 1, ar('الإجمالي', 'Total'), XlsxStyle.GrandTotalLabel);
  sheet.setText(rowIdx, 2, `${data.coursesKpis.totalCourses} ${ar('كورس', 'courses')}`, XlsxStyle.GrandTotalLabel);
  for (let col = 3; col <= 8; col++) sheet.setText(rowIdx, col, '', XlsxStyle.GrandTotalLabel);
  sheet.setNumber(rowIdx, 9, data.coursesKpis.totalRegistered, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 10, data.coursesKpis.totalLectures, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 11, data.coursesKpis.completedLectures, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 12, data.coursesKpis.scheduledLectures, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 13, data.coursesKpis.cancelledLectures, XlsxStyle.GrandTotalInt);
  sheet.setText(rowIdx, 14, `${data.coursesKpis.lectureCancellationRate}%`, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 15, data.coursesKpis.totalPresentAttendance, XlsxStyle.GrandTotalInt);
  sheet.setText(rowIdx, 16, `${data.coursesKpis.beneficiaryAttendanceRate}%`, XlsxStyle.GrandTotalInt);
  sheet.setText(rowIdx, 17, `${data.coursesKpis.lectureCompletionRate}%`, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 18, data.coursesKpis.totalCertificateEligible, XlsxStyle.GrandTotalInt);
}

function appendQuranSheet(wb: StyledWorkbook, opts: ExecutiveExportOptions) {
  const { data, branches, activeBranch, period, customMonth, isRTL } = opts;
  const ar = (a: string, e: string) => (isRTL ? a : e);
  const branchMap = new Map(branches.map((b) => [b.id, b]));
  const scopeLabel = getBranchScopeLabel(activeBranch, isRTL);
  const periodLabel = getPeriodLabel(period, isRTL, customMonth);

  const headers = [
    ar('الفرع', 'Branch'),
    ar('اسم الحلقة', 'Circle Name'),
    ar('المحفظ', 'Teacher'),
    ar('الحالة', 'Status'),
    ar('إجمالي المستفيدين', 'Total Enrolled'),
    ar('المستفيدون النشطون', 'Active Enrolled'),
    ar('الجلسات (الفترة)', 'Sessions'),
    ar('الحضور الفعلي', 'Actual Attendances'),
    ar('نسبة الحضور %', 'Attendance %'),
    ar('تسميع / حفظ', 'Memorization'),
    ar('مراجعة', 'Revision'),
  ];

  const sheet = wb.addSheet(ar('حلقات القرآن', 'Quran Circles'), {
    colWidths: [18, 28, 22, 16, 16, 16, 14, 15, 14, 13, 12],
    freezeRow: 4,
    rtl: isRTL,
  });

  sheet.addBanner(
    1,
    headers.length,
    ar(`شيت حلقات القرآن — ${scopeLabel}`, `Quran Circles Sheet — ${scopeLabel}`),
    XlsxStyle.EmeraldBannerTitle,
    32,
  );
  sheet.addBanner(
    2,
    headers.length,
    ar(
      `الفترة: ${periodLabel}  •  الحلقات: ${data.quranKpis.totalCircles}  •  الجلسات: ${data.quranKpis.totalSessions}  •  نسبة الحضور: ${data.quranKpis.overallAttendanceRate}%`,
      `Period: ${periodLabel}  •  Circles: ${data.quranKpis.totalCircles}  •  Sessions: ${data.quranKpis.totalSessions}  •  Attendance: ${data.quranKpis.overallAttendanceRate}%`,
    ),
    XlsxStyle.SubtitleBanner,
    22,
  );

  writeHeaderRow(sheet, 4, headers, XlsxStyle.EmeraldHeader);

  let rowIdx = 5;
  data.quranCircles.forEach((q, i) => {
    const zebra = i % 2 === 1;
    const txt = zebra ? XlsxStyle.TextRightZebra : XlsxStyle.TextRight;
    const num = zebra ? XlsxStyle.IntCenterZebra : XlsxStyle.IntCenter;
    const branch = q.branchId ? branchMap.get(q.branchId) : undefined;
    const branchLabel = branch ? (isRTL ? branch.name_ar || branch.name : branch.name) : '-';
    const statusStyle =
      q.healthStatus === 'active' ? XlsxStyle.EmeraldStatusCenter : XlsxStyle.AmberStatusCenter;

    sheet.setRowHeight(rowIdx, 21);
    sheet.setText(rowIdx, 1, branchLabel, txt);
    sheet.setText(rowIdx, 2, q.name, XlsxStyle.BoldTextRight);
    sheet.setText(rowIdx, 3, q.teacherName || '-', txt);
    sheet.setText(rowIdx, 4, getQuranHealthLabel(q.healthStatus, isRTL), statusStyle);
    sheet.setNumber(rowIdx, 5, q.totalEnrolled, num);
    sheet.setNumber(rowIdx, 6, q.activeEnrolled, num);
    sheet.setNumber(rowIdx, 7, q.sessionsInPeriod, num);
    sheet.setNumber(rowIdx, 8, q.actualAttendances, num);
    sheet.setText(rowIdx, 9, `${q.attendanceRate}%`, XlsxStyle.EmeraldStatusCenter);
    sheet.setNumber(rowIdx, 10, q.memorizationCount, num);
    sheet.setNumber(rowIdx, 11, q.revisionCount, num);
    rowIdx += 1;
  });

  sheet.setRowHeight(rowIdx, 25);
  sheet.setText(rowIdx, 1, ar('الإجمالي', 'Total'), XlsxStyle.GrandTotalLabel);
  sheet.setText(rowIdx, 2, `${data.quranKpis.totalCircles} ${ar('حلقة', 'circles')}`, XlsxStyle.GrandTotalLabel);
  sheet.setText(rowIdx, 3, `${data.quranKpis.teachersCount} ${ar('محفظ', 'teachers')}`, XlsxStyle.GrandTotalLabel);
  sheet.setText(rowIdx, 4, '', XlsxStyle.GrandTotalLabel);
  sheet.setNumber(rowIdx, 5, data.quranKpis.totalEnrolled, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 6, data.quranKpis.activeEnrolled, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 7, data.quranKpis.totalSessions, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 8, data.quranKpis.totalActualAttendances, XlsxStyle.GrandTotalInt);
  sheet.setText(rowIdx, 9, `${data.quranKpis.overallAttendanceRate}%`, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 10, data.quranKpis.memorizationAttendances, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 11, data.quranKpis.revisionAttendances, XlsxStyle.GrandTotalInt);
}

function appendCaravansSheet(wb: StyledWorkbook, opts: ExecutiveExportOptions) {
  const { data, activeBranch, period, customMonth, isRTL } = opts;
  const ar = (a: string, e: string) => (isRTL ? a : e);
  const scopeLabel = getBranchScopeLabel(activeBranch, isRTL);
  const periodLabel = getPeriodLabel(period, isRTL, customMonth);

  const headers = [
    ar('الفرع', 'Branch'),
    ar('اسم القافلة', 'Caravan Name'),
    ar('التاريخ', 'Date'),
    ar('الحالة', 'Status'),
    ar('النوع', 'Type'),
    ar('المكان', 'Location'),
    ar('المتطوعون', 'Volunteers'),
    ar('الضيوف', 'Guests'),
    ar('إجمالي المشاركين', 'Total Participants'),
    ar('وجبات التارجت', 'Target Meals'),
    ar('الوجبات الفعلية', 'Actual Meals'),
    ar('إجمالي الشنط', 'Total Bags'),
    ar('سبب الإلغاء', 'Cancellation Reason'),
  ];

  const sheet = wb.addSheet(ar('القوافل', 'Caravans'), {
    colWidths: [18, 26, 13, 16, 16, 22, 12, 11, 15, 13, 13, 13, 24],
    freezeRow: 4,
    rtl: isRTL,
  });

  sheet.addBanner(
    1,
    headers.length,
    ar(`شيت القوافل — ${scopeLabel}`, `Caravans Sheet — ${scopeLabel}`),
    XlsxStyle.NavyBannerTitle,
    32,
  );
  sheet.addBanner(
    2,
    headers.length,
    ar(
      `الفترة: ${periodLabel}  •  مكتملة: ${data.caravansKpis.completedCaravans}  •  لم يتم تسجيلها: ${data.caravansKpis.unrecordedCaravans}  •  مجدولة: ${data.caravansKpis.upcomingCaravans}  •  ملغاة: ${data.caravansKpis.cancelledCaravans}`,
      `Period: ${periodLabel}  •  Completed: ${data.caravansKpis.completedCaravans}  •  Unrecorded: ${data.caravansKpis.unrecordedCaravans}  •  Scheduled: ${data.caravansKpis.upcomingCaravans}  •  Cancelled: ${data.caravansKpis.cancelledCaravans}`,
    ),
    XlsxStyle.SubtitleBanner,
    22,
  );

  writeHeaderRow(sheet, 4, headers);

  let rowIdx = 5;
  data.caravans.forEach((c, i) => {
    const zebra = i % 2 === 1;
    const txt = zebra ? XlsxStyle.TextRightZebra : XlsxStyle.TextRight;
    const ctr = zebra ? XlsxStyle.TextCenterZebra : XlsxStyle.TextCenter;
    const num = zebra ? XlsxStyle.IntCenterZebra : XlsxStyle.IntCenter;
    const statusStyle =
      c.lifecycle === 'completed'
        ? XlsxStyle.EmeraldStatusCenter
        : c.lifecycle === 'unrecorded'
          ? XlsxStyle.AmberStatusCenter
          : c.lifecycle === 'upcoming'
            ? XlsxStyle.BlueStatusCenter
            : XlsxStyle.MutedTextCenter;

    sheet.setRowHeight(rowIdx, 21);
    sheet.setText(rowIdx, 1, (isRTL ? c.branchNameAr || c.branchName : c.branchName) || '-', txt);
    sheet.setText(rowIdx, 2, getCaravanDisplayName({ name: c.name, date: c.date }, isRTL), XlsxStyle.BoldTextRight);
    sheet.setText(rowIdx, 3, c.date, ctr);
    sheet.setText(rowIdx, 4, getCaravanLifecycleLabel(c.lifecycle, isRTL), statusStyle);
    sheet.setText(rowIdx, 5, getCaravanTypeLabel(c.type, isRTL), ctr);
    sheet.setText(rowIdx, 6, c.location || '-', txt);
    sheet.setNumber(rowIdx, 7, c.volunteersCount, num);
    sheet.setNumber(rowIdx, 8, c.guestsCount, num);
    sheet.setNumber(rowIdx, 9, c.totalParticipants, num);
    sheet.setNumber(rowIdx, 10, c.targetMeals ?? 0, num);
    sheet.setNumber(rowIdx, 11, c.actualMeals ?? 0, num);
    sheet.setNumber(rowIdx, 12, c.totalBags ?? 0, num);
    sheet.setText(rowIdx, 13, c.cancellationReason || '-', txt);
    rowIdx += 1;
  });

  sheet.setRowHeight(rowIdx, 25);
  sheet.setText(rowIdx, 1, ar('الإجمالي', 'Total'), XlsxStyle.GrandTotalLabel);
  sheet.setText(rowIdx, 2, `${data.caravansKpis.totalCaravans} ${ar('قافلة', 'caravans')}`, XlsxStyle.GrandTotalLabel);
  for (let col = 3; col <= 6; col++) sheet.setText(rowIdx, col, '', XlsxStyle.GrandTotalLabel);
  sheet.setNumber(rowIdx, 7, data.caravansKpis.totalVolunteers, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 8, data.caravansKpis.totalGuests, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 9, data.caravansKpis.totalParticipants, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 10, data.caravansKpis.totalTargetMeals, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 11, data.caravansKpis.totalActualMeals, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 12, data.caravansKpis.totalBags, XlsxStyle.GrandTotalInt);
  sheet.setText(rowIdx, 13, '', XlsxStyle.GrandTotalLabel);
}

function appendEventsSheet(wb: StyledWorkbook, opts: ExecutiveExportOptions) {
  const { data, activeBranch, period, customMonth, isRTL } = opts;
  const ar = (a: string, e: string) => (isRTL ? a : e);
  const scopeLabel = getBranchScopeLabel(activeBranch, isRTL);
  const periodLabel = getPeriodLabel(period, isRTL, customMonth);

  const headers = [
    ar('الفرع', 'Branch'),
    ar('اسم الفعالية', 'Event Name'),
    ar('اللجنة', 'Committee'),
    ar('النوع', 'Type'),
    ar('التاريخ', 'Date'),
    ar('المكان', 'Location'),
    ar('المتطوعون', 'Volunteers'),
    ar('الضيوف', 'Guests'),
    ar('المستفيدون', 'Beneficiaries'),
    ar('إجمالي المشاركين', 'Total Participants'),
  ];

  const sheet = wb.addSheet(ar('الفعاليات', 'Events'), {
    colWidths: [18, 28, 18, 16, 13, 22, 12, 11, 13, 16],
    freezeRow: 4,
    rtl: isRTL,
  });

  sheet.addBanner(
    1,
    headers.length,
    ar(`شيت الفعاليات (الإيفينتات) — ${scopeLabel}`, `Events Sheet — ${scopeLabel}`),
    XlsxStyle.NavyBannerTitle,
    32,
  );
  sheet.addBanner(
    2,
    headers.length,
    ar(
      `الفترة: ${periodLabel}  •  عدد الفعاليات: ${data.eventsKpis.totalEvents}  •  إجمالي المشاركين: ${data.eventsKpis.totalParticipants}`,
      `Period: ${periodLabel}  •  Total Events: ${data.eventsKpis.totalEvents}  •  Total Participants: ${data.eventsKpis.totalParticipants}`,
    ),
    XlsxStyle.SubtitleBanner,
    22,
  );

  writeHeaderRow(sheet, 4, headers);

  let rowIdx = 5;
  data.events.forEach((e, i) => {
    const zebra = i % 2 === 1;
    const txt = zebra ? XlsxStyle.TextRightZebra : XlsxStyle.TextRight;
    const ctr = zebra ? XlsxStyle.TextCenterZebra : XlsxStyle.TextCenter;
    const num = zebra ? XlsxStyle.IntCenterZebra : XlsxStyle.IntCenter;

    sheet.setRowHeight(rowIdx, 21);
    sheet.setText(rowIdx, 1, (isRTL ? e.branchNameAr || e.branchName : e.branchName) || '-', txt);
    sheet.setText(rowIdx, 2, e.name, XlsxStyle.BoldTextRight);
    sheet.setText(rowIdx, 3, (isRTL ? e.committeeNameAr || e.committeeName : e.committeeName) || '-', txt);
    sheet.setText(rowIdx, 4, e.type || '-', ctr);
    sheet.setText(rowIdx, 5, e.date, ctr);
    sheet.setText(rowIdx, 6, e.location || '-', txt);
    sheet.setNumber(rowIdx, 7, e.volunteersCount, num);
    sheet.setNumber(rowIdx, 8, e.guestsCount, num);
    sheet.setNumber(rowIdx, 9, e.beneficiariesCount, num);
    sheet.setNumber(rowIdx, 10, e.totalParticipants, num);
    rowIdx += 1;
  });

  sheet.setRowHeight(rowIdx, 25);
  sheet.setText(rowIdx, 1, ar('الإجمالي', 'Total'), XlsxStyle.GrandTotalLabel);
  sheet.setText(rowIdx, 2, `${data.eventsKpis.totalEvents} ${ar('فعالية', 'events')}`, XlsxStyle.GrandTotalLabel);
  for (let col = 3; col <= 6; col++) sheet.setText(rowIdx, col, '', XlsxStyle.GrandTotalLabel);
  sheet.setNumber(rowIdx, 7, data.eventsKpis.totalVolunteers, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 8, data.eventsKpis.totalGuests, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 9, data.eventsKpis.totalBeneficiaries, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 10, data.eventsKpis.totalParticipants, XlsxStyle.GrandTotalInt);
}

function appendVolunteersSheet(wb: StyledWorkbook, opts: ExecutiveExportOptions) {
  const { data, activeBranch, isRTL } = opts;
  const ar = (a: string, e: string) => (isRTL ? a : e);
  const scopeLabel = getBranchScopeLabel(activeBranch, isRTL);
  const todayIso = getLocalIsoDate();

  const headers = [
    ar('الفرع', 'Branch'),
    ar('الاسم', 'Full Name'),
    ar('الدرجة', 'Level'),
    ar('اللجنة', 'Committee'),
    ar('الدور', 'Role'),
    ar('الهاتف', 'Phone'),
    ar('الحالة', 'Status'),
    ar('تاريخ الانضمام', 'Join Date'),
  ];

  const sheet = wb.addSheet(ar('المسؤولين والمشاريع', 'Volunteers & Levels'), {
    colWidths: [18, 28, 18, 20, 20, 16, 13, 14],
    freezeRow: 4,
    rtl: isRTL,
  });

  sheet.addBanner(
    1,
    headers.length,
    ar(`المسؤولون ومشاريع المسؤولين والمتطوعون — ${scopeLabel}`, `Responsibles, Project Responsibles & Volunteers — ${scopeLabel}`),
    XlsxStyle.NavyBannerTitle,
    32,
  );
  sheet.addBanner(
    2,
    headers.length,
    ar(
      `مسؤول: ${data.volunteersKpis.responsibleCount}  •  مشروع مسؤول: ${data.volunteersKpis.projectResponsibleCount}  •  تحت المتابعة: ${data.volunteersKpis.underFollowUpCount}  •  الإجمالي: ${data.volunteersKpis.totalVolunteers}  •  التاريخ: ${todayIso}`,
      `Responsible: ${data.volunteersKpis.responsibleCount}  •  Project Responsible: ${data.volunteersKpis.projectResponsibleCount}  •  Under Follow Up: ${data.volunteersKpis.underFollowUpCount}  •  Total: ${data.volunteersKpis.totalVolunteers}  •  Date: ${todayIso}`,
    ),
    XlsxStyle.SubtitleBanner,
    22,
  );

  // Top Branch Level Summary
  let rowIdx = 4;
  writeHeaderRow(
    sheet,
    rowIdx,
    [
      ar('الفرع', 'Branch'),
      ar('مسؤول', 'Responsible'),
      ar('مشروع مسؤول', 'Project Responsible'),
      ar('تحت المتابعة', 'Under Follow Up'),
      ar('الإجمالي', 'Total'),
    ],
    XlsxStyle.EmeraldHeader,
  );
  rowIdx += 1;

  data.branchSummaries.forEach((b, i) => {
    const zebra = i % 2 === 1;
    const num = zebra ? XlsxStyle.IntCenterZebra : XlsxStyle.IntCenter;
    sheet.setRowHeight(rowIdx, 21);
    sheet.setText(rowIdx, 1, isRTL ? b.branchNameAr || b.branchName : b.branchName, XlsxStyle.BoldTextRight);
    sheet.setNumber(rowIdx, 2, b.volunteers.responsibleCount, XlsxStyle.CourseHighlightInt);
    sheet.setNumber(rowIdx, 3, b.volunteers.projectResponsibleCount, XlsxStyle.EmeraldHighlightInt);
    sheet.setNumber(rowIdx, 4, b.volunteers.underFollowUpCount, num);
    sheet.setNumber(rowIdx, 5, b.volunteers.totalVolunteers, XlsxStyle.BoldIntCenter);
    rowIdx += 1;
  });

  sheet.setRowHeight(rowIdx, 24);
  sheet.setText(rowIdx, 1, ar('الإجمالي', 'Total'), XlsxStyle.GrandTotalLabel);
  sheet.setNumber(rowIdx, 2, data.volunteersKpis.responsibleCount, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 3, data.volunteersKpis.projectResponsibleCount, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 4, data.volunteersKpis.underFollowUpCount, XlsxStyle.GrandTotalInt);
  sheet.setNumber(rowIdx, 5, data.volunteersKpis.totalVolunteers, XlsxStyle.GrandTotalInt);

  // Full Directory (without points or participations)
  rowIdx += 2;
  sheet.addBanner(
    rowIdx,
    headers.length,
    ar('قائمة المتطوعين والدرجات واللجان (بدون نقاط أو مشاركات)', 'Volunteers Directory by Level & Committee'),
    XlsxStyle.SectionHeader,
    24,
  );
  rowIdx += 1;
  writeHeaderRow(sheet, rowIdx, headers);
  rowIdx += 1;

  const sortedVolunteers = [...data.volunteers].sort((a, b) => {
    const order = { responsible: 0, project_responsible: 1, under_follow_up: 2 };
    const diff = order[a.level] - order[b.level];
    if (diff !== 0) return diff;
    return (a.branchNameAr || a.branchName).localeCompare(b.branchNameAr || b.branchName);
  });

  sortedVolunteers.forEach((v, i) => {
    const zebra = i % 2 === 1;
    const txt = zebra ? XlsxStyle.TextRightZebra : XlsxStyle.TextRight;
    const ctr = zebra ? XlsxStyle.TextCenterZebra : XlsxStyle.TextCenter;
    const levelStyle =
      v.level === 'responsible'
        ? XlsxStyle.BlueStatusCenter
        : v.level === 'project_responsible'
          ? XlsxStyle.EmeraldStatusCenter
          : XlsxStyle.MutedTextCenter;

    sheet.setRowHeight(rowIdx, 20);
    sheet.setText(rowIdx, 1, (isRTL ? v.branchNameAr || v.branchName : v.branchName) || '-', txt);
    sheet.setText(rowIdx, 2, (isRTL ? v.fullNameAr || v.fullName : v.fullName || v.fullNameAr) || '-', XlsxStyle.BoldTextRight);
    sheet.setText(rowIdx, 3, getLevelLabel(v.level, isRTL), levelStyle);
    sheet.setText(rowIdx, 4, (isRTL ? v.committeeNameAr || v.committeeName : v.committeeName) || '-', txt);
    sheet.setText(rowIdx, 5, getRoleLabel(v.role, isRTL), ctr);
    sheet.setText(rowIdx, 6, v.phone || '-', ctr);
    sheet.setText(rowIdx, 7, v.isActive ? ar('نشط', 'Active') : ar('مرفود', 'Dismissed'), v.isActive ? XlsxStyle.EmeraldStatusCenter : XlsxStyle.MutedTextCenter);
    sheet.setText(rowIdx, 8, v.joinDate || '-', ctr);
    rowIdx += 1;
  });
}

function buildFilename(prefix: string, activeBranch: Branch | null): string {
  const branchSlug = activeBranch ? (activeBranch.code || activeBranch.name || 'branch') : 'All_Branches';
  return `${prefix}_${branchSlug}_${getLocalIsoDate()}.xlsx`;
}

export function exportExecutiveComprehensiveWorkbook(opts: ExecutiveExportOptions): void {
  const wb = new StyledWorkbook();
  appendBranchSummarySheet(wb, opts);
  appendCoursesSheet(wb, opts);
  appendQuranSheet(wb, opts);
  appendCaravansSheet(wb, opts);
  appendEventsSheet(wb, opts);
  appendVolunteersSheet(wb, opts);
  downloadStyledXlsx(wb, buildFilename('RTC_Technical_Director_Report', opts.activeBranch));
}

export function exportBranchesComparisonSheet(opts: ExecutiveExportOptions): void {
  const wb = new StyledWorkbook();
  appendBranchSummarySheet(wb, opts);
  downloadStyledXlsx(wb, buildFilename('RTC_Branches_Comparison', opts.activeBranch));
}

export function exportExecutiveCoursesSheet(opts: ExecutiveExportOptions): void {
  const wb = new StyledWorkbook();
  appendCoursesSheet(wb, opts);
  downloadStyledXlsx(wb, buildFilename('RTC_Courses_Report', opts.activeBranch));
}

export function exportExecutiveQuranSheet(opts: ExecutiveExportOptions): void {
  const wb = new StyledWorkbook();
  appendQuranSheet(wb, opts);
  downloadStyledXlsx(wb, buildFilename('RTC_Quran_Circles_Report', opts.activeBranch));
}

export function exportExecutiveCaravansSheet(opts: ExecutiveExportOptions): void {
  const wb = new StyledWorkbook();
  appendCaravansSheet(wb, opts);
  downloadStyledXlsx(wb, buildFilename('RTC_Caravans_Report', opts.activeBranch));
}

export function exportExecutiveEventsSheet(opts: ExecutiveExportOptions): void {
  const wb = new StyledWorkbook();
  appendEventsSheet(wb, opts);
  downloadStyledXlsx(wb, buildFilename('RTC_Events_Report', opts.activeBranch));
}

export function exportExecutiveVolunteersSheet(opts: ExecutiveExportOptions): void {
  const wb = new StyledWorkbook();
  appendVolunteersSheet(wb, opts);
  downloadStyledXlsx(wb, buildFilename('RTC_Volunteers_Levels', opts.activeBranch));
}
