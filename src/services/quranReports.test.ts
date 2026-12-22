import { describe, expect, it } from 'vitest';
import {
  buildQuranCircleReportItems,
  buildQuranReportsKPIs,
  classifyQuranCircleHealth,
  groupQuranBySegment,
  groupQuranByTeacher,
  type QuranReportsRawDataset,
} from './quranReports.service';

describe('quranReports.service', () => {
  it('classifies circle health accurately', () => {
    expect(classifyQuranCircleHealth({ isActive: false, totalEnrolled: 10, sessionsInPeriod: 5 })).toBe('inactive');
    expect(classifyQuranCircleHealth({ isActive: true, totalEnrolled: 0, sessionsInPeriod: 0 })).toBe('no_beneficiaries');
    expect(classifyQuranCircleHealth({ isActive: true, totalEnrolled: 12, sessionsInPeriod: 0 })).toBe('no_sessions');
    expect(classifyQuranCircleHealth({ isActive: true, totalEnrolled: 12, sessionsInPeriod: 4 })).toBe('active');
  });

  it('computes period-scoped beneficiary-sessions, attendance, KPIs, and groupings', () => {
    const dataset: QuranReportsRawDataset = {
      circles: [
        {
          id: 'c1',
          name: 'حلقة جزء عم',
          description: null,
          branch_id: 'b1',
          teacher_id: 't1',
          target_group: 'adults',
          beneficiary_gender: 'female',
          is_active: true,
          date: '2026-01-01',
          created_at: '2026-01-01T00:00:00Z',
        },
        {
          id: 'c2',
          name: 'حلقة أطفال',
          description: null,
          branch_id: 'b1',
          teacher_id: 't1',
          target_group: 'children',
          beneficiary_gender: 'male',
          is_active: true,
          date: '2026-02-01',
          created_at: '2026-02-01T00:00:00Z',
        },
        {
          id: 'c3',
          name: 'حلقة فارغة',
          description: null,
          branch_id: 'b1',
          teacher_id: 't2',
          target_group: 'adults',
          beneficiary_gender: 'female',
          is_active: true,
          date: '2026-03-01',
          created_at: '2026-03-01T00:00:00Z',
        },
      ],
      teachers: [
        { id: 't1', name: 'الشيخة شهد', phone: '010', specialization: null, target_gender: 'female', teaching_mode: 'online' },
        { id: 't2', name: 'الشيخة مروة', phone: '011', specialization: null, target_gender: 'female', teaching_mode: 'online' },
      ],
      enrollments: [
        { id: 'e1', circle_id: 'c1', beneficiary_id: 'u1', status: 'active', enrollment_date: '2026-01-01' },
        { id: 'e2', circle_id: 'c1', beneficiary_id: 'u2', status: 'active', enrollment_date: '2026-01-01' },
        { id: 'e3', circle_id: 'c1', beneficiary_id: 'u3', status: 'inactive', enrollment_date: '2026-01-01' },
        { id: 'e4', circle_id: 'c2', beneficiary_id: 'u4', status: 'active', enrollment_date: '2026-02-01' },
      ],
      sessions: [
        { id: 's-old', circle_id: 'c1', session_date: '2025-12-20', notes: null },
        { id: 's1', circle_id: 'c1', session_date: '2026-02-10', notes: null },
        { id: 's2', circle_id: 'c1', session_date: '2026-02-17', notes: null },
      ],
      attendances: [
        { circle_id: 'c1', session_id: 's-old', beneficiary_id: 'u1', attendance_type: 'memorization' },
        { circle_id: 'c1', session_id: 's1', beneficiary_id: 'u1', attendance_type: 'memorization' },
        { circle_id: 'c1', session_id: 's1', beneficiary_id: 'u2', attendance_type: 'revision' },
        { circle_id: 'c1', session_id: 's2', beneficiary_id: 'u1', attendance_type: 'memorization' },
      ],
      organizers: [{ circle_id: 'c1', name: 'سارة', volunteer_id: 'v1' }],
      marketers: [{ circle_id: 'c1', volunteer_id: 'v2' }],
    };

    const now = new Date('2026-12-22T12:00:00Z');
    const { items, monthly } = buildQuranCircleReportItems(dataset, 'this_year', undefined, now);

    expect(items).toHaveLength(3);
    const c1 = items.find((i) => i.id === 'c1')!;
    expect(c1.totalEnrolled).toBe(3);
    expect(c1.activeEnrolled).toBe(2);
    expect(c1.inactiveEnrolled).toBe(1);
    expect(c1.sessionsInPeriod).toBe(2);
    expect(c1.totalSessionsAllTime).toBe(3);
    expect(c1.beneficiarySessionsTotal).toBe(6); // 3 * 2
    expect(c1.activeBeneficiarySessions).toBe(4); // 2 * 2
    expect(c1.actualAttendances).toBe(3); // excludes s-old
    expect(c1.memorizationCount).toBe(2);
    expect(c1.revisionCount).toBe(1);
    expect(c1.attendanceRate).toBe(75); // 3 / 4
    expect(c1.healthStatus).toBe('active');

    const c2 = items.find((i) => i.id === 'c2')!;
    expect(c2.healthStatus).toBe('no_sessions');
    const c3 = items.find((i) => i.id === 'c3')!;
    expect(c3.healthStatus).toBe('no_beneficiaries');

    expect(monthly).toHaveLength(1);
    expect(monthly[0]).toMatchObject({
      monthKey: '2026-02',
      sessionsCount: 2,
      activeCirclesCount: 1,
      actualAttendances: 3,
      beneficiarySessionsTotal: 6,
    });

    const kpis = buildQuranReportsKPIs(items);
    expect(kpis.totalCircles).toBe(3);
    expect(kpis.circlesWithoutBeneficiaries).toBe(1);
    expect(kpis.circlesWithoutSessions).toBe(2);
    expect(kpis.circlesWithoutOrganizers).toBe(2);
    expect(kpis.totalEnrolled).toBe(4);
    expect(kpis.activeEnrolled).toBe(3);
    expect(kpis.inactiveEnrolled).toBe(1);
    expect(kpis.totalBeneficiarySessions).toBe(6);
    expect(kpis.totalActualAttendances).toBe(3);
    expect(kpis.teachersCount).toBe(2);

    const byTeacher = groupQuranByTeacher(items);
    expect(byTeacher[0].teacherName).toBe('الشيخة شهد');
    expect(byTeacher[0].circlesCount).toBe(2);

    const bySegment = groupQuranBySegment(items);
    expect(bySegment).toHaveLength(2);
  });
});
