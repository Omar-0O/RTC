import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import type { Branch } from '@/contexts/BranchContext';
import type {
  BranchMonthlyTrendPoint,
  ExecutiveMonthlyTrendPoint,
} from '@/services/executiveDashboard.service';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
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

type TrendView = 'courses' | 'quran' | 'field' | 'branch_compare';
type BranchCompareMetric = 'coursesCount' | 'courseBeneficiaries' | 'quranSessions' | 'caravansCount';

const BRANCH_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];

interface ExecutiveTrendsSectionProps {
  monthlyTrends: ExecutiveMonthlyTrendPoint[];
  branchMonthlyTrends: BranchMonthlyTrendPoint[];
  branches: Branch[];
  activeBranch: Branch | null;
  isRTL: boolean;
}

export function ExecutiveTrendsSection({
  monthlyTrends,
  branchMonthlyTrends,
  branches,
  activeBranch,
  isRTL,
}: ExecutiveTrendsSectionProps) {
  const ar = (arabic: string, english: string) => (isRTL ? arabic : english);
  const canCompareBranches = !activeBranch && branches.length > 1;

  const [view, setView] = useState<TrendView>('courses');
  const [branchMetric, setBranchMetric] = useState<BranchCompareMetric>('courseBeneficiaries');

  const effectiveView: TrendView =
    view === 'branch_compare' && !canCompareBranches ? 'courses' : view;

  const branchCompareData = useMemo(() => {
    return branchMonthlyTrends.map((point) => {
      const row: Record<string, string | number> = { monthKey: point.monthKey };
      for (const b of branches) {
        row[b.id] = point.byBranch[b.id]?.[branchMetric] ?? 0;
      }
      return row;
    });
  }, [branchMonthlyTrends, branches, branchMetric]);

  const branchMetricLabels: Record<BranchCompareMetric, string> = {
    coursesCount: ar('عدد الكورسات', 'Courses'),
    courseBeneficiaries: ar('مستفيدي الكورسات', 'Course Beneficiaries'),
    quranSessions: ar('جلسات القرآن', 'Quran Sessions'),
    caravansCount: ar('عدد القوافل', 'Caravans'),
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-primary shrink-0" aria-hidden="true" />
              <span>{ar('تطور الأداء شهر بشهر', 'Month-by-Month Performance Trends')}</span>
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              {ar(
                'متابعة نمو الكورسات والمستفيدين وحلقات القرآن والقوافل والفعاليات ومقارنة الفروع شهرياً',
                'Track monthly trajectory across courses, beneficiaries, Quran sessions, caravans, events, and branches',
              )}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={effectiveView === 'courses' ? 'default' : 'outline'}
              onClick={() => setView('courses')}
            >
              {ar('الكورسات والمستفيدين', 'Courses')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={effectiveView === 'quran' ? 'default' : 'outline'}
              onClick={() => setView('quran')}
            >
              {ar('حلقات القرآن', 'Quran')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={effectiveView === 'field' ? 'default' : 'outline'}
              onClick={() => setView('field')}
            >
              {ar('القوافل والفعاليات', 'Caravans & Events')}
            </Button>
            {canCompareBranches && (
              <Button
                type="button"
                size="sm"
                variant={effectiveView === 'branch_compare' ? 'default' : 'outline'}
                onClick={() => setView('branch_compare')}
              >
                {ar('مقارنة الفروع شهرياً', 'Branches Monthly')}
              </Button>
            )}
          </div>
        </div>

        {effectiveView === 'branch_compare' && canCompareBranches && (
          <div className="flex items-center gap-2 pt-2">
            <span className="text-xs text-muted-foreground">
              {ar('المؤشر المقارن:', 'Compared metric:')}
            </span>
            <Select
              value={branchMetric}
              onValueChange={(v) => setBranchMetric(v as BranchCompareMetric)}
              dir={isRTL ? 'rtl' : 'ltr'}
            >
              <SelectTrigger className="w-[200px] h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="courseBeneficiaries">{branchMetricLabels.courseBeneficiaries}</SelectItem>
                <SelectItem value="coursesCount">{branchMetricLabels.coursesCount}</SelectItem>
                <SelectItem value="quranSessions">{branchMetricLabels.quranSessions}</SelectItem>
                <SelectItem value="caravansCount">{branchMetricLabels.caravansCount}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-5">
        {monthlyTrends.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground py-12">
            {ar('لا توجد بيانات شهرية في الفترة المختارة', 'No monthly data available for the selected period')}
          </p>
        ) : (
          <>
            <div className="h-[290px] w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                {effectiveView === 'courses' ? (
                  <BarChart data={monthlyTrends} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="monthKey" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar
                      dataKey="courseBeneficiaries"
                      name={ar('مستفيدي الكورسات', 'Beneficiaries')}
                      fill="#2563eb"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="completedLectures"
                      name={ar('محاضرات مكتملة', 'Completed Lectures')}
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="cancelledLectures"
                      name={ar('محاضرات ملغاة', 'Cancelled Lectures')}
                      fill="#ef4444"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="coursesCount"
                      name={ar('عدد الكورسات', 'Courses')}
                      fill="#6366f1"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                ) : effectiveView === 'quran' ? (
                  <BarChart data={monthlyTrends} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="monthKey" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar
                      dataKey="quranAttendances"
                      name={ar('حضور حلقات القرآن', 'Quran Attendances')}
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="quranSessions"
                      name={ar('جلسات القرآن', 'Quran Sessions')}
                      fill="#0d9488"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                ) : effectiveView === 'field' ? (
                  <BarChart data={monthlyTrends} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="monthKey" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar
                      dataKey="caravanParticipants"
                      name={ar('مشاركو القوافل', 'Caravan Participants')}
                      fill="#f59e0b"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="caravansCount"
                      name={ar('عدد القوافل', 'Caravans')}
                      fill="#d97706"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="eventParticipants"
                      name={ar('مشاركو الفعاليات', 'Event Participants')}
                      fill="#8b5cf6"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="eventsCount"
                      name={ar('عدد الفعاليات', 'Events')}
                      fill="#6d28d9"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                ) : (
                  <LineChart data={branchCompareData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="monthKey" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    {branches.map((b, idx) => (
                      <Line
                        key={b.id}
                        type="monotone"
                        dataKey={b.id}
                        name={isRTL ? b.name_ar || b.name : b.name || b.name_ar}
                        stroke={BRANCH_COLORS[idx % BRANCH_COLORS.length]}
                        strokeWidth={2.5}
                        dot={{ r: 3.5 }}
                        activeDot={{ r: 5 }}
                      />
                    ))}
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>

            {/* Compact Monthly Breakdown Table */}
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{ar('الشهر', 'Month')}</TableHead>
                    <TableHead className="text-center">{ar('الكورسات', 'Courses')}</TableHead>
                    <TableHead className="text-center">{ar('المستفيدين', 'Beneficiaries')}</TableHead>
                    <TableHead className="text-center">{ar('محاضرات تمت', 'Done Lec')}</TableHead>
                    <TableHead className="text-center">{ar('محاضرات ملغاة', 'Canc Lec')}</TableHead>
                    <TableHead className="text-center">{ar('جلسات القرآن', 'Quran Sess')}</TableHead>
                    <TableHead className="text-center">{ar('حضور القرآن', 'Quran Att')}</TableHead>
                    <TableHead className="text-center">{ar('القوافل', 'Caravans')}</TableHead>
                    <TableHead className="text-center">{ar('مشاركو القوافل', 'Caravan Part')}</TableHead>
                    <TableHead className="text-center">{ar('الفعاليات', 'Events')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {monthlyTrends.map((m) => (
                    <TableRow key={m.monthKey}>
                      <TableCell className="font-mono font-medium whitespace-nowrap" dir="ltr">
                        {m.monthKey}
                      </TableCell>
                      <TableCell className="text-center font-medium">{m.coursesCount}</TableCell>
                      <TableCell className="text-center text-blue-600 dark:text-blue-400 font-semibold">
                        {m.courseBeneficiaries}
                      </TableCell>
                      <TableCell className="text-center text-emerald-600 dark:text-emerald-400">
                        {m.completedLectures}
                      </TableCell>
                      <TableCell className="text-center text-rose-600 dark:text-rose-400">
                        {m.cancelledLectures}
                      </TableCell>
                      <TableCell className="text-center">{m.quranSessions}</TableCell>
                      <TableCell className="text-center">{m.quranAttendances}</TableCell>
                      <TableCell className="text-center">{m.caravansCount}</TableCell>
                      <TableCell className="text-center">{m.caravanParticipants}</TableCell>
                      <TableCell className="text-center">{m.eventsCount}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
