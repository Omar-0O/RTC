export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      activity_structure_edges: {
        Row: {
          branch_id: string
          created_at: string
          id: string
          label: string | null
          source_id: string
          target_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          id?: string
          label?: string | null
          source_id: string
          target_id: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          id?: string
          label?: string | null
          source_id?: string
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_structure_edges_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_structure_edges_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "activity_structure_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_structure_edges_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "activity_structure_nodes"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_structure_nodes: {
        Row: {
          board_owner_id: string | null
          branch_id: string
          color: string
          created_at: string
          created_by: string | null
          custom_avatar_url: string | null
          deputy_id: string | null
          deputy_title: string | null
          description: string | null
          height: number
          id: string
          node_type: string
          parent_id: string | null
          pos_x: number
          pos_y: number
          responsibilities: string[]
          section_id: string | null
          section_title: string | null
          sort_order: number
          squad_member_ids: string[] | null
          squad_volunteer_ids: string[]
          team_image_url: string | null
          title: string
          updated_at: string
          volunteer_id: string | null
          width: number
        }
        ComputedFields: never
        Insert: {
          board_owner_id?: string | null
          branch_id: string
          color?: string
          created_at?: string
          created_by?: string | null
          custom_avatar_url?: string | null
          deputy_id?: string | null
          deputy_title?: string | null
          description?: string | null
          height?: number
          id?: string
          node_type?: string
          parent_id?: string | null
          pos_x?: number
          pos_y?: number
          responsibilities?: string[]
          section_id?: string | null
          section_title?: string | null
          sort_order?: number
          squad_member_ids?: string[] | null
          squad_volunteer_ids?: string[]
          team_image_url?: string | null
          title: string
          updated_at?: string
          volunteer_id?: string | null
          width?: number
        }
        Update: {
          board_owner_id?: string | null
          branch_id?: string
          color?: string
          created_at?: string
          created_by?: string | null
          custom_avatar_url?: string | null
          deputy_id?: string | null
          deputy_title?: string | null
          description?: string | null
          height?: number
          id?: string
          node_type?: string
          parent_id?: string | null
          pos_x?: number
          pos_y?: number
          responsibilities?: string[]
          section_id?: string | null
          section_title?: string | null
          sort_order?: number
          squad_member_ids?: string[] | null
          squad_volunteer_ids?: string[]
          team_image_url?: string | null
          title?: string
          updated_at?: string
          volunteer_id?: string | null
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "activity_structure_nodes_board_owner_id_fkey"
            columns: ["board_owner_id"]
            isOneToOne: false
            referencedRelation: "activity_structure_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_structure_nodes_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_structure_nodes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_structure_nodes_deputy_id_fkey"
            columns: ["deputy_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_structure_nodes_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "activity_structure_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_structure_nodes_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "activity_structure_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_structure_nodes_volunteer_id_fkey"
            columns: ["volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_structure_root_meta: {
        Row: {
          branch_id: string
          description: string | null
          team_image_url: string | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          description?: string | null
          team_image_url?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          branch_id?: string
          description?: string | null
          team_image_url?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_structure_root_meta_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: true
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_submissions: {
        Row: {
          activity_type_id: string | null
          branch_id: string | null
          committee_id: string | null
          created_at: string
          description: string | null
          fine_type_id: string | null
          group_submission_id: string | null
          guest_name: string | null
          guest_phone: string | null
          id: string
          is_paid: boolean | null
          location: string | null
          participant_type: Database["public"]["Enums"]["participant_type"]
          participants_count: number | null
          points_awarded: number | null
          proof_url: string | null
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source_id: string | null
          source_type: string | null
          status: Database["public"]["Enums"]["submission_status"]
          submitted_at: string
          trainer_id: string | null
          version: number
          volunteer_id: string | null
          wore_vest: boolean | null
        }
        ComputedFields: never
        Insert: {
          activity_type_id?: string | null
          branch_id?: string | null
          committee_id?: string | null
          created_at?: string
          description?: string | null
          fine_type_id?: string | null
          group_submission_id?: string | null
          guest_name?: string | null
          guest_phone?: string | null
          id?: string
          is_paid?: boolean | null
          location?: string | null
          participant_type?: Database["public"]["Enums"]["participant_type"]
          participants_count?: number | null
          points_awarded?: number | null
          proof_url?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_id?: string | null
          source_type?: string | null
          status?: Database["public"]["Enums"]["submission_status"]
          submitted_at?: string
          trainer_id?: string | null
          version?: number
          volunteer_id?: string | null
          wore_vest?: boolean | null
        }
        Update: {
          activity_type_id?: string | null
          branch_id?: string | null
          committee_id?: string | null
          created_at?: string
          description?: string | null
          fine_type_id?: string | null
          group_submission_id?: string | null
          guest_name?: string | null
          guest_phone?: string | null
          id?: string
          is_paid?: boolean | null
          location?: string | null
          participant_type?: Database["public"]["Enums"]["participant_type"]
          participants_count?: number | null
          points_awarded?: number | null
          proof_url?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_id?: string | null
          source_type?: string | null
          status?: Database["public"]["Enums"]["submission_status"]
          submitted_at?: string
          trainer_id?: string | null
          version?: number
          volunteer_id?: string | null
          wore_vest?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_submissions_activity_type_id_fkey"
            columns: ["activity_type_id"]
            isOneToOne: false
            referencedRelation: "activity_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_submissions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_submissions_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_submissions_fine_type_id_fkey"
            columns: ["fine_type_id"]
            isOneToOne: false
            referencedRelation: "fine_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_submissions_group_submission_id_fkey"
            columns: ["group_submission_id"]
            isOneToOne: false
            referencedRelation: "group_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_submissions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_submissions_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "trainers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_submissions_volunteer_id_fkey"
            columns: ["volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_type_committees: {
        Row: {
          activity_type_id: string
          committee_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          activity_type_id: string
          committee_id: string
          created_at?: string
        }
        Update: {
          activity_type_id?: string
          committee_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_type_committees_activity_type_id_fkey"
            columns: ["activity_type_id"]
            isOneToOne: false
            referencedRelation: "activity_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_type_committees_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_types: {
        Row: {
          branch_id: string | null
          committee_id: string | null
          created_at: string
          description: string | null
          description_ar: string | null
          id: string
          mode: Database["public"]["Enums"]["activity_mode"]
          name: string
          name_ar: string
          points: number
          points_with_vest: number | null
          points_without_vest: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          committee_id?: string | null
          created_at?: string
          description?: string | null
          description_ar?: string | null
          id?: string
          mode?: Database["public"]["Enums"]["activity_mode"]
          name: string
          name_ar: string
          points?: number
          points_with_vest?: number | null
          points_without_vest?: number | null
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          committee_id?: string | null
          created_at?: string
          description?: string | null
          description_ar?: string | null
          id?: string
          mode?: Database["public"]["Enums"]["activity_mode"]
          name?: string
          name_ar?: string
          points?: number
          points_with_vest?: number | null
          points_without_vest?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_types_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_types_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
        ]
      }
      badges: {
        Row: {
          activities_required: number | null
          auto_award: boolean | null
          branch_id: string | null
          caravans_required: number | null
          color: string
          created_at: string
          description: string | null
          description_ar: string | null
          icon: string
          id: string
          months_required: number | null
          name: string
          name_ar: string
          points_required: number | null
        }
        ComputedFields: never
        Insert: {
          activities_required?: number | null
          auto_award?: boolean | null
          branch_id?: string | null
          caravans_required?: number | null
          color?: string
          created_at?: string
          description?: string | null
          description_ar?: string | null
          icon?: string
          id?: string
          months_required?: number | null
          name: string
          name_ar: string
          points_required?: number | null
        }
        Update: {
          activities_required?: number | null
          auto_award?: boolean | null
          branch_id?: string | null
          caravans_required?: number | null
          color?: string
          created_at?: string
          description?: string | null
          description_ar?: string | null
          icon?: string
          id?: string
          months_required?: number | null
          name?: string
          name_ar?: string
          points_required?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "badges_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      beneficiary_surah_progress: {
        Row: {
          beneficiary_id: string
          created_at: string
          from_ayah: number | null
          id: string
          last_updated: string | null
          notes: string | null
          status: string
          surah_number: number
          to_ayah: number | null
        }
        ComputedFields: never
        Insert: {
          beneficiary_id: string
          created_at?: string
          from_ayah?: number | null
          id?: string
          last_updated?: string | null
          notes?: string | null
          status?: string
          surah_number: number
          to_ayah?: number | null
        }
        Update: {
          beneficiary_id?: string
          created_at?: string
          from_ayah?: number | null
          id?: string
          last_updated?: string | null
          notes?: string | null
          status?: string
          surah_number?: number
          to_ayah?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "beneficiary_surah_progress_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "quran_beneficiaries"
            referencedColumns: ["id"]
          },
        ]
      }
      branches: {
        Row: {
          auto_dismissal_enabled: boolean
          code: string
          created_at: string
          email_tag: string
          id: string
          is_active: boolean
          is_default: boolean | null
          name: string
          name_ar: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_dismissal_enabled?: boolean
          code: string
          created_at?: string
          email_tag: string
          id?: string
          is_active?: boolean
          is_default?: boolean | null
          name: string
          name_ar: string
          updated_at?: string
        }
        Update: {
          auto_dismissal_enabled?: boolean
          code?: string
          created_at?: string
          email_tag?: string
          id?: string
          is_active?: boolean
          is_default?: boolean | null
          name?: string
          name_ar?: string
          updated_at?: string
        }
        Relationships: []
      }
      caravan_participants: {
        Row: {
          caravan_id: string | null
          created_at: string | null
          id: string
          is_volunteer: boolean | null
          name: string
          phone: string | null
          role: string | null
          volunteer_id: string | null
          wore_vest: boolean | null
        }
        ComputedFields: never
        Insert: {
          caravan_id?: string | null
          created_at?: string | null
          id?: string
          is_volunteer?: boolean | null
          name: string
          phone?: string | null
          role?: string | null
          volunteer_id?: string | null
          wore_vest?: boolean | null
        }
        Update: {
          caravan_id?: string | null
          created_at?: string | null
          id?: string
          is_volunteer?: boolean | null
          name?: string
          phone?: string | null
          role?: string | null
          volunteer_id?: string | null
          wore_vest?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "caravan_participants_caravan_id_fkey"
            columns: ["caravan_id"]
            isOneToOne: false
            referencedRelation: "caravans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "caravan_participants_volunteer_id_fkey"
            columns: ["volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      caravans: {
        Row: {
          actual_meals: number | null
          actual_move_time: string | null
          bag_contents: string[] | null
          branch_id: string | null
          bus_arrival_time: string | null
          cancellation_reason: string | null
          cancelled_at: string | null
          completed_at: string | null
          created_at: string | null
          created_by: string | null
          date: string
          id: string
          location: string | null
          move_time: string | null
          name: string | null
          return_time: string | null
          status: string
          target_meals: number | null
          total_bags: number | null
          type: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          actual_meals?: number | null
          actual_move_time?: string | null
          bag_contents?: string[] | null
          branch_id?: string | null
          bus_arrival_time?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string | null
          created_by?: string | null
          date: string
          id?: string
          location?: string | null
          move_time?: string | null
          name?: string | null
          return_time?: string | null
          status?: string
          target_meals?: number | null
          total_bags?: number | null
          type?: string | null
          updated_at?: string | null
        }
        Update: {
          actual_meals?: number | null
          actual_move_time?: string | null
          bag_contents?: string[] | null
          branch_id?: string | null
          bus_arrival_time?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string | null
          created_by?: string | null
          date?: string
          id?: string
          location?: string | null
          move_time?: string | null
          name?: string | null
          return_time?: string | null
          status?: string
          target_meals?: number | null
          total_bags?: number | null
          type?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "caravans_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "caravans_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      committees: {
        Row: {
          branch_id: string | null
          color: string | null
          committee_type: string | null
          created_at: string
          description: string | null
          description_ar: string | null
          id: string
          name: string
          name_ar: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          color?: string | null
          committee_type?: string | null
          created_at?: string
          description?: string | null
          description_ar?: string | null
          id?: string
          name: string
          name_ar: string
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          color?: string | null
          committee_type?: string | null
          created_at?: string
          description?: string | null
          description_ar?: string | null
          id?: string
          name?: string
          name_ar?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "committees_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      competition_entries: {
        Row: {
          created_at: string | null
          created_by: string | null
          description: string
          id: string
          month_year: string | null
          participant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          description: string
          id?: string
          month_year?: string | null
          participant_id: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          description?: string
          id?: string
          month_year?: string | null
          participant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "competition_entries_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "competition_participants"
            referencedColumns: ["id"]
          },
        ]
      }
      competition_participants: {
        Row: {
          branch_id: string
          created_at: string | null
          created_by: string | null
          id: string
          image_url: string | null
          month_year: string | null
          name: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          image_url?: string | null
          month_year?: string | null
          name: string
          phone?: string | null
        }
        Update: {
          branch_id?: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          image_url?: string | null
          month_year?: string | null
          name?: string
          phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "competition_participants_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      course_ads: {
        Row: {
          ad_date: string
          ad_number: number
          content: string | null
          content_done: boolean | null
          course_id: string
          created_at: string | null
          created_by: string | null
          id: string
          poster_done: boolean | null
          poster_url: string | null
          updated_at: string | null
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ad_date: string
          ad_number: number
          content?: string | null
          content_done?: boolean | null
          course_id: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          poster_done?: boolean | null
          poster_url?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          ad_date?: string
          ad_number?: number
          content?: string | null
          content_done?: boolean | null
          course_id?: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          poster_done?: boolean | null
          poster_url?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_ads_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_ads_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_ads_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_attendance: {
        Row: {
          created_at: string | null
          created_by: string | null
          id: string
          lecture_id: string | null
          status: string | null
          student_name: string
          student_phone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          lecture_id?: string | null
          status?: string | null
          student_name: string
          student_phone: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          lecture_id?: string | null
          status?: string | null
          student_name?: string
          student_phone?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_attendance_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_attendance_lecture_id_fkey"
            columns: ["lecture_id"]
            isOneToOne: false
            referencedRelation: "course_lectures"
            referencedColumns: ["id"]
          },
        ]
      }
      course_beneficiaries: {
        Row: {
          attendance_percentage: number | null
          certificate_eligible: boolean | null
          course_id: string | null
          created_at: string | null
          created_by: string | null
          id: string
          name: string
          national_id: string | null
          phone: string
        }
        ComputedFields: never
        Insert: {
          attendance_percentage?: number | null
          certificate_eligible?: boolean | null
          course_id?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          name: string
          national_id?: string | null
          phone: string
        }
        Update: {
          attendance_percentage?: number | null
          certificate_eligible?: boolean | null
          course_id?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          name?: string
          national_id?: string | null
          phone?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_beneficiaries_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_beneficiaries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_lectures: {
        Row: {
          course_id: string | null
          created_at: string | null
          date: string
          id: string
          lecture_number: number
          status: string | null
        }
        ComputedFields: never
        Insert: {
          course_id?: string | null
          created_at?: string | null
          date: string
          id?: string
          lecture_number: number
          status?: string | null
        }
        Update: {
          course_id?: string | null
          created_at?: string | null
          date?: string
          id?: string
          lecture_number?: number
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_lectures_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_marketers: {
        Row: {
          course_id: string
          created_at: string | null
          id: string
          volunteer_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string | null
          id?: string
          volunteer_id: string
        }
        Update: {
          course_id?: string
          created_at?: string | null
          id?: string
          volunteer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_marketers_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_marketers_volunteer_id_fkey"
            columns: ["volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_organizers: {
        Row: {
          course_id: string | null
          created_at: string | null
          id: string
          name: string
          phone: string | null
          volunteer_id: string | null
        }
        ComputedFields: never
        Insert: {
          course_id?: string | null
          created_at?: string | null
          id?: string
          name: string
          phone?: string | null
          volunteer_id?: string | null
        }
        Update: {
          course_id?: string | null
          created_at?: string | null
          id?: string
          name?: string
          phone?: string | null
          volunteer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_organizers_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_organizers_volunteer_id_fkey"
            columns: ["volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_trainers: {
        Row: {
          course_id: string
          created_at: string | null
          id: string
          trainer_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string | null
          id?: string
          trainer_id: string
        }
        Update: {
          course_id?: string
          created_at?: string | null
          id?: string
          trainer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_trainers_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_trainers_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "trainers"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          branch_id: string | null
          certificate_status: string | null
          committee_id: string | null
          created_at: string | null
          created_by: string | null
          end_date: string | null
          has_certificates: boolean | null
          has_interview: boolean | null
          id: string
          interview_date: string | null
          name: string
          room: string
          schedule_days: string[]
          schedule_end_time: string | null
          schedule_time: string
          start_date: string
          total_lectures: number
          trainer_id: string | null
          trainer_name: string
          trainer_phone: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          certificate_status?: string | null
          committee_id?: string | null
          created_at?: string | null
          created_by?: string | null
          end_date?: string | null
          has_certificates?: boolean | null
          has_interview?: boolean | null
          id?: string
          interview_date?: string | null
          name: string
          room: string
          schedule_days: string[]
          schedule_end_time?: string | null
          schedule_time: string
          start_date: string
          total_lectures: number
          trainer_id?: string | null
          trainer_name: string
          trainer_phone?: string | null
          updated_at?: string | null
        }
        Update: {
          branch_id?: string | null
          certificate_status?: string | null
          committee_id?: string | null
          created_at?: string | null
          created_by?: string | null
          end_date?: string | null
          has_certificates?: boolean | null
          has_interview?: boolean | null
          id?: string
          interview_date?: string | null
          name?: string
          room?: string
          schedule_days?: string[]
          schedule_end_time?: string | null
          schedule_time?: string
          start_date?: string
          total_lectures?: number
          trainer_id?: string | null
          trainer_name?: string
          trainer_phone?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "courses_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "courses_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "courses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "courses_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "trainers"
            referencedColumns: ["id"]
          },
        ]
      }
      emotional_balance_submissions: {
        Row: {
          branch_id: string | null
          created_at: string
          details: string
          id: string
          proof_url: string | null
          recipient_volunteer_id: string
          status: Database["public"]["Enums"]["submission_status"]
          submitted_at: string
          updated_at: string
          volunteer_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          details: string
          id?: string
          proof_url?: string | null
          recipient_volunteer_id: string
          status?: Database["public"]["Enums"]["submission_status"]
          submitted_at?: string
          updated_at?: string
          volunteer_id: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          details?: string
          id?: string
          proof_url?: string | null
          recipient_volunteer_id?: string
          status?: Database["public"]["Enums"]["submission_status"]
          submitted_at?: string
          updated_at?: string
          volunteer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emotional_balance_submissions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emotional_balance_submissions_recipient_volunteer_id_fkey"
            columns: ["recipient_volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emotional_balance_submissions_volunteer_id_fkey"
            columns: ["volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ethics_calls: {
        Row: {
          accepted_count: number | null
          branch_id: string
          calls_count: number | null
          created_at: string | null
          created_by: string | null
          date: string
          drive_link: string | null
          id: string
          name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_count?: number | null
          branch_id?: string
          calls_count?: number | null
          created_at?: string | null
          created_by?: string | null
          date: string
          drive_link?: string | null
          id?: string
          name: string
          updated_at?: string | null
        }
        Update: {
          accepted_count?: number | null
          branch_id?: string
          calls_count?: number | null
          created_at?: string | null
          created_by?: string | null
          date?: string
          drive_link?: string | null
          id?: string
          name?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ethics_calls_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      ethics_calls_participants: {
        Row: {
          call_id: string
          created_at: string | null
          id: string
          is_volunteer: boolean | null
          name: string
          phone: string | null
          volunteer_id: string | null
          wore_vest: boolean | null
        }
        ComputedFields: never
        Insert: {
          call_id: string
          created_at?: string | null
          id?: string
          is_volunteer?: boolean | null
          name: string
          phone?: string | null
          volunteer_id?: string | null
          wore_vest?: boolean | null
        }
        Update: {
          call_id?: string
          created_at?: string | null
          id?: string
          is_volunteer?: boolean | null
          name?: string
          phone?: string | null
          volunteer_id?: string | null
          wore_vest?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "ethics_calls_participants_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "ethics_calls"
            referencedColumns: ["id"]
          },
        ]
      }
      event_beneficiaries: {
        Row: {
          created_at: string | null
          event_id: string
          id: string
          name: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          event_id: string
          id?: string
          name: string
          phone?: string | null
        }
        Update: {
          created_at?: string | null
          event_id?: string
          id?: string
          name?: string
          phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_beneficiaries_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_organizers: {
        Row: {
          created_at: string | null
          event_id: string
          id: string
          volunteer_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          event_id: string
          id?: string
          volunteer_id: string
        }
        Update: {
          created_at?: string | null
          event_id?: string
          id?: string
          volunteer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_organizers_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_organizers_volunteer_id_fkey"
            columns: ["volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_participants: {
        Row: {
          created_at: string | null
          event_id: string
          id: string
          is_volunteer: boolean | null
          name: string
          phone: string | null
          volunteer_id: string | null
          wore_vest: boolean | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          event_id: string
          id?: string
          is_volunteer?: boolean | null
          name: string
          phone?: string | null
          volunteer_id?: string | null
          wore_vest?: boolean | null
        }
        Update: {
          created_at?: string | null
          event_id?: string
          id?: string
          is_volunteer?: boolean | null
          name?: string
          phone?: string | null
          volunteer_id?: string | null
          wore_vest?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "event_participants_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_participants_volunteer_id_fkey"
            columns: ["volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_speakers: {
        Row: {
          created_at: string | null
          event_id: string
          id: string
          name: string
          phone: string | null
          social_media_link: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          event_id: string
          id?: string
          name: string
          phone?: string | null
          social_media_link?: string | null
        }
        Update: {
          created_at?: string | null
          event_id?: string
          id?: string
          name?: string
          phone?: string | null
          social_media_link?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_speakers_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          branch_id: string | null
          committee_id: string | null
          created_at: string | null
          created_by: string | null
          date: string
          description: string | null
          id: string
          location: string
          name: string
          time: string | null
          type: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          committee_id?: string | null
          created_at?: string | null
          created_by?: string | null
          date: string
          description?: string | null
          id?: string
          location: string
          name: string
          time?: string | null
          type: string
          updated_at?: string | null
        }
        Update: {
          branch_id?: string | null
          committee_id?: string | null
          created_at?: string | null
          created_by?: string | null
          date?: string
          description?: string | null
          id?: string
          location?: string
          name?: string
          time?: string | null
          type?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "events_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fine_types: {
        Row: {
          amount: number
          branch_id: string | null
          created_at: string
          created_by: string | null
          default_points: number | null
          id: string
          name: string
          name_ar: string
          requires_description: boolean
        }
        ComputedFields: never
        Insert: {
          amount?: number
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          default_points?: number | null
          id?: string
          name: string
          name_ar: string
          requires_description?: boolean
        }
        Update: {
          amount?: number
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          default_points?: number | null
          id?: string
          name?: string
          name_ar?: string
          requires_description?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "fine_types_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      group_submissions: {
        Row: {
          activity_type_id: string
          branch_id: string | null
          committee_id: string | null
          created_at: string
          excel_sheet_url: string | null
          guest_participants: Json | null
          id: string
          leader_id: string
          submitted_at: string
        }
        ComputedFields: never
        Insert: {
          activity_type_id: string
          branch_id?: string | null
          committee_id?: string | null
          created_at?: string
          excel_sheet_url?: string | null
          guest_participants?: Json | null
          id?: string
          leader_id: string
          submitted_at?: string
        }
        Update: {
          activity_type_id?: string
          branch_id?: string | null
          committee_id?: string | null
          created_at?: string
          excel_sheet_url?: string | null
          guest_participants?: Json | null
          id?: string
          leader_id?: string
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_submissions_activity_type_id_fkey"
            columns: ["activity_type_id"]
            isOneToOne: false
            referencedRelation: "activity_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_submissions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_submissions_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_submissions_leader_id_fkey"
            columns: ["leader_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      interested_beneficiaries: {
        Row: {
          branch_id: string | null
          committee_category: string
          created_at: string | null
          created_by: string | null
          gender_age_group: string | null
          id: string
          name: string
          notes: string | null
          phone: string
          production_committee_id: string | null
          source_circle_id: string | null
          source_course_id: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          committee_category: string
          created_at?: string | null
          created_by?: string | null
          gender_age_group?: string | null
          id?: string
          name: string
          notes?: string | null
          phone: string
          production_committee_id?: string | null
          source_circle_id?: string | null
          source_course_id?: string | null
        }
        Update: {
          branch_id?: string | null
          committee_category?: string
          created_at?: string | null
          created_by?: string | null
          gender_age_group?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string
          production_committee_id?: string | null
          source_circle_id?: string | null
          source_course_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "interested_beneficiaries_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interested_beneficiaries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interested_beneficiaries_production_committee_id_fkey"
            columns: ["production_committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interested_beneficiaries_source_circle_id_fkey"
            columns: ["source_circle_id"]
            isOneToOne: false
            referencedRelation: "quran_circles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interested_beneficiaries_source_course_id_fkey"
            columns: ["source_course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_auto_dismissal_runs: {
        Row: {
          dismissed_count: number
          executed_at: string
          year_month: string
        }
        ComputedFields: never
        Insert: {
          dismissed_count?: number
          executed_at?: string
          year_month: string
        }
        Update: {
          dismissed_count?: number
          executed_at?: string
          year_month?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          activities_count: number
          ashbal_status: string | null
          attended_camp: boolean | null
          attended_mini_camp: boolean | null
          auto_dismissal_enabled: boolean
          avatar_url: string | null
          birth_date: string | null
          branch_id: string | null
          committee_id: string | null
          cover_url: string | null
          created_at: string
          dismissal_reason: string | null
          dismissed_at: string | null
          email: string
          full_name: string | null
          full_name_ar: string | null
          id: string
          is_active: boolean
          is_ashbal: boolean | null
          join_date: string
          last_seen_at: string | null
          level: Database["public"]["Enums"]["volunteer_level"]
          must_change_password: boolean
          phone: string | null
          total_points: number
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          activities_count?: number
          ashbal_status?: string | null
          attended_camp?: boolean | null
          attended_mini_camp?: boolean | null
          auto_dismissal_enabled?: boolean
          avatar_url?: string | null
          birth_date?: string | null
          branch_id?: string | null
          committee_id?: string | null
          cover_url?: string | null
          created_at?: string
          dismissal_reason?: string | null
          dismissed_at?: string | null
          email: string
          full_name?: string | null
          full_name_ar?: string | null
          id: string
          is_active?: boolean
          is_ashbal?: boolean | null
          join_date?: string
          last_seen_at?: string | null
          level?: Database["public"]["Enums"]["volunteer_level"]
          must_change_password?: boolean
          phone?: string | null
          total_points?: number
          updated_at?: string
          version?: number
        }
        Update: {
          activities_count?: number
          ashbal_status?: string | null
          attended_camp?: boolean | null
          attended_mini_camp?: boolean | null
          auto_dismissal_enabled?: boolean
          avatar_url?: string | null
          birth_date?: string | null
          branch_id?: string | null
          committee_id?: string | null
          cover_url?: string | null
          created_at?: string
          dismissal_reason?: string | null
          dismissed_at?: string | null
          email?: string
          full_name?: string | null
          full_name_ar?: string | null
          id?: string
          is_active?: boolean
          is_ashbal?: boolean | null
          join_date?: string
          last_seen_at?: string | null
          level?: Database["public"]["Enums"]["volunteer_level"]
          must_change_password?: boolean
          phone?: string | null
          total_points?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "profiles_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
        ]
      }
      quran_beneficiaries: {
        Row: {
          beneficiary_type: string | null
          branch_id: string | null
          created_at: string
          created_by: string | null
          current_parts: number
          gender: string | null
          id: string
          image_url: string | null
          name_ar: string
          name_en: string | null
          phone: string
          previous_parts: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          beneficiary_type?: string | null
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          current_parts?: number
          gender?: string | null
          id?: string
          image_url?: string | null
          name_ar: string
          name_en?: string | null
          phone: string
          previous_parts?: number
          updated_at?: string
        }
        Update: {
          beneficiary_type?: string | null
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          current_parts?: number
          gender?: string | null
          id?: string
          image_url?: string | null
          name_ar?: string
          name_en?: string | null
          phone?: string
          previous_parts?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quran_beneficiaries_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      quran_circle_ads: {
        Row: {
          ad_date: string
          ad_number: number
          circle_id: string
          content: string | null
          content_done: boolean | null
          created_at: string | null
          created_by: string | null
          id: string
          poster_done: boolean | null
          poster_url: string | null
          updated_at: string | null
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ad_date: string
          ad_number: number
          circle_id: string
          content?: string | null
          content_done?: boolean | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          poster_done?: boolean | null
          poster_url?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          ad_date?: string
          ad_number?: number
          circle_id?: string
          content?: string | null
          content_done?: boolean | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          poster_done?: boolean | null
          poster_url?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quran_circle_ads_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "quran_circles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quran_circle_ads_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quran_circle_ads_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quran_circle_beneficiaries: {
        Row: {
          attendance_type: string | null
          beneficiary_id: string
          circle_id: string
          created_at: string
          memorization_log: Json | null
          notes: string | null
          revision_log: Json | null
          session_id: string
        }
        ComputedFields: never
        Insert: {
          attendance_type?: string | null
          beneficiary_id: string
          circle_id: string
          created_at?: string
          memorization_log?: Json | null
          notes?: string | null
          revision_log?: Json | null
          session_id: string
        }
        Update: {
          attendance_type?: string | null
          beneficiary_id?: string
          circle_id?: string
          created_at?: string
          memorization_log?: Json | null
          notes?: string | null
          revision_log?: Json | null
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quran_circle_beneficiaries_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "quran_beneficiaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quran_circle_beneficiaries_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "quran_circles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quran_circle_beneficiaries_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "quran_circle_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      quran_circle_marketers: {
        Row: {
          circle_id: string
          created_at: string | null
          id: string
          volunteer_id: string
        }
        ComputedFields: never
        Insert: {
          circle_id: string
          created_at?: string | null
          id?: string
          volunteer_id: string
        }
        Update: {
          circle_id?: string
          created_at?: string | null
          id?: string
          volunteer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quran_circle_marketers_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "quran_circles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quran_circle_marketers_volunteer_id_fkey"
            columns: ["volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quran_circle_organizers: {
        Row: {
          circle_id: string
          created_at: string | null
          id: string
          name: string
          phone: string | null
          volunteer_id: string | null
        }
        ComputedFields: never
        Insert: {
          circle_id: string
          created_at?: string | null
          id?: string
          name: string
          phone?: string | null
          volunteer_id?: string | null
        }
        Update: {
          circle_id?: string
          created_at?: string | null
          id?: string
          name?: string
          phone?: string | null
          volunteer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quran_circle_organizers_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "quran_circles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quran_circle_organizers_volunteer_id_fkey"
            columns: ["volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quran_circle_sessions: {
        Row: {
          circle_id: string
          created_at: string | null
          id: string
          notes: string | null
          organizer_id: string | null
          session_date: string
        }
        ComputedFields: never
        Insert: {
          circle_id: string
          created_at?: string | null
          id?: string
          notes?: string | null
          organizer_id?: string | null
          session_date: string
        }
        Update: {
          circle_id?: string
          created_at?: string | null
          id?: string
          notes?: string | null
          organizer_id?: string | null
          session_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "quran_circle_sessions_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "quran_circles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quran_circle_sessions_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "quran_circle_organizers"
            referencedColumns: ["id"]
          },
        ]
      }
      quran_circles: {
        Row: {
          beneficiary_gender: string | null
          branch_id: string | null
          created_at: string
          date: string
          description: string | null
          guest_names: Json | null
          id: string
          is_active: boolean | null
          name: string
          organizer_id: string | null
          schedule: Json | null
          target_group: string | null
          teacher_id: string | null
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          beneficiary_gender?: string | null
          branch_id?: string | null
          created_at?: string
          date?: string
          description?: string | null
          guest_names?: Json | null
          id?: string
          is_active?: boolean | null
          name: string
          organizer_id?: string | null
          schedule?: Json | null
          target_group?: string | null
          teacher_id?: string | null
          updated_by?: string | null
          version?: number
        }
        Update: {
          beneficiary_gender?: string | null
          branch_id?: string | null
          created_at?: string
          date?: string
          description?: string | null
          guest_names?: Json | null
          id?: string
          is_active?: boolean | null
          name?: string
          organizer_id?: string | null
          schedule?: Json | null
          target_group?: string | null
          teacher_id?: string | null
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "quran_circles_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quran_circles_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quran_circles_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "quran_teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      quran_enrollments: {
        Row: {
          beneficiary_id: string
          circle_id: string
          created_at: string | null
          enrollment_date: string | null
          id: string
          notes: string | null
          status: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          beneficiary_id: string
          circle_id: string
          created_at?: string | null
          enrollment_date?: string | null
          id?: string
          notes?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          beneficiary_id?: string
          circle_id?: string
          created_at?: string | null
          enrollment_date?: string | null
          id?: string
          notes?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quran_enrollments_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "quran_beneficiaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quran_enrollments_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "quran_circles"
            referencedColumns: ["id"]
          },
        ]
      }
      quran_progress_history: {
        Row: {
          beneficiary_id: string | null
          change_amount: number | null
          created_at: string
          id: string
          new_parts: number
        }
        ComputedFields: never
        Insert: {
          beneficiary_id?: string | null
          change_amount?: number | null
          created_at?: string
          id?: string
          new_parts: number
        }
        Update: {
          beneficiary_id?: string | null
          change_amount?: number | null
          created_at?: string
          id?: string
          new_parts?: number
        }
        Relationships: [
          {
            foreignKeyName: "quran_progress_history_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "quran_beneficiaries"
            referencedColumns: ["id"]
          },
        ]
      }
      quran_session_supervisors: {
        Row: {
          created_at: string | null
          id: string
          organizer_id: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          organizer_id: string
          session_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          organizer_id?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quran_session_supervisors_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "quran_circle_organizers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quran_session_supervisors_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "quran_circle_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      quran_teachers: {
        Row: {
          branch_id: string | null
          created_at: string
          id: string
          name: string
          phone: string
          specialization: string | null
          target_gender: string | null
          teaching_mode: string | null
          updated_at: string | null
          user_id: string | null
          volunteer_id: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          id?: string
          name: string
          phone: string
          specialization?: string | null
          target_gender?: string | null
          teaching_mode?: string | null
          updated_at?: string | null
          user_id?: string | null
          volunteer_id?: string | null
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          id?: string
          name?: string
          phone?: string
          specialization?: string | null
          target_gender?: string | null
          teaching_mode?: string | null
          updated_at?: string | null
          user_id?: string | null
          volunteer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quran_teachers_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quran_teachers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quran_teachers_volunteer_id_fkey"
            columns: ["volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          branch_id: string
          created_at: string
          id: string
          name: string
          name_ar: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string
          created_at?: string
          id: string
          name: string
          name_ar: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          id?: string
          name?: string
          name_ar?: string
        }
        Relationships: [
          {
            foreignKeyName: "rooms_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      trainer_lecture_records: {
        Row: {
          course_id: string | null
          created_at: string | null
          id: string
          lecture_id: string | null
          trainer_name: string
          trainer_phone: string | null
          volunteer_id: string | null
        }
        ComputedFields: never
        Insert: {
          course_id?: string | null
          created_at?: string | null
          id?: string
          lecture_id?: string | null
          trainer_name: string
          trainer_phone?: string | null
          volunteer_id?: string | null
        }
        Update: {
          course_id?: string | null
          created_at?: string | null
          id?: string
          lecture_id?: string | null
          trainer_name?: string
          trainer_phone?: string | null
          volunteer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trainer_lecture_records_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_lecture_records_lecture_id_fkey"
            columns: ["lecture_id"]
            isOneToOne: false
            referencedRelation: "course_lectures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_lecture_records_volunteer_id_fkey"
            columns: ["volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trainers: {
        Row: {
          branch_id: string | null
          committee_id: string | null
          created_at: string | null
          id: string
          image_url: string | null
          join_date: string
          name_ar: string
          name_en: string
          phone: string | null
          specialization: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          committee_id?: string | null
          created_at?: string | null
          id?: string
          image_url?: string | null
          join_date?: string
          name_ar: string
          name_en: string
          phone?: string | null
          specialization?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          branch_id?: string | null
          committee_id?: string | null
          created_at?: string | null
          id?: string
          image_url?: string | null
          join_date?: string
          name_ar?: string
          name_en?: string
          phone?: string | null
          specialization?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trainers_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainers_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badges: {
        Row: {
          badge_id: string
          branch_id: string | null
          earned_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge_id: string
          branch_id?: string | null
          earned_at?: string
          id?: string
          user_id: string
        }
        Update: {
          badge_id?: string
          branch_id?: string | null
          earned_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_badge_id_fkey"
            columns: ["badge_id"]
            isOneToOne: false
            referencedRelation: "badges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_badges_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_features: {
        Row: {
          branch_id: string | null
          created_at: string
          feature: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          feature: string
          id?: string
          user_id: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          feature?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_features_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_features_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      users_followup: {
        Row: {
          branch: string | null
          branch_id: string | null
          created_at: string
          full_name: string
          id: number
          linked_to: number | null
          phone_1: string
          phone_2: string | null
          status: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          branch?: string | null
          branch_id?: string | null
          created_at?: string
          full_name: string
          id?: number
          linked_to?: number | null
          phone_1: string
          phone_2?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          branch?: string | null
          branch_id?: string | null
          created_at?: string
          full_name?: string
          id?: number
          linked_to?: number | null
          phone_1?: string
          phone_2?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "fk_linked_to"
            columns: ["linked_to"]
            isOneToOne: false
            referencedRelation: "users_followup"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_followup_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      volunteer_feedbacks: {
        Row: {
          author_id: string
          branch_id: string | null
          content: string
          created_at: string
          id: string
          volunteer_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          branch_id?: string | null
          content: string
          created_at?: string
          id?: string
          volunteer_id: string
        }
        Update: {
          author_id?: string
          branch_id?: string | null
          content?: string
          created_at?: string
          id?: string
          volunteer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "volunteer_feedbacks_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "volunteer_feedbacks_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "volunteer_feedbacks_volunteer_id_fkey"
            columns: ["volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      volunteer_fines: {
        Row: {
          amount: number
          branch_id: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          fine_type_id: string
          id: string
          is_paid: boolean | null
          paid_at: string | null
          volunteer_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          branch_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          fine_type_id: string
          id?: string
          is_paid?: boolean | null
          paid_at?: string | null
          volunteer_id: string
        }
        Update: {
          amount?: number
          branch_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          fine_type_id?: string
          id?: string
          is_paid?: boolean | null
          paid_at?: string | null
          volunteer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "volunteer_fines_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "volunteer_fines_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "volunteer_fines_fine_type_id_fkey"
            columns: ["fine_type_id"]
            isOneToOne: false
            referencedRelation: "fine_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "volunteer_fines_volunteer_id_fkey"
            columns: ["volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      volunteer_fines_view: {
        Row: {
          amount: number | null
          branch_id: string | null
          created_at: string | null
          description: string | null
          is_paid: boolean | null
          reviewed_by_name: string | null
          reviewed_by_name_ar: string | null
          source_id: string | null
          source_name: string | null
          source_name_ar: string | null
          source_type: string | null
          volunteer_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "volunteer_fines_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "volunteer_fines_volunteer_id_fkey"
            columns: ["volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      award_ethics_call_points: {
        Args: { participants: Json }
        Returns: undefined
      }
      calculate_level: {
        Args: { points: number }
        Returns: Database["public"]["Enums"]["volunteer_level"]
      }
      can_access_course: { Args: { _course_id: string }; Returns: boolean }
      can_access_event: { Args: { _event_id: string }; Returns: boolean }
      can_access_lecture: { Args: { _lecture_id: string }; Returns: boolean }
      can_manage_activity_structure: {
        Args: { _branch_id: string }
        Returns: boolean
      }
      can_manage_course_children: {
        Args: { _course_id: string }
        Returns: boolean
      }
      can_manage_event_children: {
        Args: { _event_id: string }
        Returns: boolean
      }
      can_manage_lecture: { Args: { _lecture_id: string }; Returns: boolean }
      can_view_all_branches: { Args: { _user_id: string }; Returns: boolean }
      check_room_conflict: {
        Args: {
          p_end_date: string
          p_exclude_course_id?: string
          p_room: string
          p_schedule_days: string[]
          p_schedule_end_time: string
          p_schedule_time: string
          p_start_date: string
        }
        Returns: {
          conflicting_committee_name: string
          conflicting_committee_name_ar: string
          conflicting_course_name: string
        }[]
      }
      check_version: {
        Args: {
          expected_version: number
          record_id: string
          table_name: string
        }
        Returns: boolean
      }
      delete_user_account: { Args: { target_user_id: string }; Returns: Json }
      get_activity_structure: {
        Args: { _branch_id: string }
        Returns: {
          branch_id: string
          color: string
          committee_name: string
          committee_name_ar: string
          id: string
          parent_id: string
          responsibilities: string[]
          sort_order: number
          title: string
          volunteer_avatar: string
          volunteer_id: string
          volunteer_name: string
          volunteer_name_ar: string
        }[]
      }
      get_activity_structure_board: {
        Args: { _branch_id: string }
        Returns: Json
      }
      get_branch_top_volunteers: {
        Args: { p_branch_id: string; p_month_only?: boolean }
        Returns: {
          avatar_url: string
          count: number
          full_name: string
          full_name_ar: string
          id: string
          level: Database["public"]["Enums"]["volunteer_level"]
        }[]
      }
      get_committee_name_for_role: {
        Args: { role_name: string }
        Returns: string
      }
      get_committees_with_stats: {
        Args: { p_end_date?: string; p_start_date?: string }
        Returns: {
          color: string
          committee_type: string
          description: string
          description_ar: string
          id: string
          name: string
          name_ar: string
          participation_count: number
          total_points: number
          trainer_count: number
          volunteer_count: number
        }[]
      }
      get_default_branch_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_leaderboard: {
        Args: {
          committee_filter?: string
          period_type: string
          target_date?: string
        }
        Returns: {
          activities_count: number
          avatar_url: string
          committee_id: string
          committee_name: string
          committee_name_ar: string
          full_name: string
          full_name_ar: string
          level: Database["public"]["Enums"]["volunteer_level"]
          total_points: number
          volunteer_id: string
        }[]
      }
      get_my_branch_id: { Args: Record<PropertyKey, never>; Returns: string }
      get_trainer_stats: {
        Args: { p_trainer_id: string }
        Returns: {
          certificates_delivered_count: number
          courses_count: number
        }[]
      }
      get_user_branch_id:
        | { Args: Record<PropertyKey, never>; Returns: string }
        | { Args: { _user_id: string }; Returns: string }
      get_user_branch_id_safe: { Args: { _user_id: string }; Returns: string }
      get_user_committee_id: { Args: { _user_id: string }; Returns: string }
      has_leadership_role: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin_or_exec: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_admin_or_executive: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_branch_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_branch_manager: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_branch_role_manager: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_delegated_role: {
        Args: { target_role: Database["public"]["Enums"]["app_role"] }
        Returns: boolean
      }
      is_global_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_same_branch_target: {
        Args: { target_user_id: string }
        Returns: boolean
      }
      is_strict_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      list_trainers_with_stats: {
        Args: {
          p_branch_id?: string
          p_committee_id?: string
          p_today?: string
        }
        Returns: {
          branch_id: string
          certificates_delivered_count: number
          committee_id: string
          committee_name: string
          committee_name_ar: string
          completed_courses_count: number
          courses_count: number
          created_at: string
          id: string
          image_url: string
          is_active: boolean
          join_date: string
          linked_user_email: string
          linked_user_full_name: string
          name_ar: string
          name_en: string
          phone: string
          specialization: string
          user_id: string
        }[]
      }
      normalize_phone_eg: { Args: { raw: string }; Returns: string }
      provision_branch_defaults: {
        Args: { p_target_branch_id: string; p_template_branch_id?: string }
        Returns: Json
      }
      renew_ashbal_target: { Args: Record<PropertyKey, never>; Returns: Json }
      run_monthly_auto_dismissal: { Args: { p_force?: boolean }; Returns: Json }
      save_course_with_relations: {
        Args: {
          p_ad_dates?: string[]
          p_course: Json
          p_course_id: string
          p_lecture_dates?: string[]
          p_marketers?: Json
          p_organizers?: Json
          p_trainer_ids?: string[]
        }
        Returns: string
      }
      target_is_admin: { Args: { _target_user_id: string }; Returns: boolean }
      target_is_admin_or_exec: {
        Args: { _target_user_id: string }
        Returns: boolean
      }
      update_user_password: {
        Args: { new_password: string; target_user_id: string }
        Returns: Json
      }
      user_can_manage_event: {
        Args: { event_committee_id: string }
        Returns: boolean
      }
    }
    Enums: {
      activity_mode: "individual" | "group"
      app_role:
        | "admin"
        | "supervisor"
        | "committee_leader"
        | "volunteer"
        | "hr"
        | "head_hr"
        | "head_caravans"
        | "head_production"
        | "head_fourth_year"
        | "head_events"
        | "head_ethics"
        | "head_quran"
        | "head_ashbal"
        | "marketing_member"
        | "head_marketing"
        | "branch_admin"
        | "executive"
      participant_type: "volunteer" | "trainer" | "guest"
      submission_status: "pending" | "approved" | "rejected"
      volunteer_level:
        | "bronze"
        | "silver"
        | "gold"
        | "platinum"
        | "diamond"
        | "under_follow_up"
        | "project_responsible"
        | "responsible"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      activity_mode: ["individual", "group"],
      app_role: [
        "admin",
        "supervisor",
        "committee_leader",
        "volunteer",
        "hr",
        "head_hr",
        "head_caravans",
        "head_production",
        "head_fourth_year",
        "head_events",
        "head_ethics",
        "head_quran",
        "head_ashbal",
        "marketing_member",
        "head_marketing",
        "branch_admin",
        "executive",
      ],
      participant_type: ["volunteer", "trainer", "guest"],
      submission_status: ["pending", "approved", "rejected"],
      volunteer_level: [
        "bronze",
        "silver",
        "gold",
        "platinum",
        "diamond",
        "under_follow_up",
        "project_responsible",
        "responsible",
      ],
    },
  },
} as const
