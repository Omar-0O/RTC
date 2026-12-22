-- Migration 3B: Enforce strict multi-branch RLS isolation across all 22 child, junction,
-- ethics, event, caravan, course, and Quran progress tables while preserving Kiosk anon reads.

CREATE OR REPLACE FUNCTION public.can_access_course(_course_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT public.is_admin_or_exec() OR EXISTS (
    SELECT 1
    FROM public.courses c
    WHERE c.id = _course_id
      AND c.branch_id = public.get_my_branch_id()
  );
$function$;

CREATE OR REPLACE FUNCTION public.can_manage_course_children(_course_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT public.is_admin_or_exec() OR EXISTS (
    SELECT 1
    FROM public.courses c
    WHERE c.id = _course_id
      AND c.branch_id = public.get_my_branch_id()
      AND (
        public.has_leadership_role()
        OR c.created_by = (SELECT auth.uid())
        OR EXISTS (
          SELECT 1 FROM public.user_roles ur
          WHERE ur.user_id = (SELECT auth.uid())
            AND ur.role::text = 'marketing_member'
        )
        OR EXISTS (
          SELECT 1 FROM public.course_organizers co
          WHERE co.course_id = c.id AND co.volunteer_id = (SELECT auth.uid())
        )
        OR EXISTS (
          SELECT 1 FROM public.course_marketers cm
          WHERE cm.course_id = c.id AND cm.volunteer_id = (SELECT auth.uid())
        )
        OR EXISTS (
          SELECT 1 FROM public.trainers t
          WHERE t.user_id = (SELECT auth.uid())
            AND (
              t.id = c.trainer_id
              OR EXISTS (
                SELECT 1 FROM public.course_trainers ct
                WHERE ct.course_id = c.id AND ct.trainer_id = t.id
              )
            )
        )
      )
  );
$function$;

CREATE OR REPLACE FUNCTION public.can_access_lecture(_lecture_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT public.is_admin_or_exec() OR EXISTS (
    SELECT 1
    FROM public.course_lectures cl
    JOIN public.courses c ON c.id = cl.course_id
    WHERE cl.id = _lecture_id
      AND c.branch_id = public.get_my_branch_id()
  );
$function$;

CREATE OR REPLACE FUNCTION public.can_manage_lecture(_lecture_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.course_lectures cl
    WHERE cl.id = _lecture_id
      AND public.can_manage_course_children(cl.course_id)
  );
$function$;

CREATE OR REPLACE FUNCTION public.can_access_event(_event_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT public.is_admin_or_exec() OR EXISTS (
    SELECT 1
    FROM public.events e
    WHERE e.id = _event_id
      AND e.branch_id = public.get_my_branch_id()
  );
$function$;

CREATE OR REPLACE FUNCTION public.can_manage_event_children(_event_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT public.is_admin_or_exec() OR EXISTS (
    SELECT 1
    FROM public.events e
    WHERE e.id = _event_id
      AND e.branch_id = public.get_my_branch_id()
      AND (
        public.has_leadership_role()
        OR public.user_can_manage_event(e.committee_id)
        OR EXISTS (
          SELECT 1 FROM public.event_organizers eo
          WHERE eo.event_id = e.id AND eo.volunteer_id = (SELECT auth.uid())
        )
      )
  );
$function$;

REVOKE EXECUTE ON FUNCTION public.can_access_course(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_manage_course_children(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_access_lecture(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_manage_lecture(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_access_event(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_manage_event_children(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.can_access_course(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_manage_course_children(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_access_lecture(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_manage_lecture(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_access_event(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_manage_event_children(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "authenticated_all_course_ads" ON public.course_ads;
DROP POLICY IF EXISTS "course_ads_branch_select" ON public.course_ads;
DROP POLICY IF EXISTS "course_ads_branch_manage" ON public.course_ads;
CREATE POLICY "course_ads_branch_select" ON public.course_ads
  FOR SELECT TO authenticated
  USING ((SELECT public.can_access_course(course_id)));
CREATE POLICY "course_ads_branch_manage" ON public.course_ads
  FOR ALL TO authenticated
  USING ((SELECT public.can_manage_course_children(course_id)))
  WITH CHECK ((SELECT public.can_manage_course_children(course_id)));

DROP POLICY IF EXISTS "authenticated_all_course_beneficiaries" ON public.course_beneficiaries;
DROP POLICY IF EXISTS "course_beneficiaries_branch_select" ON public.course_beneficiaries;
DROP POLICY IF EXISTS "course_beneficiaries_branch_manage" ON public.course_beneficiaries;
CREATE POLICY "course_beneficiaries_branch_select" ON public.course_beneficiaries
  FOR SELECT TO authenticated
  USING ((SELECT public.can_access_course(course_id)));
CREATE POLICY "course_beneficiaries_branch_manage" ON public.course_beneficiaries
  FOR ALL TO authenticated
  USING ((SELECT public.can_manage_course_children(course_id)))
  WITH CHECK ((SELECT public.can_manage_course_children(course_id)));

DROP POLICY IF EXISTS "authenticated_all_course_lectures" ON public.course_lectures;
DROP POLICY IF EXISTS "course_lectures_branch_select" ON public.course_lectures;
DROP POLICY IF EXISTS "course_lectures_branch_manage" ON public.course_lectures;
CREATE POLICY "course_lectures_branch_select" ON public.course_lectures
  FOR SELECT TO authenticated
  USING ((SELECT public.can_access_course(course_id)));
CREATE POLICY "course_lectures_branch_manage" ON public.course_lectures
  FOR ALL TO authenticated
  USING ((SELECT public.can_manage_course_children(course_id)))
  WITH CHECK ((SELECT public.can_manage_course_children(course_id)));

DROP POLICY IF EXISTS "authenticated_all_course_attendance" ON public.course_attendance;
DROP POLICY IF EXISTS "course_attendance_branch_select" ON public.course_attendance;
DROP POLICY IF EXISTS "course_attendance_branch_manage" ON public.course_attendance;
CREATE POLICY "course_attendance_branch_select" ON public.course_attendance
  FOR SELECT TO authenticated
  USING ((SELECT public.can_access_lecture(lecture_id)));
CREATE POLICY "course_attendance_branch_manage" ON public.course_attendance
  FOR ALL TO authenticated
  USING ((SELECT public.can_manage_lecture(lecture_id)))
  WITH CHECK ((SELECT public.can_manage_lecture(lecture_id)));

DROP POLICY IF EXISTS "course_marketers_select" ON public.course_marketers;
DROP POLICY IF EXISTS "course_marketers_insert" ON public.course_marketers;
DROP POLICY IF EXISTS "course_marketers_delete" ON public.course_marketers;
DROP POLICY IF EXISTS "course_marketers_branch_select" ON public.course_marketers;
DROP POLICY IF EXISTS "course_marketers_branch_manage" ON public.course_marketers;
CREATE POLICY "course_marketers_branch_select" ON public.course_marketers
  FOR SELECT TO authenticated
  USING ((SELECT public.can_access_course(course_id)));
CREATE POLICY "course_marketers_branch_manage" ON public.course_marketers
  FOR ALL TO authenticated
  USING ((SELECT public.can_manage_course_children(course_id)))
  WITH CHECK ((SELECT public.can_manage_course_children(course_id)));

DROP POLICY IF EXISTS "Manage course organizers for heads" ON public.course_organizers;
DROP POLICY IF EXISTS "Organizers can view their own organizer records" ON public.course_organizers;
DROP POLICY IF EXISTS "View course organizers for heads" ON public.course_organizers;
DROP POLICY IF EXISTS "course_organizers_self_delete" ON public.course_organizers;
DROP POLICY IF EXISTS "course_organizers_branch_select" ON public.course_organizers;
DROP POLICY IF EXISTS "course_organizers_branch_manage" ON public.course_organizers;
CREATE POLICY "course_organizers_branch_select" ON public.course_organizers
  FOR SELECT TO authenticated
  USING ((SELECT public.can_access_course(course_id)));
CREATE POLICY "course_organizers_branch_manage" ON public.course_organizers
  FOR ALL TO authenticated
  USING ((SELECT public.can_manage_course_children(course_id)))
  WITH CHECK ((SELECT public.can_manage_course_children(course_id)));
CREATE POLICY "course_organizers_self_delete" ON public.course_organizers
  FOR DELETE TO authenticated
  USING (volunteer_id = (SELECT auth.uid()) AND (SELECT public.can_access_course(course_id)));

DROP POLICY IF EXISTS "Manage course trainers" ON public.course_trainers;
DROP POLICY IF EXISTS "View course trainers" ON public.course_trainers;
DROP POLICY IF EXISTS "course_trainers_branch_select" ON public.course_trainers;
DROP POLICY IF EXISTS "course_trainers_branch_manage" ON public.course_trainers;
CREATE POLICY "course_trainers_branch_select" ON public.course_trainers
  FOR SELECT TO authenticated
  USING ((SELECT public.can_access_course(course_id)));
CREATE POLICY "course_trainers_branch_manage" ON public.course_trainers
  FOR ALL TO authenticated
  USING ((SELECT public.can_manage_course_children(course_id)))
  WITH CHECK ((SELECT public.can_manage_course_children(course_id)));

DROP POLICY IF EXISTS "authenticated_all_trainer_lecture_records" ON public.trainer_lecture_records;
DROP POLICY IF EXISTS "trainer_lecture_records_branch_select" ON public.trainer_lecture_records;
DROP POLICY IF EXISTS "trainer_lecture_records_branch_manage" ON public.trainer_lecture_records;
CREATE POLICY "trainer_lecture_records_branch_select" ON public.trainer_lecture_records
  FOR SELECT TO authenticated
  USING ((SELECT public.can_access_course(course_id)));
CREATE POLICY "trainer_lecture_records_branch_manage" ON public.trainer_lecture_records
  FOR ALL TO authenticated
  USING ((SELECT public.can_manage_course_children(course_id)))
  WITH CHECK ((SELECT public.can_manage_course_children(course_id)));

DROP POLICY IF EXISTS "Manage caravan participants for head_caravans and admin" ON public.caravan_participants;
DROP POLICY IF EXISTS "Manage caravan participants for heads" ON public.caravan_participants;
DROP POLICY IF EXISTS "View caravan participants for authorized users" ON public.caravan_participants;
DROP POLICY IF EXISTS "caravan_participants_branch_select" ON public.caravan_participants;
DROP POLICY IF EXISTS "caravan_participants_branch_manage" ON public.caravan_participants;
CREATE POLICY "caravan_participants_branch_select" ON public.caravan_participants
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR volunteer_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.caravans c
      WHERE c.id = caravan_participants.caravan_id
        AND c.branch_id = (SELECT public.get_my_branch_id())
    )
  );
CREATE POLICY "caravan_participants_branch_manage" ON public.caravan_participants
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR (
      (SELECT public.has_leadership_role())
      AND EXISTS (
        SELECT 1 FROM public.caravans c
        WHERE c.id = caravan_participants.caravan_id
          AND c.branch_id = (SELECT public.get_my_branch_id())
      )
    )
  )
  WITH CHECK (
    (SELECT public.is_admin_or_exec())
    OR (
      (SELECT public.has_leadership_role())
      AND EXISTS (
        SELECT 1 FROM public.caravans c
        WHERE c.id = caravan_participants.caravan_id
          AND c.branch_id = (SELECT public.get_my_branch_id())
      )
    )
  );

DROP POLICY IF EXISTS "Anyone can view event beneficiaries" ON public.event_beneficiaries;
DROP POLICY IF EXISTS "Heads can manage event beneficiaries" ON public.event_beneficiaries;
DROP POLICY IF EXISTS "Manage event beneficiaries for heads" ON public.event_beneficiaries;
DROP POLICY IF EXISTS "Organizers can manage event beneficiaries" ON public.event_beneficiaries;
DROP POLICY IF EXISTS "event_beneficiaries_branch_select" ON public.event_beneficiaries;
DROP POLICY IF EXISTS "event_beneficiaries_branch_manage" ON public.event_beneficiaries;
CREATE POLICY "event_beneficiaries_branch_select" ON public.event_beneficiaries
  FOR SELECT TO authenticated
  USING ((SELECT public.can_access_event(event_id)));
CREATE POLICY "event_beneficiaries_branch_manage" ON public.event_beneficiaries
  FOR ALL TO authenticated
  USING ((SELECT public.can_manage_event_children(event_id)))
  WITH CHECK ((SELECT public.can_manage_event_children(event_id)));

DROP POLICY IF EXISTS "Anyone can view event organizers" ON public.event_organizers;
DROP POLICY IF EXISTS "Heads can manage event organizers" ON public.event_organizers;
DROP POLICY IF EXISTS "Manage event organizers for heads" ON public.event_organizers;
DROP POLICY IF EXISTS "Organizers can view own records" ON public.event_organizers;
DROP POLICY IF EXISTS "event_organizers_branch_select" ON public.event_organizers;
DROP POLICY IF EXISTS "event_organizers_branch_manage" ON public.event_organizers;
CREATE POLICY "event_organizers_branch_select" ON public.event_organizers
  FOR SELECT TO authenticated
  USING ((SELECT public.can_access_event(event_id)));
CREATE POLICY "event_organizers_branch_manage" ON public.event_organizers
  FOR ALL TO authenticated
  USING ((SELECT public.can_manage_event_children(event_id)))
  WITH CHECK ((SELECT public.can_manage_event_children(event_id)));

DROP POLICY IF EXISTS "Heads can manage event participants" ON public.event_participants;
DROP POLICY IF EXISTS "Manage event participants for heads" ON public.event_participants;
DROP POLICY IF EXISTS "Organizers can manage event participants" ON public.event_participants;
DROP POLICY IF EXISTS "event_participants_delete_policy" ON public.event_participants;
DROP POLICY IF EXISTS "event_participants_insert_policy" ON public.event_participants;
DROP POLICY IF EXISTS "event_participants_select_policy" ON public.event_participants;
DROP POLICY IF EXISTS "event_participants_branch_select" ON public.event_participants;
DROP POLICY IF EXISTS "event_participants_branch_manage" ON public.event_participants;
CREATE POLICY "event_participants_branch_select" ON public.event_participants
  FOR SELECT TO authenticated
  USING ((SELECT public.can_access_event(event_id)));
CREATE POLICY "event_participants_branch_manage" ON public.event_participants
  FOR ALL TO authenticated
  USING ((SELECT public.can_manage_event_children(event_id)))
  WITH CHECK ((SELECT public.can_manage_event_children(event_id)));

DROP POLICY IF EXISTS "Anyone can view event speakers" ON public.event_speakers;
DROP POLICY IF EXISTS "Heads can manage event speakers" ON public.event_speakers;
DROP POLICY IF EXISTS "Organizers can manage event speakers" ON public.event_speakers;
DROP POLICY IF EXISTS "event_speakers_branch_select" ON public.event_speakers;
DROP POLICY IF EXISTS "event_speakers_branch_manage" ON public.event_speakers;
CREATE POLICY "event_speakers_branch_select" ON public.event_speakers
  FOR SELECT TO authenticated
  USING ((SELECT public.can_access_event(event_id)));
CREATE POLICY "event_speakers_branch_manage" ON public.event_speakers
  FOR ALL TO authenticated
  USING ((SELECT public.can_manage_event_children(event_id)))
  WITH CHECK ((SELECT public.can_manage_event_children(event_id)));

DROP POLICY IF EXISTS "Manage competition_participants" ON public.competition_participants;
DROP POLICY IF EXISTS "Manage competition_participants for heads" ON public.competition_participants;
DROP POLICY IF EXISTS "View competition_participants" ON public.competition_participants;
DROP POLICY IF EXISTS "competition_participants_branch_select" ON public.competition_participants;
DROP POLICY IF EXISTS "competition_participants_branch_manage" ON public.competition_participants;
CREATE POLICY "competition_participants_branch_select" ON public.competition_participants
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR branch_id = (SELECT public.get_my_branch_id())
  );
CREATE POLICY "competition_participants_branch_manage" ON public.competition_participants
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR ((SELECT public.has_leadership_role()) AND branch_id = (SELECT public.get_my_branch_id()))
  )
  WITH CHECK (
    (SELECT public.is_admin_or_exec())
    OR ((SELECT public.has_leadership_role()) AND branch_id = (SELECT public.get_my_branch_id()))
  );

DROP POLICY IF EXISTS "Manage competition_entries" ON public.competition_entries;
DROP POLICY IF EXISTS "Manage competition_entries for heads" ON public.competition_entries;
DROP POLICY IF EXISTS "View competition_entries" ON public.competition_entries;
DROP POLICY IF EXISTS "competition_entries_branch_select" ON public.competition_entries;
DROP POLICY IF EXISTS "competition_entries_branch_manage" ON public.competition_entries;
CREATE POLICY "competition_entries_branch_select" ON public.competition_entries
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR EXISTS (
      SELECT 1 FROM public.competition_participants cp
      WHERE cp.id = competition_entries.participant_id
        AND cp.branch_id = (SELECT public.get_my_branch_id())
    )
  );
CREATE POLICY "competition_entries_branch_manage" ON public.competition_entries
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR (
      (SELECT public.has_leadership_role())
      AND EXISTS (
        SELECT 1 FROM public.competition_participants cp
        WHERE cp.id = competition_entries.participant_id
          AND cp.branch_id = (SELECT public.get_my_branch_id())
      )
    )
  )
  WITH CHECK (
    (SELECT public.is_admin_or_exec())
    OR (
      (SELECT public.has_leadership_role())
      AND EXISTS (
        SELECT 1 FROM public.competition_participants cp
        WHERE cp.id = competition_entries.participant_id
          AND cp.branch_id = (SELECT public.get_my_branch_id())
      )
    )
  );

DROP POLICY IF EXISTS "Manage ethics calls for ethics head" ON public.ethics_calls;
DROP POLICY IF EXISTS "Manage ethics_calls" ON public.ethics_calls;
DROP POLICY IF EXISTS "View ethics_calls" ON public.ethics_calls;
DROP POLICY IF EXISTS "ethics_calls_branch_select" ON public.ethics_calls;
DROP POLICY IF EXISTS "ethics_calls_branch_manage" ON public.ethics_calls;
CREATE POLICY "ethics_calls_branch_select" ON public.ethics_calls
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR branch_id = (SELECT public.get_my_branch_id())
  );
CREATE POLICY "ethics_calls_branch_manage" ON public.ethics_calls
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR ((SELECT public.has_leadership_role()) AND branch_id = (SELECT public.get_my_branch_id()))
  )
  WITH CHECK (
    (SELECT public.is_admin_or_exec())
    OR ((SELECT public.has_leadership_role()) AND branch_id = (SELECT public.get_my_branch_id()))
  );

DROP POLICY IF EXISTS "Manage ethics_calls_participants" ON public.ethics_calls_participants;
DROP POLICY IF EXISTS "View ethics_calls_participants" ON public.ethics_calls_participants;
DROP POLICY IF EXISTS "ethics_calls_participants_branch_select" ON public.ethics_calls_participants;
DROP POLICY IF EXISTS "ethics_calls_participants_branch_manage" ON public.ethics_calls_participants;
CREATE POLICY "ethics_calls_participants_branch_select" ON public.ethics_calls_participants
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR EXISTS (
      SELECT 1 FROM public.ethics_calls ec
      WHERE ec.id = ethics_calls_participants.call_id
        AND ec.branch_id = (SELECT public.get_my_branch_id())
    )
  );
CREATE POLICY "ethics_calls_participants_branch_manage" ON public.ethics_calls_participants
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR (
      (SELECT public.has_leadership_role())
      AND EXISTS (
        SELECT 1 FROM public.ethics_calls ec
        WHERE ec.id = ethics_calls_participants.call_id
          AND ec.branch_id = (SELECT public.get_my_branch_id())
      )
    )
  )
  WITH CHECK (
    (SELECT public.is_admin_or_exec())
    OR (
      (SELECT public.has_leadership_role())
      AND EXISTS (
        SELECT 1 FROM public.ethics_calls ec
        WHERE ec.id = ethics_calls_participants.call_id
          AND ec.branch_id = (SELECT public.get_my_branch_id())
      )
    )
  );

DROP POLICY IF EXISTS "Allow read access for admin and head_quran" ON public.beneficiary_surah_progress;
DROP POLICY IF EXISTS "Allow write access for admin and head_quran" ON public.beneficiary_surah_progress;
DROP POLICY IF EXISTS "beneficiary_surah_progress_branch_select" ON public.beneficiary_surah_progress;
DROP POLICY IF EXISTS "beneficiary_surah_progress_branch_manage" ON public.beneficiary_surah_progress;
CREATE POLICY "beneficiary_surah_progress_branch_select" ON public.beneficiary_surah_progress
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR EXISTS (
      SELECT 1 FROM public.quran_beneficiaries qb
      WHERE qb.id = beneficiary_surah_progress.beneficiary_id
        AND qb.branch_id = (SELECT public.get_my_branch_id())
    )
  );
CREATE POLICY "beneficiary_surah_progress_branch_manage" ON public.beneficiary_surah_progress
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR (
      EXISTS (
        SELECT 1 FROM public.quran_beneficiaries qb
        WHERE qb.id = beneficiary_surah_progress.beneficiary_id
          AND qb.branch_id = (SELECT public.get_my_branch_id())
      )
      AND (
        (SELECT public.has_leadership_role())
        OR EXISTS (
          SELECT 1 FROM public.quran_enrollments qe
          JOIN public.quran_circle_organizers qco ON qco.circle_id = qe.circle_id
          WHERE qe.beneficiary_id = beneficiary_surah_progress.beneficiary_id
            AND qco.volunteer_id = (SELECT auth.uid())
        )
        OR EXISTS (
          SELECT 1 FROM public.quran_teachers qt
          WHERE (qt.user_id = (SELECT auth.uid()) OR qt.volunteer_id = (SELECT auth.uid()))
            AND qt.branch_id = (SELECT public.get_my_branch_id())
        )
      )
    )
  )
  WITH CHECK (
    (SELECT public.is_admin_or_exec())
    OR (
      EXISTS (
        SELECT 1 FROM public.quran_beneficiaries qb
        WHERE qb.id = beneficiary_surah_progress.beneficiary_id
          AND qb.branch_id = (SELECT public.get_my_branch_id())
      )
      AND (
        (SELECT public.has_leadership_role())
        OR EXISTS (
          SELECT 1 FROM public.quran_enrollments qe
          JOIN public.quran_circle_organizers qco ON qco.circle_id = qe.circle_id
          WHERE qe.beneficiary_id = beneficiary_surah_progress.beneficiary_id
            AND qco.volunteer_id = (SELECT auth.uid())
        )
        OR EXISTS (
          SELECT 1 FROM public.quran_teachers qt
          WHERE (qt.user_id = (SELECT auth.uid()) OR qt.volunteer_id = (SELECT auth.uid()))
            AND qt.branch_id = (SELECT public.get_my_branch_id())
        )
      )
    )
  );

DROP POLICY IF EXISTS "Allow read access to authenticated users" ON public.quran_progress_history;
DROP POLICY IF EXISTS "quran_progress_history_branch_select" ON public.quran_progress_history;
DROP POLICY IF EXISTS "quran_progress_history_branch_insert" ON public.quran_progress_history;
CREATE POLICY "quran_progress_history_branch_select" ON public.quran_progress_history
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR EXISTS (
      SELECT 1 FROM public.quran_beneficiaries qb
      WHERE qb.id = quran_progress_history.beneficiary_id
        AND qb.branch_id = (SELECT public.get_my_branch_id())
    )
  );
CREATE POLICY "quran_progress_history_branch_insert" ON public.quran_progress_history
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_admin_or_exec())
    OR (
      (SELECT public.has_leadership_role())
      AND EXISTS (
        SELECT 1 FROM public.quran_beneficiaries qb
        WHERE qb.id = quran_progress_history.beneficiary_id
          AND qb.branch_id = (SELECT public.get_my_branch_id())
      )
    )
  );

DROP POLICY IF EXISTS "Admins can manage session supervisors" ON public.quran_session_supervisors;
DROP POLICY IF EXISTS "Circle organizers can manage session supervisors" ON public.quran_session_supervisors;
DROP POLICY IF EXISTS "quran_session_supervisors_branch_select" ON public.quran_session_supervisors;
DROP POLICY IF EXISTS "quran_session_supervisors_branch_manage" ON public.quran_session_supervisors;
CREATE POLICY "quran_session_supervisors_branch_select" ON public.quran_session_supervisors
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR EXISTS (
      SELECT 1
      FROM public.quran_circle_sessions s
      JOIN public.quran_circles c ON c.id = s.circle_id
      WHERE s.id = quran_session_supervisors.session_id
        AND c.branch_id = (SELECT public.get_my_branch_id())
    )
  );
CREATE POLICY "quran_session_supervisors_branch_manage" ON public.quran_session_supervisors
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR EXISTS (
      SELECT 1
      FROM public.quran_circle_sessions s
      JOIN public.quran_circles c ON c.id = s.circle_id
      WHERE s.id = quran_session_supervisors.session_id
        AND c.branch_id = (SELECT public.get_my_branch_id())
        AND (
          (SELECT public.has_leadership_role())
          OR EXISTS (
            SELECT 1 FROM public.quran_circle_organizers o
            WHERE o.circle_id = c.id AND o.volunteer_id = (SELECT auth.uid())
          )
        )
    )
  )
  WITH CHECK (
    (SELECT public.is_admin_or_exec())
    OR EXISTS (
      SELECT 1
      FROM public.quran_circle_sessions s
      JOIN public.quran_circles c ON c.id = s.circle_id
      WHERE s.id = quran_session_supervisors.session_id
        AND c.branch_id = (SELECT public.get_my_branch_id())
        AND (
          (SELECT public.has_leadership_role())
          OR EXISTS (
            SELECT 1 FROM public.quran_circle_organizers o
            WHERE o.circle_id = c.id AND o.volunteer_id = (SELECT auth.uid())
          )
        )
    )
  );

DROP POLICY IF EXISTS "Enable delete for admins and leaders" ON public.activity_type_committees;
DROP POLICY IF EXISTS "Enable insert for admins and leaders" ON public.activity_type_committees;
DROP POLICY IF EXISTS "Enable read access for authenticated users" ON public.activity_type_committees;
DROP POLICY IF EXISTS "atc_branch_select" ON public.activity_type_committees;
DROP POLICY IF EXISTS "atc_branch_manage" ON public.activity_type_committees;
CREATE POLICY "atc_branch_select" ON public.activity_type_committees
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR EXISTS (
      SELECT 1 FROM public.committees c
      WHERE c.id = activity_type_committees.committee_id
        AND c.branch_id = (SELECT public.get_my_branch_id())
    )
  );
CREATE POLICY "atc_branch_manage" ON public.activity_type_committees
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR (
      (SELECT public.has_leadership_role())
      AND EXISTS (
        SELECT 1 FROM public.committees c
        WHERE c.id = activity_type_committees.committee_id
          AND c.branch_id = (SELECT public.get_my_branch_id())
      )
      AND EXISTS (
        SELECT 1 FROM public.activity_types a
        WHERE a.id = activity_type_committees.activity_type_id
          AND a.branch_id = (SELECT public.get_my_branch_id())
      )
    )
  )
  WITH CHECK (
    (SELECT public.is_admin_or_exec())
    OR (
      (SELECT public.has_leadership_role())
      AND EXISTS (
        SELECT 1 FROM public.committees c
        WHERE c.id = activity_type_committees.committee_id
          AND c.branch_id = (SELECT public.get_my_branch_id())
      )
      AND EXISTS (
        SELECT 1 FROM public.activity_types a
        WHERE a.id = activity_type_committees.activity_type_id
          AND a.branch_id = (SELECT public.get_my_branch_id())
      )
    )
  );

DROP POLICY IF EXISTS "madr_select" ON public.monthly_auto_dismissal_runs;
CREATE POLICY "madr_select" ON public.monthly_auto_dismissal_runs
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_or_exec())
    OR ((SELECT public.is_branch_role_manager()) AND (SELECT public.get_my_branch_id()) IS NOT NULL)
  );
