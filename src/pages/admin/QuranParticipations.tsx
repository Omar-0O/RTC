import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useBranch } from '@/contexts/BranchContext';
import { supabase } from '@/integrations/supabase/client';
import { Loader2 } from 'lucide-react';
import CommitteeLeaderDashboard from '@/pages/leader/Dashboard';

export default function QuranParticipations() {
    const { profile } = useAuth();
    const { activeBranch, canViewAllBranches, userBranchId } = useBranch();
    const [quranCommitteeIds, setQuranCommitteeIds] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);

    const branchFilter = canViewAllBranches ? (activeBranch?.id ?? null) : (userBranchId || profile?.branch_id || null);

    useEffect(() => {
        const fetchQuranCommitteeIds = async () => {
            setLoading(true);
            try {
                let query = supabase
                    .from('committees')
                    .select('id')
                    .or('name.ilike.%Quran%,name.ilike.%Ahl al-Quran%,name_ar.ilike.%قرآن%,name_ar.ilike.%أهل القرآن%');

                if (branchFilter) {
                    query = query.eq('branch_id', branchFilter);
                }

                const { data } = await query;

                if (data && data.length > 0) {
                    setQuranCommitteeIds(data.map(c => c.id));
                } else {
                    setQuranCommitteeIds(!canViewAllBranches && profile?.committee_id ? [profile.committee_id] : []);
                }
            } catch (error) {
                console.error('Error fetching Quran committee IDs:', error);
                setQuranCommitteeIds(!canViewAllBranches && profile?.committee_id ? [profile.committee_id] : []);
            } finally {
                setLoading(false);
            }
        };

        fetchQuranCommitteeIds();
    }, [branchFilter, canViewAllBranches, profile?.committee_id]);

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[50vh]">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    // Pass ALL fetched IDs to the dashboard to aggregate submissions
    return <CommitteeLeaderDashboard committeeIds={quranCommitteeIds} />;
}
