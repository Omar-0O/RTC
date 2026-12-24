import { supabase } from '@/integrations/supabase/client';
import type { Branch } from '@/contexts/BranchContext';
import type { UserRole } from '@/types';
import { getPrimaryRole } from '@/utils/roles';
import {
  getCaravanLifecycleState,
  getLocalIsoDate,
  isCaravanUnrecorded,
  normalizeCaravanStatus,
  type CaravanLifecycleState,
  type CaravanStatus,
} from '@/utils/caravanSchedule';
import {
  buildCourseReportsKPIs,
  fetchCourseReportsData,
  type CourseReportItem,
  type CourseReportsKPIs,
} from './courseReports.service';
import {
  buildQuranCircleReportItems,
  buildQuranReportsKPIs,
  fetchQuranReportsRawData,
  isDateInPeriod,
  type QuranCircleReportItem,
  type QuranPeriodFilter,
  type QuranReportsKPIs,
  type QuranReportsRawDataset,
} from './quranReports.service';

export type ExecutivePeriodFilter = QuranPeriodFilter;

export interface ExecutiveCaravanItem {
  id: string;
  branchId: string | null;
  branchName: string;
  branchNameAr: string;
  name: string | null;
  type: string | null;
  location: string | null;
  date: string;
  status: CaravanStatus;
  lifecycle: CaravanLifecycleState;
  cancellationReason: string | null;
  volunteersCount: number;
  guestsCount: number;
  totalParticipants: number;
  targetMeals: number | null;
  actualMeals: number | null;
  totalBags: number | null;
}

export interface ExecutiveCaravansKPIs {
  totalCaravans: number;
  completedCaravans: number;
  upcomingCaravans: number;
  unrecordedCaravans: number;
  cancelledCaravans: number;
  foodCaravans: number;
  charityMarketCaravans: number;
  combinedCaravans: number;
  otherCaravans: number;
  totalParticipants: number;
  totalVolunteers: number;
  totalGuests: number;
  totalTargetMeals: number;
  totalActualMeals: number;
  totalBags: number;
}

export interface ExecutiveEventItem {
  id: string;
  branchId: string | null;
  branchName: string;
  branchNameAr: string;
  committeeId: string | null;
  committeeName: string;
  committeeNameAr: string;
  name: string;
  type: string;
  location: string;
  date: string;
  volunteersCount: number;
  guestsCount: number;
  beneficiariesCount: number;
  totalParticipants: number;
}

export interface ExecutiveEventsKPIs {
  totalEvents: number;
  totalParticipants: number;
  totalVolunteers: number;
  totalGuests: number;
  totalBeneficiaries: number;
}

export interface ExecutiveVolunteerItem {
  id: string;
  branchId: string | null;
  branchName: string;
  branchNameAr: string;
  committeeId: string | null;
  committeeName: string;
  committeeNameAr: string;
  fullName: string;
  fullNameAr: string;
  phone: string | null;
  level: 'responsible' | 'project_responsible';
  role: UserRole;
  isActive: boolean;
  isAshbal: boolean;
  joinDate: string | null;
}

export interface ExecutiveVolunteersKPIs {
  totalVolunteers: number;
  responsibleCount: number;
  projectResponsibleCount: number;
}

export interface BranchExecutiveSummary {
  branchId: string;
  branchName: string;
  branchNameAr: string;
  courses: CourseReportsKPIs;
  quran: QuranReportsKPIs;
  caravans: ExecutiveCaravansKPIs;
  events: ExecutiveEventsKPIs;
  volunteers: ExecutiveVolunteersKPIs;
}

export interface ExecutiveMonthlyTrendPoint {
  monthKey: string; // YYYY-MM
  coursesCount: number;
  courseBeneficiaries: number;
  completedLectures: number;
  cancelledLectures: number;
  quranSessions: number;
  quranAttendances: number;
  caravansCount: number;
  caravanParticipants: number;
  eventsCount: number;
  eventParticipants: number;
}

export interface BranchMonthlyTrendPoint {
  monthKey: string;
  byBranch: Record<
    string,
    {
      coursesCount: number;
      courseBeneficiaries: number;
      quranSessions: number;
      caravansCount: number;
      eventsCount: number;
    }
  >;
}

export interface ExecutiveRawDataset {
  branches: Branch[];
  committees: Array<{ id: string; name: string; name_ar: string; branch_id: string | null }>;
  courses: CourseReportItem[];
  quranRaw: QuranReportsRawDataset;
  caravans: Array<{
    id: string;
    branch_id: string | null;
    name: string | null;
    type: string | null;
    location: string | null;
    date: string;
    status: string | null;
    cancellation_reason: string | null;
    target_meals: number | null;
    actual_meals: number | null;
    total_bags: number | null;
  }>;
  caravanParticipants: Array<{ caravan_id: string | null; is_volunteer: boolean | null }>;
  events: Array<{
    id: string;
    branch_id: string | null;
    committee_id: string | null;
    name: string;
    type: string;
    location: string;
    date: string;
  }>;
  eventParticipants: Array<{ event_id: string | null; is_volunteer: boolean | null }>;
  eventBeneficiaries: Array<{ event_id: string | null }>;
  profiles: Array<{
    id: string;
    email: string | null;
    full_name: string | null;
    full_name_ar: string | null;
    phone: string | null;
    branch_id: string | null;
    committee_id: string | null;
    level: string | null;
    is_active: boolean | null;
    is_ashbal: boolean | null;
    join_date: string | null;
    created_at: string | null;
  }>;
  userRoles: Array<{ user_id: string; role: string }>;
}

export interface ExecutiveDashboardData {
  courses: CourseReportItem[];
  coursesKpis: CourseReportsKPIs;
  quranCircles: QuranCircleReportItem[];
  quranKpis: QuranReportsKPIs;
  caravans: ExecutiveCaravanItem[];
  caravansKpis: ExecutiveCaravansKPIs;
  events: ExecutiveEventItem[];
  eventsKpis: ExecutiveEventsKPIs;
  volunteers: ExecutiveVolunteerItem[];
  volunteersKpis: ExecutiveVolunteersKPIs;
  branchSummaries: BranchExecutiveSummary[];
  monthlyTrends: ExecutiveMonthlyTrendPoint[];
  branchMonthlyTrends: BranchMonthlyTrendPoint[];
}

const SYSTEM_EXCLUDED_EMAILS = new Set(['medaniparticipations@rtc.org', 'kiosk@rtc.internal']);
const SYSTEM_EXCLUDED_ROLES = new Set<string>(['admin', 'executive']);

export function normalizeVolunteerLevel(
  level: string | null | undefined,
): 'responsible' | 'project_responsible' | 'under_follow_up' {
  if (level === 'responsible' || level === 'project_responsible') {
    return level;
  }
  return 'under_follow_up';
}

async function fetchPaginated<T>(
  buildQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const PAGE = 1000;
  const rows: T[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await buildQuery(from, from + PAGE - 1);
    if (error) throw error;
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < PAGE) break;
    from += PAGE;
  }
  return rows;
}

export async function fetchExecutiveRawDataset(
  branches: Branch[],
  branchId?: string | null,
): Promise<ExecutiveRawDataset> {
  const scopedBranches = branchId ? branches.filter((b) => b.id === branchId) : branches;

  const [
    coursesBundle,
    quranRaw,
    committees,
    caravans,
    events,
    profiles,
  ] = await Promise.all([
    fetchCourseReportsData(branchId),
    fetchQuranReportsRawData(branchId),
    fetchPaginated<{ id: string; name: string; name_ar: string; branch_id: string | null }>((from, to) => {
      let q = supabase.from('committees').select('id, name, name_ar, branch_id').order('name').range(from, to);
      if (branchId) q = q.eq('branch_id', branchId);
      return q;
    }),
    fetchPaginated<ExecutiveRawDataset['caravans'][number]>((from, to) => {
      let q = supabase
        .from('caravans')
        .select('id, branch_id, name, type, location, date, status, cancellation_reason, target_meals, actual_meals, total_bags')
        .order('date', { ascending: false })
        .range(from, to);
      if (branchId) q = q.eq('branch_id', branchId);
      return q;
    }),
    fetchPaginated<ExecutiveRawDataset['events'][number]>((from, to) => {
      let q = supabase
        .from('events')
        .select('id, branch_id, committee_id, name, type, location, date')
        .order('date', { ascending: false })
        .range(from, to);
      if (branchId) q = q.eq('branch_id', branchId);
      return q;
    }),
    fetchPaginated<ExecutiveRawDataset['profiles'][number]>((from, to) => {
      let q = supabase
        .from('profiles')
        .select('id, email, full_name, full_name_ar, phone, branch_id, committee_id, level, is_active, is_ashbal, join_date, created_at')
        .order('full_name')
        .range(from, to);
      if (branchId) q = q.eq('branch_id', branchId);
      return q;
    }),
  ]);

  const caravanIds = caravans.map((c) => c.id);
  const eventIds = events.map((e) => e.id);
  const profileIds = profiles.map((p) => p.id);

  const fetchChunked = async <T,>(
    ids: string[],
    queryChunk: (chunk: string[], from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  ): Promise<T[]> => {
    if (ids.length === 0) return [];
    const results: T[] = [];
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200);
      const chunkRows = await fetchPaginated<T>((from, to) => queryChunk(chunk, from, to));
      results.push(...chunkRows);
    }
    return results;
  };

  const [caravanParticipants, eventParticipants, eventBeneficiaries, userRoles] = await Promise.all([
    fetchChunked<{ caravan_id: string | null; is_volunteer: boolean | null }>(caravanIds, (chunk, from, to) =>
      supabase
        .from('caravan_participants')
        .select('caravan_id, is_volunteer')
        .in('caravan_id', chunk)
        .range(from, to),
    ),
    fetchChunked<{ event_id: string | null; is_volunteer: boolean | null }>(eventIds, (chunk, from, to) =>
      supabase
        .from('event_participants')
        .select('event_id, is_volunteer')
        .in('event_id', chunk)
        .range(from, to),
    ),
    fetchChunked<{ event_id: string | null }>(eventIds, (chunk, from, to) =>
      supabase
        .from('event_beneficiaries')
        .select('event_id')
        .in('event_id', chunk)
        .range(from, to),
    ),
    fetchChunked<{ user_id: string; role: string }>(profileIds, (chunk, from, to) =>
      supabase
        .from('user_roles')
        .select('user_id, role')
        .in('user_id', chunk)
        .range(from, to),
    ),
  ]);

  return {
    branches: scopedBranches,
    committees,
    courses: coursesBundle.courses,
    quranRaw,
    caravans,
    caravanParticipants,
    events,
    eventParticipants,
    eventBeneficiaries,
    profiles,
    userRoles,
  };
}

export function buildCaravansKPIs(items: ExecutiveCaravanItem[]): ExecutiveCaravansKPIs {
  let completedCaravans = 0;
  let upcomingCaravans = 0;
  let unrecordedCaravans = 0;
  let cancelledCaravans = 0;
  let foodCaravans = 0;
  let charityMarketCaravans = 0;
  let combinedCaravans = 0;
  let otherCaravans = 0;
  let totalParticipants = 0;
  let totalVolunteers = 0;
  let totalGuests = 0;
  let totalTargetMeals = 0;
  let totalActualMeals = 0;
  let totalBags = 0;

  for (const c of items) {
    if (c.lifecycle === 'completed') completedCaravans++;
    else if (c.lifecycle === 'upcoming') upcomingCaravans++;
    else if (c.lifecycle === 'unrecorded') unrecordedCaravans++;
    else cancelledCaravans++;

    if (c.lifecycle !== 'cancelled') {
      if (c.type === 'food_distribution') foodCaravans++;
      else if (c.type === 'charity_market') charityMarketCaravans++;
      else if (c.type === 'food_and_charity_market') combinedCaravans++;
      else if (c.type) otherCaravans++;

      totalParticipants += c.totalParticipants;
      totalVolunteers += c.volunteersCount;
      totalGuests += c.guestsCount;
      totalTargetMeals += c.targetMeals ?? 0;
      totalActualMeals += c.actualMeals ?? 0;
      totalBags += c.totalBags ?? 0;
    }
  }

  return {
    totalCaravans: items.length,
    completedCaravans,
    upcomingCaravans,
    unrecordedCaravans,
    cancelledCaravans,
    foodCaravans,
    charityMarketCaravans,
    combinedCaravans,
    otherCaravans,
    totalParticipants,
    totalVolunteers,
    totalGuests,
    totalTargetMeals,
    totalActualMeals,
    totalBags,
  };
}

export function buildEventsKPIs(items: ExecutiveEventItem[]): ExecutiveEventsKPIs {
  let totalParticipants = 0;
  let totalVolunteers = 0;
  let totalGuests = 0;
  let totalBeneficiaries = 0;

  for (const e of items) {
    totalParticipants += e.totalParticipants;
    totalVolunteers += e.volunteersCount;
    totalGuests += e.guestsCount;
    totalBeneficiaries += e.beneficiariesCount;
  }

  return {
    totalEvents: items.length,
    totalParticipants,
    totalVolunteers,
    totalGuests,
    totalBeneficiaries,
  };
}

export function buildVolunteersKPIs(items: ExecutiveVolunteerItem[]): ExecutiveVolunteersKPIs {
  let responsibleCount = 0;
  let projectResponsibleCount = 0;

  for (const v of items) {
    if (v.level === 'responsible') responsibleCount++;
    else projectResponsibleCount++;
  }

  return {
    totalVolunteers: items.length,
    responsibleCount,
    projectResponsibleCount,
  };
}

export function buildExecutiveDashboardData(
  dataset: ExecutiveRawDataset,
  period: ExecutivePeriodFilter,
  customMonth?: string,
  now: Date = new Date(),
): ExecutiveDashboardData {
  const todayIso = getLocalIsoDate(now);
  const branchMap = new Map(dataset.branches.map((b) => [b.id, b]));
  const committeeMap = new Map(dataset.committees.map((c) => [c.id, c]));

  // 1. Courses filtered by period
  const courses = dataset.courses.filter((c) =>
    isDateInPeriod(c.startDate || c.createdAt, period, customMonth, now),
  );
  const coursesKpis = buildCourseReportsKPIs(courses);

  // 2. Quran circles filtered by period
  const { items: quranCircles } = buildQuranCircleReportItems(dataset.quranRaw, period, customMonth, now);
  const quranKpis = buildQuranReportsKPIs(quranCircles);

  // 3. Caravans filtered by period (always keep overdue unrecorded caravans visible if date <= today when period === 'all_time' or in-period)
  const caravanPartStats = new Map<string, { volunteers: number; guests: number }>();
  for (const p of dataset.caravanParticipants) {
    if (!p.caravan_id) continue;
    const st = caravanPartStats.get(p.caravan_id) ?? { volunteers: 0, guests: 0 };
    if (p.is_volunteer) st.volunteers++;
    else st.guests++;
    caravanPartStats.set(p.caravan_id, st);
  }

  const allCaravanItems: ExecutiveCaravanItem[] = dataset.caravans.map((c) => {
    const branch = c.branch_id ? branchMap.get(c.branch_id) : undefined;
    const st = caravanPartStats.get(c.id) ?? { volunteers: 0, guests: 0 };
    const status = normalizeCaravanStatus(c.status);
    const lifecycle = getCaravanLifecycleState({ date: c.date, status }, todayIso);
    return {
      id: c.id,
      branchId: c.branch_id,
      branchName: branch?.name ?? '',
      branchNameAr: branch?.name_ar ?? '',
      name: c.name,
      type: c.type,
      location: c.location,
      date: c.date,
      status,
      lifecycle,
      cancellationReason: c.cancellation_reason,
      volunteersCount: st.volunteers,
      guestsCount: st.guests,
      totalParticipants: st.volunteers + st.guests,
      targetMeals: c.target_meals,
      actualMeals: c.actual_meals,
      totalBags: c.total_bags,
    };
  });

  const caravans = allCaravanItems.filter((c) =>
    isDateInPeriod(c.date, period, customMonth, now),
  );
  const caravansKpis = buildCaravansKPIs(caravans);

  // 4. Events filtered by period
  const eventPartStats = new Map<string, { volunteers: number; guests: number; beneficiaries: number }>();
  for (const p of dataset.eventParticipants) {
    if (!p.event_id) continue;
    const st = eventPartStats.get(p.event_id) ?? { volunteers: 0, guests: 0, beneficiaries: 0 };
    if (p.is_volunteer) st.volunteers++;
    else st.guests++;
    eventPartStats.set(p.event_id, st);
  }
  for (const b of dataset.eventBeneficiaries) {
    if (!b.event_id) continue;
    const st = eventPartStats.get(b.event_id) ?? { volunteers: 0, guests: 0, beneficiaries: 0 };
    st.beneficiaries++;
    eventPartStats.set(b.event_id, st);
  }

  const allEventItems: ExecutiveEventItem[] = dataset.events.map((e) => {
    const branch = e.branch_id ? branchMap.get(e.branch_id) : undefined;
    const committee = e.committee_id ? committeeMap.get(e.committee_id) : undefined;
    const st = eventPartStats.get(e.id) ?? { volunteers: 0, guests: 0, beneficiaries: 0 };
    return {
      id: e.id,
      branchId: e.branch_id,
      branchName: branch?.name ?? '',
      branchNameAr: branch?.name_ar ?? '',
      committeeId: e.committee_id,
      committeeName: committee?.name ?? '',
      committeeNameAr: committee?.name_ar ?? '',
      name: e.name,
      type: e.type,
      location: e.location,
      date: e.date,
      volunteersCount: st.volunteers,
      guestsCount: st.guests,
      beneficiariesCount: st.beneficiaries,
      totalParticipants: st.volunteers + st.guests + st.beneficiaries,
    };
  });

  const events = allEventItems.filter((e) => isDateInPeriod(e.date, period, customMonth, now));
  const eventsKpis = buildEventsKPIs(events);

  // 5. Branch leadership (responsible + project_responsible, active + dismissed together; excludes under_follow_up & system/admin/executive accounts)
  const rolesByUser = new Map<string, UserRole[]>();
  for (const r of dataset.userRoles) {
    const list = rolesByUser.get(r.user_id) ?? [];
    list.push(r.role as UserRole);
    rolesByUser.set(r.user_id, list);
  }

  const volunteers: ExecutiveVolunteerItem[] = [];
  for (const p of dataset.profiles) {
    const emailLower = (p.email ?? '').trim().toLowerCase();
    if (SYSTEM_EXCLUDED_EMAILS.has(emailLower)) continue;
    if ((p.full_name ?? '').trim() === 'RTC Admin') continue;

    const userRoles = rolesByUser.get(p.id) ?? [];
    if (userRoles.some((r) => SYSTEM_EXCLUDED_ROLES.has(r))) continue;

    const normalizedLevel = normalizeVolunteerLevel(p.level);
    if (normalizedLevel === 'under_follow_up') continue;

    const branch = p.branch_id ? branchMap.get(p.branch_id) : undefined;
    const committee = p.committee_id ? committeeMap.get(p.committee_id) : undefined;

    volunteers.push({
      id: p.id,
      branchId: p.branch_id,
      branchName: branch?.name ?? '',
      branchNameAr: branch?.name_ar ?? '',
      committeeId: p.committee_id,
      committeeName: committee?.name ?? '',
      committeeNameAr: committee?.name_ar ?? '',
      fullName: p.full_name ?? '',
      fullNameAr: p.full_name_ar ?? p.full_name ?? '',
      phone: p.phone,
      level: normalizedLevel,
      role: getPrimaryRole(userRoles),
      isActive: p.is_active !== false,
      isAshbal: Boolean(p.is_ashbal),
      joinDate: p.join_date ?? (p.created_at ? p.created_at.slice(0, 10) : null),
    });
  }
  const volunteersKpis = buildVolunteersKPIs(volunteers);

  // 6. Per-Branch Comparison Matrix
  const branchSummaries: BranchExecutiveSummary[] = dataset.branches.map((branch) => {
    const branchCourses = courses.filter((c) => c.branchId === branch.id);
    const branchQuran = quranCircles.filter((q) => q.branchId === branch.id);
    const branchCaravans = caravans.filter((c) => c.branchId === branch.id);
    const branchEvents = events.filter((e) => e.branchId === branch.id);
    const branchVolunteers = volunteers.filter((v) => v.branchId === branch.id);

    // Note: always reflect total currently unrecorded overdue caravans for the branch in the indicator
    const branchCaravanKpis = buildCaravansKPIs(branchCaravans);
    const branchAllUnrecorded = allCaravanItems.filter(
      (c) => c.branchId === branch.id && isCaravanUnrecorded({ date: c.date, status: c.status }, todayIso),
    ).length;
    branchCaravanKpis.unrecordedCaravans = Math.max(branchCaravanKpis.unrecordedCaravans, branchAllUnrecorded);

    return {
      branchId: branch.id,
      branchName: branch.name,
      branchNameAr: branch.name_ar,
      courses: buildCourseReportsKPIs(branchCourses),
      quran: buildQuranReportsKPIs(branchQuran),
      caravans: branchCaravanKpis,
      events: buildEventsKPIs(branchEvents),
      volunteers: buildVolunteersKPIs(branchVolunteers),
    };
  });

  // 7. Month-by-Month Trends (overall + per-branch)
  const monthTrendMap = new Map<string, ExecutiveMonthlyTrendPoint>();
  const branchMonthMap = new Map<string, BranchMonthlyTrendPoint>();

  const ensureMonth = (monthKey: string): ExecutiveMonthlyTrendPoint => {
    let entry = monthTrendMap.get(monthKey);
    if (!entry) {
      entry = {
        monthKey,
        coursesCount: 0,
        courseBeneficiaries: 0,
        completedLectures: 0,
        cancelledLectures: 0,
        quranSessions: 0,
        quranAttendances: 0,
        caravansCount: 0,
        caravanParticipants: 0,
        eventsCount: 0,
        eventParticipants: 0,
      };
      monthTrendMap.set(monthKey, entry);
    }
    return entry;
  };

  const ensureBranchMonth = (monthKey: string, branchId: string | null) => {
    let bm = branchMonthMap.get(monthKey);
    if (!bm) {
      bm = { monthKey, byBranch: {} };
      branchMonthMap.set(monthKey, bm);
    }
    const bKey = branchId ?? 'unassigned';
    if (!bm.byBranch[bKey]) {
      bm.byBranch[bKey] = {
        coursesCount: 0,
        courseBeneficiaries: 0,
        quranSessions: 0,
        caravansCount: 0,
        eventsCount: 0,
      };
    }
    return bm.byBranch[bKey];
  };

  // Seed all months of current year when period is 'this_year' so trend charts never skip empty months
  if (period === 'this_year') {
    const year = now.getFullYear();
    const maxMonth = now.getMonth() + 1;
    for (let m = 1; m <= maxMonth; m++) {
      const mk = `${year}-${String(m).padStart(2, '0')}`;
      ensureMonth(mk);
    }
  }

  for (const c of courses) {
    const dateStr = c.startDate || c.createdAt;
    if (!dateStr || dateStr.length < 7) continue;
    const mk = dateStr.slice(0, 7);
    const m = ensureMonth(mk);
    m.coursesCount += 1;
    m.courseBeneficiaries += c.registeredCount;
    m.completedLectures += c.completedLectures;
    m.cancelledLectures += c.cancelledLectures;

    const bm = ensureBranchMonth(mk, c.branchId);
    bm.coursesCount += 1;
    bm.courseBeneficiaries += c.registeredCount;
  }

  // Quran sessions & attendances by session month
  const circleBranchMap = new Map(dataset.quranRaw.circles.map((c) => [c.id, c.branch_id]));
  const sessionInfoMap = new Map<string, { monthKey: string; branchId: string | null }>();
  for (const s of dataset.quranRaw.sessions) {
    if (!isDateInPeriod(s.session_date, period, customMonth, now)) continue;
    if (!s.session_date || s.session_date.length < 7) continue;
    const mk = s.session_date.slice(0, 7);
    const bId = circleBranchMap.get(s.circle_id) ?? null;
    sessionInfoMap.set(s.id, { monthKey: mk, branchId: bId });

    const m = ensureMonth(mk);
    m.quranSessions += 1;

    const bm = ensureBranchMonth(mk, bId);
    bm.quranSessions += 1;
  }
  for (const a of dataset.quranRaw.attendances) {
    const info = sessionInfoMap.get(a.session_id);
    if (!info) continue;
    const m = ensureMonth(info.monthKey);
    m.quranAttendances += 1;
  }

  for (const c of caravans) {
    if (c.lifecycle === 'cancelled') continue;
    if (!c.date || c.date.length < 7) continue;
    const mk = c.date.slice(0, 7);
    const m = ensureMonth(mk);
    m.caravansCount += 1;
    m.caravanParticipants += c.totalParticipants;

    const bm = ensureBranchMonth(mk, c.branchId);
    bm.caravansCount += 1;
  }

  for (const e of events) {
    if (!e.date || e.date.length < 7) continue;
    const mk = e.date.slice(0, 7);
    const m = ensureMonth(mk);
    m.eventsCount += 1;
    m.eventParticipants += e.totalParticipants;

    const bm = ensureBranchMonth(mk, e.branchId);
    bm.eventsCount += 1;
  }

  const monthlyTrends = Array.from(monthTrendMap.values()).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey),
  );
  const branchMonthlyTrends = Array.from(branchMonthMap.values()).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey),
  );

  // Also ensure top-level caravansKpis reflects all currently unrecorded overdue caravans across visible branches
  const totalAllUnrecorded = allCaravanItems.filter((c) =>
    isCaravanUnrecorded({ date: c.date, status: c.status }, todayIso),
  ).length;
  caravansKpis.unrecordedCaravans = Math.max(caravansKpis.unrecordedCaravans, totalAllUnrecorded);

  return {
    courses,
    coursesKpis,
    quranCircles,
    quranKpis,
    caravans,
    caravansKpis,
    events,
    eventsKpis,
    volunteers,
    volunteersKpis,
    branchSummaries,
    monthlyTrends,
    branchMonthlyTrends,
  };
}
