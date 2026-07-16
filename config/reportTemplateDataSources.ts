/** منابع دادهٔ قابل اتصال در قالب گزارش (جدول + ستون‌ها) */
export type TemplateDataSource =
  | 'work_orders'
  | 'shift_reports'
  | 'lab_reports'
  | 'warehouse_reports'
  | 'scale_reports'
  | 'hse_reports'
  | 'parts'
  | 'personnel'
  | 'report_records';

export const TEMPLATE_TABLE_COLUMNS: Record<TemplateDataSource, string[]> = {
  work_orders: ['id', 'tracking_code', 'requester_name', 'request_date', 'equipment_name', 'failure_description', 'status', 'downtime'],
  shift_reports: ['id', 'shift_date', 'shift_name', 'supervisor_name', 'total_production_a', 'total_production_b'],
  lab_reports: ['id', 'report_date', 'sample_code', 'fe_percent', 'feo_percent', 's_percent'],
  warehouse_reports: ['id', 'tracking_code', 'report_date', 'type', 'qty', 'receiver_name'],
  scale_reports: ['id', 'tracking_code', 'report_date', 'material', 'truck_no', 'net_weight', 'origin', 'destination'],
  hse_reports: ['id', 'tracking_code', 'date', 'type', 'description'],
  parts: ['id', 'code', 'name', 'current_stock', 'min_stock', 'unit_price'],
  personnel: ['id', 'full_name', 'unit', 'personnel_code'],
  report_records: ['id', 'tracking_code', 'report_date', 'definition_id', 'payload'],
};

export const MODULE_TABLE_MAP: Record<string, string | null> = {
  shiftreport: 'shift_reports',
  'scale-report': 'scale_reports',
  'lab-report': 'lab_reports',
  'warehouse-report': 'warehouse_reports',
  'hse-report': 'hse_reports',
  productionreport: null,
  'control-room': null,
};
