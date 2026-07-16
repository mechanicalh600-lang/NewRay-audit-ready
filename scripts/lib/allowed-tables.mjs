/**

 * جداول مجاز REST API — هر جدول public که در برنامه استفاده می‌شود.

 * جداول جدید: این فایل + migration را به‌روز کنید.

 */

export const ALLOWED_TABLES = new Set([

  'activity_cards',

  'announcement_acknowledgments',

  'app_settings',

  'app_users',

  'cartable_item_reads',

  'cartable_items',

  'notifications',

  'v_maintenance_cost_monthly',

  'report_definition_versions',

  'process_form_versions',

  'password_history',

  'login_attempts',

  'metadata_audit',

  'v_metadata_registry',

  'checklist_items',

  'checklist_results',

  'coding_formats',

  'control_room_reports',

  'data_change_audit',

  'equipment',

  'equipment_boms',

  'equipment_classes',

  'equipment_groups',

  'equipment_local_names',

  'equipment_runtime_hours',

  'equipment_tree',

  'evaluation_criteria',

  'evaluation_periods',

  'factory_goods_exits',

  'field_column_mappings',

  'hse_reports',

  'import_tool_profiles',

  'inspection_items',

  'inspections',

  'lab_reports',

  'locations',

  'maintenance_plans',

  'measurement_units',

  'meeting_minutes',

  'messages',

  'org_chart',

  'part_categories',

  'part_request_items',

  'permission_definitions',

  'group_permissions',

  'user_permission_overrides',

  'personnel_missions',

  'part_requests',

  'parts',

  'performance_evaluations',

  'personal_notes',

  'personnel',

  'personnel_missions',

  'personnel_skills',

  'pm_plans',

  'process_modules',

  'production_plans',

  'production_reports',

  'project_attachments',

  'project_milestones',

  'project_objectives',

  'projects',

  'purchase_requests',

  'report_control_room',

  'report_definitions',

  'report_modules',

  'report_records',

  'report_templates',

  'scale_reports',

  'service_repair_requests',

  'shift_reports',

  'shift_types',

  'shifts',

  'system_config',

  'system_logs',

  'technical_documents',

  'technical_suggestions',

  'training_courses',

  'user_column_preferences',

  'user_groups',

  'warehouse_reports',

  'work_activity_types',

  'work_order_priorities',

  'work_order_status',

  'work_orders',

  'work_permits',

  'work_types',

  'workflow_definitions',

  'workflow_history',

]);



/** GET بدون نشست — فقط برای صفحه ورود */

export const PUBLIC_READ_TABLES = new Set(['app_settings']);



/** POST/PATCH/DELETE فقط ADMIN */

export const ADMIN_WRITE_TABLES = new Set([

  'app_users',

  'report_definitions',

  'report_templates',

  'report_modules',

  'workflow_definitions',

  'process_modules',

  'import_tool_profiles',

  'system_config',

  'coding_formats',

  'field_column_mappings',

  'user_groups',

  'permission_definitions',

  'group_permissions',

  'user_permission_overrides',

  'app_settings',

]);



/** RPC فقط ADMIN */

export const ADMIN_ONLY_RPC = new Set([

  'list_public_tables',

  'list_table_columns',

  'list_foreign_keys',

  'exec_read_only_query',

  'list_slow_queries',

  'refresh_dashboard_stats_mv',

]);



export function mergeExtraTablesFromEnv() {

  const raw = (process.env.LOCAL_API_EXTRA_TABLES || '').trim();

  if (!raw) return;

  for (const t of raw.split(',').map((s) => s.trim()).filter(Boolean)) {

    ALLOWED_TABLES.add(t);

  }

}


