import { endOfMonth, startOfMonth } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';

export interface EmotionalBalanceRecipient {
  id: string;
  full_name: string | null;
  full_name_ar: string | null;
  avatar_url: string | null;
}

export interface EmotionalBalanceSubmissionItem {
  id: string;
  volunteer_id: string;
  recipient_volunteer_id: string;
  details: string;
  proof_url: string | null;
  status: string;
  submitted_at: string;
  created_at: string;
  recipient: EmotionalBalanceRecipient | null;
}

export interface MyEmotionalBalanceData {
  monthlyCount: number;
  submissions: EmotionalBalanceSubmissionItem[];
}

export interface CreateEmotionalBalanceInput {
  volunteerId: string;
  recipientVolunteerId: string;
  details: string;
  submittedAt: string;
  proofUrl: string | null;
  branchId: string | null;
}

type RawEmotionalBalanceRow = {
  id: string;
  volunteer_id: string;
  recipient_volunteer_id: string;
  details: string;
  proof_url: string | null;
  status: string;
  submitted_at: string;
  created_at: string;
  recipient: EmotionalBalanceRecipient | EmotionalBalanceRecipient[] | null;
};

function normalizeRecipient(
  relation: EmotionalBalanceRecipient | EmotionalBalanceRecipient[] | null,
): EmotionalBalanceRecipient | null {
  if (!relation) return null;
  return Array.isArray(relation) ? (relation[0] ?? null) : relation;
}

/**
 * Fetches the volunteer's approved Emotional Balance count for the current month
 * along with their latest Emotional Balance submissions.
 */
export async function fetchMyEmotionalBalanceData(
  volunteerId: string,
  referenceDate: Date = new Date(),
): Promise<MyEmotionalBalanceData> {
  const monthStart = startOfMonth(referenceDate).toISOString();
  const monthEnd = endOfMonth(referenceDate).toISOString();

  const [countResult, listResult] = await Promise.all([
    supabase
      .from('emotional_balance_submissions')
      .select('id', { count: 'exact', head: true })
      .eq('volunteer_id', volunteerId)
      .eq('status', 'approved')
      .gte('submitted_at', monthStart)
      .lte('submitted_at', monthEnd),
    supabase
      .from('emotional_balance_submissions')
      .select(`
        id,
        volunteer_id,
        recipient_volunteer_id,
        details,
        proof_url,
        status,
        submitted_at,
        created_at,
        recipient:profiles!emotional_balance_submissions_recipient_volunteer_id_fkey (
          id,
          full_name,
          full_name_ar,
          avatar_url
        )
      `)
      .eq('volunteer_id', volunteerId)
      .order('submitted_at', { ascending: false })
      .limit(30),
  ]);

  if (countResult.error) throw countResult.error;
  if (listResult.error) throw listResult.error;

  const rawRows = (listResult.data ?? []) as unknown as RawEmotionalBalanceRow[];
  const submissions: EmotionalBalanceSubmissionItem[] = rawRows.map((row) => ({
    id: row.id,
    volunteer_id: row.volunteer_id,
    recipient_volunteer_id: row.recipient_volunteer_id,
    details: row.details,
    proof_url: row.proof_url,
    status: row.status,
    submitted_at: row.submitted_at,
    created_at: row.created_at,
    recipient: normalizeRecipient(row.recipient),
  }));

  return {
    monthlyCount: countResult.count ?? 0,
    submissions,
  };
}

/**
 * Creates a new approved Emotional Balance participation record.
 */
export async function createEmotionalBalanceSubmission(
  input: CreateEmotionalBalanceInput,
): Promise<void> {
  const { error } = await supabase.from('emotional_balance_submissions').insert({
    volunteer_id: input.volunteerId,
    recipient_volunteer_id: input.recipientVolunteerId,
    details: input.details.trim(),
    submitted_at: input.submittedAt,
    proof_url: input.proofUrl,
    branch_id: input.branchId,
    status: 'approved',
  });

  if (error) throw error;
}

export interface HrEmotionalBalanceVolunteer {
  id: string;
  full_name: string | null;
  full_name_ar: string | null;
  level: string;
  avatar_url: string | null;
  phone: string | null;
}

export interface HrEmotionalBalanceSubmission {
  id: string;
  volunteer_id: string;
  recipient_volunteer_id: string;
  details: string;
  proof_url: string | null;
  status: string;
  submitted_at: string;
  created_at: string;
  volunteer: HrEmotionalBalanceVolunteer | null;
  recipient: EmotionalBalanceRecipient | null;
}

type RawHrEmotionalBalanceRow = {
  id: string;
  volunteer_id: string;
  recipient_volunteer_id: string;
  details: string;
  proof_url: string | null;
  status: string;
  submitted_at: string;
  created_at: string;
  volunteer: HrEmotionalBalanceVolunteer | HrEmotionalBalanceVolunteer[] | null;
  recipient: EmotionalBalanceRecipient | EmotionalBalanceRecipient[] | null;
};

/**
 * Fetches all Emotional Balance participations for a given month (YYYY-MM),
 * optionally scoped by branch, excluding admin accounts.
 */
export async function fetchMonthlyEmotionalBalanceSubmissions({
  selectedMonth,
  activeBranchId,
}: {
  selectedMonth: string;
  activeBranchId?: string;
}): Promise<HrEmotionalBalanceSubmission[]> {
  const [year, month] = selectedMonth.split('-');
  const monthDate = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
  const startDate = startOfMonth(monthDate);
  const endDate = endOfMonth(monthDate);

  const baseQuery = supabase
    .from('emotional_balance_submissions')
    .select(`
      id,
      volunteer_id,
      recipient_volunteer_id,
      details,
      proof_url,
      status,
      submitted_at,
      created_at,
      volunteer:profiles!emotional_balance_submissions_volunteer_id_fkey (
        id,
        full_name,
        full_name_ar,
        level,
        avatar_url,
        phone
      ),
      recipient:profiles!emotional_balance_submissions_recipient_volunteer_id_fkey (
        id,
        full_name,
        full_name_ar,
        avatar_url
      )
    `)
    .gte('submitted_at', startDate.toISOString())
    .lte('submitted_at', endDate.toISOString());

  const scopedQuery = (activeBranchId ? baseQuery.eq('branch_id', activeBranchId) : baseQuery)
    .order('submitted_at', { ascending: false });

  const [{ data, error }, adminRolesResult] = await Promise.all([
    scopedQuery,
    supabase.from('user_roles').select('user_id').in('role', ['admin', 'executive']),
  ]);

  if (error) throw error;
  if (adminRolesResult.error) throw adminRolesResult.error;

  const adminIds = new Set((adminRolesResult.data ?? []).map((r) => r.user_id));
  const rawRows = (data ?? []) as unknown as RawHrEmotionalBalanceRow[];

  return rawRows
    .filter((row) => !adminIds.has(row.volunteer_id))
    .map((row) => ({
      id: row.id,
      volunteer_id: row.volunteer_id,
      recipient_volunteer_id: row.recipient_volunteer_id,
      details: row.details,
      proof_url: row.proof_url,
      status: row.status,
      submitted_at: row.submitted_at,
      created_at: row.created_at,
      volunteer: Array.isArray(row.volunteer) ? (row.volunteer[0] ?? null) : row.volunteer,
      recipient: normalizeRecipient(row.recipient),
    }));
}

/**
 * Deletes an Emotional Balance participation owned by the specified volunteer.
 */
export async function deleteEmotionalBalanceSubmission(
  id: string,
  volunteerId: string,
): Promise<void> {
  const { error } = await supabase
    .from('emotional_balance_submissions')
    .delete()
    .eq('id', id)
    .eq('volunteer_id', volunteerId);

  if (error) throw error;
}
