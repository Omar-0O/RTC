import { supabase } from '@/integrations/supabase/client';
import { getLocalIsoDate } from '@/utils/caravanSchedule';

export type CourseCompletionStatus = 'completed' | 'in_progress' | 'stopped' | 'not_started';

export interface CourseReportItem {
  id: string;
  name: string;
  branchId: string | null;
  committeeId: string | null;
  committeeName: string;
  committeeNameAr: string;
  trainerName: string;
  trainerPhone: string | null;
  room: string;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  totalLectures: number;
  recordedLectures: number;
  completedLectures: number;
  scheduledLectures: number;
  cancelledLectures: number;
  overdueLectures: number;
  completionRate: number;
  attendanceRate: number;
  cancellationRate: number;
  status: CourseCompletionStatus;
  registeredCount: number;
  hasBeneficiaries: boolean;
  beneficiaryLecturesTotal: number;
  beneficiaryLecturesCompleted: number;
  presentCount: number;
  certificateEligibleCount: number;
  hasCertificates: boolean;
  certificateStatus: string | null;
  hasInterview: boolean;
  organizersCount: number;
  organizersNames: string[];
  adsTotal: number;
  adsCompleted: number;
}

export interface CommitteeCourseSummary {
  committeeKey: string;
  committeeName: string;
  committeeNameAr: string;
  coursesCount: number;
  completedCourses: number;
  incompleteCourses: number;
  withoutBeneficiaries: number;
  registeredTotal: number;
  beneficiaryLecturesTotal: number;
  completedLectures: number;
  totalLectures: number;
  completionRate: number;
}

export interface TrainerCourseSummary {
  trainerName: string;
  coursesCount: number;
  completedCourses: number;
  completedLectures: number;
  totalLectures: number;
  registeredTotal: number;
  beneficiaryLecturesTotal: number;
}

export interface RoomCourseSummary {
  room: string;
  coursesCount: number;
  totalLectures: number;
  completedLectures: number;
  registeredTotal: number;
}

export interface MonthlyCourseSummary {
  monthKey: string; // YYYY-MM
  coursesCount: number;
  registeredTotal: number;
  beneficiaryLecturesTotal: number;
}

export interface CourseReportsKPIs {
  totalCourses: number;
  completedCourses: number;
  inProgressCourses: number;
  stoppedCourses: number;
  notStartedCourses: number;
  incompleteCourses: number;
  coursesWithBeneficiaries: number;
  coursesWithoutBeneficiaries: number;
  totalRegistered: number;
  totalBeneficiaryLectures: number;
  totalBeneficiaryLecturesCompleted: number;
  totalLectures: number;
  completedLectures: number;
  scheduledLectures: number;
  cancelledLectures: number;
  overdueLectures: number;
  lectureCompletionRate: number;
  lectureCancellationRate: number;
  totalPresentAttendance: number;
  beneficiaryAttendanceRate: number;
  coursesWithCertificates: number;
  totalCertificateEligible: number;
  coursesWithoutOrganizers: number;
  coursesWithOverdueLectures: number;
}

interface RawCourse {
  id: string;
  name: string;
  branch_id: string | null;
  committee_id: string | null;
  trainer_name: string | null;
  trainer_phone: string | null;
  room: string | null;
  total_lectures: number | null;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  has_certificates: boolean | null;
  certificate_status: string | null;
  has_interview: boolean | null;
}

interface RawCommittee {
  id: string;
  name: string;
  name_ar: string;
}

interface RawLecture {
  id: string;
  course_id: string;
  date: string | null;
  status: string | null;
}

interface RawBeneficiary {
  id: string;
  course_id: string;
  certificate_eligible: boolean | null;
}

interface RawAttendance {
  lecture_id: string;
  status: string | null;
}

interface RawOrganizer {
  course_id: string;
  name: string | null;
}

interface RawAd {
  course_id: string;
  poster_done: boolean | null;
  content_done: boolean | null;
}

export function classifyCourseCompletion(params: {
  totalLectures: number;
  completedLectures: number;
  scheduledLectures: number;
  cancelledLectures: number;
  overdueLectures?: number;
  endDate?: string | null;
  todayIso?: string;
}): { status: CourseCompletionStatus; completionRate: number } {
  const effectiveTotal = Math.max(
    params.totalLectures,
    params.completedLectures + params.scheduledLectures + params.cancelledLectures,
  );
  const activeTarget = Math.max(effectiveTotal - params.cancelledLectures, 0);
  const overdue = params.overdueLectures ?? 0;
  const todayIso = params.todayIso ?? getLocalIsoDate();

  if (effectiveTotal === 0) {
    return { status: 'not_started', completionRate: 0 };
  }

  if (
    params.completedLectures > 0 &&
    (params.completedLectures >= activeTarget || (params.scheduledLectures === 0 && activeTarget > 0))
  ) {
    return { status: 'completed', completionRate: 100 };
  }

  const denom = activeTarget > 0 ? activeTarget : effectiveTotal;
  const rate =
    params.completedLectures > 0 ? Math.min(99, Math.round((params.completedLectures / denom) * 100)) : 0;

  const allLecturesCancelled = params.cancelledLectures > 0 && activeTarget === 0;
  const passedEndDate = Boolean(params.endDate && params.endDate.slice(0, 10) < todayIso);
  const stalledWithOnlyOverdue = overdue > 0 && params.scheduledLectures <= overdue;

  if (allLecturesCancelled || passedEndDate || stalledWithOnlyOverdue) {
    return { status: 'stopped', completionRate: rate };
  }

  if (params.completedLectures > 0) {
    return { status: 'in_progress', completionRate: rate };
  }

  return { status: 'not_started', completionRate: 0 };
}

export function buildCourseReportsKPIs(items: CourseReportItem[]): CourseReportsKPIs {
  let completedCourses = 0;
  let inProgressCourses = 0;
  let stoppedCourses = 0;
  let notStartedCourses = 0;
  let coursesWithBeneficiaries = 0;
  let coursesWithoutBeneficiaries = 0;
  let totalRegistered = 0;
  let totalBeneficiaryLectures = 0;
  let totalBeneficiaryLecturesCompleted = 0;
  let totalLectures = 0;
  let completedLectures = 0;
  let scheduledLectures = 0;
  let cancelledLectures = 0;
  let overdueLectures = 0;
  let totalPresentAttendance = 0;
  let coursesWithCertificates = 0;
  let totalCertificateEligible = 0;
  let coursesWithoutOrganizers = 0;
  let coursesWithOverdueLectures = 0;

  for (const c of items) {
    if (c.status === 'completed') completedCourses++;
    else if (c.status === 'in_progress') inProgressCourses++;
    else if (c.status === 'stopped') stoppedCourses++;
    else notStartedCourses++;

    if (c.hasBeneficiaries) coursesWithBeneficiaries++;
    else coursesWithoutBeneficiaries++;

    totalRegistered += c.registeredCount;
    totalBeneficiaryLectures += c.beneficiaryLecturesTotal;
    totalBeneficiaryLecturesCompleted += c.beneficiaryLecturesCompleted;
    totalLectures += c.totalLectures;
    completedLectures += c.completedLectures;
    scheduledLectures += c.scheduledLectures;
    cancelledLectures += c.cancelledLectures;
    overdueLectures += c.overdueLectures;
    totalPresentAttendance += c.presentCount;

    if (c.hasCertificates) coursesWithCertificates++;
    totalCertificateEligible += c.certificateEligibleCount;
    if (c.organizersCount === 0) coursesWithoutOrganizers++;
    if (c.overdueLectures > 0) coursesWithOverdueLectures++;
  }

  const activeLectures = Math.max(totalLectures - cancelledLectures, 0);
  const lectureCompletionRate =
    activeLectures > 0 ? Math.min(100, Math.round((completedLectures / activeLectures) * 100)) : 0;
  const lectureCancellationRate =
    totalLectures > 0 ? Math.min(100, Math.round((cancelledLectures / totalLectures) * 100)) : 0;
  const beneficiaryAttendanceRate =
    totalBeneficiaryLecturesCompleted > 0
      ? Math.min(100, Math.round((totalPresentAttendance / totalBeneficiaryLecturesCompleted) * 100))
      : 0;

  return {
    totalCourses: items.length,
    completedCourses,
    inProgressCourses,
    stoppedCourses,
    notStartedCourses,
    incompleteCourses: inProgressCourses + stoppedCourses + notStartedCourses,
    coursesWithBeneficiaries,
    coursesWithoutBeneficiaries,
    totalRegistered,
    totalBeneficiaryLectures,
    totalBeneficiaryLecturesCompleted,
    totalLectures,
    completedLectures,
    scheduledLectures,
    cancelledLectures,
    overdueLectures,
    lectureCompletionRate,
    lectureCancellationRate,
    totalPresentAttendance,
    beneficiaryAttendanceRate,
    coursesWithCertificates,
    totalCertificateEligible,
    coursesWithoutOrganizers,
    coursesWithOverdueLectures,
  };
}

export function groupByCommittee(items: CourseReportItem[]): CommitteeCourseSummary[] {
  const map = new Map<string, CommitteeCourseSummary>();
  for (const c of items) {
    const key = (c.committeeName || c.committeeNameAr || 'unassigned').trim().toLowerCase();
    const existing = map.get(key) ?? {
      committeeKey: key,
      committeeName: c.committeeName || 'Unassigned',
      committeeNameAr: c.committeeNameAr || 'بدون لجنة',
      coursesCount: 0,
      completedCourses: 0,
      incompleteCourses: 0,
      withoutBeneficiaries: 0,
      registeredTotal: 0,
      beneficiaryLecturesTotal: 0,
      completedLectures: 0,
      totalLectures: 0,
      completionRate: 0,
    };

    existing.coursesCount++;
    if (c.status === 'completed') existing.completedCourses++;
    else existing.incompleteCourses++;
    if (!c.hasBeneficiaries) existing.withoutBeneficiaries++;
    existing.registeredTotal += c.registeredCount;
    existing.beneficiaryLecturesTotal += c.beneficiaryLecturesTotal;
    existing.completedLectures += c.completedLectures;
    existing.totalLectures += c.totalLectures;
    map.set(key, existing);
  }

  return Array.from(map.values())
    .map((row) => ({
      ...row,
      completionRate:
        row.totalLectures > 0 ? Math.min(100, Math.round((row.completedLectures / row.totalLectures) * 100)) : 0,
    }))
    .sort((a, b) => b.beneficiaryLecturesTotal - a.beneficiaryLecturesTotal || b.coursesCount - a.coursesCount);
}

export function groupByTrainer(items: CourseReportItem[]): TrainerCourseSummary[] {
  const map = new Map<string, TrainerCourseSummary>();
  for (const c of items) {
    const name = (c.trainerName || '').trim() || 'غير محدد';
    const key = name.toLowerCase();
    const existing = map.get(key) ?? {
      trainerName: name,
      coursesCount: 0,
      completedCourses: 0,
      completedLectures: 0,
      totalLectures: 0,
      registeredTotal: 0,
      beneficiaryLecturesTotal: 0,
    };
    existing.coursesCount++;
    if (c.status === 'completed') existing.completedCourses++;
    existing.completedLectures += c.completedLectures;
    existing.totalLectures += c.totalLectures;
    existing.registeredTotal += c.registeredCount;
    existing.beneficiaryLecturesTotal += c.beneficiaryLecturesTotal;
    map.set(key, existing);
  }
  return Array.from(map.values()).sort(
    (a, b) => b.beneficiaryLecturesTotal - a.beneficiaryLecturesTotal || b.coursesCount - a.coursesCount,
  );
}

export function groupByRoom(items: CourseReportItem[]): RoomCourseSummary[] {
  const map = new Map<string, RoomCourseSummary>();
  for (const c of items) {
    const room = (c.room || '').trim() || 'غير محدد';
    const key = room.toLowerCase();
    const existing = map.get(key) ?? {
      room,
      coursesCount: 0,
      totalLectures: 0,
      completedLectures: 0,
      registeredTotal: 0,
    };
    existing.coursesCount++;
    existing.totalLectures += c.totalLectures;
    existing.completedLectures += c.completedLectures;
    existing.registeredTotal += c.registeredCount;
    map.set(key, existing);
  }
  return Array.from(map.values()).sort((a, b) => b.coursesCount - a.coursesCount);
}

export function groupByMonth(items: CourseReportItem[]): MonthlyCourseSummary[] {
  const map = new Map<string, MonthlyCourseSummary>();
  for (const c of items) {
    const dateStr = c.startDate || c.createdAt;
    const monthKey = dateStr ? dateStr.slice(0, 7) : 'unknown';
    const existing = map.get(monthKey) ?? {
      monthKey,
      coursesCount: 0,
      registeredTotal: 0,
      beneficiaryLecturesTotal: 0,
    };
    existing.coursesCount++;
    existing.registeredTotal += c.registeredCount;
    existing.beneficiaryLecturesTotal += c.beneficiaryLecturesTotal;
    map.set(monthKey, existing);
  }
  return Array.from(map.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
}

async function fetchAllInChunks<T>(
  ids: string[],
  chunkSize: number,
  fetchPage: (chunk: string[], from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const PAGE_SIZE = 1000;
  const all: T[] = [];
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize);
    let from = 0;
    while (true) {
      const { data, error } = await fetchPage(chunk, from, from + PAGE_SIZE - 1);
      if (error) throw error;
      const rows = data ?? [];
      all.push(...rows);
      if (rows.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }
  }
  return all;
}

export async function fetchCourseReportsData(
  branchId?: string | null,
  committeeId?: string | null,
): Promise<{
  courses: CourseReportItem[];
  committees: RawCommittee[];
}> {
  let coursesQuery = supabase
    .from('courses')
    .select(
      'id, name, branch_id, committee_id, trainer_name, trainer_phone, room, total_lectures, start_date, end_date, created_at, has_certificates, certificate_status, has_interview',
    )
    .order('start_date', { ascending: false, nullsFirst: false });

  let committeesQuery = supabase.from('committees').select('id, name, name_ar').order('name');

  if (branchId) {
    coursesQuery = coursesQuery.eq('branch_id', branchId);
    committeesQuery = committeesQuery.eq('branch_id', branchId);
  }

  if (committeeId) {
    coursesQuery = coursesQuery.eq('committee_id', committeeId);
    committeesQuery = committeesQuery.eq('id', committeeId);
  }

  const [coursesRes, committeesRes] = await Promise.all([coursesQuery, committeesQuery]);
  if (coursesRes.error) throw coursesRes.error;
  if (committeesRes.error) throw committeesRes.error;

  const rawCourses = (coursesRes.data ?? []) as RawCourse[];
  const committees = (committeesRes.data ?? []) as RawCommittee[];
  const committeeMap = new Map(committees.map((c) => [c.id, c]));

  if (rawCourses.length === 0) {
    return { courses: [], committees };
  }

  const courseIds = rawCourses.map((c) => c.id);

  const [lectures, beneficiaries, organizers, ads] = await Promise.all([
    fetchAllInChunks<RawLecture>(courseIds, 150, (chunk, from, to) =>
      supabase
        .from('course_lectures')
        .select('id, course_id, date, status')
        .in('course_id', chunk)
        .range(from, to),
    ),
    fetchAllInChunks<RawBeneficiary>(courseIds, 150, (chunk, from, to) =>
      supabase
        .from('course_beneficiaries')
        .select('id, course_id, certificate_eligible')
        .in('course_id', chunk)
        .range(from, to),
    ),
    fetchAllInChunks<RawOrganizer>(courseIds, 150, (chunk, from, to) =>
      supabase
        .from('course_organizers')
        .select('course_id, name')
        .in('course_id', chunk)
        .range(from, to),
    ),
    fetchAllInChunks<RawAd>(courseIds, 150, (chunk, from, to) =>
      supabase
        .from('course_ads')
        .select('course_id, poster_done, content_done')
        .in('course_id', chunk)
        .range(from, to),
    ),
  ]);

  const lectureIds = lectures.map((l) => l.id);
  const lectureToCourse = new Map(lectures.map((l) => [l.id, l.course_id]));

  const presentByCourse = new Map<string, number>();
  if (lectureIds.length > 0) {
    const attendanceRows = await fetchAllInChunks<RawAttendance>(lectureIds, 150, (chunk, from, to) =>
      supabase
        .from('course_attendance')
        .select('lecture_id, status')
        .in('lecture_id', chunk)
        .eq('status', 'present')
        .range(from, to),
    );
    for (const row of attendanceRows) {
      const cId = lectureToCourse.get(row.lecture_id);
      if (cId) {
        presentByCourse.set(cId, (presentByCourse.get(cId) ?? 0) + 1);
      }
    }
  }

  const todayIso = getLocalIsoDate();

  const lectureStats = new Map<
    string,
    { recorded: number; completed: number; scheduled: number; cancelled: number; overdue: number }
  >();
  for (const l of lectures) {
    const st = lectureStats.get(l.course_id) ?? {
      recorded: 0,
      completed: 0,
      scheduled: 0,
      cancelled: 0,
      overdue: 0,
    };
    st.recorded++;
    if (l.status === 'completed') {
      st.completed++;
    } else if (l.status === 'cancelled') {
      st.cancelled++;
    } else {
      st.scheduled++;
      if (l.date && l.date < todayIso) {
        st.overdue++;
      }
    }
    lectureStats.set(l.course_id, st);
  }

  const benStats = new Map<string, { count: number; eligible: number }>();
  for (const b of beneficiaries) {
    const st = benStats.get(b.course_id) ?? { count: 0, eligible: 0 };
    st.count++;
    if (b.certificate_eligible) st.eligible++;
    benStats.set(b.course_id, st);
  }

  const orgMap = new Map<string, string[]>();
  for (const o of organizers) {
    const list = orgMap.get(o.course_id) ?? [];
    if (o.name?.trim()) list.push(o.name.trim());
    orgMap.set(o.course_id, list);
  }

  const adsMap = new Map<string, { total: number; done: number }>();
  for (const a of ads) {
    const st = adsMap.get(a.course_id) ?? { total: 0, done: 0 };
    st.total++;
    if (a.poster_done && a.content_done) st.done++;
    adsMap.set(a.course_id, st);
  }

  const items: CourseReportItem[] = rawCourses.map((c) => {
    const comm = c.committee_id ? committeeMap.get(c.committee_id) : undefined;
    const ls = lectureStats.get(c.id) ?? {
      recorded: 0,
      completed: 0,
      scheduled: 0,
      cancelled: 0,
      overdue: 0,
    };
    const bs = benStats.get(c.id) ?? { count: 0, eligible: 0 };
    const orgs = orgMap.get(c.id) ?? [];
    const ad = adsMap.get(c.id) ?? { total: 0, done: 0 };

    const totalLectures = Math.max(c.total_lectures ?? 0, ls.recorded);
    const { status, completionRate } = classifyCourseCompletion({
      totalLectures,
      completedLectures: ls.completed,
      scheduledLectures: ls.scheduled,
      cancelledLectures: ls.cancelled,
      overdueLectures: ls.overdue,
      endDate: c.end_date,
      todayIso,
    });
    const beneficiaryLecturesCompleted = bs.count * ls.completed;
    const presentCount = presentByCourse.get(c.id) ?? 0;
    const attendanceRate =
      beneficiaryLecturesCompleted > 0
        ? Math.min(100, Math.round((presentCount / beneficiaryLecturesCompleted) * 100))
        : 0;
    const cancellationRate =
      totalLectures > 0 ? Math.min(100, Math.round((ls.cancelled / totalLectures) * 100)) : 0;

    return {
      id: c.id,
      name: c.name,
      branchId: c.branch_id,
      committeeId: c.committee_id,
      committeeName: comm?.name ?? '',
      committeeNameAr: comm?.name_ar ?? '',
      trainerName: c.trainer_name ?? '',
      trainerPhone: c.trainer_phone,
      room: c.room ?? '',
      startDate: c.start_date,
      endDate: c.end_date,
      createdAt: c.created_at,
      totalLectures,
      recordedLectures: ls.recorded,
      completedLectures: ls.completed,
      scheduledLectures: ls.scheduled,
      cancelledLectures: ls.cancelled,
      overdueLectures: ls.overdue,
      completionRate,
      attendanceRate,
      cancellationRate,
      status,
      registeredCount: bs.count,
      hasBeneficiaries: bs.count > 0,
      beneficiaryLecturesTotal: bs.count * totalLectures,
      beneficiaryLecturesCompleted,
      presentCount,
      certificateEligibleCount: bs.eligible,
      hasCertificates: Boolean(c.has_certificates),
      certificateStatus: c.certificate_status,
      hasInterview: Boolean(c.has_interview),
      organizersCount: orgs.length,
      organizersNames: orgs,
      adsTotal: ad.total,
      adsCompleted: ad.done,
    };
  });

  return { courses: items, committees };
}
