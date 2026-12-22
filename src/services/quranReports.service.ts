import { supabase } from '@/integrations/supabase/client';

export type QuranCircleHealthStatus = 'active' | 'no_beneficiaries' | 'no_sessions' | 'inactive';
export type QuranPeriodFilter = 'this_year' | 'all_time' | 'this_month' | 'last_3_months' | 'custom_month';

export interface QuranRawCircle {
  id: string;
  name: string;
  description: string | null;
  branch_id: string | null;
  teacher_id: string | null;
  target_group: string | null;
  beneficiary_gender: string | null;
  is_active: boolean | null;
  date: string;
  created_at: string;
}

export interface QuranRawTeacher {
  id: string;
  name: string;
  phone: string;
  specialization: string | null;
  target_gender: string | null;
  teaching_mode: string | null;
}

export interface QuranRawEnrollment {
  id: string;
  circle_id: string;
  beneficiary_id: string;
  status: string | null;
  enrollment_date: string | null;
}

export interface QuranRawSession {
  id: string;
  circle_id: string;
  session_date: string;
  notes: string | null;
}

export interface QuranRawAttendance {
  circle_id: string;
  session_id: string;
  beneficiary_id: string;
  attendance_type: string | null;
}

export interface QuranRawOrganizer {
  circle_id: string;
  name: string;
  volunteer_id: string | null;
}

export interface QuranRawMarketer {
  circle_id: string;
  volunteer_id: string;
}

export interface QuranReportsRawDataset {
  circles: QuranRawCircle[];
  teachers: QuranRawTeacher[];
  enrollments: QuranRawEnrollment[];
  sessions: QuranRawSession[];
  attendances: QuranRawAttendance[];
  organizers: QuranRawOrganizer[];
  marketers: QuranRawMarketer[];
}

export interface QuranCircleReportItem {
  id: string;
  name: string;
  description: string;
  branchId: string | null;
  teacherId: string | null;
  teacherName: string;
  teachingMode: string;
  targetGroup: 'adults' | 'children' | 'other';
  gender: 'male' | 'female' | 'other';
  isActive: boolean;
  createdAt: string;
  totalEnrolled: number;
  activeEnrolled: number;
  inactiveEnrolled: number;
  sessionsInPeriod: number;
  totalSessionsAllTime: number;
  firstSessionDate: string | null;
  lastSessionDate: string | null;
  beneficiarySessionsTotal: number;
  activeBeneficiarySessions: number;
  actualAttendances: number;
  memorizationCount: number;
  revisionCount: number;
  attendanceRate: number;
  organizersCount: number;
  organizersNames: string[];
  marketersCount: number;
  healthStatus: QuranCircleHealthStatus;
}

export interface QuranReportsKPIs {
  totalCircles: number;
  activeCircles: number;
  inactiveCircles: number;
  circlesWithBeneficiaries: number;
  circlesWithoutBeneficiaries: number;
  circlesWithSessions: number;
  circlesWithoutSessions: number;
  circlesWithoutOrganizers: number;
  circlesWithoutMarketers: number;
  totalEnrolled: number;
  activeEnrolled: number;
  inactiveEnrolled: number;
  avgBeneficiariesPerCircle: number;
  totalSessions: number;
  avgSessionsPerCircle: number;
  totalBeneficiarySessions: number;
  activeBeneficiarySessions: number;
  totalActualAttendances: number;
  memorizationAttendances: number;
  revisionAttendances: number;
  overallAttendanceRate: number;
  teachersCount: number;
}

export interface QuranTeacherSummary {
  teacherKey: string;
  teacherName: string;
  circlesCount: number;
  activeCirclesCount: number;
  totalEnrolled: number;
  activeEnrolled: number;
  totalSessions: number;
  beneficiarySessionsTotal: number;
  actualAttendances: number;
  attendanceRate: number;
}

export interface QuranSegmentSummary {
  segmentKey: string;
  targetGroup: 'adults' | 'children' | 'other';
  gender: 'male' | 'female' | 'other';
  circlesCount: number;
  totalEnrolled: number;
  activeEnrolled: number;
  totalSessions: number;
  beneficiarySessionsTotal: number;
  actualAttendances: number;
}

export interface QuranMonthlySummary {
  monthKey: string;
  sessionsCount: number;
  activeCirclesCount: number;
  actualAttendances: number;
  beneficiarySessionsTotal: number;
}

export function isDateInPeriod(
  dateStr: string | null | undefined,
  period: QuranPeriodFilter,
  customMonth?: string,
  now: Date = new Date(),
): boolean {
  if (period === 'all_time') return true;
  if (!dateStr) return false;
  const iso = dateStr.slice(0, 10);
  const currentYear = String(now.getFullYear());
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const threeMonthsAgoDate = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  const threeMonthsAgo = `${threeMonthsAgoDate.getFullYear()}-${String(threeMonthsAgoDate.getMonth() + 1).padStart(2, '0')}-01`;

  if (period === 'this_year') return iso.startsWith(currentYear);
  if (period === 'this_month') return iso.startsWith(currentMonth);
  if (period === 'last_3_months') return iso >= threeMonthsAgo;
  if (period === 'custom_month') return customMonth ? iso.startsWith(customMonth) : true;
  return true;
}

export function classifyQuranCircleHealth(params: {
  isActive: boolean;
  totalEnrolled: number;
  sessionsInPeriod: number;
}): QuranCircleHealthStatus {
  if (!params.isActive) return 'inactive';
  if (params.totalEnrolled === 0) return 'no_beneficiaries';
  if (params.sessionsInPeriod === 0) return 'no_sessions';
  return 'active';
}

export function buildQuranCircleReportItems(
  dataset: QuranReportsRawDataset,
  period: QuranPeriodFilter,
  customMonth?: string,
  now: Date = new Date(),
): { items: QuranCircleReportItem[]; monthly: QuranMonthlySummary[] } {
  const teacherMap = new Map(dataset.teachers.map((t) => [t.id, t]));

  // Group enrollments by circle
  const enrollStats = new Map<string, { total: number; active: number; inactive: number }>();
  for (const e of dataset.enrollments) {
    const st = enrollStats.get(e.circle_id) ?? { total: 0, active: 0, inactive: 0 };
    st.total += 1;
    if ((e.status ?? 'active') === 'active') st.active += 1;
    else st.inactive += 1;
    enrollStats.set(e.circle_id, st);
  }

  // Group organizers & marketers by circle
  const orgMap = new Map<string, string[]>();
  for (const o of dataset.organizers) {
    const list = orgMap.get(o.circle_id) ?? [];
    if (o.name?.trim()) list.push(o.name.trim());
    orgMap.set(o.circle_id, list);
  }

  const marketerCountMap = new Map<string, number>();
  for (const m of dataset.marketers) {
    marketerCountMap.set(m.circle_id, (marketerCountMap.get(m.circle_id) ?? 0) + 1);
  }

  // Track sessions all-time & within selected period
  const allTimeSessionCounts = new Map<string, number>();
  const periodSessionIds = new Set<string>();
  const sessionDateById = new Map<string, string>();
  const sessionCircleById = new Map<string, string>();
  const periodSessionsByCircle = new Map<
    string,
    { count: number; firstDate: string | null; lastDate: string | null }
  >();

  // Monthly accumulator (only sessions in selected period)
  const monthlyMap = new Map<
    string,
    { sessionsCount: number; circleIds: Set<string>; actualAttendances: number; beneficiarySessionsTotal: number }
  >();

  for (const s of dataset.sessions) {
    allTimeSessionCounts.set(s.circle_id, (allTimeSessionCounts.get(s.circle_id) ?? 0) + 1);
    sessionDateById.set(s.id, s.session_date);
    sessionCircleById.set(s.id, s.circle_id);

    if (isDateInPeriod(s.session_date, period, customMonth, now)) {
      periodSessionIds.add(s.id);
      const st = periodSessionsByCircle.get(s.circle_id) ?? {
        count: 0,
        firstDate: null,
        lastDate: null,
      };
      st.count += 1;
      const iso = s.session_date.slice(0, 10);
      if (!st.firstDate || iso < st.firstDate) st.firstDate = iso;
      if (!st.lastDate || iso > st.lastDate) st.lastDate = iso;
      periodSessionsByCircle.set(s.circle_id, st);

      const mKey = iso.slice(0, 7);
      const mEntry = monthlyMap.get(mKey) ?? {
        sessionsCount: 0,
        circleIds: new Set<string>(),
        actualAttendances: 0,
        beneficiarySessionsTotal: 0,
      };
      mEntry.sessionsCount += 1;
      mEntry.circleIds.add(s.circle_id);
      mEntry.beneficiarySessionsTotal += enrollStats.get(s.circle_id)?.total ?? 0;
      monthlyMap.set(mKey, mEntry);
    }
  }

  // Group attendances belonging to sessions inside selected period
  const attByCircle = new Map<string, { total: number; memorization: number; revision: number }>();
  for (const a of dataset.attendances) {
    if (!periodSessionIds.has(a.session_id)) continue;
    const cid = a.circle_id || sessionCircleById.get(a.session_id);
    if (!cid) continue;
    const st = attByCircle.get(cid) ?? { total: 0, memorization: 0, revision: 0 };
    st.total += 1;
    if (a.attendance_type === 'revision') st.revision += 1;
    else st.memorization += 1;
    attByCircle.set(cid, st);

    const sDate = sessionDateById.get(a.session_id);
    if (sDate) {
      const mEntry = monthlyMap.get(sDate.slice(0, 7));
      if (mEntry) mEntry.actualAttendances += 1;
    }
  }

  const normalizeTarget = (val: string | null): 'adults' | 'children' | 'other' => {
    if (val === 'adults' || val === 'children') return val;
    return 'other';
  };

  const normalizeGender = (val: string | null): 'male' | 'female' | 'other' => {
    if (val === 'male' || val === 'female') return val;
    return 'other';
  };

  const items: QuranCircleReportItem[] = dataset.circles.map((c) => {
    const teacher = c.teacher_id ? teacherMap.get(c.teacher_id) : undefined;
    const es = enrollStats.get(c.id) ?? { total: 0, active: 0, inactive: 0 };
    const ps = periodSessionsByCircle.get(c.id) ?? { count: 0, firstDate: null, lastDate: null };
    const att = attByCircle.get(c.id) ?? { total: 0, memorization: 0, revision: 0 };
    const orgs = orgMap.get(c.id) ?? [];
    const isActive = c.is_active !== false;

    const beneficiarySessionsTotal = es.total * ps.count;
    const activeBeneficiarySessions = es.active * ps.count;
    const denom = activeBeneficiarySessions > 0 ? activeBeneficiarySessions : beneficiarySessionsTotal;
    const attendanceRate = denom > 0 ? Math.min(100, Math.round((att.total / denom) * 100)) : 0;

    return {
      id: c.id,
      name: c.name || c.description || 'حلقة بدون اسم',
      description: c.description || '',
      branchId: c.branch_id,
      teacherId: c.teacher_id,
      teacherName: teacher?.name || '',
      teachingMode: teacher?.teaching_mode || '',
      targetGroup: normalizeTarget(c.target_group),
      gender: normalizeGender(c.beneficiary_gender),
      isActive,
      createdAt: c.created_at,
      totalEnrolled: es.total,
      activeEnrolled: es.active,
      inactiveEnrolled: es.inactive,
      sessionsInPeriod: ps.count,
      totalSessionsAllTime: allTimeSessionCounts.get(c.id) ?? 0,
      firstSessionDate: ps.firstDate,
      lastSessionDate: ps.lastDate,
      beneficiarySessionsTotal,
      activeBeneficiarySessions,
      actualAttendances: att.total,
      memorizationCount: att.memorization,
      revisionCount: att.revision,
      attendanceRate,
      organizersCount: orgs.length,
      organizersNames: orgs,
      marketersCount: marketerCountMap.get(c.id) ?? 0,
      healthStatus: classifyQuranCircleHealth({
        isActive,
        totalEnrolled: es.total,
        sessionsInPeriod: ps.count,
      }),
    };
  });

  // Sort: circles with beneficiaries first, then by beneficiarySessionsTotal descending
  items.sort((a, b) => {
    const aHas = a.totalEnrolled > 0 ? 0 : 1;
    const bHas = b.totalEnrolled > 0 ? 0 : 1;
    if (aHas !== bHas) return aHas - bHas;
    return b.beneficiarySessionsTotal - a.beneficiarySessionsTotal || b.totalEnrolled - a.totalEnrolled;
  });

  const monthly: QuranMonthlySummary[] = Array.from(monthlyMap.entries())
    .map(([monthKey, v]) => ({
      monthKey,
      sessionsCount: v.sessionsCount,
      activeCirclesCount: v.circleIds.size,
      actualAttendances: v.actualAttendances,
      beneficiarySessionsTotal: v.beneficiarySessionsTotal,
    }))
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey));

  return { items, monthly };
}

export function buildQuranReportsKPIs(items: QuranCircleReportItem[]): QuranReportsKPIs {
  let activeCircles = 0;
  let inactiveCircles = 0;
  let circlesWithBeneficiaries = 0;
  let circlesWithoutBeneficiaries = 0;
  let circlesWithSessions = 0;
  let circlesWithoutSessions = 0;
  let circlesWithoutOrganizers = 0;
  let circlesWithoutMarketers = 0;
  let totalEnrolled = 0;
  let activeEnrolled = 0;
  let inactiveEnrolled = 0;
  let totalSessions = 0;
  let totalBeneficiarySessions = 0;
  let activeBeneficiarySessions = 0;
  let totalActualAttendances = 0;
  let memorizationAttendances = 0;
  let revisionAttendances = 0;
  const teacherIds = new Set<string>();

  for (const c of items) {
    if (c.isActive) activeCircles += 1;
    else inactiveCircles += 1;

    if (c.totalEnrolled > 0) circlesWithBeneficiaries += 1;
    else circlesWithoutBeneficiaries += 1;

    if (c.sessionsInPeriod > 0) circlesWithSessions += 1;
    else circlesWithoutSessions += 1;

    if (c.organizersCount === 0) circlesWithoutOrganizers += 1;
    if (c.marketersCount === 0) circlesWithoutMarketers += 1;

    totalEnrolled += c.totalEnrolled;
    activeEnrolled += c.activeEnrolled;
    inactiveEnrolled += c.inactiveEnrolled;
    totalSessions += c.sessionsInPeriod;
    totalBeneficiarySessions += c.beneficiarySessionsTotal;
    activeBeneficiarySessions += c.activeBeneficiarySessions;
    totalActualAttendances += c.actualAttendances;
    memorizationAttendances += c.memorizationCount;
    revisionAttendances += c.revisionCount;

    if (c.teacherId) teacherIds.add(c.teacherId);
    else if (c.teacherName) teacherIds.add(c.teacherName);
  }

  const denom = activeBeneficiarySessions > 0 ? activeBeneficiarySessions : totalBeneficiarySessions;
  const overallAttendanceRate = denom > 0 ? Math.min(100, Math.round((totalActualAttendances / denom) * 100)) : 0;

  return {
    totalCircles: items.length,
    activeCircles,
    inactiveCircles,
    circlesWithBeneficiaries,
    circlesWithoutBeneficiaries,
    circlesWithSessions,
    circlesWithoutSessions,
    circlesWithoutOrganizers,
    circlesWithoutMarketers,
    totalEnrolled,
    activeEnrolled,
    inactiveEnrolled,
    avgBeneficiariesPerCircle:
      circlesWithBeneficiaries > 0 ? Math.round((totalEnrolled / circlesWithBeneficiaries) * 10) / 10 : 0,
    totalSessions,
    avgSessionsPerCircle:
      circlesWithSessions > 0 ? Math.round((totalSessions / circlesWithSessions) * 10) / 10 : 0,
    totalBeneficiarySessions,
    activeBeneficiarySessions,
    totalActualAttendances,
    memorizationAttendances,
    revisionAttendances,
    overallAttendanceRate,
    teachersCount: teacherIds.size,
  };
}

export function groupQuranByTeacher(items: QuranCircleReportItem[]): QuranTeacherSummary[] {
  const map = new Map<string, QuranTeacherSummary>();
  for (const c of items) {
    const name = (c.teacherName || '').trim() || 'غير محدد';
    const key = c.teacherId || name.toLowerCase();
    const existing = map.get(key) ?? {
      teacherKey: key,
      teacherName: name,
      circlesCount: 0,
      activeCirclesCount: 0,
      totalEnrolled: 0,
      activeEnrolled: 0,
      totalSessions: 0,
      beneficiarySessionsTotal: 0,
      actualAttendances: 0,
      attendanceRate: 0,
    };
    existing.circlesCount += 1;
    if (c.healthStatus === 'active') existing.activeCirclesCount += 1;
    existing.totalEnrolled += c.totalEnrolled;
    existing.activeEnrolled += c.activeEnrolled;
    existing.totalSessions += c.sessionsInPeriod;
    existing.beneficiarySessionsTotal += c.beneficiarySessionsTotal;
    existing.actualAttendances += c.actualAttendances;
    map.set(key, existing);
  }

  return Array.from(map.values())
    .map((t) => {
      const denom = t.beneficiarySessionsTotal;
      return {
        ...t,
        attendanceRate: denom > 0 ? Math.min(100, Math.round((t.actualAttendances / denom) * 100)) : 0,
      };
    })
    .sort((a, b) => b.beneficiarySessionsTotal - a.beneficiarySessionsTotal || b.totalEnrolled - a.totalEnrolled);
}

export function groupQuranBySegment(items: QuranCircleReportItem[]): QuranSegmentSummary[] {
  const map = new Map<string, QuranSegmentSummary>();
  for (const c of items) {
    const key = `${c.targetGroup}__${c.gender}`;
    const existing = map.get(key) ?? {
      segmentKey: key,
      targetGroup: c.targetGroup,
      gender: c.gender,
      circlesCount: 0,
      totalEnrolled: 0,
      activeEnrolled: 0,
      totalSessions: 0,
      beneficiarySessionsTotal: 0,
      actualAttendances: 0,
    };
    existing.circlesCount += 1;
    existing.totalEnrolled += c.totalEnrolled;
    existing.activeEnrolled += c.activeEnrolled;
    existing.totalSessions += c.sessionsInPeriod;
    existing.beneficiarySessionsTotal += c.beneficiarySessionsTotal;
    existing.actualAttendances += c.actualAttendances;
    map.set(key, existing);
  }
  return Array.from(map.values()).sort(
    (a, b) => b.beneficiarySessionsTotal - a.beneficiarySessionsTotal || b.totalEnrolled - a.totalEnrolled,
  );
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

export async function fetchQuranReportsRawData(branchId?: string | null): Promise<QuranReportsRawDataset> {
  let circlesQuery = supabase
    .from('quran_circles')
    .select('id, name, description, branch_id, teacher_id, target_group, beneficiary_gender, is_active, date, created_at')
    .order('created_at', { ascending: false });

  let teachersQuery = supabase
    .from('quran_teachers')
    .select('id, name, phone, specialization, target_gender, teaching_mode')
    .order('name');

  if (branchId) {
    circlesQuery = circlesQuery.eq('branch_id', branchId);
    teachersQuery = teachersQuery.eq('branch_id', branchId);
  }

  const [circlesRes, teachersRes] = await Promise.all([circlesQuery, teachersQuery]);
  if (circlesRes.error) throw circlesRes.error;
  if (teachersRes.error) throw teachersRes.error;

  const circles = (circlesRes.data ?? []) as QuranRawCircle[];
  const teachers = (teachersRes.data ?? []) as QuranRawTeacher[];

  if (circles.length === 0) {
    return {
      circles: [],
      teachers,
      enrollments: [],
      sessions: [],
      attendances: [],
      organizers: [],
      marketers: [],
    };
  }

  const circleIds = circles.map((c) => c.id);

  const [enrollments, sessions, attendances, organizers, marketers] = await Promise.all([
    fetchAllInChunks<QuranRawEnrollment>(circleIds, 100, (chunk, from, to) =>
      supabase
        .from('quran_enrollments')
        .select('id, circle_id, beneficiary_id, status, enrollment_date')
        .in('circle_id', chunk)
        .range(from, to),
    ),
    fetchAllInChunks<QuranRawSession>(circleIds, 100, (chunk, from, to) =>
      supabase
        .from('quran_circle_sessions')
        .select('id, circle_id, session_date, notes')
        .in('circle_id', chunk)
        .range(from, to),
    ),
    fetchAllInChunks<QuranRawAttendance>(circleIds, 50, (chunk, from, to) =>
      supabase
        .from('quran_circle_beneficiaries')
        .select('circle_id, session_id, beneficiary_id, attendance_type')
        .in('circle_id', chunk)
        .range(from, to),
    ),
    fetchAllInChunks<QuranRawOrganizer>(circleIds, 100, (chunk, from, to) =>
      supabase
        .from('quran_circle_organizers')
        .select('circle_id, name, volunteer_id')
        .in('circle_id', chunk)
        .range(from, to),
    ),
    fetchAllInChunks<QuranRawMarketer>(circleIds, 100, (chunk, from, to) =>
      supabase
        .from('quran_circle_marketers')
        .select('circle_id, volunteer_id')
        .in('circle_id', chunk)
        .range(from, to),
    ),
  ]);

  return {
    circles,
    teachers,
    enrollments,
    sessions,
    attendances,
    organizers,
    marketers,
  };
}
