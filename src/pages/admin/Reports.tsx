import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Calendar, TrendingUp, Users, Activity, Award } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend
} from 'recharts';
import { useLanguage } from '@/contexts/LanguageContext';
import { useBranch } from '@/contexts/BranchContext';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { format, subMonths, startOfMonth, endOfMonth, startOfWeek, endOfWeek, startOfQuarter, endOfQuarter, startOfYear, endOfYear, getDaysInMonth } from 'date-fns';
import { normalizePhoneE164 } from '@/utils/phoneUtils';
import type { Database } from '@/integrations/supabase/types';
import type { SpreadsheetRow } from '@/utils/spreadsheetSecurity';
import { downloadCsv as saveCsv } from '@/utils/csv';
import { appendAoaSheet, appendJsonSheet, ensureXlsxFilename, loadXlsx } from '@/utils/xlsx';
import {
  fetchAllReportActivitySubmissions,
  REPORT_ACTIVITY_TYPE_COLUMNS,
  REPORT_COMMITTEE_COLUMNS,
  REPORT_PROFILE_COLUMNS,
  REPORT_TRAINER_COLUMNS,
  REPORT_USER_ROLE_COLUMNS,
} from '@/services/reportData.service';

type FollowupUserRow = Database['public']['Tables']['users_followup']['Row'];
type FollowupUserInsert = Database['public']['Tables']['users_followup']['Insert'];

type PieLabelProps = {
  cx?: number | string;
  cy?: number | string;
  midAngle?: number | string;
  innerRadius?: number | string;
  outerRadius?: number | string;
  value?: number | string;
  name?: number | string;
};

type SupervisorAverageTrendDatum = {
  month: string;
  average: number;
  supervisorsCount: number;
  totalCappedParticipations: number;
  totalUncappedParticipations: number;
  monthKey: string;
};

type TooltipPayload<T> = {
  payload: T;
};

type SupervisorAverageTooltipProps = {
  active?: boolean;
  payload?: TooltipPayload<SupervisorAverageTrendDatum>[];
};

interface Profile {
  id: string;
  full_name: string | null;
  full_name_ar: string | null;
  email: string;
  phone: string | null;
  total_points: number;
  level: string;
  activities_count: number;
  committee_id: string | null;
  attended_mini_camp?: boolean;
  attended_camp?: boolean;
  roles?: string[];
}

interface Committee {
  id: string;
  name: string;
  name_ar: string;
}

interface ActivitySubmission {
  id: string;
  volunteer_id: string;
  status: string;
  points_awarded: number;
  submitted_at: string;
  activity_type_id: string;
  location?: string;
  wore_vest?: boolean; // Track if volunteer wore vest during activity
  committee_id: string | null;
  description?: string | null;
  proof_url?: string | null;
  hours_spent?: number | null;
  participants_count?: number | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  rejection_reason?: string | null;
  created_at?: string;
  participant_type?: 'volunteer' | 'guest' | 'trainer';
  guest_name?: string | null;
  guest_phone?: string | null;
  trainer_id?: string | null;
}

interface ActivityType {
  id: string;
  name: string;
  name_ar: string;
  points: number;
}

/** Arabic month names for the attendance matrix sheet */
const ARABIC_MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];
const ENGLISH_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

async function downloadAttendanceMatrix(
  year: number,
  volunteers: { id: string | number; name: string; phone: string; phone2?: string | null }[],
  submissions: ActivitySubmission[],
  lang: string,
  profilesMap: Map<string, Profile>,
  trainers: { id: string; user_id: string | null; phone: string | null }[]
) {
  const phoneToUserId = new Map<string, string>();
  volunteers.forEach(v => {
    const p1 = normalizePhoneE164(v.phone || '');
    if (p1) phoneToUserId.set(p1, v.id.toString());
    const p2 = normalizePhoneE164(v.phone2 || '');
    if (p2) phoneToUserId.set(p2, v.id.toString());
  });

  const trainerById = new Map(trainers.map(trainer => [trainer.id, trainer]));
  const trainerByUserId = new Map(
    trainers
      .filter((trainer): trainer is { id: string; user_id: string; phone: string | null } => Boolean(trainer.user_id))
      .map(trainer => [trainer.user_id, trainer]),
  );
  const volunteerDays = new Map<string, Set<string>>();
  submissions.forEach(s => {
    const d = new Date(s.submitted_at);
    if (d.getFullYear() !== year) return;
    const dateKey = format(d, 'yyyy-MM-dd');
    
    // Extract phones for this submission
    const phones: string[] = [];
    if (s.guest_phone) phones.push(s.guest_phone);
    if (s.volunteer_id) {
       const p = profilesMap.get(s.volunteer_id);
       if (p && p.phone) phones.push(p.phone);
    }
    if (s.trainer_id) {
       const tr = trainerById.get(s.trainer_id);
       if (tr && tr.phone) phones.push(tr.phone);
    } else if (s.volunteer_id) {
       const tr = trainerByUserId.get(s.volunteer_id);
       if (tr && tr.phone) phones.push(tr.phone);
    }

    let matchedId: string | null = null;
    for (const p of phones) {
       const normalized = normalizePhoneE164(p);
       if (normalized && phoneToUserId.has(normalized)) {
          matchedId = phoneToUserId.get(normalized)!;
          break;
       }
    }

    if (matchedId) {
      if (!volunteerDays.has(matchedId)) volunteerDays.set(matchedId, new Set());
      volunteerDays.get(matchedId)!.add(dateKey);
    }
  });

  const monthDaysCounts: number[] = [];
  for (let m = 0; m < 12; m++) monthDaysCounts.push(getDaysInMonth(new Date(year, m, 1)));
  const monthNames = lang === 'ar' ? ARABIC_MONTHS : ENGLISH_MONTHS;
  const fixedCols = 3; // م, الاسم, التليفون (1-indexed in ExcelJS: cols 1, 2, 3)

  const rows: (string | number | null)[][] = [];
  const monthMerges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [];
  const headerRow: (string | number | null)[] = [
    lang === 'ar' ? 'م' : '#',
    lang === 'ar' ? 'الاسم' : 'Name',
    lang === 'ar' ? 'التليفون' : 'Phone',
  ];
  let monthStart = fixedCols;
  for (let m = 0; m < 12; m++) {
    headerRow.push(monthNames[m]);
    for (let d = 1; d < monthDaysCounts[m]; d++) headerRow.push(null);
    monthMerges.push({
      s: { r: 0, c: monthStart },
      e: { r: 0, c: monthStart + monthDaysCounts[m] - 1 },
    });
    monthStart += monthDaysCounts[m];
  }
  rows.push(headerRow);

  const dayRow: (string | number | null)[] = [null, null, null];
  for (let m = 0; m < 12; m++) {
    for (let d = 1; d <= monthDaysCounts[m]; d++) dayRow.push(d);
  }
  rows.push(dayRow);

  volunteers.forEach((vol, idx) => {
    const rowVals: (string | number)[] = [idx + 1, vol.name, vol.phone || ''];
    const days = volunteerDays.get(vol.id.toString());
    for (let m = 0; m < 12; m++) {
      for (let d = 1; d <= monthDaysCounts[m]; d++) {
        const ds = `${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        rowVals.push(days?.has(ds) ? 1 : '');
      }
    }
    rows.push(rowVals);
  });

  const { utils, writeFile } = await loadXlsx();
  const wb = utils.book_new();
  appendAoaSheet(utils, wb, rows, lang === 'ar' ? 'شيت المتابعة السنوي' : 'Yearly Attendance', (ws) => {
    ws['!cols'] = [
      { wch: 5 },
      { wch: 28 },
      { wch: 16 },
      ...Array.from({ length: monthDaysCounts.reduce((total, days) => total + days, 0) }, () => ({ wch: 4 })),
    ];
    ws['!rows'] = [{ hpt: 35 }, { hpt: 22 }];
    ws['!merges'] = [
      ...Array.from({ length: fixedCols }, (_, col) => ({
        s: { r: 0, c: col },
        e: { r: 1, c: col },
      })),
      ...monthMerges,
    ];
  });
  writeFile(wb, ensureXlsxFilename(`attendance_matrix_${year}.xlsx`));
}


interface Trainer {
  id: string;
  user_id: string | null;
  name_en: string;
  name_ar: string;
  phone: string | null;
}

export default function Reports() {
  const { t, language, isRTL } = useLanguage();
  const { activeBranch, canViewAllBranches } = useBranch();
  const branchFilter = canViewAllBranches ? (activeBranch?.id ?? null) : null;
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('reports');
  const [dateRange, setDateRange] = useState('month');
  const [archiveYear, setArchiveYear] = useState<number>(new Date().getFullYear());
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [committees, setCommittees] = useState<Committee[]>([]);
  const [submissions, setSubmissions] = useState<ActivitySubmission[]>([]);
  const [activityTypes, setActivityTypes] = useState<ActivityType[]>([]);
  const [trainers, setTrainers] = useState<Trainer[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Memoized maps for O(1) lookups
  const profilesMap = useMemo(() => new Map(profiles.map(p => [p.id, p])), [profiles]);
  const activityTypesMap = useMemo(() => new Map(activityTypes.map(a => [a.id, a])), [activityTypes]);
  const committeesMap = useMemo(() => new Map(committees.map(c => [c.id, c])), [committees]);
  const trainersById = useMemo(() => new Map(trainers.map(trainer => [trainer.id, trainer])), [trainers]);
  const trainersByUserId = useMemo(
    () => new Map(trainers.filter(trainer => trainer.user_id).map(trainer => [trainer.user_id as string, trainer])),
    [trainers],
  );

  // Pre-index submissions once by timestamp and yyyy-MM month key to avoid repeated Date allocations
  const { indexedSubmissions, submissionsByMonth } = useMemo(() => {
    const byMonth = new Map<string, ActivitySubmission[]>();
    const indexed = submissions.map(s => {
      const date = new Date(s.submitted_at);
      const timestamp = date.getTime();
      const monthKey = Number.isNaN(timestamp) ? '' : format(date, 'yyyy-MM');
      if (monthKey) {
        const bucket = byMonth.get(monthKey);
        if (bucket) {
          bucket.push(s);
        } else {
          byMonth.set(monthKey, [s]);
        }
      }
      return { submission: s, timestamp };
    });
    return { indexedSubmissions: indexed, submissionsByMonth: byMonth };
  }, [submissions]);

  const supervisorIds = useMemo(() => {
    const ids = new Set<string>();
    profiles.forEach(p => {
      if (['responsible', 'platinum', 'diamond'].includes(p.level || 'under_follow_up')) {
        ids.add(p.id);
      }
    });
    return ids;
  }, [profiles]);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      let profilesQuery = supabase.from('profiles').select(REPORT_PROFILE_COLUMNS).neq('full_name', 'RTC Admin');
      let committeesQuery = supabase.from('committees').select(REPORT_COMMITTEE_COLUMNS);
      let activityTypesQuery = supabase.from('activity_types').select(REPORT_ACTIVITY_TYPE_COLUMNS);
      let trainersQuery = supabase.from('trainers').select(REPORT_TRAINER_COLUMNS);

      if (branchFilter) {
        profilesQuery = profilesQuery.eq('branch_id', branchFilter);
        committeesQuery = committeesQuery.eq('branch_id', branchFilter);
        activityTypesQuery = activityTypesQuery.eq('branch_id', branchFilter);
        trainersQuery = trainersQuery.eq('branch_id', branchFilter);
      }

      const [profilesRes, committeesRes, submissionsRes, activityTypesRes, userRolesRes, trainersRes] = await Promise.all([
        profilesQuery,
        committeesQuery,
        fetchAllReportActivitySubmissions(1000, branchFilter),
        activityTypesQuery,
        supabase.from('user_roles').select(REPORT_USER_ROLE_COLUMNS),
        trainersQuery,
      ]);

      if (profilesRes.error) throw profilesRes.error;
      if (committeesRes.error) throw committeesRes.error;
      if (submissionsRes.error) throw submissionsRes.error;
      if (activityTypesRes.error) throw activityTypesRes.error;
      if (userRolesRes.error) throw userRolesRes.error;

      const profilesData = profilesRes.data || [];
      const submissionsData = submissionsRes.data || [];
      const userRolesData = userRolesRes.data || [];

      if (profilesData) {
        // Optimization: Create Maps for O(1) lookup
        const submissionCounts = new Map<string, number>();
        submissionsData.forEach(s => {
          if (s.volunteer_id) {
            submissionCounts.set(s.volunteer_id, (submissionCounts.get(s.volunteer_id) || 0) + 1);
          }
        });

        const userRolesMap = new Map<string, string[]>();
        userRolesData.forEach(r => {
          if (r.user_id) {
            const roles = userRolesMap.get(r.user_id) || [];
            roles.push(r.role);
            userRolesMap.set(r.user_id, roles);
          }
        });

        const enrichedProfiles: Profile[] = profilesData.map(profile => {
          const userRoles = userRolesMap.get(profile.id) || [];
          return {
            ...profile,
            total_points: profile.total_points ?? 0,
            level: profile.level ?? 'under_follow_up',
            activities_count: submissionCounts.get(profile.id) || 0,
            roles: userRoles
          };
        }).filter(p => !p.roles?.includes('admin') && !p.roles?.includes('executive'));
        setProfiles(enrichedProfiles);
      }

      if (committeesRes.data) setCommittees(committeesRes.data);
      if (submissionsRes.data) setSubmissions(submissionsRes.data as ActivitySubmission[]);
      if (activityTypesRes.data) setActivityTypes(activityTypesRes.data);
      if (trainersRes.data) setTrainers(trainersRes.data as Trainer[]);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setIsLoading(false);
    }
  }, [branchFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Get date range based on selection
  const getDateRange = useCallback(() => {
    const now = new Date();
    switch (dateRange) {
      case 'week':
        return { start: startOfWeek(now), end: endOfWeek(now) };
      case 'month':
        return { start: startOfMonth(now), end: endOfMonth(now) };
      case 'quarter':
        return { start: startOfQuarter(now), end: endOfQuarter(now) };
      case 'thirdYear':
        return { start: subMonths(startOfMonth(now), 3), end: endOfMonth(now) };
      case 'semi':
        return { start: subMonths(startOfMonth(now), 5), end: endOfMonth(now) };
      case 'year':
        return { start: startOfYear(now), end: endOfYear(now) };
      default:
        return { start: startOfMonth(now), end: endOfMonth(now) };
    }
  }, [dateRange]);

  // Helper function to get level name in Arabic for exports
  const getLevelName = (level: string): string => {
    const levelMap: Record<string, string> = {
      'under_follow_up': 'تحت المتابعة',
      'project_responsible': 'مشروع مسئول',
      'responsible': 'مسئول',
      'bronze': 'تحت المتابعة',
      'silver': 'تحت المتابعة',
      'gold': 'مشروع مسئول',
      'platinum': 'مسئول',
      'diamond': 'مسئول',
    };
    return levelMap[level] || 'تحت المتابعة';
  };

  // Helper function to get role name in Arabic
  const getRoleName = (role: string): string => {
    const roleMap: Record<string, string> = {
      'admin': 'مدير',
      'executive': 'المدير الفني',
      'branch_admin': 'أدمن الفرع',
      'supervisor': 'مشرف',
      'committee_leader': 'قائد لجنة',
      'volunteer': 'متطوع',
      'hr': 'HR',
      'head_hr': 'هيد HR',
      'head_caravans': 'رئيس القوافل',
      'head_events': 'رئيس الفعاليات',
      'head_production': 'رئيس الإنتاج',
      'head_fourth_year': 'رئيس السنة الرابعة',
    };
    return roleMap[role] || 'متطوع';
  };

  // Filter submissions by date range using pre-parsed timestamps
  const filteredSubmissions = useMemo(() => {
    const { start, end } = getDateRange();
    const startMs = start.getTime();
    const endMs = end.getTime();
    return indexedSubmissions
      .filter(item => item.timestamp >= startMs && item.timestamp <= endMs)
      .sort((a, b) => b.timestamp - a.timestamp)
      .map(item => item.submission);
  }, [indexedSubmissions, getDateRange]);

  // Committee distribution data
  const committeeData = useMemo(() => {
    const profilesByCommittee = new Map<string, Profile[]>();
    profiles.forEach(p => {
      if (p.committee_id) {
        const list = profilesByCommittee.get(p.committee_id) || [];
        list.push(p);
        profilesByCommittee.set(p.committee_id, list);
      }
    });

    return committees.map(committee => {
      const volunteers = profilesByCommittee.get(committee.id) || [];
      return {
        name: language === 'ar' ? committee.name_ar : committee.name,
        volunteers: volunteers.length,
        points: volunteers.reduce((sum, v) => sum + (v.total_points || 0), 0),
      };
    }).filter(c => c.volunteers > 0);
  }, [committees, profiles, language]);

  // Level distribution data
  const levelData = useMemo(() => {
    let underFollowUp = 0;
    let projectResponsible = 0;
    let responsible = 0;

    profiles.forEach(p => {
      const level = p.level || 'under_follow_up';
      if (['responsible', 'platinum', 'diamond'].includes(level)) {
        responsible++;
      } else if (['project_responsible', 'gold'].includes(level)) {
        projectResponsible++;
      } else {
        underFollowUp++;
      }
    });

    return [
      { name: t('level.under_follow_up'), value: underFollowUp, color: '#64748b' },
      { name: t('level.project_responsible'), value: projectResponsible, color: '#3b82f6' },
      { name: t('level.responsible'), value: responsible, color: '#9333ea' },
    ].filter(l => l.value > 0);
  }, [profiles, t]);

  const renderCustomLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, value }: PieLabelProps) => {
    if (
      typeof cx !== 'number' ||
      typeof cy !== 'number' ||
      typeof midAngle !== 'number' ||
      typeof innerRadius !== 'number' ||
      typeof outerRadius !== 'number'
    ) {
      return null;
    }

    const RADIAN = Math.PI / 180;
    const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
    const x = cx + radius * Math.cos(-midAngle * RADIAN);
    const y = cy + radius * Math.sin(-midAngle * RADIAN);

    return (
      <text
        x={x}
        y={y}
        fill="#ffffff"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={11}
        fontWeight={600}
      >
        {value ?? ''}
      </text>
    );
  };

  // Activity submissions over time (last 6 months) by Level
  const activityTrend = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const date = subMonths(new Date(), 5 - i);
    const monthKey = format(date, 'yyyy-MM');
    const monthSubmissions = submissionsByMonth.get(monthKey) || [];

    const counts = {
      under_follow_up: 0,
      project_responsible: 0,
      responsible: 0
    };

    monthSubmissions.forEach(s => {
      const volunteer = profilesMap.get(s.volunteer_id);
      if (volunteer) {
        const level = volunteer.level || 'under_follow_up';

        if (['responsible', 'platinum', 'diamond'].includes(level)) {
          counts.responsible++;
        } else if (['project_responsible', 'gold'].includes(level)) {
          counts.project_responsible++;
        } else {
          // Default to under_follow_up for others (bronze, silver, newbie, active, etc)
          counts.under_follow_up++;
        }
      }
    });
    return {
      month: format(date, 'MMM'),
      ...counts
    };
  }), [submissionsByMonth, profilesMap]);

  // Supervisor average participations in selected date range (capped at 8 per supervisor)
  const supervisorAverageSelectedRange = useMemo(() => {
    if (supervisorIds.size === 0) return 0;

    const countsBySupervisor = new Map<string, number>();
    filteredSubmissions.forEach(s => {
      if (supervisorIds.has(s.volunteer_id)) {
        countsBySupervisor.set(s.volunteer_id, (countsBySupervisor.get(s.volunteer_id) || 0) + 1);
      }
    });

    let totalCapped = 0;
    countsBySupervisor.forEach(count => {
      totalCapped += Math.min(count, 8);
    });

    return parseFloat((totalCapped / supervisorIds.size).toFixed(2));
  }, [supervisorIds, filteredSubmissions]);

  // Monthly average supervisor participations over last 6 months (capped at 8 per supervisor)
  const supervisorAverageTrend = useMemo<SupervisorAverageTrendDatum[]>(() => Array.from({ length: 6 }, (_, i) => {
    const date = subMonths(new Date(), 5 - i);
    const monthKey = format(date, 'yyyy-MM');
    const monthSubmissions = submissionsByMonth.get(monthKey) || [];
    const supervisorsCount = supervisorIds.size;

    let totalCapped = 0;
    let totalUncapped = 0;
    if (supervisorsCount > 0) {
      const countsBySupervisor = new Map<string, number>();
      monthSubmissions.forEach(s => {
        if (supervisorIds.has(s.volunteer_id)) {
          countsBySupervisor.set(s.volunteer_id, (countsBySupervisor.get(s.volunteer_id) || 0) + 1);
        }
      });
      countsBySupervisor.forEach(count => {
        totalCapped += Math.min(count, 8);
        totalUncapped += count;
      });
    }

    const average = supervisorsCount > 0 ? parseFloat((totalCapped / supervisorsCount).toFixed(2)) : 0;

    return {
      month: language === 'ar' ? ARABIC_MONTHS[date.getMonth()] : format(date, 'MMM'),
      average,
      supervisorsCount,
      totalCappedParticipations: totalCapped,
      totalUncappedParticipations: totalUncapped,
      monthKey,
    };
  }), [submissionsByMonth, supervisorIds, language]);

  // Top activities by submissions
  const activityStats = useMemo(() => {
    const counts = new Map<string, number>();
    filteredSubmissions.forEach(s => {
      counts.set(s.activity_type_id, (counts.get(s.activity_type_id) || 0) + 1);
    });

    return activityTypes.map(activity => {
      const count = counts.get(activity.id) || 0;
      return {
        name: language === 'ar' ? activity.name_ar : activity.name,
        count: count,
        points: activity.points,
      };
    }).filter(a => a.count > 0).sort((a, b) => b.count - a.count).slice(0, 5);
  }, [activityTypes, filteredSubmissions, language]);

  // CSV Export functions
  const downloadCSV = (data: SpreadsheetRow[], filename: string) => {
    if (data.length === 0) {
      toast.error(language === 'ar' ? 'لا توجد بيانات للتصدير' : 'No data to export');
      return;
    }

    saveCsv(data, `${filename}_${format(new Date(), 'yyyy-MM-dd')}.csv`);

    toast.success(language === 'ar' ? 'تم تصدير الملف بنجاح' : 'File exported successfully');
  };

  const handleExport = async (type: string) => {
    switch (type) {
      case 'volunteers': {
        const volunteersData = profiles.map(p => {
          const level = p.level || 'under_follow_up';
          const isResponsible = ['responsible', 'platinum', 'diamond'].includes(level);

          // Determine camp attendance status
          let campAttendance = '';
          if (!isResponsible) {
            if (p.attended_mini_camp || p.attended_camp) {
              campAttendance = language === 'ar' ? 'نعم' : 'Yes';
            } else {
              campAttendance = language === 'ar' ? 'لا' : 'No';
            }
          }

          // Get primary role (first non-volunteer role, or volunteer if that's all they have)
          const primaryRole = p.roles?.find(r => r !== 'volunteer') || p.roles?.[0] || 'volunteer';
          const roleDisplay = language === 'ar' ? getRoleName(primaryRole) : primaryRole;

          return {
            [language === 'ar' ? 'الاسم' : 'Name']: (language === 'ar' && p.full_name_ar) ? p.full_name_ar : (p.full_name || ''),
            [language === 'ar' ? 'البريد الإلكتروني' : 'Email']: p.email,
            [language === 'ar' ? 'رقم الهاتف' : 'Phone']: p.phone ? `'${p.phone}'` : '',
            [language === 'ar' ? 'الدرجة التطوعية' : 'Volunteer Degree']: getLevelName(level),
            [language === 'ar' ? 'الدور' : 'Role']: roleDisplay,
            [language === 'ar' ? 'حضر الكامب' : 'Attended Camp']: campAttendance,
            [language === 'ar' ? 'الأثر' : 'Impact']: p.total_points,
            [language === 'ar' ? 'عدد المشاركات' : 'Participations Count']: p.activities_count,
            [language === 'ar' ? 'اللجنة' : 'Committee']: (p.committee_id ? committeesMap.get(p.committee_id)?.[language === 'ar' ? 'name_ar' : 'name'] : '') || '',
          };
        });
        downloadCSV(volunteersData, 'volunteers');
        break;
      }

      case 'all_activities': {
        // All participations (trainers, volunteers, guests - everyone)
        const allReportData = filteredSubmissions.map(s => {
          const volunteer = profilesMap.get(s.volunteer_id);
          const activityType = activityTypesMap.get(s.activity_type_id);
          const committeeId = s.committee_id || volunteer?.committee_id;
          const committee = committeeId ? committeesMap.get(committeeId) : undefined;

          let locationStr = s.location || 'branch';
          if (locationStr === 'home' || locationStr === 'remote') locationStr = language === 'ar' ? 'من البيت' : 'Home';
          else if (locationStr === 'branch') locationStr = language === 'ar' ? 'الفرع' : 'Branch';

          const vestStatus = (s.location === 'home' || s.location === 'remote')
            ? (language === 'ar' ? 'من البيت' : 'From Home')
            : (s.location === 'branch'
              ? (s.wore_vest ? (language === 'ar' ? 'نعم' : 'Yes') : (language === 'ar' ? 'لا' : 'No'))
              : '');

          // Determine participant type and name - CHECK participant_type FIRST before profile lookup
          let participantType: string;
          let participantName = language === 'ar' ? 'غير معروف' : 'Unknown';
          let participantPhone = '';

          // Priority 1: Check if explicitly a trainer
          if (s.participant_type === 'trainer' || s.trainer_id) {
            participantType = language === 'ar' ? 'مدرب' : 'Trainer';
            // Try to find trainer by trainer_id first
            const linkedTrainer = s.trainer_id ? trainersById.get(s.trainer_id) : null;
            if (linkedTrainer) {
              participantName = language === 'ar' ? linkedTrainer.name_ar : linkedTrainer.name_en;
              participantPhone = linkedTrainer.phone || '';
            } else if (volunteer) {
              // Fallback to volunteer profile if trainer record not found
              const trainerByUserId = s.volunteer_id ? trainersByUserId.get(s.volunteer_id) : null;
              if (trainerByUserId) {
                participantName = language === 'ar' ? trainerByUserId.name_ar : trainerByUserId.name_en;
                participantPhone = trainerByUserId.phone || '';
              } else {
                participantName = (language === 'ar' && volunteer.full_name_ar) ? volunteer.full_name_ar : (volunteer.full_name || participantName);
                participantPhone = volunteer.phone || '';
              }
            } else if (s.guest_name) {
              // Fallback to guest_name if it was used as a backup
              participantName = s.guest_name;
              participantPhone = s.guest_phone || '';
            }
          }
          // Priority 2: Check if explicitly a guest (by participant_type or guest_name)
          else if (s.participant_type === 'guest' || s.guest_name) {
            participantType = language === 'ar' ? 'ضيف' : 'Guest';
            participantName = s.guest_name || participantName;
            participantPhone = s.guest_phone || '';
          }
          // Priority 3: Check if volunteer profile exists
          else if (volunteer) {
            participantType = language === 'ar' ? 'متطوع' : 'Volunteer';
            participantName = (language === 'ar' && volunteer.full_name_ar) ? volunteer.full_name_ar : (volunteer.full_name || participantName);
            participantPhone = volunteer.phone || '';
          }
          // Priority 4: Fallback for unknown (no volunteer_id and no guest_name)
          else {
            participantType = language === 'ar' ? 'غير معروف' : 'Unknown';
          }

          return {
            [language === 'ar' ? 'نوع المهمة' : 'Task Type']: activityType?.[language === 'ar' ? 'name_ar' : 'name'] || '',
            [language === 'ar' ? 'اللجنة' : 'Committee']: committee?.[language === 'ar' ? 'name_ar' : 'name'] || '',
            [language === 'ar' ? 'نوع المشارك' : 'Participant Type']: participantType,
            [language === 'ar' ? 'اسم المشارك' : 'Participant Name']: participantName,
            [language === 'ar' ? 'رقم الهاتف' : 'Phone']: participantPhone ? `'${participantPhone}'` : '',
            [language === 'ar' ? 'نوع المشاركة' : 'Participation Type']: locationStr,
            [language === 'ar' ? 'ارتدى الـ Vest' : 'Wore Vest']: vestStatus,
            [language === 'ar' ? 'الأثر' : 'Impact']: s.points_awarded || 0,
            [language === 'ar' ? 'تاريخ المشاركة' : 'Date']: format(new Date(s.submitted_at), 'yyyy-MM-dd'),
            [language === 'ar' ? 'الملاحظات' : 'Notes']: s.description || '',
            [language === 'ar' ? 'رابط الإثبات' : 'Proof Link']: s.proof_url || '',
          };
        });
        const volunteerSubmissions = filteredSubmissions.filter(s => profilesMap.has(s.volunteer_id));
        const volReportData = volunteerSubmissions.map(s => {
          const volunteer = profilesMap.get(s.volunteer_id);
          const activityType = activityTypesMap.get(s.activity_type_id);
          const committeeId = volunteer?.committee_id || s.committee_id;
          const committee = committeeId ? committeesMap.get(committeeId) : undefined;

          let locationStr = s.location || 'branch';
          if (locationStr === 'home' || locationStr === 'remote') locationStr = language === 'ar' ? 'من البيت' : 'Home';
          else if (locationStr === 'branch') locationStr = language === 'ar' ? 'الفرع' : 'Branch';

          const vestStatus = (s.location === 'home' || s.location === 'remote')
            ? (language === 'ar' ? 'من البيت' : 'From Home')
            : (s.location === 'branch'
              ? (s.wore_vest ? (language === 'ar' ? 'نعم' : 'Yes') : (language === 'ar' ? 'لا' : 'No'))
              : '');

          return {
            [language === 'ar' ? 'نوع المهمة' : 'Task Type']: activityType?.[language === 'ar' ? 'name_ar' : 'name'] || '',
            [language === 'ar' ? 'اللجنة' : 'Committee']: committee?.[language === 'ar' ? 'name_ar' : 'name'] || '',
            [language === 'ar' ? 'اسم المتطوع' : 'Volunteer Name']: (language === 'ar' && volunteer?.full_name_ar) ? volunteer.full_name_ar : (volunteer?.full_name || ''),
            [language === 'ar' ? 'رقم الهاتف' : 'Phone']: volunteer?.phone ? `'${volunteer.phone}'` : '',
            [language === 'ar' ? 'نوع المشاركة' : 'Participation Type']: locationStr,
            [language === 'ar' ? 'ارتدى الـ Vest' : 'Wore Vest']: vestStatus,
            [language === 'ar' ? 'الأثر' : 'Impact']: s.points_awarded || 0,
            [language === 'ar' ? 'تاريخ المشاركة' : 'Date']: format(new Date(s.submitted_at), 'yyyy-MM-dd'),
            [language === 'ar' ? 'الملاحظات' : 'Notes']: s.description || '',
            [language === 'ar' ? 'رابط الإثبات' : 'Proof Link']: s.proof_url || '',
          };
        });

        if (allReportData.length === 0) {
          toast.error(language === 'ar' ? 'لا توجد بيانات للتصدير' : 'No data to export');
          return;
        }

        // Build "مشاركة اليوم الواحد" sheet:
        // Same format as "مشاركات كلي" but deduplicated: each participant (volunteer/guest/trainer)
        // appears at most once per day — only their earliest submission that day is kept.
        const getParticipantKey = (s: ActivitySubmission) => {
          if (s.participant_type === 'guest' || s.guest_name)
            return `guest_${s.guest_name || s.guest_phone || s.id}`;
          if (s.participant_type === 'trainer' || s.trainer_id)
            return `trainer_${s.trainer_id || s.volunteer_id}`;
          return `vol_${s.volunteer_id}`;
        };
        const seenParticipantDays = new Set<string>();
        const oneDayReportData = [...filteredSubmissions]
          .sort((a, b) => new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime())
          .filter(s => {
            const dayKey = `${getParticipantKey(s)}_${format(new Date(s.submitted_at), 'yyyy-MM-dd')}`;
            if (seenParticipantDays.has(dayKey)) return false;
            seenParticipantDays.add(dayKey);
            return true;
          })
          .map(s => {
            const volunteer = profilesMap.get(s.volunteer_id);
            const activityType = activityTypesMap.get(s.activity_type_id);
            const committeeId = s.committee_id || volunteer?.committee_id;
            const committee = committeeId ? committeesMap.get(committeeId) : undefined;
            let locationStr = s.location || 'branch';
            if (locationStr === 'home' || locationStr === 'remote') locationStr = language === 'ar' ? 'من البيت' : 'Home';
            else if (locationStr === 'branch') locationStr = language === 'ar' ? 'الفرع' : 'Branch';
            const vestStatus = (s.location === 'home' || s.location === 'remote')
              ? (language === 'ar' ? 'من البيت' : 'From Home')
              : (s.location === 'branch'
                ? (s.wore_vest ? (language === 'ar' ? 'نعم' : 'Yes') : (language === 'ar' ? 'لا' : 'No'))
                : '');
            let participantType = language === 'ar' ? 'متطوع' : 'Volunteer';
            let participantName = language === 'ar' ? 'غير معروف' : 'Unknown';
            let participantPhone = '';
            if (s.participant_type === 'trainer' || s.trainer_id) {
              participantType = language === 'ar' ? 'مدرب' : 'Trainer';
              const linkedTrainer = s.trainer_id ? trainersById.get(s.trainer_id) : null;
              if (linkedTrainer) {
                participantName = language === 'ar' ? linkedTrainer.name_ar : linkedTrainer.name_en;
                participantPhone = linkedTrainer.phone || '';
              } else if (volunteer) {
                const trainerByUser = s.volunteer_id ? trainersByUserId.get(s.volunteer_id) : null;
                participantName = trainerByUser
                  ? (language === 'ar' ? trainerByUser.name_ar : trainerByUser.name_en)
                  : ((language === 'ar' && volunteer.full_name_ar) ? volunteer.full_name_ar : (volunteer.full_name || participantName));
                participantPhone = (trainerByUser?.phone || volunteer.phone) ?? '';
              } else if (s.guest_name) {
                participantName = s.guest_name;
                participantPhone = s.guest_phone || '';
              }
            } else if (s.participant_type === 'guest' || s.guest_name) {
              participantType = language === 'ar' ? 'ضيف' : 'Guest';
              participantName = s.guest_name || participantName;
              participantPhone = s.guest_phone || '';
            } else if (volunteer) {
              participantName = (language === 'ar' && volunteer.full_name_ar) ? volunteer.full_name_ar : (volunteer.full_name || participantName);
              participantPhone = volunteer.phone || '';
            } else {
              participantType = language === 'ar' ? 'غير معروف' : 'Unknown';
            }
            return {
              [language === 'ar' ? 'نوع المهمة' : 'Task Type']: activityType?.[language === 'ar' ? 'name_ar' : 'name'] || '',
              [language === 'ar' ? 'اللجنة' : 'Committee']: committee?.[language === 'ar' ? 'name_ar' : 'name'] || '',
              [language === 'ar' ? 'نوع المشارك' : 'Participant Type']: participantType,
              [language === 'ar' ? 'اسم المشارك' : 'Participant Name']: participantName,
              [language === 'ar' ? 'رقم الهاتف' : 'Phone']: participantPhone ? `'${participantPhone}'` : '',
              [language === 'ar' ? 'نوع المشاركة' : 'Participation Type']: locationStr,
              [language === 'ar' ? 'ارتدى الـ Vest' : 'Wore Vest']: vestStatus,
              [language === 'ar' ? 'الأثر' : 'Impact']: s.points_awarded || 0,
              [language === 'ar' ? 'تاريخ المشاركة' : 'Date']: format(new Date(s.submitted_at), 'yyyy-MM-dd'),
              [language === 'ar' ? 'الملاحظات' : 'Notes']: s.description || '',
              [language === 'ar' ? 'رابط الإثبات' : 'Proof Link']: s.proof_url || '',
            };
          });

        try {
          const { utils, writeFile } = await loadXlsx();
          const wb = utils.book_new();

          appendJsonSheet(utils, wb, allReportData, language === 'ar' ? 'مشاركات كلي' : 'All Participations');

          if (volReportData.length > 0) {
            appendJsonSheet(utils, wb, volReportData, language === 'ar' ? 'مشاركات المتطوعين' : 'Volunteers Participations');
          }

          if (oneDayReportData.length > 0) {
            appendJsonSheet(utils, wb, oneDayReportData, 'مشاركة اليوم الواحد');
          }



          const { start: allStart, end: allEnd } = getDateRange();
          const allDateStr = `${format(allStart, 'yyyy-MM-dd')}_to_${format(allEnd, 'yyyy-MM-dd')}`;

          writeFile(wb, ensureXlsxFilename(`all_participations_${allDateStr}.xlsx`));
          toast.success(language === 'ar' ? 'تم تصدير الملف بنجاح' : 'File exported successfully');
        } catch (error) {
          console.error('Export error:', error);
          toast.error(language === 'ar' ? 'فشل التصدير' : 'Export failed');
        }
        break;
      }




      case 'full':
        // Export all data as a comprehensive report
        // Temporarily disabled as requested
        toast.info(language === 'ar' ? 'التقرير فارغ حالياً' : 'Report is currently empty');
        break;
    }
  };

  // Calculate summary stats
  const totalVolunteers = profiles.length;
  const totalApprovedActivities = useMemo(() => filteredSubmissions.filter(s => s.status === 'approved').length, [filteredSubmissions]);
  const totalSubmissions = filteredSubmissions.length;

  // Calculate volunteers by level
  const volunteersByLevel = useMemo(() => {
    let under_follow_up = 0;
    let project_responsible = 0;
    let responsible = 0;

    profiles.forEach(p => {
      const level = p.level || 'under_follow_up';
      if (['responsible', 'platinum', 'diamond'].includes(level)) {
        responsible++;
      } else if (['project_responsible', 'gold'].includes(level)) {
        project_responsible++;
      } else {
        under_follow_up++;
      }
    });
    return { under_follow_up, project_responsible, responsible };
  }, [profiles]);

  const archiveMonths = useMemo(() => {
    const months: { date: Date; monthKey: string; label: string; submissions: ActivitySubmission[] }[] = [];
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth(); // 0-indexed

    const startMonth = 0; // Jan
    const endMonth = archiveYear === currentYear ? currentMonth : 11; // Dec

    for (let m = endMonth; m >= startMonth; m--) {
      const date = new Date(archiveYear, m, 1);
      const monthKey = format(date, 'yyyy-MM');
      const label =
        language === 'ar'
          ? new Intl.DateTimeFormat('ar-EG', { month: 'long', year: 'numeric' }).format(date)
          : format(date, 'MMMM yyyy');
      months.push({
        date,
        monthKey,
        label,
        submissions: submissionsByMonth.get(monthKey) || [],
      });
    }
    return months;
  }, [archiveYear, language, submissionsByMonth]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight break-words">{t('reports.title')}</h1>
          <p className="text-sm sm:text-base text-muted-foreground break-words">{t('reports.subtitle')}</p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-4 min-w-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList className="grid w-full grid-cols-2 sm:w-auto sm:inline-flex">
            <TabsTrigger value="reports">{t('reports.title')}</TabsTrigger>
            <TabsTrigger value="archive">{language === 'ar' ? 'الأرشيف' : 'Archive'}</TabsTrigger>
          </TabsList>

          {/* Date Picker - Only show for Reports tab */}
          {activeTab === 'reports' && (
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Select value={dateRange} onValueChange={setDateRange}>
                <SelectTrigger className="w-full sm:w-[160px]">
                  <Calendar className="h-4 w-4 shrink-0 ltr:mr-2 rtl:ml-2" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="week">{t('reports.thisWeek')}</SelectItem>
                  <SelectItem value="month">{t('reports.thisMonth')}</SelectItem>
                  <SelectItem value="thirdYear">{t('reports.thirdYear')}</SelectItem>
                  <SelectItem value="quarter">{t('reports.thisQuarter')}</SelectItem>
                  <SelectItem value="semi">{language === 'ar' ? 'نصف سنة' : 'Half Year'}</SelectItem>
                  <SelectItem value="year">{t('reports.thisYear')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <TabsContent value="reports" className="space-y-6 min-w-0">
          {/* Summary Stats */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            <Card className="h-full min-w-0 overflow-hidden">
              <CardContent className="p-4 sm:p-6 flex items-center h-full">
                <div className="flex items-center gap-3 sm:gap-4 w-full min-w-0">
                  <div className="rounded-full bg-primary/10 p-2.5 sm:p-3 shrink-0">
                    <Users className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm text-muted-foreground leading-snug break-words">{t('admin.totalVolunteers')}</p>
                    <p className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5 truncate">{totalVolunteers}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card className="h-full min-w-0 overflow-hidden">
              <CardContent className="p-4 sm:p-6 flex items-center h-full">
                <div className="flex items-center gap-3 sm:gap-4 w-full min-w-0">
                  <div className="rounded-full bg-success/10 p-2.5 sm:p-3 shrink-0">
                    <Activity className="h-5 w-5 sm:h-6 sm:w-6 text-success" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm text-muted-foreground leading-snug break-words">{t('admin.totalActivities')}</p>
                    <p className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5 truncate">{totalApprovedActivities}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card className="h-full min-w-0 overflow-hidden">
              <CardContent className="p-4 sm:p-6 flex items-center h-full">
                <div className="flex items-center gap-3 sm:gap-4 w-full min-w-0">
                  <div className="rounded-full bg-warning/10 p-2.5 sm:p-3 shrink-0">
                    <Award className="h-5 w-5 sm:h-6 sm:w-6 text-warning" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm text-muted-foreground leading-snug break-words">{language === 'ar' ? 'إجمالي المشاركات' : 'Total Submissions'}</p>
                    <p className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5 truncate">{totalSubmissions.toLocaleString()}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card className="h-full min-w-0 overflow-hidden">
              <CardContent className="p-4 sm:p-6 flex items-center h-full">
                <div className="flex items-center gap-3 sm:gap-4 w-full min-w-0">
                  <div className="rounded-full bg-purple-100 dark:bg-purple-900/20 p-2.5 sm:p-3 shrink-0">
                    <TrendingUp className="h-5 w-5 sm:h-6 sm:w-6 text-purple-600 dark:text-purple-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm text-muted-foreground leading-snug break-words">
                      {language === 'ar' ? 'متوسط مشاركات المسؤولين' : 'Supervisors Avg. Participations'}
                    </p>
                    <p className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5 truncate">{supervisorAverageSelectedRange}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Volunteers by Level */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
            <Card className="h-full min-w-0 overflow-hidden">
              <CardContent className="p-4 sm:p-6 flex items-center h-full">
                <div className="flex items-center gap-3 sm:gap-4 w-full min-w-0">
                  <div className="rounded-full bg-slate-500/10 p-2.5 sm:p-3 shrink-0">
                    <Activity className="h-5 w-5 sm:h-6 sm:w-6 text-slate-500" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm text-muted-foreground leading-snug break-words">{t('level.under_follow_up')}</p>
                    <p className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5 truncate">{volunteersByLevel.under_follow_up}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card className="h-full min-w-0 overflow-hidden">
              <CardContent className="p-4 sm:p-6 flex items-center h-full">
                <div className="flex items-center gap-3 sm:gap-4 w-full min-w-0">
                  <div className="rounded-full bg-blue-500/10 p-2.5 sm:p-3 shrink-0">
                    <Activity className="h-5 w-5 sm:h-6 sm:w-6 text-blue-500" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm text-muted-foreground leading-snug break-words">{t('level.project_responsible')}</p>
                    <p className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5 truncate">{volunteersByLevel.project_responsible}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card className="h-full min-w-0 overflow-hidden">
              <CardContent className="p-4 sm:p-6 flex items-center h-full">
                <div className="flex items-center gap-3 sm:gap-4 w-full min-w-0">
                  <div className="rounded-full bg-purple-600/10 p-2.5 sm:p-3 shrink-0">
                    <Activity className="h-5 w-5 sm:h-6 sm:w-6 text-purple-600" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm text-muted-foreground leading-snug break-words">{t('level.responsible')}</p>
                    <p className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5 truncate">{volunteersByLevel.responsible}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
            {/* Level Distribution */}
            <Card className="h-full min-w-0 overflow-hidden flex flex-col">
              <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-4">
                <CardTitle className="text-lg sm:text-xl leading-snug break-words">{t('reports.levelDistribution')}</CardTitle>
              </CardHeader>
              <CardContent className="p-4 sm:p-6 pt-2 sm:pt-0 flex-1 flex flex-col justify-between gap-4">
                {levelData.length === 0 ? (
                  <div className="flex items-center justify-center h-[240px] text-muted-foreground">
                    {language === 'ar' ? 'لا توجد بيانات' : 'No data available'}
                  </div>
                ) : (
                  <>
                    <div className="h-[220px] sm:h-[250px] w-full min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={levelData}
                            cx="50%"
                            cy="50%"
                            innerRadius="42%"
                            outerRadius="72%"
                            paddingAngle={5}
                            dataKey="value"
                            label={renderCustomLabel}
                            labelLine={false}
                          >
                            {levelData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              backgroundColor: 'hsl(var(--card))',
                              border: '1px solid hsl(var(--border))',
                              borderRadius: '8px'
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                      {levelData.map((item) => {
                        const pct = totalVolunteers > 0 ? Math.round((item.value / totalVolunteers) * 100) : 0;
                        return (
                          <div
                            key={item.name}
                            className="flex items-center justify-between sm:flex-col sm:items-start gap-2 rounded-lg border bg-muted/30 px-3 py-2 min-w-0"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: item.color }}
                              />
                              <span className="text-xs font-medium text-muted-foreground truncate">
                                {item.name}
                              </span>
                            </div>
                            <div className="flex items-baseline gap-1.5 shrink-0">
                              <span className="text-sm font-bold">{item.value}</span>
                              <span className="text-[11px] text-muted-foreground">({pct}%)</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Activity Trend */}
            <Card className="h-full min-w-0 overflow-hidden flex flex-col">
              <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-4">
                <CardTitle className="text-lg sm:text-xl leading-snug break-words">{t('reports.activityTrend')}</CardTitle>
              </CardHeader>
              <CardContent className="p-4 sm:p-6 pt-2 sm:pt-0 flex-1 flex flex-col justify-between">
                <div className="h-[250px] sm:h-[300px] w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={activityTrend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                      <XAxis dataKey="month" className="text-xs" />
                      <YAxis className="text-xs" width={36} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px'
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                      <Line
                        type="monotone"
                        dataKey="under_follow_up"
                        stroke="#64748b"
                        strokeWidth={2}
                        name={t('level.under_follow_up')}
                      />
                      <Line
                        type="monotone"
                        dataKey="project_responsible"
                        stroke="#3b82f6"
                        strokeWidth={2}
                        name={t('level.project_responsible')}
                      />
                      <Line
                        type="monotone"
                        dataKey="responsible"
                        stroke="#9333ea"
                        strokeWidth={2}
                        name={t('level.responsible')}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Top Activities */}
            <Card className="h-full min-w-0 overflow-hidden flex flex-col">
              <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-4">
                <CardTitle className="text-lg sm:text-xl leading-snug break-words">{t('reports.topActivities')}</CardTitle>
              </CardHeader>
              <CardContent className="p-4 sm:p-6 pt-2 sm:pt-0 flex-1">
                <div className="space-y-3 sm:space-y-4">
                  {activityStats.length === 0 ? (
                    <div className="flex items-center justify-center h-32 text-muted-foreground">
                      {language === 'ar' ? 'لا توجد أنشطة بعد' : 'No activities yet'}
                    </div>
                  ) : (
                    activityStats.map((activity, index) => (
                      <div key={activity.name} className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <span className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs sm:text-sm font-bold">
                          {index + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm sm:text-base font-medium truncate">{activity.name}</p>
                          <p className="text-xs sm:text-sm text-muted-foreground truncate">
                            {activity.count} {language === 'ar' ? 'مشاركة' : 'submissions'} • {activity.points} {t('common.points')}
                          </p>
                        </div>
                        <div className="h-2 w-16 sm:w-24 shrink-0 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full bg-primary rounded-full"
                            style={{ width: `${(activity.count / activityStats[0].count) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Supervisor Average Participations Trend Chart */}
            <Card className="h-full min-w-0 overflow-hidden flex flex-col">
              <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-4">
                <CardTitle className="text-lg sm:text-xl leading-snug break-words">
                  {language === 'ar' ? 'معدل متوسط مشاركات المسؤولين' : 'Supervisors Average Participations Trend'}
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm leading-relaxed break-words">
                  {language === 'ar'
                    ? 'متوسط مشاركات درجة مسئول شهرياً (بحد أقصى 8 مشاركات للمسؤول الواحد)'
                    : 'Monthly average participations for supervisor level (capped at 8 per supervisor)'}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-6 pt-2 sm:pt-0 flex-1 flex flex-col justify-between">
                <div className="h-[250px] sm:h-[300px] w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={supervisorAverageTrend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                      <XAxis dataKey="month" className="text-xs" />
                      <YAxis className="text-xs" width={36} />
                      <Tooltip
                        content={({ active, payload }: SupervisorAverageTooltipProps) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            return (
                              <div className="rounded-lg border bg-card p-3 shadow-md space-y-1 text-xs sm:text-sm max-w-[260px]">
                                <p className="font-semibold">{data.month}</p>
                                <p className="text-purple-600 dark:text-purple-400 font-medium">
                                  {language === 'ar' ? 'متوسط المشاركات: ' : 'Average: '}
                                  {data.average}
                                </p>
                                <p className="text-muted-foreground">
                                  {language === 'ar' ? 'عدد المسئولين: ' : 'Supervisors: '}
                                  {data.supervisorsCount}
                                </p>
                                <p className="text-muted-foreground">
                                  {language === 'ar' ? 'إجمالي المشاركات (المحددة بـ 8): ' : 'Total Capped Participations: '}
                                  {data.totalCappedParticipations}
                                </p>
                                <p className="text-muted-foreground">
                                  {language === 'ar' ? 'إجمالي المشاركات الفعلي: ' : 'Total Actual Participations: '}
                                  {data.totalUncappedParticipations}
                                </p>
                                <div className="pt-1 border-t mt-1 text-[11px] text-primary font-medium animate-pulse">
                                  {language === 'ar'
                                    ? 'اضغط على العمود للانتقال والتصفية'
                                    : 'Click column to view & filter'}
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                      <Bar
                        dataKey="average"
                        fill="#9333ea"
                        radius={[4, 4, 0, 0]}
                        name={language === 'ar' ? 'متوسط المشاركات' : 'Average Participations'}
                        onClick={(data) => {
                          if (data && data.monthKey) {
                            navigate(`/hr/submissions?level=responsible&month=${data.monthKey}`);
                          }
                        }}
                        className="cursor-pointer"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Export Options */}
          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-4">
              <CardTitle className="text-lg sm:text-xl leading-snug break-words">{t('reports.exportData')}</CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-2 sm:pt-0">
              <div className="grid gap-3 sm:gap-4 grid-cols-1">
                <Button
                  variant="outline"
                  className="w-full justify-start h-auto min-h-[44px] py-3 px-3 sm:px-4 whitespace-normal text-start"
                  onClick={() => handleExport('volunteers')}
                >
                  <Download className="h-4 w-4 shrink-0 ltr:mr-2 rtl:ml-2" />
                  <span className="min-w-0 flex-1 break-words">{t('reports.volunteerList')}</span>
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start h-auto min-h-[44px] py-3 px-3 sm:px-4 whitespace-normal text-start"
                  onClick={() => handleExport('all_activities')}
                >
                  <Download className="h-4 w-4 shrink-0 ltr:mr-2 rtl:ml-2" />
                  <span className="min-w-0 flex-1 flex flex-col items-start text-start sm:flex-row sm:items-center gap-1 break-words">
                    <span>{language === 'ar' ? 'شيت مشاركات كلي والمطوعين' : 'All & Volunteer Participations'}</span>
                    <span className="text-xs opacity-70">
                      ({(() => {
                        const { start, end } = getDateRange();
                        return `${format(start, 'MM/dd')} - ${format(end, 'MM/dd')}`;
                      })()})
                    </span>
                  </span>
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start h-auto min-h-[44px] py-3 px-3 sm:px-4 whitespace-normal text-start"
                  onClick={async () => {
                  toast.info(language === 'ar' ? 'جاري تحضير شيت المتابعة...' : 'Preparing attendance sheet...');
                  try {
                    const matrixYear = new Date().getFullYear();
                    
                    // Fetch ALL users_followup rows (paginated to bypass 1000-row limit)
                    const { count: fuCount } = await supabase
                      .from('users_followup')
                      .select('*', { count: 'exact', head: true });
                    
                    let followupUsers: FollowupUserRow[] = [];
                    const fuTotal = fuCount ?? 0;
                    const fuPageSize = 1000;
                    const promises = [];
                    for (let from = 0; from < fuTotal; from += fuPageSize) {
                      const to = Math.min(from + fuPageSize - 1, fuTotal - 1);
                      promises.push(
                        supabase
                          .from('users_followup')
                          .select('*')
                          .order('id', { ascending: true })
                          .range(from, to)
                      );
                    }

                    const results = await Promise.all(promises);
                    for (const res of results) {
                      if (res.error) throw res.error;
                      if (res.data) followupUsers = followupUsers.concat(res.data);
                    }
                    if (!followupUsers) throw new Error('fetch error');
                    
                    const currentUsers = followupUsers || [];
                    const newUsersToInsert: FollowupUserInsert[] = [];
                    // Map phone → existing user name (to preserve original names)
                    const phoneToExistingUser = new Map<string, string>();
                    
                    currentUsers.forEach(u => {
                       if (u.phone_1) phoneToExistingUser.set(normalizePhoneE164(u.phone_1) || u.phone_1, u.full_name);
                       if (u.phone_2) phoneToExistingUser.set(normalizePhoneE164(u.phone_2) || u.phone_2, u.full_name);
                    });

                    submissions.forEach(s => {
                        let participantName = '';
                        const phones: string[] = [];
                        
                        // guest
                        if (s.guest_name || s.guest_phone) {
                           participantName = s.guest_name || '';
                           if (s.guest_phone) phones.push(s.guest_phone);
                        }
                        
                        // volunteer
                        if (s.volunteer_id) {
                           const p = profilesMap.get(s.volunteer_id);
                           if (p) {
                             if (!participantName) participantName = p.full_name_ar || p.full_name || '';
                             if (p.phone) phones.push(p.phone);
                           }
                        }
                        
                        // trainer
                        if (s.trainer_id) {
                           const tr = trainersById.get(s.trainer_id);
                           if (tr) {
                             if (!participantName) participantName = tr.name_ar || tr.name_en;
                             if (tr.phone) phones.push(tr.phone);
                           }
                        } else if (s.volunteer_id) {
                           const tr = trainersByUserId.get(s.volunteer_id);
                           if (tr) {
                             if (!participantName) participantName = tr.name_ar || tr.name_en;
                             if (tr.phone) phones.push(tr.phone);
                           }
                        }

                        if (!participantName) participantName = 'غير معروف';

                        // Normalize phone numbers to E.164 using the centralized utility
                        const cleanPhones = phones.map(p => normalizePhoneE164(p)).filter(p => p.length > 0);
                        
                        // Check if we already have this user (by phone)
                        let found = false;
                        for (const p of cleanPhones) {
                           if (phoneToExistingUser.has(p)) {
                              found = true;
                              // Phone exists → keep the OLD name from users_followup, don't update
                              break;
                           }
                        }

                        if (!found && cleanPhones.length > 0) {
                           const primaryPhone = cleanPhones[0];
                           // Mark as seen so we don't insert duplicates within the same batch
                           phoneToExistingUser.set(primaryPhone, participantName);
                           
                           let branchName = s.location || 'الفرع';
                           if (branchName === 'home') branchName = 'من البيت';
                           else if (branchName === 'remote') branchName = 'عن بعد';
                           else if (branchName === 'branch') branchName = 'الفرع';
                           
                           newUsersToInsert.push({
                              full_name: participantName,
                              phone_1: primaryPhone,
                              phone_2: cleanPhones[1] || null,
                              branch: branchName
                           });
                        }
                    });

                    if (newUsersToInsert.length > 0) {
                       const { data: insertedUsers, error: insertError } = await supabase
                          .from('users_followup')
                          .insert(newUsersToInsert)
                          .select();
                          
                       if (insertError) {
                          console.error('Error inserting missing users:', insertError);
                       } else if (insertedUsers) {
                          currentUsers.push(...insertedUsers);
                       }
                    }

                    if (currentUsers.length === 0) {
                        toast.error(language === 'ar' ? 'جدول المتابعة فارغ!' : 'Follow-up table is empty!');
                        return;
                    }

                    const volList = currentUsers
                      .filter(u => !u.status || u.status === 'approved')
                      .map(u => ({
                        id: u.id,
                        name: u.full_name,
                        phone: u.phone_1,
                        phone2: u.phone_2
                      }));

                    await downloadAttendanceMatrix(matrixYear, volList, submissions, language, profilesMap, trainers);
                    toast.success(language === 'ar' ? 'تم تصدير شيت المتابعة بنجاح' : 'Attendance sheet exported successfully');
                  } catch (err) {
                    console.error('Matrix export error:', err);
                    toast.error(language === 'ar' ? 'حدث خطأ أثناء التصدير' : 'An error occurred during export');
                  }
                }}>
                  <Download className="h-4 w-4 shrink-0 ltr:mr-2 rtl:ml-2" />
                  <span className="min-w-0 flex-1 flex flex-col items-start text-start sm:flex-row sm:items-center gap-1 break-words">
                    <span>{language === 'ar' ? 'شيت المتابعة السنوي' : 'Yearly Attendance Matrix'}</span>
                    <span className="text-xs opacity-70">({new Date().getFullYear()})</span>
                  </span>
                </Button>

              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="archive" className="space-y-6 min-w-0">
          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between space-y-0 p-4 sm:p-6">
              <div className="min-w-0">
                <CardTitle className="text-lg sm:text-xl leading-snug break-words">{language === 'ar' ? 'أرشيف التقارير' : 'Reports Archive'}</CardTitle>
                <CardDescription className="text-xs sm:text-sm mt-1 break-words">{language === 'ar' ? 'تنزيل تقارير الشهور السابقة' : 'Download reports from previous months'}</CardDescription>
              </div>
              <Select value={archiveYear.toString()} onValueChange={(v) => setArchiveYear(parseInt(v))}>
                <SelectTrigger className="w-full sm:w-[120px] shrink-0">
                  <Calendar className="h-4 w-4 shrink-0 ltr:mr-2 rtl:ml-2" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: Math.max(1, new Date().getFullYear() - 2026 + 1) }, (_, i) => new Date().getFullYear() - i).map(y => (
                    <SelectItem key={y} value={y.toString()}>{y}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0">
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                  {archiveMonths.map(({ date, monthKey, label, submissions: monthSubmissions }) => (
                    <div
                      key={monthKey}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 sm:p-4 border rounded-lg hover:bg-muted/50 transition-colors min-w-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium truncate">{label}</p>
                        <p className="text-xs sm:text-sm text-muted-foreground">
                          {monthSubmissions.length} {language === 'ar' ? 'مشاركة' : 'submissions'}
                        </p>
                      </div>
                      <Button variant="outline" size="sm" className="shrink-0" onClick={async () => {
                        toast.info(language === 'ar' ? 'جاري تحضير التقرير...' : 'Preparing report...');

                        const allReportData = monthSubmissions.map(s => {
                          const volunteer = profilesMap.get(s.volunteer_id);
                          const activityType = activityTypesMap.get(s.activity_type_id);
                          const committeeId = s.committee_id || volunteer?.committee_id;
                          const committee = committeeId ? committeesMap.get(committeeId) : undefined;

                          let locationStr = s.location || 'branch';
                          if (locationStr === 'home' || locationStr === 'remote') locationStr = language === 'ar' ? 'من البيت' : 'Home';
                          else if (locationStr === 'branch') locationStr = language === 'ar' ? 'الفرع' : 'Branch';

                          const vestStatus = (s.location === 'home' || s.location === 'remote')
                            ? (language === 'ar' ? 'من البيت' : 'From Home')
                            : (s.location === 'branch'
                              ? (s.wore_vest ? (language === 'ar' ? 'نعم' : 'Yes') : (language === 'ar' ? 'لا' : 'No'))
                              : '');

                          let participantType: string;
                          let participantName = language === 'ar' ? 'غير معروف' : 'Unknown';
                          let participantPhone = '';

                          if (s.participant_type === 'guest' || s.guest_name) {
                            participantType = language === 'ar' ? 'ضيف' : 'Guest';
                            participantName = s.guest_name || participantName;
                            participantPhone = s.guest_phone || '';
                          } else if (s.participant_type === 'trainer' || s.trainer_id) {
                            participantType = language === 'ar' ? 'مدرب' : 'Trainer';
                            const linkedTrainer = s.trainer_id ? trainersById.get(s.trainer_id) : null;
                            if (linkedTrainer) {
                              participantName = language === 'ar' ? linkedTrainer.name_ar : linkedTrainer.name_en;
                              participantPhone = linkedTrainer.phone || '';
                            } else if (volunteer) {
                              const trainerByUserId = s.volunteer_id ? trainersByUserId.get(s.volunteer_id) : null;
                              if (trainerByUserId) {
                                participantName = language === 'ar' ? trainerByUserId.name_ar : trainerByUserId.name_en;
                                participantPhone = trainerByUserId.phone || '';
                              } else {
                                participantName = (language === 'ar' && volunteer.full_name_ar) ? volunteer.full_name_ar : (volunteer.full_name || participantName);
                                participantPhone = volunteer.phone || '';
                              }
                            }
                          } else if (volunteer) {
                            participantType = language === 'ar' ? 'متطوع' : 'Volunteer';
                            participantName = (language === 'ar' && volunteer.full_name_ar) ? volunteer.full_name_ar : (volunteer.full_name || participantName);
                            participantPhone = volunteer.phone || '';
                          } else {
                            participantType = language === 'ar' ? 'غير معروف' : 'Unknown';
                          }

                          return {
                            [language === 'ar' ? 'نوع المهمة' : 'Task Type']: activityType?.[language === 'ar' ? 'name_ar' : 'name'] || '',
                            [language === 'ar' ? 'اللجنة' : 'Committee']: committee?.[language === 'ar' ? 'name_ar' : 'name'] || '',
                            [language === 'ar' ? 'نوع المشارك' : 'Participant Type']: participantType,
                            [language === 'ar' ? 'اسم المشارك' : 'Participant Name']: participantName,
                            [language === 'ar' ? 'رقم الهاتف' : 'Phone']: participantPhone ? `'${participantPhone}'` : '',
                            [language === 'ar' ? 'نوع المشاركة' : 'Participation Type']: locationStr,
                            [language === 'ar' ? 'ارتدى الـ Vest' : 'Wore Vest']: vestStatus,
                            [language === 'ar' ? 'الأثر' : 'Impact']: s.points_awarded || 0,
                            [language === 'ar' ? 'تاريخ المشاركة' : 'Date']: format(new Date(s.submitted_at), 'yyyy-MM-dd'),
                            [language === 'ar' ? 'الملاحظات' : 'Notes']: s.description || '',
                            [language === 'ar' ? 'رابط الإثبات' : 'Proof Link']: s.proof_url || '',
                          };
                        });

                        const volunteerSubmissions = monthSubmissions.filter(s => profilesMap.has(s.volunteer_id));
                        const volReportData = volunteerSubmissions.map(s => {
                          const volunteer = profilesMap.get(s.volunteer_id);
                          const activityType = activityTypesMap.get(s.activity_type_id);
                          const committeeId = volunteer?.committee_id || s.committee_id;
                          const committee = committeeId ? committeesMap.get(committeeId) : undefined;

                          let locationStr = s.location || 'branch';
                          if (locationStr === 'home' || locationStr === 'remote') locationStr = language === 'ar' ? 'من البيت' : 'Home';
                          else if (locationStr === 'branch') locationStr = language === 'ar' ? 'الفرع' : 'Branch';

                          const vestStatus = (s.location === 'home' || s.location === 'remote')
                            ? (language === 'ar' ? 'من البيت' : 'From Home')
                            : (s.location === 'branch'
                              ? (s.wore_vest ? (language === 'ar' ? 'نعم' : 'Yes') : (language === 'ar' ? 'لا' : 'No'))
                              : '');

                          return {
                            [language === 'ar' ? 'نوع المهمة' : 'Task Type']: activityType?.[language === 'ar' ? 'name_ar' : 'name'] || '',
                            [language === 'ar' ? 'اللجنة' : 'Committee']: committee?.[language === 'ar' ? 'name_ar' : 'name'] || '',
                            [language === 'ar' ? 'اسم المتطوع' : 'Volunteer Name']: (language === 'ar' && volunteer?.full_name_ar) ? volunteer.full_name_ar : (volunteer?.full_name || ''),
                            [language === 'ar' ? 'رقم الهاتف' : 'Phone']: volunteer?.phone ? `'${volunteer.phone}'` : '',
                            [language === 'ar' ? 'نوع المشاركة' : 'Participation Type']: locationStr,
                            [language === 'ar' ? 'ارتدى الـ Vest' : 'Wore Vest']: vestStatus,
                            [language === 'ar' ? 'الأثر' : 'Impact']: s.points_awarded || 0,
                            [language === 'ar' ? 'تاريخ المشاركة' : 'Date']: format(new Date(s.submitted_at), 'yyyy-MM-dd'),
                            [language === 'ar' ? 'الملاحظات' : 'Notes']: s.description || '',
                            [language === 'ar' ? 'رابط الإثبات' : 'Proof Link']: s.proof_url || '',
                          };
                        });

                        if (allReportData.length === 0) {
                          toast.error(language === 'ar' ? 'لا توجد بيانات للتصدير' : 'No data to export');
                          return;
                        }

                        // Build "مشاركة اليوم الواحد" sheet for archive:
                        // Same format as "مشاركات كلي", each participant appears once per day (earliest).
                        const getArchiveParticipantKey = (s: ActivitySubmission) => {
                          if (s.participant_type === 'guest' || s.guest_name)
                            return `guest_${s.guest_name || s.guest_phone || s.id}`;
                          if (s.participant_type === 'trainer' || s.trainer_id)
                            return `trainer_${s.trainer_id || s.volunteer_id}`;
                          return `vol_${s.volunteer_id}`;
                        };
                        const seenArchiveDays = new Set<string>();
                        const archiveOneDayData = [...monthSubmissions]
                          .sort((a, b) => new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime())
                          .filter(s => {
                            const dayKey = `${getArchiveParticipantKey(s)}_${format(new Date(s.submitted_at), 'yyyy-MM-dd')}`;
                            if (seenArchiveDays.has(dayKey)) return false;
                            seenArchiveDays.add(dayKey);
                            return true;
                          })
                          .map(s => {
                            const volunteer = profilesMap.get(s.volunteer_id);
                            const activityType = activityTypesMap.get(s.activity_type_id);
                            const committeeId = s.committee_id || volunteer?.committee_id;
                            const committee = committeeId ? committeesMap.get(committeeId) : undefined;
                            let locationStr = s.location || 'branch';
                            if (locationStr === 'home' || locationStr === 'remote') locationStr = language === 'ar' ? 'من البيت' : 'Home';
                            else if (locationStr === 'branch') locationStr = language === 'ar' ? 'الفرع' : 'Branch';
                            const vestStatus = (s.location === 'home' || s.location === 'remote')
                              ? (language === 'ar' ? 'من البيت' : 'From Home')
                              : (s.location === 'branch'
                                ? (s.wore_vest ? (language === 'ar' ? 'نعم' : 'Yes') : (language === 'ar' ? 'لا' : 'No'))
                                : '');
                            let participantType = language === 'ar' ? 'متطوع' : 'Volunteer';
                            let participantName = language === 'ar' ? 'غير معروف' : 'Unknown';
                            let participantPhone = '';
                            if (s.participant_type === 'guest' || s.guest_name) {
                              participantType = language === 'ar' ? 'ضيف' : 'Guest';
                              participantName = s.guest_name || participantName;
                              participantPhone = s.guest_phone || '';
                            } else if (s.participant_type === 'trainer' || s.trainer_id) {
                              participantType = language === 'ar' ? 'مدرب' : 'Trainer';
                              const linkedTrainer = s.trainer_id ? trainersById.get(s.trainer_id) : null;
                              if (linkedTrainer) {
                                participantName = language === 'ar' ? linkedTrainer.name_ar : linkedTrainer.name_en;
                                participantPhone = linkedTrainer.phone || '';
                              } else if (volunteer) {
                                const trainerByUser = s.volunteer_id ? trainersByUserId.get(s.volunteer_id) : null;
                                participantName = trainerByUser
                                  ? (language === 'ar' ? trainerByUser.name_ar : trainerByUser.name_en)
                                  : ((language === 'ar' && volunteer.full_name_ar) ? volunteer.full_name_ar : (volunteer.full_name || participantName));
                                participantPhone = (trainerByUser?.phone || volunteer.phone) ?? '';
                              }
                            } else if (volunteer) {
                              participantName = (language === 'ar' && volunteer.full_name_ar) ? volunteer.full_name_ar : (volunteer.full_name || participantName);
                              participantPhone = volunteer.phone || '';
                            } else {
                              participantType = language === 'ar' ? 'غير معروف' : 'Unknown';
                            }
                            return {
                              [language === 'ar' ? 'نوع المهمة' : 'Task Type']: activityType?.[language === 'ar' ? 'name_ar' : 'name'] || '',
                              [language === 'ar' ? 'اللجنة' : 'Committee']: committee?.[language === 'ar' ? 'name_ar' : 'name'] || '',
                              [language === 'ar' ? 'نوع المشارك' : 'Participant Type']: participantType,
                              [language === 'ar' ? 'اسم المشارك' : 'Participant Name']: participantName,
                              [language === 'ar' ? 'رقم الهاتف' : 'Phone']: participantPhone ? `'${participantPhone}'` : '',
                              [language === 'ar' ? 'نوع المشاركة' : 'Participation Type']: locationStr,
                              [language === 'ar' ? 'ارتدى الـ Vest' : 'Wore Vest']: vestStatus,
                              [language === 'ar' ? 'الأثر' : 'Impact']: s.points_awarded || 0,
                              [language === 'ar' ? 'تاريخ المشاركة' : 'Date']: format(new Date(s.submitted_at), 'yyyy-MM-dd'),
                              [language === 'ar' ? 'الملاحظات' : 'Notes']: s.description || '',
                              [language === 'ar' ? 'رابط الإثبات' : 'Proof Link']: s.proof_url || '',
                            };
                          });

                        try {
                          const { utils, writeFile } = await loadXlsx();
                          const wb = utils.book_new();

                          appendJsonSheet(
                            utils,
                            wb,
                            allReportData,
                            language === 'ar' ? 'مشاركات كلي' : 'All Participations',
                            (ws) => {
                              ws['!cols'] = Object.keys(allReportData[0] || {}).map(() => ({ wch: 20 }));
                            },
                          );
                          appendJsonSheet(
                            utils,
                            wb,
                            volReportData,
                            language === 'ar' ? 'مشاركات المتطوعين' : 'Volunteers Participations',
                            (ws) => {
                              ws['!cols'] = Object.keys(volReportData[0] || {}).map(() => ({ wch: 20 }));
                            },
                          );

                          if (archiveOneDayData.length > 0) {
                            appendJsonSheet(
                              utils,
                              wb,
                              archiveOneDayData,
                              'مشاركة اليوم الواحد',
                              (ws) => {
                                ws['!cols'] = Object.keys(archiveOneDayData[0] || {}).map(() => ({ wch: 20 }));
                              },
                            );
                          }

                          const fileName = `archive_report_${format(date, 'yyyy_MM')}.xlsx`;
                          writeFile(wb, ensureXlsxFilename(fileName));
                          toast.success(language === 'ar' ? 'تم تصدير التقرير بنجاح' : 'Report exported successfully');
                        } catch (err) {
                          console.error(err);
                          toast.error(language === 'ar' ? 'حدث خطأ أثناء التصدير' : 'An error occurred during export');
                        }
                      }}>
                        <Download className="w-4 h-4 shrink-0 ltr:mr-2 rtl:ml-2" />
                        {isRTL ? 'تحميل' : 'Download'}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
