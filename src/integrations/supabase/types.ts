export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      action_items: {
        Row: {
          control_level: string;
          created_at: string;
          cycle_id: string | null;
          description: string | null;
          dimension: string;
          due_date: string | null;
          evidence_url: string | null;
          id: string;
          organization_id: string;
          owner_name: string | null;
          status: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          control_level: string;
          created_at?: string;
          cycle_id?: string | null;
          description?: string | null;
          dimension: string;
          due_date?: string | null;
          evidence_url?: string | null;
          id?: string;
          organization_id: string;
          owner_name?: string | null;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          control_level?: string;
          created_at?: string;
          cycle_id?: string | null;
          description?: string | null;
          dimension?: string;
          due_date?: string | null;
          evidence_url?: string | null;
          id?: string;
          organization_id?: string;
          owner_name?: string | null;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "action_items_cycle_id_fkey";
            columns: ["cycle_id"];
            isOneToOne: false;
            referencedRelation: "cycles";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_events: {
        Row: {
          actor_id: string | null;
          created_at: string;
          entity: string;
          entity_id: string | null;
          event_type: string;
          hash: string;
          id: string;
          organization_id: string;
          payload: Json;
          prev_hash: string | null;
        };
        Insert: {
          actor_id?: string | null;
          created_at?: string;
          entity: string;
          entity_id?: string | null;
          event_type: string;
          hash: string;
          id?: string;
          organization_id: string;
          payload?: Json;
          prev_hash?: string | null;
        };
        Update: {
          actor_id?: string | null;
          created_at?: string;
          entity?: string;
          entity_id?: string | null;
          event_type?: string;
          hash?: string;
          id?: string;
          organization_id?: string;
          payload?: Json;
          prev_hash?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_events_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      contextual_risk_reviews: {
        Row: {
          activity: string;
          control_effectiveness: Database["public"]["Enums"]["control_effectiveness"];
          created_at: string;
          created_by: string | null;
          criteria_version: string;
          cycle_id: string | null;
          decision_notes: string;
          dimension: string;
          existing_controls: string;
          exposed_group: string;
          hazard_source: string;
          id: string;
          initial_risk: number | null;
          organization_id: string;
          potential_harm: string;
          proposed_probability: number | null;
          proposed_severity: number | null;
          qualitative: string;
          residual_probability: number | null;
          residual_risk: number | null;
          residual_severity: number | null;
          reviewed_at: string | null;
          reviewer_name: string | null;
          signal_score: number | null;
          status: Database["public"]["Enums"]["risk_review_status"];
          unit_id: string | null;
          updated_at: string;
          version: number;
        };
        Insert: {
          activity?: string;
          control_effectiveness?: Database["public"]["Enums"]["control_effectiveness"];
          created_at?: string;
          created_by?: string | null;
          criteria_version?: string;
          cycle_id?: string | null;
          decision_notes?: string;
          dimension: string;
          existing_controls?: string;
          exposed_group?: string;
          hazard_source?: string;
          id?: string;
          initial_risk?: number | null;
          organization_id: string;
          potential_harm?: string;
          proposed_probability?: number | null;
          proposed_severity?: number | null;
          qualitative?: string;
          residual_probability?: number | null;
          residual_risk?: number | null;
          residual_severity?: number | null;
          reviewed_at?: string | null;
          reviewer_name?: string | null;
          signal_score?: number | null;
          status?: Database["public"]["Enums"]["risk_review_status"];
          unit_id?: string | null;
          updated_at?: string;
          version?: number;
        };
        Update: {
          activity?: string;
          control_effectiveness?: Database["public"]["Enums"]["control_effectiveness"];
          created_at?: string;
          created_by?: string | null;
          criteria_version?: string;
          cycle_id?: string | null;
          decision_notes?: string;
          dimension?: string;
          existing_controls?: string;
          exposed_group?: string;
          hazard_source?: string;
          id?: string;
          initial_risk?: number | null;
          organization_id?: string;
          potential_harm?: string;
          proposed_probability?: number | null;
          proposed_severity?: number | null;
          qualitative?: string;
          residual_probability?: number | null;
          residual_risk?: number | null;
          residual_severity?: number | null;
          reviewed_at?: string | null;
          reviewer_name?: string | null;
          signal_score?: number | null;
          status?: Database["public"]["Enums"]["risk_review_status"];
          unit_id?: string | null;
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "contextual_risk_reviews_criteria_version_fkey";
            columns: ["criteria_version"];
            isOneToOne: false;
            referencedRelation: "risk_criteria_versions";
            referencedColumns: ["version"];
          },
          {
            foreignKeyName: "contextual_risk_reviews_cycle_id_fkey";
            columns: ["cycle_id"];
            isOneToOne: false;
            referencedRelation: "cycles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contextual_risk_reviews_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contextual_risk_reviews_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "units";
            referencedColumns: ["id"];
          },
        ];
      };
      control_catalog: {
        Row: {
          category: string;
          control_level: string;
          created_at: string;
          description: string | null;
          dimensions: string[];
          id: string;
          key: string;
          sort_order: number;
          title: string;
        };
        Insert: {
          category: string;
          control_level?: string;
          created_at?: string;
          description?: string | null;
          dimensions?: string[];
          id?: string;
          key: string;
          sort_order?: number;
          title: string;
        };
        Update: {
          category?: string;
          control_level?: string;
          created_at?: string;
          description?: string | null;
          dimensions?: string[];
          id?: string;
          key?: string;
          sort_order?: number;
          title?: string;
        };
        Relationships: [];
      };
      canonical_response_submissions: {
        Row: {
          created_at: string;
          id: string;
          idempotency_key: string;
          invitation_id: string;
          response_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          idempotency_key: string;
          invitation_id: string;
          response_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          idempotency_key?: string;
          invitation_id?: string;
          response_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "canonical_response_submissions_invitation_id_fkey";
            columns: ["invitation_id"];
            isOneToOne: false;
            referencedRelation: "invitations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "canonical_response_submissions_response_id_fkey";
            columns: ["response_id"];
            isOneToOne: true;
            referencedRelation: "responses";
            referencedColumns: ["id"];
          },
        ];
      };
      cycles: {
        Row: {
          closes_at: string | null;
          created_at: string;
          created_by: string | null;
          data_classification: string;
          id: string;
          instrument: Database["public"]["Enums"]["cycle_instrument"];
          instrument_version_id: string | null;
          name: string;
          opens_at: string | null;
          organization_id: string;
          status: Database["public"]["Enums"]["cycle_status"];
          updated_at: string;
        };
        Insert: {
          closes_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          data_classification?: string;
          id?: string;
          instrument?: Database["public"]["Enums"]["cycle_instrument"];
          instrument_version_id?: string | null;
          name: string;
          opens_at?: string | null;
          organization_id: string;
          status?: Database["public"]["Enums"]["cycle_status"];
          updated_at?: string;
        };
        Update: {
          closes_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          data_classification?: string;
          id?: string;
          instrument?: Database["public"]["Enums"]["cycle_instrument"];
          instrument_version_id?: string | null;
          name?: string;
          opens_at?: string | null;
          organization_id?: string;
          status?: Database["public"]["Enums"]["cycle_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cycles_instrument_version_id_fkey";
            columns: ["instrument_version_id"];
            isOneToOne: false;
            referencedRelation: "instrument_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cycles_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      documents: {
        Row: {
          byte_size: number;
          created_at: string;
          cycle_id: string | null;
          generated_by: string | null;
          id: string;
          kind: Database["public"]["Enums"]["document_kind"];
          metadata: Json;
          organization_id: string;
          sha256: string;
          storage_path: string;
          title: string;
          version: number;
        };
        Insert: {
          byte_size?: number;
          created_at?: string;
          cycle_id?: string | null;
          generated_by?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["document_kind"];
          metadata?: Json;
          organization_id: string;
          sha256: string;
          storage_path: string;
          title: string;
          version?: number;
        };
        Update: {
          byte_size?: number;
          created_at?: string;
          cycle_id?: string | null;
          generated_by?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["document_kind"];
          metadata?: Json;
          organization_id?: string;
          sha256?: string;
          storage_path?: string;
          title?: string;
          version?: number;
        };
        Relationships: [];
      };
      ergonomic_assessments: {
        Row: {
          created_at: string;
          id: string;
          kind: string;
          linked_review_id: string | null;
          notes: string;
          organization_id: string;
          responsible_name: string | null;
          status: string;
          trigger_reason: string;
          unit_id: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          kind: string;
          linked_review_id?: string | null;
          notes?: string;
          organization_id: string;
          responsible_name?: string | null;
          status?: string;
          trigger_reason?: string;
          unit_id?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: string;
          linked_review_id?: string | null;
          notes?: string;
          organization_id?: string;
          responsible_name?: string | null;
          status?: string;
          trigger_reason?: string;
          unit_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ergonomic_assessments_linked_review_id_fkey";
            columns: ["linked_review_id"];
            isOneToOne: false;
            referencedRelation: "contextual_risk_reviews";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ergonomic_assessments_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ergonomic_assessments_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "units";
            referencedColumns: ["id"];
          },
        ];
      };
      estrategia_messages: {
        Row: {
          content: string;
          created_at: string;
          id: string;
          organization_id: string;
          role: string;
          sources: Json;
          thread_id: string;
          user_id: string;
        };
        Insert: {
          content: string;
          created_at?: string;
          id?: string;
          organization_id: string;
          role: string;
          sources?: Json;
          thread_id?: string;
          user_id: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          id?: string;
          organization_id?: string;
          role?: string;
          sources?: Json;
          thread_id?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      gro_responsibilities: {
        Row: {
          confirmed_at: string | null;
          created_at: string;
          id: string;
          notes: string | null;
          organization_id: string;
          person_email: string | null;
          person_name: string | null;
          role: string;
          updated_at: string;
        };
        Insert: {
          confirmed_at?: string | null;
          created_at?: string;
          id?: string;
          notes?: string | null;
          organization_id: string;
          person_email?: string | null;
          person_name?: string | null;
          role: string;
          updated_at?: string;
        };
        Update: {
          confirmed_at?: string | null;
          created_at?: string;
          id?: string;
          notes?: string | null;
          organization_id?: string;
          person_email?: string | null;
          person_name?: string | null;
          role?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "gro_responsibilities_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      instrument_approvals: {
        Row: {
          approved_at: string;
          id: string;
          notes: string;
          reviewer: string;
          role: string;
          version_id: string;
        };
        Insert: {
          approved_at?: string;
          id?: string;
          notes?: string;
          reviewer: string;
          role: string;
          version_id: string;
        };
        Update: {
          approved_at?: string;
          id?: string;
          notes?: string;
          reviewer?: string;
          role?: string;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "instrument_approvals_version_id_fkey";
            columns: ["version_id"];
            isOneToOne: false;
            referencedRelation: "instrument_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      instrument_definitions: {
        Row: {
          code: string;
          created_at: string;
          description: string;
          id: string;
          name: string;
        };
        Insert: {
          code: string;
          created_at?: string;
          description?: string;
          id?: string;
          name: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          description?: string;
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      instrument_dimensions: {
        Row: {
          help: string;
          id: string;
          interpretation_bands: Json | null;
          key: string;
          label: string;
          polarity: Database["public"]["Enums"]["instrument_polarity"];
          position: number | null;
          score_max: number | null;
          score_min: number | null;
          special_handling: Json | null;
          version_id: string;
        };
        Insert: {
          help?: string;
          id?: string;
          interpretation_bands?: Json | null;
          key: string;
          label: string;
          polarity: Database["public"]["Enums"]["instrument_polarity"];
          position?: number | null;
          score_max?: number | null;
          score_min?: number | null;
          special_handling?: Json | null;
          version_id: string;
        };
        Update: {
          help?: string;
          id?: string;
          interpretation_bands?: Json | null;
          key?: string;
          label?: string;
          polarity?: Database["public"]["Enums"]["instrument_polarity"];
          position?: number | null;
          score_max?: number | null;
          score_min?: number | null;
          special_handling?: Json | null;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "instrument_dimensions_version_id_fkey";
            columns: ["version_id"];
            isOneToOne: false;
            referencedRelation: "instrument_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      instrument_items: {
        Row: {
          dimension_key: string;
          id: string;
          item_id: string;
          position: number | null;
          required: boolean;
          reverse_scored: boolean;
          scale_id: string;
          score_role: string;
          section_key: string | null;
          text: string;
          version_id: string;
        };
        Insert: {
          dimension_key: string;
          id?: string;
          item_id: string;
          position?: number | null;
          required?: boolean;
          reverse_scored?: boolean;
          scale_id: string;
          score_role?: string;
          section_key?: string | null;
          text: string;
          version_id: string;
        };
        Update: {
          dimension_key?: string;
          id?: string;
          item_id?: string;
          position?: number | null;
          required?: boolean;
          reverse_scored?: boolean;
          scale_id?: string;
          score_role?: string;
          section_key?: string | null;
          text?: string;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "instrument_items_version_id_fkey";
            columns: ["version_id"];
            isOneToOne: false;
            referencedRelation: "instrument_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      instrument_scales: {
        Row: {
          id: string;
          name: string;
          points: Json;
          scale_id: string;
          type: string;
          value_role: string;
          version_id: string;
        };
        Insert: {
          id?: string;
          name: string;
          points: Json;
          scale_id: string;
          type?: string;
          value_role?: string;
          version_id: string;
        };
        Update: {
          id?: string;
          name?: string;
          points?: Json;
          scale_id?: string;
          type?: string;
          value_role?: string;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "instrument_scales_version_id_fkey";
            columns: ["version_id"];
            isOneToOne: false;
            referencedRelation: "instrument_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      instrument_sections: {
        Row: {
          description: string;
          id: string;
          position: number;
          section_key: string;
          title: string;
          version_id: string;
        };
        Insert: {
          description?: string;
          id?: string;
          position: number;
          section_key: string;
          title: string;
          version_id: string;
        };
        Update: {
          description?: string;
          id?: string;
          position?: number;
          section_key?: string;
          title?: string;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "instrument_sections_version_id_fkey";
            columns: ["version_id"];
            isOneToOne: false;
            referencedRelation: "instrument_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      instrument_version_items: {
        Row: {
          item_id: string;
          version_id: string;
        };
        Insert: {
          item_id: string;
          version_id: string;
        };
        Update: {
          item_id?: string;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "instrument_version_items_version_id_fkey";
            columns: ["version_id"];
            isOneToOne: false;
            referencedRelation: "instrument_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      instrument_versions: {
        Row: {
          approved_at: string | null;
          created_at: string;
          definition_id: string;
          id: string;
          license: Json;
          locale: string | null;
          manifest: Json;
          release_hash: string | null;
          scoring: Json;
          status: Database["public"]["Enums"]["instrument_status"];
          usage_scope: string;
          variant: string | null;
          version: string;
        };
        Insert: {
          approved_at?: string | null;
          created_at?: string;
          definition_id: string;
          id?: string;
          license?: Json;
          locale?: string | null;
          manifest?: Json;
          release_hash?: string | null;
          scoring?: Json;
          status?: Database["public"]["Enums"]["instrument_status"];
          usage_scope?: string;
          variant?: string | null;
          version: string;
        };
        Update: {
          approved_at?: string | null;
          created_at?: string;
          definition_id?: string;
          id?: string;
          license?: Json;
          locale?: string | null;
          manifest?: Json;
          release_hash?: string | null;
          scoring?: Json;
          status?: Database["public"]["Enums"]["instrument_status"];
          usage_scope?: string;
          variant?: string | null;
          version?: string;
        };
        Relationships: [
          {
            foreignKeyName: "instrument_versions_definition_id_fkey";
            columns: ["definition_id"];
            isOneToOne: false;
            referencedRelation: "instrument_definitions";
            referencedColumns: ["id"];
          },
        ];
      };
      invitations: {
        Row: {
          created_at: string;
          created_by: string | null;
          cycle_id: string;
          expires_at: string | null;
          id: string;
          max_uses: number;
          organization_id: string;
          rl_count: number;
          rl_window_start: string | null;
          token: string;
          unit_id: string | null;
          uses: number;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          cycle_id: string;
          expires_at?: string | null;
          id?: string;
          max_uses?: number;
          organization_id: string;
          rl_count?: number;
          rl_window_start?: string | null;
          token?: string;
          unit_id?: string | null;
          uses?: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          cycle_id?: string;
          expires_at?: string | null;
          id?: string;
          max_uses?: number;
          organization_id?: string;
          rl_count?: number;
          rl_window_start?: string | null;
          token?: string;
          unit_id?: string | null;
          uses?: number;
        };
        Relationships: [
          {
            foreignKeyName: "invitations_cycle_id_fkey";
            columns: ["cycle_id"];
            isOneToOne: false;
            referencedRelation: "cycles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invitations_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "units";
            referencedColumns: ["id"];
          },
        ];
      };
      kb_chunks: {
        Row: {
          content: string;
          created_at: string;
          document_id: string;
          embedding: string | null;
          heading: string | null;
          id: string;
          ord: number;
          tokens: number;
          tsv: unknown;
        };
        Insert: {
          content: string;
          created_at?: string;
          document_id: string;
          embedding?: string | null;
          heading?: string | null;
          id?: string;
          ord: number;
          tokens?: number;
          tsv?: unknown;
        };
        Update: {
          content?: string;
          created_at?: string;
          document_id?: string;
          embedding?: string | null;
          heading?: string | null;
          id?: string;
          ord?: number;
          tokens?: number;
          tsv?: unknown;
        };
        Relationships: [
          {
            foreignKeyName: "kb_chunks_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "kb_documents";
            referencedColumns: ["id"];
          },
        ];
      };
      kb_documents: {
        Row: {
          created_at: string;
          id: string;
          source_key: string;
          title: string;
          url: string;
          version: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          source_key: string;
          title: string;
          url: string;
          version?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          source_key?: string;
          title?: string;
          url?: string;
          version?: string | null;
        };
        Relationships: [];
      };
      leads: {
        Row: {
          created_at: string;
          email: string;
          headcount: number | null;
          id: string;
          note: string | null;
          organization_name: string | null;
          plan_interest: string | null;
          sector: string | null;
          source: string;
        };
        Insert: {
          created_at?: string;
          email: string;
          headcount?: number | null;
          id?: string;
          note?: string | null;
          organization_name?: string | null;
          plan_interest?: string | null;
          sector?: string | null;
          source?: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          headcount?: number | null;
          id?: string;
          note?: string | null;
          organization_name?: string | null;
          plan_interest?: string | null;
          sector?: string | null;
          source?: string;
        };
        Relationships: [];
      };
      membership_invites: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          created_at: string;
          created_by: string;
          email: string;
          expires_at: string;
          id: string;
          organization_id: string;
          role: Database["public"]["Enums"]["app_role"];
          token: string;
        };
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          created_by: string;
          email: string;
          expires_at?: string;
          id?: string;
          organization_id: string;
          role?: Database["public"]["Enums"]["app_role"];
          token?: string;
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          created_by?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          organization_id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: "membership_invites_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      org_controls: {
        Row: {
          adopted_at: string;
          control_key: string | null;
          created_by: string | null;
          custom_dimensions: string[];
          custom_label: string | null;
          id: string;
          notes: string | null;
          organization_id: string;
        };
        Insert: {
          adopted_at?: string;
          control_key?: string | null;
          created_by?: string | null;
          custom_dimensions?: string[];
          custom_label?: string | null;
          id?: string;
          notes?: string | null;
          organization_id: string;
        };
        Update: {
          adopted_at?: string;
          control_key?: string | null;
          created_by?: string | null;
          custom_dimensions?: string[];
          custom_label?: string | null;
          id?: string;
          notes?: string | null;
          organization_id?: string;
        };
        Relationships: [];
      };
      organizations: {
        Row: {
          cnpj: string | null;
          contract_ref: string | null;
          created_at: string;
          headcount: number;
          id: string;
          instrument: Database["public"]["Enums"]["cycle_instrument"];
          invite_code: string | null;
          lead_id: string | null;
          name: string;
          plan: string;
          sector: string | null;
          sectors: string[];
          status: Database["public"]["Enums"]["org_status"];
          updated_at: string;
        };
        Insert: {
          cnpj?: string | null;
          contract_ref?: string | null;
          created_at?: string;
          headcount?: number;
          id?: string;
          instrument?: Database["public"]["Enums"]["cycle_instrument"];
          invite_code?: string | null;
          lead_id?: string | null;
          name: string;
          plan?: string;
          sector?: string | null;
          sectors?: string[];
          status?: Database["public"]["Enums"]["org_status"];
          updated_at?: string;
        };
        Update: {
          cnpj?: string | null;
          contract_ref?: string | null;
          created_at?: string;
          headcount?: number;
          id?: string;
          instrument?: Database["public"]["Enums"]["cycle_instrument"];
          invite_code?: string | null;
          lead_id?: string | null;
          name?: string;
          plan?: string;
          sector?: string | null;
          sectors?: string[];
          status?: Database["public"]["Enums"]["org_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organizations_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
        ];
      };
      participation_plans: {
        Row: {
          actual_date: string | null;
          channel: string;
          created_at: string;
          cycle_id: string | null;
          evidence_url: string | null;
          id: string;
          notes: string | null;
          organization_id: string;
          participants: string | null;
          planned_date: string | null;
          status: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          actual_date?: string | null;
          channel?: string;
          created_at?: string;
          cycle_id?: string | null;
          evidence_url?: string | null;
          id?: string;
          notes?: string | null;
          organization_id: string;
          participants?: string | null;
          planned_date?: string | null;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          actual_date?: string | null;
          channel?: string;
          created_at?: string;
          cycle_id?: string | null;
          evidence_url?: string | null;
          id?: string;
          notes?: string | null;
          organization_id?: string;
          participants?: string | null;
          planned_date?: string | null;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "participation_plans_cycle_id_fkey";
            columns: ["cycle_id"];
            isOneToOne: false;
            referencedRelation: "cycles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "participation_plans_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      plans: {
        Row: {
          active: boolean;
          code: string;
          created_at: string;
          features: Json;
          limits: Json;
          monthly_price_cents: number;
          name: string;
        };
        Insert: {
          active?: boolean;
          code: string;
          created_at?: string;
          features?: Json;
          limits?: Json;
          monthly_price_cents?: number;
          name: string;
        };
        Update: {
          active?: boolean;
          code?: string;
          created_at?: string;
          features?: Json;
          limits?: Json;
          monthly_price_cents?: number;
          name?: string;
        };
        Relationships: [];
      };
      platform_admins: {
        Row: {
          created_at: string;
          note: string | null;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          note?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          note?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      preliminary_risks: {
        Row: {
          created_at: string;
          description: string;
          id: string;
          identified_at: string;
          identified_by: string | null;
          immediate_action: string | null;
          organization_id: string;
          source: string;
          status: string;
          unit_id: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          description: string;
          id?: string;
          identified_at?: string;
          identified_by?: string | null;
          immediate_action?: string | null;
          organization_id: string;
          source?: string;
          status?: string;
          unit_id?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          id?: string;
          identified_at?: string;
          identified_by?: string | null;
          immediate_action?: string | null;
          organization_id?: string;
          source?: string;
          status?: string;
          unit_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "preliminary_risks_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "preliminary_risks_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "units";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          full_name: string | null;
          id: string;
          locale: string;
          organization_id: string | null;
          persona: string | null;
          sector: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          full_name?: string | null;
          id: string;
          locale?: string;
          organization_id?: string | null;
          persona?: string | null;
          sector?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          full_name?: string | null;
          id?: string;
          locale?: string;
          organization_id?: string | null;
          persona?: string | null;
          sector?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      public_lead_chat_messages: {
        Row: {
          content: string;
          created_at: string;
          id: string;
          ordinal: number;
          role: string;
          session_id: string;
        };
        Insert: {
          content: string;
          created_at?: string;
          id?: string;
          ordinal: number;
          role: string;
          session_id: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          id?: string;
          ordinal?: number;
          role?: string;
          session_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "public_lead_chat_messages_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "public_lead_chat_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      public_lead_chat_sessions: {
        Row: {
          created_at: string;
          id: string;
          lead_id: string | null;
          updated_at: string;
          visitor_token_hash: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          lead_id?: string | null;
          updated_at?: string;
          visitor_token_hash: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          lead_id?: string | null;
          updated_at?: string;
          visitor_token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "public_lead_chat_sessions_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
        ];
      };
      responses: {
        Row: {
          answers: Json;
          collection_context: string | null;
          consent_version: string | null;
          consented_at: string | null;
          cycle_id: string;
          id: string;
          instrument_version_id: string | null;
          privacy_notice_version: string | null;
          submitted_at: string;
          unit_id: string | null;
        };
        Insert: {
          answers: Json;
          collection_context?: string | null;
          consent_version?: string | null;
          consented_at?: string | null;
          cycle_id: string;
          id?: string;
          instrument_version_id?: string | null;
          privacy_notice_version?: string | null;
          submitted_at?: string;
          unit_id?: string | null;
        };
        Update: {
          answers?: Json;
          collection_context?: string | null;
          consent_version?: string | null;
          consented_at?: string | null;
          cycle_id?: string;
          id?: string;
          instrument_version_id?: string | null;
          privacy_notice_version?: string | null;
          submitted_at?: string;
          unit_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "responses_cycle_id_fkey";
            columns: ["cycle_id"];
            isOneToOne: false;
            referencedRelation: "cycles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "responses_instrument_version_id_fkey";
            columns: ["instrument_version_id"];
            isOneToOne: false;
            referencedRelation: "instrument_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "responses_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "units";
            referencedColumns: ["id"];
          },
        ];
      };
      risk_criteria_versions: {
        Row: {
          active: boolean;
          bands: Json;
          created_at: string;
          description: string;
          id: string;
          version: string;
        };
        Insert: {
          active?: boolean;
          bands: Json;
          created_at?: string;
          description?: string;
          id?: string;
          version: string;
        };
        Update: {
          active?: boolean;
          bands?: Json;
          created_at?: string;
          description?: string;
          id?: string;
          version?: string;
        };
        Relationships: [];
      };
      risk_scores: {
        Row: {
          computed_at: string;
          cycle_id: string;
          dimension: string;
          id: string;
          mean_score: number;
          n_responses: number;
          organization_id: string;
          probability: number;
          risk_level: number;
          severity: number;
          unit_id: string | null;
        };
        Insert: {
          computed_at?: string;
          cycle_id: string;
          dimension: string;
          id?: string;
          mean_score: number;
          n_responses: number;
          organization_id: string;
          probability: number;
          risk_level: number;
          severity: number;
          unit_id?: string | null;
        };
        Update: {
          computed_at?: string;
          cycle_id?: string;
          dimension?: string;
          id?: string;
          mean_score?: number;
          n_responses?: number;
          organization_id?: string;
          probability?: number;
          risk_level?: number;
          severity?: number;
          unit_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "risk_scores_cycle_id_fkey";
            columns: ["cycle_id"];
            isOneToOne: false;
            referencedRelation: "cycles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "risk_scores_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "units";
            referencedColumns: ["id"];
          },
        ];
      };
      runtime_gates: {
        Row: {
          description: string;
          enabled: boolean;
          key: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          description?: string;
          enabled?: boolean;
          key: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          description?: string;
          enabled?: boolean;
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      sector_benchmarks: {
        Row: {
          axis_key: string;
          id: string;
          mean_score: number;
          p25: number;
          p75: number;
          sample_size: number;
          sector: string;
          updated_at: string;
        };
        Insert: {
          axis_key: string;
          id?: string;
          mean_score: number;
          p25: number;
          p75: number;
          sample_size?: number;
          sector: string;
          updated_at?: string;
        };
        Update: {
          axis_key?: string;
          id?: string;
          mean_score?: number;
          p25?: number;
          p75?: number;
          sample_size?: number;
          sector?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      subscription_events: {
        Row: {
          created_at: string;
          data: Json;
          event_type: string;
          id: string;
          organization_id: string;
          subscription_id: string | null;
        };
        Insert: {
          created_at?: string;
          data?: Json;
          event_type: string;
          id?: string;
          organization_id: string;
          subscription_id?: string | null;
        };
        Update: {
          created_at?: string;
          data?: Json;
          event_type?: string;
          id?: string;
          organization_id?: string;
          subscription_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "subscription_events_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscription_events_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      subscriptions: {
        Row: {
          created_at: string;
          current_period_end: string | null;
          current_period_start: string;
          id: string;
          organization_id: string;
          plan_code: string;
          status: Database["public"]["Enums"]["subscription_status"];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          current_period_end?: string | null;
          current_period_start?: string;
          id?: string;
          organization_id: string;
          plan_code: string;
          status?: Database["public"]["Enums"]["subscription_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          current_period_end?: string | null;
          current_period_start?: string;
          id?: string;
          organization_id?: string;
          plan_code?: string;
          status?: Database["public"]["Enums"]["subscription_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subscriptions_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: true;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscriptions_plan_code_fkey";
            columns: ["plan_code"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["code"];
          },
        ];
      };
      units: {
        Row: {
          activity_description: string | null;
          created_at: string;
          headcount: number;
          id: string;
          metadata: Json;
          name: string;
          organization_id: string;
          responsible_email: string | null;
          responsible_name: string | null;
        };
        Insert: {
          activity_description?: string | null;
          created_at?: string;
          headcount?: number;
          id?: string;
          metadata?: Json;
          name: string;
          organization_id: string;
          responsible_email?: string | null;
          responsible_name?: string | null;
        };
        Update: {
          activity_description?: string | null;
          created_at?: string;
          headcount?: number;
          id?: string;
          metadata?: Json;
          name?: string;
          organization_id?: string;
          responsible_email?: string | null;
          responsible_name?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "units_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          organization_id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          organization_id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          organization_id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_roles_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_membership_invite: { Args: { _token: string }; Returns: undefined };
      admin_list_leads: {
        Args: { _limit?: number };
        Returns: {
          created_at: string;
          email: string;
          headcount: number;
          id: string;
          note: string;
          organization_name: string;
          plan_interest: string;
          sector: string;
          source: string;
        }[];
      };
      am_i_platform_admin: { Args: never; Returns: boolean };
      append_audit_event: {
        Args: {
          _entity: string;
          _entity_id: string;
          _event_type: string;
          _payload?: Json;
        };
        Returns: string;
      };
      audit_hash_body: {
        Args: {
          _actor: string;
          _entity: string;
          _entity_id: string;
          _event_type: string;
          _org: string;
          _payload: Json;
          _prev: string;
          _ts: string;
        };
        Returns: string;
      };
      copsoq_br_short_cycle_aggregate: {
        Args: { _cycle_id: string };
        Returns: {
          dimension_position: number;
          dimension_key: string;
          dimension_label: string;
          signal_kind: string;
          mean_score: number | null;
          source_min: number | null;
          source_max: number | null;
          interpretation: string | null;
          occurrence_present: boolean | null;
          guidance: string;
          n_responses: number;
        }[];
      };
      compute_control_divergences: {
        Args: { _org?: string };
        Returns: {
          category: string;
          control_label: string;
          cycle_id: string;
          cycle_name: string;
          dimension: string;
          mean_score: number;
          risk_level: number;
          severity_msg: string;
        }[];
      };
      compute_cycle_risk: { Args: { _cycle_id: string }; Returns: number };
      create_membership_invite: {
        Args: {
          _email: string;
          _expires_days?: number;
          _org_id: string;
          _role?: Database["public"]["Enums"]["app_role"];
        };
        Returns: string;
      };
      create_sst_organization: {
        Args: {
          _cnpj?: string;
          _instrument?: Database["public"]["Enums"]["cycle_instrument"];
          _name: string;
          _sector?: string;
        };
        Returns: {
          id: string;
          invite_code: string;
        }[];
      };
      current_entitlements: { Args: never; Returns: Json };
      current_org: { Args: never; Returns: string };
      cycle_response_counts: {
        Args: never;
        Returns: {
          cycle_id: string;
          n_responses: number;
        }[];
      };
      dashboard_response_count: { Args: never; Returns: number };
      find_org_by_invite_code: {
        Args: { _code: string };
        Returns: {
          id: string;
          name: string;
          sectors: string[];
        }[];
      };
      gate_enabled: { Args: { _key: string }; Returns: boolean };
      has_any_role: {
        Args: {
          _org_id: string;
          _roles: Database["public"]["Enums"]["app_role"][];
          _user_id: string;
        };
        Returns: boolean;
      };
      has_role: {
        Args: {
          _org_id: string;
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      instrument_version_approved: {
        Args: { _version_id: string };
        Returns: boolean;
      };
      instrument_version_item_ids: {
        Args: { _version_id: string };
        Returns: string[];
      };
      instrument_version_status: {
        Args: { _version_id: string };
        Returns: Database["public"]["Enums"]["instrument_status"];
      };
      invitation_lookup: {
        Args: { _token: string };
        Returns: {
          cycle_id: string;
          cycle_name: string;
          expired: boolean;
          instrument: Database["public"]["Enums"]["cycle_instrument"];
          instrument_version_id: string;
          organization_name: string;
          unit_id: string;
          unit_name: string;
          uses_remaining: number;
        }[];
      };
      is_platform_admin: { Args: { _uid: string }; Returns: boolean };
      join_org_by_invite_code: {
        Args: { _code: string; _persona: string; _sector: string };
        Returns: string;
      };
      kb_chunks_pending_embeddings: { Args: never; Returns: number };
      list_membership_invites: {
        Args: { _org_id: string };
        Returns: {
          accepted_at: string;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          token: string;
        }[];
      };
      match_kb_chunks: {
        Args: { match_count?: number; query_embedding: string };
        Returns: {
          chunk_id: string;
          content: string;
          document_id: string;
          heading: string;
          similarity: number;
          source_title: string;
          source_url: string;
        }[];
      };
      next_document_version: {
        Args: {
          _cycle: string;
          _kind: Database["public"]["Enums"]["document_kind"];
          _org: string;
        };
        Returns: number;
      };
      provision_subscription: {
        Args: { _org: string; _plan?: string };
        Returns: string;
      };
      search_kb_chunks_text: {
        Args: { match_count?: number; q: string };
        Returns: {
          chunk_id: string;
          content: string;
          document_id: string;
          heading: string;
          similarity: number;
          source_title: string;
          source_url: string;
        }[];
      };
      create_scientific_review_invite: {
        Args: {
          _expires_in_days?: number;
          _instrument_version_id: string;
          _reviewer_affiliation_hint?: string | null;
          _reviewer_name_hint?: string | null;
        };
        Returns: { invite_id: string; raw_token: string; expires_at: string }[];
      };
      list_scientific_review_state: {
        Args: { _instrument_version_id?: string | null };
        Returns: {
          invite_id: string;
          instrument_version_id: string;
          reviewer_name_hint: string | null;
          reviewer_affiliation_hint: string | null;
          expires_at: string;
          created_at: string;
          submitted_at: string | null;
          revoked_at: string | null;
          invite_release_hash: string;
          current_release_hash: string | null;
          submission_id: string | null;
          reviewer_external_name: string | null;
          reviewer_external_affiliation: string | null;
          reviewer_qualification_category:
            Database["public"]["Enums"]["scientific_reviewer_qualification"] | null;
          qualification_evidence_reference: string | null;
          decision: Database["public"]["Enums"]["scientific_review_submission_decision"] | null;
          review_checks: Json | null;
          justification: string | null;
          attestation_name: string | null;
          attestation_confirmed: boolean | null;
          submission_submitted_at: string | null;
          registered_approval_id: string | null;
          registered_by: string | null;
          registered_at: string | null;
        }[];
      };
      register_scientific_review_submission: {
        Args: { _submission_id: string };
        Returns: string;
      };
      revoke_scientific_review_invite: {
        Args: { _invite_id: string };
        Returns: undefined;
      };
      scientific_review_lookup: {
        Args: { _token: string };
        Returns: {
          invite_id: string;
          instrument_version_id: string;
          version: string;
          locale: string;
          release_hash: string;
          expires_at: string;
        }[];
      };
      submit_scientific_review: {
        Args: {
          _token: string;
          _reviewer_external_name: string;
          _reviewer_external_affiliation: string;
          _reviewer_qualification_category: Database["public"]["Enums"]["scientific_reviewer_qualification"];
          _qualification_evidence_reference: string;
          _decision: Database["public"]["Enums"]["scientific_review_submission_decision"];
          _review_checks: Json;
          _justification?: string | null;
          _attestation_name: string;
          _attestation_confirmed: boolean;
        };
        Returns: string;
      };
      submit_lead: {
        Args: {
          _email: string;
          _headcount?: number;
          _note?: string;
          _organization_name?: string;
          _plan_interest?: string;
          _sector?: string;
          _source?: string;
        };
        Returns: string;
      };
      submit_canonical_response: {
        Args: {
          _answers: Json;
          _consent_granted: boolean;
          _consent_version: string;
          _consented_at: string;
          _idempotency_key: string;
          _privacy_notice_version: string;
          _token: string;
        };
        Returns: string;
      };
      submit_response: {
        Args: { _answers: Json; _token: string };
        Returns: string;
      };
      verify_audit_chain: { Args: never; Returns: Json };
    };
    Enums: {
      app_role: "owner" | "admin" | "dpo" | "manager" | "viewer" | "respondent";
      control_effectiveness: "none" | "low" | "medium" | "high";
      cycle_instrument:
        "copsoq_short" | "copsoq_medium" | "copsoq_long" | "copsoq_iii_brasil" | "srq20";
      cycle_status: "draft" | "open" | "closed" | "archived";
      document_kind:
        | "drps"
        | "plano_acao"
        | "ra_nr1"
        | "pgr_nr1"
        | "inventario_riscos"
        | "tcle"
        | "comunicado_trab"
        | "pgr_metodologia"
        | "ata_cipa"
        | "controles_implantados";
      instrument_polarity: "positive" | "negative";
      instrument_status: "demo" | "draft" | "in_review" | "production_approved" | "retired";
      org_status:
        | "lead"
        | "qualified"
        | "proposal_issued"
        | "contract_pending"
        | "contracted"
        | "payment_pending"
        | "entitled"
        | "workspace_provisioned"
        | "onboarding"
        | "operational"
        | "suspended"
        | "terminated";
      risk_review_status: "draft" | "in_review" | "approved" | "rejected";
      scientific_reviewer_qualification:
        | "occupational_health_researcher"
        | "psychometrics_specialist"
        | "licensed_psychologist"
        | "other_scientific_qualification";
      scientific_review_submission_decision: "approved" | "request_changes" | "rejected";
      subscription_status: "trial" | "active" | "past_due" | "paused" | "canceled";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["owner", "admin", "dpo", "manager", "viewer", "respondent"],
      control_effectiveness: ["none", "low", "medium", "high"],
      cycle_instrument: [
        "copsoq_short",
        "copsoq_medium",
        "copsoq_long",
        "copsoq_iii_brasil",
        "srq20",
      ],
      cycle_status: ["draft", "open", "closed", "archived"],
      document_kind: [
        "drps",
        "plano_acao",
        "ra_nr1",
        "pgr_nr1",
        "inventario_riscos",
        "tcle",
        "comunicado_trab",
        "pgr_metodologia",
        "ata_cipa",
        "controles_implantados",
      ],
      instrument_polarity: ["positive", "negative"],
      instrument_status: ["demo", "draft", "in_review", "production_approved", "retired"],
      org_status: [
        "lead",
        "qualified",
        "proposal_issued",
        "contract_pending",
        "contracted",
        "payment_pending",
        "entitled",
        "workspace_provisioned",
        "onboarding",
        "operational",
        "suspended",
        "terminated",
      ],
      risk_review_status: ["draft", "in_review", "approved", "rejected"],
      subscription_status: ["trial", "active", "past_due", "paused", "canceled"],
    },
  },
} as const;
