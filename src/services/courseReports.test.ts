import { describe, expect, it } from 'vitest';
import {
  buildCourseReportsKPIs,
  classifyCourseCompletion,
  groupByCommittee,
  groupByMonth,
  groupByRoom,
  groupByTrainer,
  type CourseReportItem,
} from './courseReports.service';

const makeCourse = (overrides: Partial<CourseReportItem> = {}): CourseReportItem => ({
  id: 'c-1',
  name: 'English Level 1',
  branchId: 'ma',
  committeeId: 'comm-1',
  committeeName: 'Languages',
  committeeNameAr: 'لغات',
  trainerName: 'Ahmed',
  trainerPhone: null,
  room: 'Room 1',
  startDate: '2026-03-10',
  endDate: '2026-04-10',
  createdAt: '2026-03-01T10:00:00Z',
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
  certificateStatus: 'pending',
  hasInterview: false,
  organizersCount: 2,
  organizersNames: ['Ali', 'Sara'],
  adsTotal: 2,
  adsCompleted: 2,
  ...overrides,
});

describe('courseReports.service', () => {
  it('classifies completed, in_progress, stopped, and not_started courses accurately', () => {
    expect(
      classifyCourseCompletion({ totalLectures: 8, completedLectures: 8, scheduledLectures: 0, cancelledLectures: 0 }),
    ).toEqual({ status: 'completed', completionRate: 100 });

    expect(
      classifyCourseCompletion({ totalLectures: 8, completedLectures: 7, scheduledLectures: 0, cancelledLectures: 1 }),
    ).toEqual({ status: 'completed', completionRate: 100 });

    expect(
      classifyCourseCompletion({
        totalLectures: 8,
        completedLectures: 4,
        scheduledLectures: 4,
        cancelledLectures: 0,
        endDate: '2026-12-30',
        todayIso: '2026-06-15',
      }),
    ).toEqual({ status: 'in_progress', completionRate: 50 });

    // Past end date with unfinished lectures => stopped
    expect(
      classifyCourseCompletion({
        totalLectures: 8,
        completedLectures: 4,
        scheduledLectures: 4,
        cancelledLectures: 0,
        endDate: '2026-05-01',
        todayIso: '2026-06-15',
      }),
    ).toEqual({ status: 'stopped', completionRate: 50 });

    // All lectures cancelled => stopped
    expect(
      classifyCourseCompletion({
        totalLectures: 6,
        completedLectures: 0,
        scheduledLectures: 0,
        cancelledLectures: 6,
      }),
    ).toEqual({ status: 'stopped', completionRate: 0 });

    // Only overdue lectures remaining => stopped
    expect(
      classifyCourseCompletion({
        totalLectures: 6,
        completedLectures: 2,
        scheduledLectures: 4,
        cancelledLectures: 0,
        overdueLectures: 4,
      }),
    ).toEqual({ status: 'stopped', completionRate: 33 });

    expect(
      classifyCourseCompletion({ totalLectures: 8, completedLectures: 0, scheduledLectures: 8, cancelledLectures: 0 }),
    ).toEqual({ status: 'not_started', completionRate: 0 });
  });

  it('aggregates KPIs including stopped courses, attendance rate, and lecture cancellation rate', () => {
    const items = [
      makeCourse({
        id: '1',
        status: 'completed',
        registeredCount: 20,
        totalLectures: 8,
        completedLectures: 8,
        cancelledLectures: 0,
        presentCount: 120,
        beneficiaryLecturesTotal: 160,
        beneficiaryLecturesCompleted: 160,
        hasBeneficiaries: true,
      }),
      makeCourse({
        id: '2',
        status: 'in_progress',
        registeredCount: 0,
        totalLectures: 6,
        completedLectures: 3,
        scheduledLectures: 3,
        cancelledLectures: 1,
        overdueLectures: 1,
        presentCount: 0,
        beneficiaryLecturesTotal: 0,
        beneficiaryLecturesCompleted: 0,
        hasBeneficiaries: false,
        organizersCount: 0,
      }),
      makeCourse({
        id: '3',
        status: 'stopped',
        registeredCount: 10,
        totalLectures: 6,
        completedLectures: 2,
        scheduledLectures: 1,
        cancelledLectures: 3,
        presentCount: 10,
        beneficiaryLecturesTotal: 60,
        beneficiaryLecturesCompleted: 20,
        hasBeneficiaries: true,
      }),
      makeCourse({
        id: '4',
        status: 'not_started',
        registeredCount: 10,
        totalLectures: 4,
        completedLectures: 0,
        scheduledLectures: 4,
        cancelledLectures: 0,
        presentCount: 0,
        beneficiaryLecturesTotal: 40,
        beneficiaryLecturesCompleted: 0,
        hasBeneficiaries: true,
      }),
    ];

    const kpis = buildCourseReportsKPIs(items);
    expect(kpis.totalCourses).toBe(4);
    expect(kpis.completedCourses).toBe(1);
    expect(kpis.inProgressCourses).toBe(1);
    expect(kpis.stoppedCourses).toBe(1);
    expect(kpis.notStartedCourses).toBe(1);
    expect(kpis.incompleteCourses).toBe(3);
    expect(kpis.coursesWithBeneficiaries).toBe(3);
    expect(kpis.coursesWithoutBeneficiaries).toBe(1);
    expect(kpis.totalRegistered).toBe(40);
    expect(kpis.totalBeneficiaryLectures).toBe(260);
    expect(kpis.totalBeneficiaryLecturesCompleted).toBe(180);
    expect(kpis.totalPresentAttendance).toBe(130);
    // 130 / 180 = 72.22% -> 72%
    expect(kpis.beneficiaryAttendanceRate).toBe(72);
    // 4 cancelled / 24 total = 16.67% -> 17%
    expect(kpis.cancelledLectures).toBe(4);
    expect(kpis.lectureCancellationRate).toBe(17);
    expect(kpis.coursesWithoutOrganizers).toBe(1);
    expect(kpis.coursesWithOverdueLectures).toBe(1);
  });

  it('groups courses by committee, trainer, room, and month', () => {
    const items = [
      makeCourse({ id: '1', committeeName: 'Languages', committeeNameAr: 'لغات', trainerName: 'Ahmed', room: 'A1', startDate: '2026-02-01' }),
      makeCourse({ id: '2', committeeName: 'Computer', committeeNameAr: 'كمبيوتر', trainerName: 'Ahmed', room: 'A1', startDate: '2026-03-01', registeredCount: 0, hasBeneficiaries: false, beneficiaryLecturesTotal: 0 }),
    ];

    expect(groupByCommittee(items)).toHaveLength(2);
    expect(groupByTrainer(items)[0].coursesCount).toBe(2);
    expect(groupByRoom(items)[0].room).toBe('A1');
    expect(groupByMonth(items).map((m) => m.monthKey)).toEqual(['2026-02', '2026-03']);
  });
});
