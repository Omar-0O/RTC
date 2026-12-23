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
import { cn } from '@/lib/utils';

type TrendView = 'courses' | 'quran' | 'field' | 'branch_compare';
type BranchCompareMetric = 'coursesCount' | 'courseBeneficiaries' | 'quranSessions' | 'caravansCount';

// Calm, eye-friendly muted palette
const BRANCH_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#0ea5e9'];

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

  const viewOptions: Array<{ id: TrendView; label: string }> = [
    { id: 'courses', label: ar('الكورسات', 'Courses') },
    { id: 'quran', label: ar('حلقات القرآن', 'Quran') },
    { id: 'field', label: ar('القوافل والفعاليات', 'Caravans & Events') },
    ...(canCompareBranches
      ? [{ id: 'branch_compare' as TrendView, label: ar('مقارنة الفروع', 'Branches') }]
      : []),
  ];

  return (
    <Card className="border-border/60 shadow-none">
      <CardHeader className="pb-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="text-lg font-semibold flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <TrendingUp className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>{ar('تطور الأداء شهر بشهر', 'Month-by-Month Trends')}</span>
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm">
              {ar(
                'عرض هادئ لتطور الأرقام شهرياً عبر المحاور المختلفة ومقارنة الفروع',
                'Monthly progression across operational pillars and branches',
              )}
            </CardDescription>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-muted/40 p-1 border border-border/50">
            {viewOptions.map((opt) => (
              <Button
                key={opt.id}
                type="button"
                size="sm"
                variant={effectiveView === opt.id ? 'default' : 'ghost'}
                onClick={() => setView(opt.id)}
                className={cn(
                  'h-8 rounded-lg px-3 text-xs font-medium',
                  effectiveView !== opt.id && 'text-muted-foreground hover:text-foreground',
                )}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>

        {effectiveView === 'branch_compare' && canCompareBranches && (
          <div className="flex items-center gap-2.5 pt-1">
            <span className="text-xs text-muted-foreground">
              {ar('المؤشر المعروض:', 'Metric:')}
            </span>
            <Select
              value={branchMetric}
              onValueChange={(v) => setBranchMetric(v as BranchCompareMetric)}
              dir={isRTL ? 'rtl' : 'ltr'}
            >
              <SelectTrigger className="w-[210px] h-8 text-xs bg-background">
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

      <CardContent className="space-y-6">
        {monthlyTrends.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted/60 text-muted-foreground mb-3">
              <TrendingUp className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm text-muted-foreground">
              {ar('لا توجد بيانات شهرية في الفترة المختارة', 'No monthly data available for the selected period')}
            </p>
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-border/50 bg-muted/10 p-4">
              <div className="h-[310px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  {effectiveView === 'courses' ? (
                    <BarChart data={monthlyTrends} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.18} vertical={false} />
                      <XAxis dataKey="monthKey" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                      <Bar
                        dataKey="courseBeneficiaries"
                        name={ar('مستفيدي الكورسات', 'Beneficiaries')}
                        fill="#3b82f6"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="completedLectures"
                        name={ar('محاضرات مكتملة', 'Completed Lectures')}
                        fill="#10b981"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="cancelledLectures"
                        name={ar('محاضرات ملغاة', 'Cancelled Lectures')}
                        fill="#f43f5e"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="coursesCount"
                        name={ar('عدد الكورسات', 'Courses')}
                        fill="#6366f1"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  ) : effectiveView === 'quran' ? (
                    <BarChart data={monthlyTrends} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.18} vertical={false} />
                      <XAxis dataKey="monthKey" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                      <Bar
                        dataKey="quranAttendances"
                        name={ar('حضور حلقات القرآن', 'Quran Attendances')}
                        fill="#10b981"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="quranSessions"
                        name={ar('جلسات القرآن', 'Quran Sessions')}
                        fill="#14b8a6"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  ) : effectiveView === 'field' ? (
                    <BarChart data={monthlyTrends} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.18} vertical={false} />
                      <XAxis dataKey="monthKey" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                      <Bar
                        dataKey="caravanParticipants"
                        name={ar('مشاركو القوافل', 'Caravan Participants')}
                        fill="#f59e0b"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="caravansCount"
                        name={ar('عدد القوافل', 'Caravans')}
                        fill="#d97706"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="eventParticipants"
                        name={ar('مشاركو الفعاليات', 'Event Participants')}
                        fill="#8b5cf6"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="eventsCount"
                        name={ar('عدد الفعاليات', 'Events')}
                        fill="#7c3aed"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  ) : (
                    <LineChart data={branchCompareData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.18} vertical={false} />
                      <XAxis dataKey="monthKey" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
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
            </div>

            {/* Clean Spaced Monthly Breakdown Table */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-medium text-muted-foreground">
                {ar('الأرقام التفصيلية لكل شهر', 'Monthly Breakdown')}
              </h3>
              <div className="overflow-x-auto rounded-xl border border-border/60">
                <Table>
                  <TableHeader className="bg-muted/30">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="py-3">{ar('الشهر', 'Month')}</TableHead>
                      <TableHead className="text-center py-3">{ar('الكورسات', 'Courses')}</TableHead>
                      <TableHead className="text-center py-3">{ar('المستفيدين', 'Beneficiaries')}</TableHead>
                      <TableHead className="text-center py-3">{ar('محاضرات تمت', 'Done Lec')}</TableHead>
                      <TableHead className="text-center py-3">{ar('ملغاة', 'Cancelled')}</TableHead>
                      <TableHead className="text-center py-3">{ar('جلسات القرآن', 'Quran Sess')}</TableHead>
                      <TableHead className="text-center py-3">{ar('حضور القرآن', 'Quran Att')}</TableHead>
                      <TableHead className="text-center py-3">{ar('القوافل', 'Caravans')}</TableHead>
                      <TableHead className="text-center py-3">{ar('مشاركو القوافل', 'Caravan Part')}</TableHead>
                      <TableHead className="text-center py-3">{ar('الفعاليات', 'Events')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {monthlyTrends.map((m) => (
                      <TableRow key={m.monthKey} className="hover:bg-muted/30">
                        <TableCell className="py-3 font-mono text-xs font-medium whitespace-nowrap" dir="ltr">
                          {m.monthKey}
                        </TableCell>
                        <TableCell className="py-3 text-center tabular-nums font-medium">{m.coursesCount}</TableCell>
                        <TableCell className="py-3 text-center tabular-nums font-medium text-blue-600 dark:text-blue-400">
                          {m.courseBeneficiaries}
                        </TableCell>
                        <TableCell className="py-3 text-center tabular-nums text-emerald-600 dark:text-emerald-400">
                          {m.completedLectures}
                        </TableCell>
                        <TableCell className="py-3 text-center tabular-nums text-rose-600 dark:text-rose-400">
                          {m.cancelledLectures}
                        </TableCell>
                        <TableCell className="py-3 text-center tabular-nums">{m.quranSessions}</TableCell>
                        <TableCell className="py-3 text-center tabular-nums">{m.quranAttendances}</TableCell>
                        <TableCell className="py-3 text-center tabular-nums">{m.caravansCount}</TableCell>
                        <TableCell className="py-3 text-center tabular-nums">{m.caravanParticipants}</TableCell>
                        <TableCell className="py-3 text-center tabular-nums">{m.eventsCount}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
