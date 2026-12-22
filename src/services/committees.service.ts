/**
 * Committees service — all committee-related Supabase calls.
 *
 * Reusable outside React (no hooks, no React imports).
 */
import { supabase } from '@/integrations/supabase/client';
import { unwrap } from './api';

export interface Committee {
  id: string;
  name: string;
  name_ar: string;
  branch_id?: string | null;
}

export function deduplicateCommitteesByName<T extends { name: string; name_ar: string }>(
  committees: T[],
): T[] {
  const seen = new Set<string>();
  return committees.filter((c) => {
    const key = (c.name || c.name_ar || '').trim().toLowerCase();
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function getCommittees(branchId?: string): Promise<Committee[]> {
  let query = supabase
    .from('committees')
    .select('id, name, name_ar, branch_id');

  if (branchId) {
    query = query.eq('branch_id', branchId);
  }

  const data = unwrap(
    await query.order('name')
  );
  return (data || []) as Committee[];
}
