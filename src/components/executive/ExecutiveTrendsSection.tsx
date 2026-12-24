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
    <Card className="border-border/60 shadow-none rounded-2xl">
      <CardHeader className="p-4 sm:p-6 pb-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="space-y-1 min-w-0">
            <CardTitle className="text-base sm:text-lg font-semibold flex items-center gap-2.5 [text-wrap:balance]">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
                <TrendingUp className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>{ar('تطور الأداء شهر بشهر', 'Month-by-Month Trends')}</span>
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm">
              {ar(
                'تطور الأرقام شهرياً عبر المحاور المختلفة ومقارنة الفروع',
                'Monthly progression across operational pillars and branches',
              )}
            </CardDescription>
          </div>

          <div className="grid grid-cols-2 sm:inline-flex sm:flex-wrap items-center gap-1 rounded-xl bg-muted/40 p-1 border border-border/50 w-full lg:w-auto">
            {viewOptions.map((opt) => (
              <Button
                key={opt.id}
                type="button"
                size="sm"
                variant={effectiveView === opt.id ? 'default' : 'ghost'}
                onClick={() => setView(opt.id)}
                className={cn(
                  'min-h-10 sm:min-h-8 sm:h-8 rounded-lg px-2.5 sm:px-3 text-xs font-medium',
                  effectiveView !== opt.id && 'text-muted-foreground hover:text-foreground',
                )}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>

        {effectiveView === 'branch_compare' && canCompareBranches && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
            <span className="text-xs text-muted-foreground">
              {ar('المؤشر المعروض:', 'Metric:')}
            </span>
            <Select
              value={branchMetric}
              onValueChange={(v) => setBranchMetric(v as BranchCompareMetric)}
              dir={isRTL ? 'rtl' : 'ltr'}
            >
              <SelectTrigger className="w-full sm:w-[210px] min-h-11 sm:min-h-8 sm:h-8 text-xs bg-background rounded-xl">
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

      <CardContent className="p-4 sm:p-6 pt-0 space-y-5 sm:space-y-6">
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
            <div className="rounded-xl border border-border/50 bg-muted/10 p-2.5 sm:p-4">
              <div className="h-[240px] sm:h-[310px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  {effectiveView === 'courses' ? (
                    <BarChart data={monthlyTrends} margin={{ top: 8, right: 8, left: -12, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.18} vertical={false} />
                      <XAxis dataKey="monthKey" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis width={36} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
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
                    <BarChart data={monthlyTrends} margin={{ top: 8, right: 8, left: -12, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.18} vertical={false} />
                      <XAxis dataKey="monthKey" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis width={36} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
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
                    <BarChart data={monthlyTrends} margin={{ top: 8, right: 8, left: -12, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.18} vertical={false} />
                      <XAxis dataKey="monthKey" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis width={36} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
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
                    <LineChart data={branchCompareData} margin={{ top: 8, right: 8, left: -12, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.18} vertical={false} />
                      <XAxis dataKey="monthKey" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis width={36} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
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

            {/* Monthly Breakdown: Mobile Cards + Desktop Table */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-medium text-muted-foreground">
                {ar('الأرقام التفصيلية لكل شهر', 'Monthly Breakdown')}
              </h3>

              {/* Mobile Month Cards */}
              <div className="space-y-2.5 md:hidden">
                {monthlyTrends.map((m) => (
                  <div
                    key={m.monthKey}
                    className="rounded-xl border border-border/60 bg-background p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-border/50">
                      <span className="font-mono text-xs font-semibold" dir="ltr">
                        {m.monthKey}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {ar(`${m.coursesCount} كورس • ${m.caravansCount} قافلة`, `${m.coursesCount} courses • ${m.caravansCount} caravans`)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-muted/25 px-2.5 py-2">
                        <span className="text-muted-foreground block">{ar('الكورسات', 'Courses')}</span>
                        <span className="font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                          {m.courseBeneficiaries} {ar('مستفيد', 'ben')}
                        </span>
                        <span className="text-[11px] text-muted-foreground block tabular-nums">
                          {ar(`${m.completedLectures} تمت • ${m.cancelledLectures} ملغاة`, `${m.completedLectures} done • ${m.cancelledLectures} canc`)}
                        </span>
                      </div>
                      <div className="rounded-lg bg-muted/25 px-2.5 py-2">
                        <span className="text-muted-foreground block">{ar('حلقات القرآن', 'Quran')}</span>
                        <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {m.quranSessions} {ar('جلسة', 'sess')}
                        </span>
                        <span className="text-[11px] text-muted-foreground block tabular-nums">
                          {m.quranAttendances} {ar('حضور', 'att')}
                        </span>
                      </div>
                      <div className="rounded-lg bg-muted/25 px-2.5 py-2">
                        <span className="text-muted-foreground block">{ar('القوافل', 'Caravans')}</span>
                        <span className="font-semibold tabular-nums">
                          {m.caravansCount} ({m.caravanParticipants} {ar('مشارك', 'part')})
                        </span>
                      </div>
                      <div className="rounded-lg bg-muted/25 px-2.5 py-2">
                        <span className="text-muted-foreground block">{ar('الفعاليات', 'Events')}</span>
                        <span className="font-semibold tabular-nums">
                          {m.eventsCount} ({m.eventParticipants} {ar('مشارك', 'part')})
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div
                tabIndex={0}
                role="region"
                aria-label={ar('الأرقام التفصيلية لكل شهر', 'Monthly Breakdown')}
                className="hidden md:block overflow-x-auto rounded-xl border border-border/60"
              >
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
