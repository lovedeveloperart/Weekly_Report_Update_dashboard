
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "action_items": {
                  Row: {
                    "created_at": string,"created_by": string | null,"due_week": string | null,"id": string,"owner_id": string | null,"raised_by_label": string,"resolved_at": string | null,"snapshot_id": string | null,"source_comment_id": string | null,"status": string,"title": string,"updated_at": string,"workstream_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"due_week"?: string | null,"id"?: string,"owner_id"?: string | null,"raised_by_label"?: string,"resolved_at"?: string | null,"snapshot_id"?: string | null,"source_comment_id"?: string | null,"status"?: string,"title": string,"updated_at"?: string,"workstream_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"due_week"?: string | null,"id"?: string,"owner_id"?: string | null,"raised_by_label"?: string,"resolved_at"?: string | null,"snapshot_id"?: string | null,"source_comment_id"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string,"workstream_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "action_items_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "action_items_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "action_items_snapshot_id_fkey"
      columns: ["snapshot_id"]
isOneToOne: false
      referencedRelation: "weekly_snapshots"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "action_items_source_comment_id_fkey"
      columns: ["source_comment_id"]
isOneToOne: false
      referencedRelation: "comments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "action_items_workstream_id_fkey"
      columns: ["workstream_id"]
isOneToOne: false
      referencedRelation: "workstreams"
      referencedColumns: ["id"]
    }
                  ]
                },"comments": {
                  Row: {
                    "author_id": string | null,"body": string,"created_at": string,"id": string,"is_followup_flag": boolean,"is_resolved": boolean,"target_id": string,"target_type": string,"updated_at": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"created_at"?: string,"id"?: string,"is_followup_flag"?: boolean,"is_resolved"?: boolean,"target_id": string,"target_type": string,"updated_at"?: string,"visibility"?: string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"is_followup_flag"?: boolean,"is_resolved"?: boolean,"target_id"?: string,"target_type"?: string,"updated_at"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"cycle_definitions": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string,"sort_order": number,"stages": NonNullable<Json>,"updated_at": string,"workstream_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"sort_order"?: number,"stages": NonNullable<Json>,"updated_at"?: string,"workstream_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"sort_order"?: number,"stages"?: NonNullable<Json>,"updated_at"?: string,"workstream_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cycle_definitions_workstream_id_fkey"
      columns: ["workstream_id"]
isOneToOne: false
      referencedRelation: "workstreams"
      referencedColumns: ["id"]
    }
                  ]
                },"cycle_entities": {
                  Row: {
                    "alias_code": string,"checked_by": string | null,"created_at": string,"current_stage_id": string,"cycle_id": string,"display_name": string,"due_date": string | null,"external_link": string | null,"id": string,"last_checked_at": string | null,"owner_id": string | null,"reconciliation_status": string,"sort_order": number,"updated_at": string,"variance_note": string | null,"visibility": string,"workstream_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alias_code": string,"checked_by"?: string | null,"created_at"?: string,"current_stage_id": string,"cycle_id": string,"display_name": string,"due_date"?: string | null,"external_link"?: string | null,"id"?: string,"last_checked_at"?: string | null,"owner_id"?: string | null,"reconciliation_status"?: string,"sort_order"?: number,"updated_at"?: string,"variance_note"?: string | null,"visibility"?: string,"workstream_id": string
                  }
                  Update: {
                    "alias_code"?: string,"checked_by"?: string | null,"created_at"?: string,"current_stage_id"?: string,"cycle_id"?: string,"display_name"?: string,"due_date"?: string | null,"external_link"?: string | null,"id"?: string,"last_checked_at"?: string | null,"owner_id"?: string | null,"reconciliation_status"?: string,"sort_order"?: number,"updated_at"?: string,"variance_note"?: string | null,"visibility"?: string,"workstream_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cycle_entities_checked_by_fkey"
      columns: ["checked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cycle_entities_cycle_id_fkey"
      columns: ["cycle_id"]
isOneToOne: false
      referencedRelation: "cycle_definitions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cycle_entities_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cycle_entities_workstream_id_fkey"
      columns: ["workstream_id"]
isOneToOne: false
      referencedRelation: "workstreams"
      referencedColumns: ["id"]
    }
                  ]
                },"deliverables": {
                  Row: {
                    "before_image_path": string | null,"caption": string,"captured_in_snapshot_id": string | null,"created_at": string,"created_by": string | null,"deliverable_type": string,"external_url": string | null,"id": string,"image_path": string | null,"is_featured": boolean,"title": string,"updated_at": string,"visibility": string,"week_key": string,"workstream_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "before_image_path"?: string | null,"caption"?: string,"captured_in_snapshot_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"deliverable_type": string,"external_url"?: string | null,"id"?: string,"image_path"?: string | null,"is_featured"?: boolean,"title": string,"updated_at"?: string,"visibility"?: string,"week_key": string,"workstream_id": string
                  }
                  Update: {
                    "before_image_path"?: string | null,"caption"?: string,"captured_in_snapshot_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"deliverable_type"?: string,"external_url"?: string | null,"id"?: string,"image_path"?: string | null,"is_featured"?: boolean,"title"?: string,"updated_at"?: string,"visibility"?: string,"week_key"?: string,"workstream_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "deliverables_captured_in_snapshot_id_fkey"
      columns: ["captured_in_snapshot_id"]
isOneToOne: false
      referencedRelation: "weekly_snapshots"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliverables_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliverables_workstream_id_fkey"
      columns: ["workstream_id"]
isOneToOne: false
      referencedRelation: "workstreams"
      referencedColumns: ["id"]
    }
                  ]
                },"issues": {
                  Row: {
                    "captured_in_snapshot_id": string | null,"carry_over_count": number,"category": string,"created_at": string,"description": string,"id": string,"last_carried_week_key": string | null,"opened_at": string,"owner_id": string | null,"resolution_note": string,"resolved_at": string | null,"severity": string,"status": string,"title": string,"updated_at": string,"visibility": string,"waiting_on": string,"workstream_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "captured_in_snapshot_id"?: string | null,"carry_over_count"?: number,"category"?: string,"created_at"?: string,"description"?: string,"id"?: string,"last_carried_week_key"?: string | null,"opened_at"?: string,"owner_id"?: string | null,"resolution_note"?: string,"resolved_at"?: string | null,"severity"?: string,"status"?: string,"title": string,"updated_at"?: string,"visibility"?: string,"waiting_on"?: string,"workstream_id": string
                  }
                  Update: {
                    "captured_in_snapshot_id"?: string | null,"carry_over_count"?: number,"category"?: string,"created_at"?: string,"description"?: string,"id"?: string,"last_carried_week_key"?: string | null,"opened_at"?: string,"owner_id"?: string | null,"resolution_note"?: string,"resolved_at"?: string | null,"severity"?: string,"status"?: string,"title"?: string,"updated_at"?: string,"visibility"?: string,"waiting_on"?: string,"workstream_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "issues_captured_in_snapshot_id_fkey"
      columns: ["captured_in_snapshot_id"]
isOneToOne: false
      referencedRelation: "weekly_snapshots"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issues_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issues_workstream_id_fkey"
      columns: ["workstream_id"]
isOneToOne: false
      referencedRelation: "workstreams"
      referencedColumns: ["id"]
    }
                  ]
                },"milestones": {
                  Row: {
                    "created_at": string,"description": string,"id": string,"manual_progress": boolean,"progress_percent": number,"sort_order": number,"status": string,"target_date": string | null,"title": string,"updated_at": string,"visibility": string,"workstream_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"id"?: string,"manual_progress"?: boolean,"progress_percent"?: number,"sort_order"?: number,"status"?: string,"target_date"?: string | null,"title": string,"updated_at"?: string,"visibility"?: string,"workstream_id": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"id"?: string,"manual_progress"?: boolean,"progress_percent"?: number,"sort_order"?: number,"status"?: string,"target_date"?: string | null,"title"?: string,"updated_at"?: string,"visibility"?: string,"workstream_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "milestones_workstream_id_fkey"
      columns: ["workstream_id"]
isOneToOne: false
      referencedRelation: "workstreams"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"default_view": string,"email": string,"full_name": string,"id": string,"is_active": boolean,"role": string,"updated_at": string,"viewer_tier": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"default_view"?: string,"email": string,"full_name": string,"id": string,"is_active"?: boolean,"role"?: string,"updated_at"?: string,"viewer_tier"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"default_view"?: string,"email"?: string,"full_name"?: string,"id"?: string,"is_active"?: boolean,"role"?: string,"updated_at"?: string,"viewer_tier"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"routine_runs": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"id": string,"notes": string,"performed_by": string | null,"status": string,"step_states": NonNullable<Json>,"template_id": string,"updated_at": string,"visibility": string,"week_key": string,"workstream_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"id"?: string,"notes"?: string,"performed_by"?: string | null,"status"?: string,"step_states"?: NonNullable<Json>,"template_id": string,"updated_at"?: string,"visibility"?: string,"week_key": string,"workstream_id": string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"id"?: string,"notes"?: string,"performed_by"?: string | null,"status"?: string,"step_states"?: NonNullable<Json>,"template_id"?: string,"updated_at"?: string,"visibility"?: string,"week_key"?: string,"workstream_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "routine_runs_performed_by_fkey"
      columns: ["performed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "routine_runs_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "routine_templates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "routine_runs_workstream_id_fkey"
      columns: ["workstream_id"]
isOneToOne: false
      referencedRelation: "workstreams"
      referencedColumns: ["id"]
    }
                  ]
                },"routine_templates": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string,"steps": NonNullable<Json>,"updated_at": string,"workstream_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"steps"?: NonNullable<Json>,"updated_at"?: string,"workstream_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"steps"?: NonNullable<Json>,"updated_at"?: string,"workstream_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "routine_templates_workstream_id_fkey"
      columns: ["workstream_id"]
isOneToOne: false
      referencedRelation: "workstreams"
      referencedColumns: ["id"]
    }
                  ]
                },"snapshot_internal_notes": {
                  Row: {
                    "internal_payload": NonNullable<Json>,"notes": string,"snapshot_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "internal_payload"?: NonNullable<Json>,"notes"?: string,"snapshot_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "internal_payload"?: NonNullable<Json>,"notes"?: string,"snapshot_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "snapshot_internal_notes_snapshot_id_fkey"
      columns: ["snapshot_id"]
isOneToOne: true
      referencedRelation: "weekly_snapshots"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "snapshot_internal_notes_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "captured_in_snapshot_id": string | null,"carry_over_count": number,"completed_at": string | null,"created_at": string,"description": string,"due_date": string | null,"id": string,"last_carried_week_key": string | null,"milestone_id": string | null,"owner_id": string | null,"status": string,"title": string,"updated_at": string,"visibility": string,"workstream_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "captured_in_snapshot_id"?: string | null,"carry_over_count"?: number,"completed_at"?: string | null,"created_at"?: string,"description"?: string,"due_date"?: string | null,"id"?: string,"last_carried_week_key"?: string | null,"milestone_id"?: string | null,"owner_id"?: string | null,"status"?: string,"title": string,"updated_at"?: string,"visibility"?: string,"workstream_id": string
                  }
                  Update: {
                    "captured_in_snapshot_id"?: string | null,"carry_over_count"?: number,"completed_at"?: string | null,"created_at"?: string,"description"?: string,"due_date"?: string | null,"id"?: string,"last_carried_week_key"?: string | null,"milestone_id"?: string | null,"owner_id"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string,"visibility"?: string,"workstream_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_captured_in_snapshot_id_fkey"
      columns: ["captured_in_snapshot_id"]
isOneToOne: false
      referencedRelation: "weekly_snapshots"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_milestone_id_fkey"
      columns: ["milestone_id"]
isOneToOne: false
      referencedRelation: "milestones"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_workstream_id_fkey"
      columns: ["workstream_id"]
isOneToOne: false
      referencedRelation: "workstreams"
      referencedColumns: ["id"]
    }
                  ]
                },"weekly_snapshots": {
                  Row: {
                    "created_at": string,"created_by": string | null,"cutoff_at": string,"featured_deliverable_ids": (string)[],"headline": string,"id": string,"leadership_payload": NonNullable<Json>,"published_at": string | null,"published_by": string | null,"status": string,"updated_at": string,"week_end": string,"week_key": string,"week_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"cutoff_at": string,"featured_deliverable_ids"?: (string)[],"headline"?: string,"id"?: string,"leadership_payload"?: NonNullable<Json>,"published_at"?: string | null,"published_by"?: string | null,"status"?: string,"updated_at"?: string,"week_end": string,"week_key": string,"week_start": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"cutoff_at"?: string,"featured_deliverable_ids"?: (string)[],"headline"?: string,"id"?: string,"leadership_payload"?: NonNullable<Json>,"published_at"?: string | null,"published_by"?: string | null,"status"?: string,"updated_at"?: string,"week_end"?: string,"week_key"?: string,"week_start"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "weekly_snapshots_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "weekly_snapshots_published_by_fkey"
      columns: ["published_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"workspace_settings": {
                  Row: {
                    "default_mask_aliases": boolean,"id": number,"updated_at": string,"updated_by": string | null,"viewer_default_landing": string,"weekly_meeting_day": number,"workspace_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "default_mask_aliases"?: boolean,"id"?: number,"updated_at"?: string,"updated_by"?: string | null,"viewer_default_landing"?: string,"weekly_meeting_day"?: number,"workspace_name"?: string
                  }
                  Update: {
                    "default_mask_aliases"?: boolean,"id"?: number,"updated_at"?: string,"updated_by"?: string | null,"viewer_default_landing"?: string,"weekly_meeting_day"?: number,"workspace_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workspace_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"workstreams": {
                  Row: {
                    "created_at": string,"current_phase": string,"description": string,"enabled_modules": NonNullable<Json>,"health": string,"id": string,"name": string,"owner_id": string | null,"primary_link": string | null,"progress_percent": number,"slug": string,"sort_order": number,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"current_phase"?: string,"description"?: string,"enabled_modules"?: NonNullable<Json>,"health"?: string,"id"?: string,"name": string,"owner_id"?: string | null,"primary_link"?: string | null,"progress_percent"?: number,"slug": string,"sort_order"?: number,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"current_phase"?: string,"description"?: string,"enabled_modules"?: NonNullable<Json>,"health"?: string,"id"?: string,"name"?: string,"owner_id"?: string | null,"primary_link"?: string | null,"progress_percent"?: number,"slug"?: string,"sort_order"?: number,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workstreams_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "_build_snapshot_payloads":
{ Args: { "p_cutoff_at": string,"p_week_end": string,"p_week_key": string,"p_week_start": string }; Returns: {
              "internal_payload": Json,"leadership_payload": Json
            }[]
                           },
"_build_visibility_payload":
{ Args: { "p_cutoff_at": string,"p_vis": string,"p_week_end": string,"p_week_key": string,"p_week_start": string }; Returns: Json
                           },
"can_viewer_access_target":
{ Args: { "p_target_id": string,"p_target_type": string }; Returns: boolean
                           },
"clone_cycle":
{ Args: { "p_deactivate_source"?: boolean,"p_new_name": string,"p_source_cycle_id": string }; Returns: Json
                           },
"current_user_role":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"ensure_weekly_routine_run":
{ Args: { "p_template_id": string,"p_week_key"?: string }; Returns: string
                           },
"get_team_roster":
{ Args: Record<PropertyKey, never>; Returns: {
              "full_name": string,"id": string,"is_active": boolean,"role": string,"viewer_tier": string
            }[]
                           },
"is_deliverable_object_captured":
{ Args: { "p_object_path": string }; Returns: boolean
                           },
"live_weekly_preview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"prepare_weekly_draft":
{ Args: { "p_week_key"?: string }; Returns: Json
                           },
"publish_weekly_snapshot":
{ Args: { "p_snapshot_id": string }; Returns: Json
                           },
"recompute_milestone_progress":
{ Args: { "p_milestone_id": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
