import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useBranch } from '@/contexts/BranchContext';
import BadgeAward from '@/pages/leader/BadgeAward';
import { supabase } from '@/integrations/supabase/client';
import { Loader2 } from 'lucide-react';

export default function QuranBadges() {
    const { profile } = useAuth();
    const { activeBranch, branches, canViewAllBranches, userBranchId } = useBranch();
    const [quranCommitteeId, setQuranCommitteeId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    const targetBranchId = canViewAllBranches
        ? (activeBranch?.id || branches.find((b) => b.is_default)?.id || branches[0]?.id || null)
        : (userBranchId || profile?.branch_id || null);

    useEffect(() => {
        const fetchQuranCommitteeId = async () => {
            setLoading(true);
            if (!canViewAllBranches && profile?.committee_id) {
                setQuranCommitteeId(profile.committee_id);
                setLoading(false);
                return;
            }

            try {
                let enQuery = supabase
                    .from('committees')
                    .select('id')
                    .ilike('name', '%Quran%');
                if (targetBranchId) enQuery = enQuery.eq('branch_id', targetBranchId);
                let { data } = await enQuery.limit(1).maybeSingle();

                if (!data) {
                    let arQuery = supabase
                        .from('committees')
                        .select('id')
                        .ilike('name_ar', '%قرآن%');
                    if (targetBranchId) arQuery = arQuery.eq('branch_id', targetBranchId);
                    const { data: arData } = await arQuery.limit(1).maybeSingle();
                    if (arData) data = arData;
                }

                setQuranCommitteeId(data?.id ?? null);
            } catch (error) {
                console.error('Error fetching Quran committee ID:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchQuranCommitteeId();
    }, [canViewAllBranches, profile?.committee_id, targetBranchId]);

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[50vh]">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    if (!quranCommitteeId) {
        return <div>Error loading Quran committee.</div>;
    }

    return <BadgeAward committeeId={quranCommitteeId} />;
}
