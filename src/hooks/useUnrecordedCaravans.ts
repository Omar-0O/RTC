import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useBranch } from '@/contexts/BranchContext';
import { queryKeys } from '@/lib/queryKeys';
import { canSeeUnrecordedCaravanAlerts, getLocalIsoDate } from '@/utils/caravanSchedule';

export interface UnrecordedCaravanSummary {
  id: string;
  name: string | null;
  type: string | null;
  location: string | null;
  date: string;
  status: string;
  branch_id: string | null;
}

interface UseUnrecordedCaravansOptions {
  /** Override role gating (e.g. inside the Caravans management page itself). */
  forceEnabled?: boolean;
}

export function useUnrecordedCaravans(options: UseUnrecordedCaravansOptions = {}) {
  const { user, roles, profile } = useAuth();
  const { activeBranch, userBranchId } = useBranch();
  const effectiveBranchId = activeBranch?.id ?? userBranchId ?? profile?.branch_id ?? null;

  const isEligibleRole = canSeeUnrecordedCaravanAlerts(roles);
  const enabled = Boolean(user?.id) && (options.forceEnabled || isEligibleRole);

  const query = useQuery({
    queryKey: queryKeys.caravans.unrecorded(effectiveBranchId),
    enabled,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<UnrecordedCaravanSummary[]> => {
      const todayIso = getLocalIsoDate();
      let request = supabase
        .from('caravans')
        .select('id, name, type, location, date, status, branch_id')
        .eq('status', 'scheduled')
        .lte('date', todayIso)
        .order('date', { ascending: true });

      if (effectiveBranchId) {
        request = request.eq('branch_id', effectiveBranchId);
      }

      const { data, error } = await request;
      if (error) throw error;
      return (data ?? []) as UnrecordedCaravanSummary[];
    },
  });

  const unrecordedCaravans = query.data ?? [];

  return {
    unrecordedCaravans,
    count: unrecordedCaravans.length,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}
