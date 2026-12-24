import { describe, expect, it } from 'vitest';
import type { Branch } from '@/contexts/BranchContext';
import type { CourseReportItem } from './courseReports.service';
import {
  buildExecutiveDashboardData,
  normalizeVolunteerLevel,
  type ExecutiveRawDataset,
} from './executiveDashboard.service';

const BRANCH_A: Branch = {
  id: 'branch-a',
  name: 'Mohandeseen',
  name_ar: 'المهندسين',
  code: 'MOH',
  is_default: true,
};

const BRANCH_B: Branch = {
  id: 'branch-b',
  name: 'Faisal',
  name_ar: 'فيصل',
  code: 'FAI',
  is_default: false,
};

const makeCourse = (overrides: Partial<CourseReportItem>): CourseReportItem => ({
  id: 'course-1',
  name: 'English A1',
  branchId: BRANCH_A.id,
  committeeId: 'comm-1',
  committeeName: 'Languages',
  committeeNameAr: 'لغات',
  trainerName: 'Trainer 1',
  trainerPhone: null,
  room: 'Room 1',
  startDate: '2026-02-10',
  endDate: '2026-03-10',
  createdAt: '2026-02-01T10:00:00Z',
  totalLectures: 8,
  recordedLectures: 8,
  completedLectures: 8,
  scheduledLectures: 0,
  cancelledLectures: 0,
  overdueLectures: 0,
  completionRate: 100,
  attendanceRate: 75,
  cancellationRate: 0,
  status: 'completed',
  registeredCount: 20,
  hasBeneficiaries: true,
  beneficiaryLecturesTotal: 160,
  beneficiaryLecturesCompleted: 160,
  presentCount: 120,
  certificateEligibleCount: 15,
  hasCertificates: true,
  certificateStatus: 'delivered',
  hasInterview: false,
  organizersCount: 2,
  organizersNames: ['Ali'],
  adsTotal: 1,
  adsCompleted: 1,
  ...overrides,
});

function makeBaseDataset(): ExecutiveRawDataset {
  return {
    branches: [BRANCH_A, BRANCH_B],
    committees: [
      { id: 'comm-1', name: 'Languages', name_ar: 'لغات', branch_id: BRANCH_A.id },
      { id: 'comm-2', name: 'Events', name_ar: 'الفعاليات', branch_id: BRANCH_B.id },
    ],
    courses: [
      makeCourse({ id: 'c1', branchId: BRANCH_A.id, startDate: '2026-02-10', status: 'completed', registeredCount: 20, totalLectures: 8, completedLectures: 8, cancelledLectures: 0, presentCount: 120, beneficiaryLecturesCompleted: 160 }),
      makeCourse({ id: 'c2', branchId: BRANCH_B.id, startDate: '2026-03-05', status: 'stopped', registeredCount: 10, totalLectures: 5, completedLectures: 2, scheduledLectures: 1, cancelledLectures: 2, presentCount: 10, beneficiaryLecturesCompleted: 20 }),
    ],
    quranRaw: {
      circles: [
        { id: 'q1', name: 'حلقة الفجر', description: null, branch_id: BRANCH_A.id, teacher_id: 't1', target_group: 'adults', beneficiary_gender: 'male', is_active: true, date: '2026-01-15', created_at: '2026-01-15T10:00:00Z' },
        { id: 'q2', name: 'حلقة النور', description: null, branch_id: BRANCH_B.id, teacher_id: 't2', target_group: 'children', beneficiary_gender: 'female', is_active: true, date: '2026-02-15', created_at: '2026-02-15T10:00:00Z' },
      ],
      teachers: [
        { id: 't1', name: 'الشيخ أحمد', phone: '0100', specialization: null, target_gender: 'male', teaching_mode: 'offline' },
        { id: 't2', name: 'الشيخة مريم', phone: '0101', specialization: null, target_gender: 'female', teaching_mode: 'online' },
      ],
      enrollments: [
        { id: 'e1', circle_id: 'q1', beneficiary_id: 'b1', status: 'active', enrollment_date: '2026-01-15' },
        { id: 'e2', circle_id: 'q1', beneficiary_id: 'b2', status: 'active', enrollment_date: '2026-01-15' },
        { id: 'e3', circle_id: 'q2', beneficiary_id: 'b3', status: 'active', enrollment_date: '2026-02-15' },
      ],
      sessions: [
        { id: 's1', circle_id: 'q1', session_date: '2026-02-20', notes: null },
        { id: 's2', circle_id: 'q2', session_date: '2026-03-10', notes: null },
      ],
      attendances: [
        { circle_id: 'q1', session_id: 's1', beneficiary_id: 'b1', attendance_type: 'memorization' },
        { circle_id: 'q1', session_id: 's1', beneficiary_id: 'b2', attendance_type: 'memorization' },
        { circle_id: 'q2', session_id: 's2', beneficiary_id: 'b3', attendance_type: 'memorization' },
      ],
      organizers: [],
      marketers: [],
    },
    caravans: [
      { id: 'car-1', branch_id: BRANCH_A.id, name: 'قافلة إطعام', type: 'food_distribution', location: 'الجيزة', date: '2026-02-14', status: 'completed', cancellation_reason: null, target_meals: 200, actual_meals: 220, total_bags: 50 },
      { id: 'car-2', branch_id: BRANCH_B.id, name: null, type: null, location: null, date: '2026-03-01', status: 'scheduled', cancellation_reason: null, target_meals: null, actual_meals: null, total_bags: null },
      { id: 'car-3', branch_id: BRANCH_A.id, name: 'قافلة قادمة', type: 'charity_market', location: 'إمبابة', date: '2026-04-20', status: 'scheduled', cancellation_reason: null, target_meals: 100, actual_meals: null, total_bags: null },
      { id: 'car-4', branch_id: BRANCH_B.id, name: 'قافلة ملغاة', type: 'other', location: 'فيصل', date: '2026-03-12', status: 'cancelled', cancellation_reason: 'سوء الأحوال الجوية', target_meals: 80, actual_meals: 0, total_bags: 0 },
      { id: 'car-5', branch_id: BRANCH_A.id, name: 'قافلة مجمعة', type: 'food_and_charity_market', location: 'بولاق', date: '2026-03-18', status: 'completed', cancellation_reason: null, target_meals: 150, actual_meals: 140, total_bags: 30 },
    ],
    caravanParticipants: [
      { caravan_id: 'car-1', is_volunteer: true },
      { caravan_id: 'car-1', is_volunteer: true },
      { caravan_id: 'car-1', is_volunteer: false },
    ],
    events: [
      { id: 'ev-1', branch_id: BRANCH_B.id, committee_id: 'comm-2', name: 'يوم تعارف', type: 'social', location: 'النادي', date: '2026-03-15' },
    ],
    eventParticipants: [
      { event_id: 'ev-1', is_volunteer: true },
      { event_id: 'ev-1', is_volunteer: false },
    ],
    eventBeneficiaries: [
      { event_id: 'ev-1' },
      { event_id: 'ev-1' },
    ],
    profiles: [
      // Active responsible in Branch A
      { id: 'u1', email: 'u1@rtc.org', full_name: 'Omar', full_name_ar: 'عمر', phone: '0101', branch_id: BRANCH_A.id, committee_id: 'comm-1', level: 'responsible', is_active: true, is_ashbal: false, join_date: '2024-01-01', created_at: '2024-01-01T00:00:00Z' },
      // Dismissed project_responsible in Branch A -> MUST STILL BE COUNTED
      { id: 'u2', email: 'u2@rtc.org', full_name: 'Salma', full_name_ar: 'سلمى', phone: '0102', branch_id: BRANCH_A.id, committee_id: 'comm-1', level: 'project_responsible', is_active: false, is_ashbal: false, join_date: '2025-02-01', created_at: '2025-02-01T00:00:00Z' },
      // Active under_follow_up in Branch B
      { id: 'u3', email: 'u3@faisal.rtc.org', full_name: 'Youssef', full_name_ar: 'يوسف', phone: '0103', branch_id: BRANCH_B.id, committee_id: 'comm-2', level: null, is_active: true, is_ashbal: true, join_date: '2025-05-01', created_at: '2025-05-01T00:00:00Z' },
      // Excluded system/admin/executive accounts
      { id: 'sys-admin', email: 'admin@rtc.org', full_name: 'RTC Admin', full_name_ar: 'مسؤول', phone: null, branch_id: BRANCH_A.id, committee_id: null, level: 'responsible', is_active: true, is_ashbal: false, join_date: null, created_at: null },
      { id: 'sys-exec', email: 'exec@rtc.org', full_name: 'Tech Director', full_name_ar: 'المدير الفني', phone: null, branch_id: BRANCH_A.id, committee_id: null, level: 'responsible', is_active: true, is_ashbal: false, join_date: null, created_at: null },
      { id: 'sys-kiosk', email: 'kiosk@rtc.internal', full_name: 'Kiosk', full_name_ar: 'كشك', phone: null, branch_id: BRANCH_A.id, committee_id: null, level: 'under_follow_up', is_active: true, is_ashbal: false, join_date: null, created_at: null },
      { id: 'sys-medani', email: 'medaniparticipations@rtc.org', full_name: 'Medani Kiosk', full_name_ar: 'كشك', phone: null, branch_id: BRANCH_A.id, committee_id: null, level: 'under_follow_up', is_active: true, is_ashbal: false, join_date: null, created_at: null },
    ],
    userRoles: [
      { user_id: 'u1', role: 'committee_leader' },
      { user_id: 'u2', role: 'volunteer' },
      { user_id: 'u3', role: 'volunteer' },
      { user_id: 'sys-admin', role: 'admin' },
      { user_id: 'sys-exec', role: 'executive' },
      { user_id: 'sys-kiosk', role: 'volunteer' },
      { user_id: 'sys-medani', role: 'volunteer' },
    ],
  };
}

describe('executiveDashboard.service', () => {
  it('normalizes volunteer levels accurately', () => {
    expect(normalizeVolunteerLevel('responsible')).toBe('responsible');
    expect(normalizeVolunteerLevel('project_responsible')).toBe('project_responsible');
    expect(normalizeVolunteerLevel('under_follow_up')).toBe('under_follow_up');
    expect(normalizeVolunteerLevel(null)).toBe('under_follow_up');
    expect(normalizeVolunteerLevel('unknown')).toBe('under_follow_up');
  });

  it('aggregates all 5 pillars, branch summaries, unrecorded caravan indicator, and monthly trends without participations', () => {
    const now = new Date('2026-03-25T12:00:00Z');
    const result = buildExecutiveDashboardData(makeBaseDataset(), 'this_year', undefined, now);

    // 1. Courses KPIs
    expect(result.coursesKpis.totalCourses).toBe(2);
    expect(result.coursesKpis.completedCourses).toBe(1);
    expect(result.coursesKpis.stoppedCourses).toBe(1);
    expect(result.coursesKpis.incompleteCourses).toBe(1);
    expect(result.coursesKpis.totalRegistered).toBe(30);
    expect(result.coursesKpis.beneficiaryAttendanceRate).toBe(72); // 130 / 180
    expect(result.coursesKpis.cancelledLectures).toBe(2);
    expect(result.coursesKpis.lectureCancellationRate).toBe(15); // 2 / 13

    // 2. Quran KPIs
    expect(result.quranKpis.totalCircles).toBe(2);
    expect(result.quranKpis.totalEnrolled).toBe(3);
    expect(result.quranKpis.totalSessions).toBe(2);
    expect(result.quranKpis.overallAttendanceRate).toBe(100);

    // 3. Caravans KPIs (including unrecorded overdue indicator)
    expect(result.caravansKpis.totalCaravans).toBe(5);
    expect(result.caravansKpis.completedCaravans).toBe(2);
    expect(result.caravansKpis.unrecordedCaravans).toBe(1); // car-2 dated 2026-03-01 <= 2026-03-25
    expect(result.caravansKpis.upcomingCaravans).toBe(1); // car-3 dated 2026-04-20
    expect(result.caravansKpis.cancelledCaravans).toBe(1); // car-4 cancelled
    expect(result.caravansKpis.foodCaravans).toBe(1); // car-1
    expect(result.caravansKpis.charityMarketCaravans).toBe(1); // car-3
    expect(result.caravansKpis.combinedCaravans).toBe(1); // car-5
    expect(result.caravansKpis.totalParticipants).toBe(3);
    expect(result.caravansKpis.totalActualMeals).toBe(360);
    expect(result.caravansKpis.totalBags).toBe(80);

    // 4. Events KPIs
    expect(result.eventsKpis.totalEvents).toBe(1);
    expect(result.eventsKpis.totalVolunteers).toBe(1);
    expect(result.eventsKpis.totalGuests).toBe(1);
    expect(result.eventsKpis.totalBeneficiaries).toBe(2);
    expect(result.eventsKpis.totalParticipants).toBe(4);

    // 5. Branch leadership (active + dismissed responsible/project_responsible; hides under_follow_up & system/admin/executive)
    expect(result.volunteersKpis.totalVolunteers).toBe(2);
    expect(result.volunteersKpis.responsibleCount).toBe(1);
    expect(result.volunteersKpis.projectResponsibleCount).toBe(1);
    expect(result.volunteers.map((v) => v.id).sort()).toEqual(['u1', 'u2']);
    expect(result.volunteers.find((v) => v.id === 'u2')?.isActive).toBe(false);

    // 6. Branch comparison matrix
    expect(result.branchSummaries).toHaveLength(2);
    const branchASummary = result.branchSummaries.find((b) => b.branchId === BRANCH_A.id)!;
    const branchBSummary = result.branchSummaries.find((b) => b.branchId === BRANCH_B.id)!;
    expect(branchASummary.volunteers.responsibleCount).toBe(1);
    expect(branchASummary.volunteers.projectResponsibleCount).toBe(1);
    expect(branchASummary.caravans.unrecordedCaravans).toBe(0);
    expect(branchBSummary.caravans.unrecordedCaravans).toBe(1);
    expect(branchBSummary.events.totalEvents).toBe(1);

    // 7. Month-by-month trends (seeded 2026-01..2026-03 + 2026-04 from scheduled caravan)
    expect(result.monthlyTrends.map((m) => m.monthKey)).toEqual(['2026-01', '2026-02', '2026-03', '2026-04']);
    const feb = result.monthlyTrends.find((m) => m.monthKey === '2026-02')!;
    expect(feb.coursesCount).toBe(1);
    expect(feb.courseBeneficiaries).toBe(20);
    expect(feb.quranSessions).toBe(1);
    expect(feb.quranAttendances).toBe(2);
    expect(feb.caravansCount).toBe(1);
    expect(feb.caravanParticipants).toBe(3);

    const mar = result.monthlyTrends.find((m) => m.monthKey === '2026-03')!;
    expect(mar.coursesCount).toBe(1);
    expect(mar.cancelledLectures).toBe(2);
    expect(mar.eventsCount).toBe(1);
    expect(mar.eventParticipants).toBe(4);

    // Branch monthly comparison
    const febBranches = result.branchMonthlyTrends.find((m) => m.monthKey === '2026-02')!;
    expect(febBranches.byBranch[BRANCH_A.id].coursesCount).toBe(1);
    expect(febBranches.byBranch[BRANCH_A.id].caravansCount).toBe(1);
  });

  it('keeps unrecorded caravan indicator accurate even when viewing a narrower period', () => {
    const now = new Date('2026-04-05T12:00:00Z');
    // Period is this_month (2026-04), but car-2 was 2026-03-01 and is still unrecorded
    const result = buildExecutiveDashboardData(makeBaseDataset(), 'this_month', undefined, now);
    expect(result.caravansKpis.unrecordedCaravans).toBe(1);
    const branchBSummary = result.branchSummaries.find((b) => b.branchId === BRANCH_B.id)!;
    expect(branchBSummary.caravans.unrecordedCaravans).toBe(1);
  });
});
